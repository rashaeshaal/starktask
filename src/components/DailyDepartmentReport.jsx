import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowLeft, CalendarDays, Check, ClipboardList, LockKeyhole, Users } from 'lucide-react';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { getDailyReportingDefinition } from '../config/dailyReportingStructure';
import { assertReportTransition } from '../reporting/reportFlow';
import { getPeriodicReportingSpec, getReportingPeriodKey } from '../config/departmentReportingSpecs';
import { reportFieldSuggestion, reportSignals } from './reportSignals';
import { useReportBookings } from './useReportBookings';
import { useHierarchyReports } from '../operations/useHierarchyReports';
import QCReportAndAnalytics from '../operations/QCReportAndAnalytics';
import { dealerDailySales } from './dealerDailySales';

const inputStyle = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#142444] outline-none focus:border-blue-500';
const buttonStyle = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#142444] hover:bg-slate-50 disabled:opacity-50';

export default function DailyDepartmentReport({ currentUser, employees = [], tasks = [] }) {
  const [date, setDate] = useState(getTodayDateString());
  const [frequency, setFrequency] = useState('daily');
  const [record, setRecord] = useState(null);
  const [values, setValues] = useState({});
  const [loadState, setLoadState] = useState('loading');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [itemFilter, setItemFilter] = useState('all');
  const [view, setView] = useState('mine');
  const [reporteeId, setReporteeId] = useState('');
  const [reporteeReport, setReporteeReport] = useState(null);
  const [reporteeState, setReporteeState] = useState('idle');
  const dirty = useRef(false);
  const uid = auth.currentUser?.uid;
  const role = currentUser?.role || currentUser?.designation || '';
  if (String(role).trim().toLowerCase() === 'qc dispatch supervisor') {
    return <QCReportAndAnalytics currentUser={currentUser} />;
  }
  const dailyDefinition = getDailyReportingDefinition(role);
  const periodicSpec = getPeriodicReportingSpec(role);
  const periodicFields = frequency === 'weekly' ? ['Target vs Achievement', 'Key Progress and Challenges', 'Next Week Plan and Support Required'] : ['Overall KPI and Target Achievement', 'Sales, Finance, Operations and Inventory Summary', 'Major Issues, Learnings and Next Month Plan'];
  const definition = frequency === 'daily' ? (dailyDefinition || (periodicSpec ? {role:periodicSpec.role, reportsTo:'', fields:periodicSpec.daily} : null)) : (dailyDefinition || periodicSpec ? {role:dailyDefinition?.role || periodicSpec.role, reportsTo:dailyDefinition?.reportsTo || '', fields:[...new Set([...(periodicSpec?.[frequency] || []), ...periodicFields])]} : null);
  const reportKey = getReportingPeriodKey(frequency, date);
  const companyHead = ['managing director','md','director operations','director of operations (doo)','executive director','general manager','gm'].includes(String(role).trim().toLowerCase());
  const salesHierarchyRole = ['Chief Sales Officer', 'Product Head', 'Senior Sales Manager', 'Area Sales Manager', 'State Sales Manager', 'Assistant Sales Manager', 'Sales Coordinators'].includes(dailyDefinition?.role);
  const hierarchyReports = useHierarchyReports(date, companyHead && frequency === 'daily');
  const managerIds = [uid,currentUser?.id,currentUser?.employeeId].filter(Boolean).map(String);
  const reportees = employees.filter(employee => (employee.uid || employee.authUid || employee.id) && (companyHead || managerIds.includes(String(employee.reportingManagerId || ''))));
  const bookings = useReportBookings(currentUser);
  const dealerSales = useMemo(() => dealerDailySales(bookings.items, date), [bookings.items, date]);
  const signals = useMemo(() => reportSignals({tasks, bookings:bookings.items, date, user:{...currentUser, authUid:uid}, allowCompanySales:bookings.companySales, bookingState:bookings.status}), [tasks, bookings.items, bookings.status, bookings.companySales, date, currentUser, uid]);

  useEffect(() => {
    if (view !== 'team' || !reporteeId || !reportKey) { setReporteeReport(null); setReporteeState('idle'); return undefined; }
    setReporteeState('loading');
    return onSnapshot(doc(db, 'users', reporteeId, 'dailyReports', reportKey), snapshot => {
      const report = snapshot.exists() ? snapshot.data() : null;
      setReporteeReport(['submitted', 'reviewed'].includes(report?.status) ? report : null);
      setReporteeState('ready');
    }, () => { setReporteeReport(null); setReporteeState('error'); });
  }, [view, reporteeId, reportKey]);

  useEffect(() => {
    dirty.current = false;
    setRecord(null); setValues({}); setMessage('');
    if (!uid || !reportKey) { setLoadState('error'); setMessage(!uid ? 'Sign in to access your report.' : 'Select a valid report date.'); return undefined; }
    setLoadState('loading');
    return onSnapshot(doc(db, 'users', uid, 'dailyReports', reportKey), snapshot => {
      const report = snapshot.exists() ? snapshot.data() : null;
      setRecord(report);
      if (!dirty.current || ['submitted', 'reviewed'].includes(report?.status)) setValues(report?.values || {});
      setLoadState('ready');
    }, () => { setMessage('Could not load your report. Check your connection and report access.'); setLoadState('error'); });
  }, [uid, reportKey]);

  const updateField = (field, value) => { dirty.current = true; setValues(previous => ({...previous, [field]:value})); };
  const save = async status => {
    if (!uid || !definition || saving || loadState !== 'ready' || ['submitted', 'reviewed'].includes(record?.status)) return;
    if (status !== record?.status) {
      try { assertReportTransition(record?.status || 'not_started', status); }
      catch (error) { setMessage(error.message); return; }
    }
    if (status === 'submitted' && definition.fields.some(field => !String(values[field] ?? '').trim())) { setMessage('Complete every report item before submitting.'); return; }
    setSaving(true); setMessage('');
    try {
      await setDoc(doc(db, 'users', uid, 'dailyReports', reportKey), {
        reportDate:reportKey, periodStart:date, frequency, reporterId:uid,
        reporterName:currentUser?.fullName || currentUser?.name || '', role,
        reportsToRole:definition.reportsTo, department:currentUser?.department || currentUser?.departmentId || '',
        values, status, updatedAt:serverTimestamp(), ...(status === 'submitted' ? {submittedAt:serverTimestamp()} : {})
      });
      dirty.current = false;
      setMessage(status === 'submitted' ? 'Report saved as submitted.' : 'Draft saved.');
    } catch { setMessage('Could not save the report. Check your connection and report access.'); }
    finally { setSaving(false); }
  };
  const periodControls = <><label className="sr-only" htmlFor="report-frequency">Report frequency</label><select id="report-frequency" value={frequency} onChange={event => setFrequency(event.target.value)} className={inputStyle}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select><label className="sr-only" htmlFor="report-date">Report date</label><input id="report-date" type="date" value={date} onChange={event => setDate(event.target.value)} className={inputStyle}/></>;

  if (view === 'team') return <div className="space-y-4 text-[#142444]"><button type="button" onClick={() => setView('mine')} className={`${buttonStyle} inline-flex items-center gap-2`}><ArrowLeft size={14}/> My report</button><section className="ops-panel"><h2 className="ops-title">Submitted team reports</h2><p className="mt-1 text-xs text-slate-500">Choose an employee and report period.</p><div className="mt-4 flex flex-wrap gap-2">{periodControls}<select aria-label="Team member" value={reporteeId} onChange={event => setReporteeId(event.target.value)} className={inputStyle}><option value="">Select a team member</option>{reportees.map(employee => <option key={employee.uid || employee.authUid || employee.id} value={employee.uid || employee.authUid || employee.id}>{employee.fullName || employee.name || employee.role || 'Team member'}</option>)}</select></div>{reporteeState === 'loading' && <p className="py-6 text-xs text-slate-500">Loading report…</p>}{reporteeState === 'error' && <p role="alert" className="py-6 text-xs text-red-700">Unable to load this report. Check the employee’s account ID, reporting manager and Firebase access.</p>}{reporteeState === 'ready' && !reporteeReport && <p className="py-6 text-xs text-slate-500">No submitted report found for this period.</p>}{reporteeReport && <div className="mt-4"><h3 className="font-bold">{reporteeReport.reporterName} · {reporteeReport.role}</h3><p className="mt-1 text-xs text-slate-500">Submitted · {reporteeReport.reportDate}</p><div className="mt-3 grid gap-x-6 md:grid-cols-2">{Object.entries(reporteeReport.values || {}).map(([field,value]) => <div key={field} className="border-t border-slate-100 py-3 text-xs"><strong>{field}</strong><p className="mt-1 whitespace-pre-wrap text-slate-600">{String(value ?? '')}</p></div>)}</div></div>}</section></div>;

  if (!definition) return <section className="ops-panel"><h2 className="ops-title">Daily report</h2><p className="mt-3 text-xs text-slate-500">No report is configured for {role || 'your role'}. Check the employee’s designation.</p>{reportees.length > 0 && <button onClick={() => setView('team')} className={`${buttonStyle} mt-4`}>View team reports</button>}</section>;
  const filled = definition.fields.filter(field => String(values[field] ?? '').trim()).length;
  const percentage = definition.fields.length ? Math.round(filled / definition.fields.length * 100) : 0;
  const submitted = ['submitted', 'reviewed'].includes(record?.status);
  return <div className="space-y-4 text-[#142444]">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">Reporting workspace</p><h2 className="mt-1 text-xl font-bold">{frequency === 'daily' ? 'Daily report checklist' : `${frequency === 'weekly' ? 'Weekly' : 'Monthly'} report checklist`}</h2><p className="mt-1 text-xs text-slate-500">{definition.role}{definition.reportsTo ? ` · Reporting role: ${definition.reportsTo}` : ''}</p></div><div className="flex flex-wrap gap-2">{periodControls}{reportees.length > 0 && <button type="button" onClick={() => setView('team')} className={`${buttonStyle} inline-flex items-center gap-1.5`}><Users size={14}/> Team reports</button>}</div></div>
    {frequency === 'daily' && bookings.status !== 'unavailable' && <section className="ops-panel"><h3 className="ops-title">Daily dealer sales</h3><p className="mt-1 text-xs text-slate-500">{date} · {bookings.companySales ? 'All company bookings' : 'Your assigned bookings'} · Cancelled bookings excluded</p>{bookings.status === 'loading' ? <p className="mt-4 text-xs text-slate-500">Loading bookings…</p> : bookings.status === 'error' ? <p role="alert" className="mt-4 text-xs text-red-700">Unable to load booking data.</p> : <div className="mt-4 max-w-xl overflow-x-auto"><table className="w-full border-collapse text-center text-sm"><thead><tr className="bg-[#96b4d8] text-slate-950"><th scope="col" className="border border-slate-500 px-4 py-2 font-bold">Dealer</th><th scope="col" className="w-36 border border-slate-500 px-4 py-2 font-bold">Total No of Doors</th></tr></thead><tbody>{dealerSales.length ? dealerSales.map((item, index) => <tr key={`${item.name}-${index}`}><td className="border border-slate-400 px-4 py-2 font-semibold">{item.name}</td><td className="border border-slate-400 px-4 py-2 font-semibold">{item.doors}</td></tr>) : <tr><td colSpan={2} className="border border-slate-400 px-4 py-4 text-slate-500">No bookings for this date.</td></tr>}</tbody><tfoot><tr className="bg-[#9985c9] font-bold text-slate-950"><th scope="row" className="border border-slate-500 px-4 py-2">TOTAL SALE</th><td className="border border-slate-500 px-4 py-2">{dealerSales.reduce((sum, item) => sum + item.doors, 0)}</td></tr></tfoot></table></div>}</section>}
    {companyHead && frequency === 'daily' && <section className="ops-panel"><h3 className="ops-title">Department reports for {date}</h3><p className="mt-1 text-xs text-slate-500">Submitted reports from the General Manager, CSO, Operations Manager and CFO. Use these records to prepare your report.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{hierarchyReports.map(item => { const records = item.people.filter(person => person.report); const state = item.directoryStatus === 'error' ? 'Directory unavailable' : item.directoryStatus === 'loading' ? 'Loading directory' : !item.people.length ? 'No account configured' : item.people.some(person => person.status === 'loading') ? 'Loading' : item.people.some(person => person.status === 'error') ? 'Unavailable or access restricted' : records.length ? `${records.length} submitted` : 'No submitted report'; return <details key={item.id} className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold">{item.label} <span className="font-normal text-slate-500">· {state}</span></summary>{records.map(person => <div key={person.uid} className="mt-3 border-t border-slate-100 pt-3 text-xs"><strong>{person.fullName || person.name || item.label}</strong>{Object.entries(person.report.values || {}).map(([field,value]) => <div key={field} className="mt-2"><span className="font-semibold">{field}: </span><span className="whitespace-pre-wrap text-slate-600">{String(value ?? '')}</span></div>)}</div>)}</details>; })}</div></section>}
    <div className="space-y-4">
      {/* ROW 1: Page Header Bar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#172B4D]">My Daily Report</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {definition.role} · <span className="capitalize">{frequency}</span> · {frequency === 'daily' ? date : reportKey}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${submitted ? 'bg-emerald-50 text-emerald-700' : record ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
            {loadState === 'loading' ? 'Loading' : loadState === 'error' ? 'Unavailable' : submitted ? 'Submitted' : record ? 'Draft saved' : 'Not started'}
          </span>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-lg bg-[#2878E5] hover:bg-[#1769AA] px-3.5 py-2 text-xs font-semibold text-white transition"
          >
            {showForm ? 'Hide Form' : submitted ? 'View Report' : record ? 'Edit Report' : '+ Add Report'}
          </button>
        </div>
      </div>

      {/* ROW 2: 4-Card Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#16A36A ${percentage}%, #e2e8f0 0)` }} aria-label={`Completion ${percentage}%`}>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-xs font-bold">{percentage}%</span>
          </div>
          <div>
            <div className="text-sm font-bold text-[#172B4D]">{filled} / {definition.fields.length}</div>
            <div className="text-[11px] text-[#64748B]">Items filled</div>
          </div>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <div className="text-xl font-bold text-[#2878E5]">{signals.due}</div>
          <div className="text-[11px] text-[#64748B]">Tasks Due ({signals.done} done)</div>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <div className={`text-xl font-bold ${signals.open > 0 ? 'text-[#EA8A27]' : 'text-[#172B4D]'}`}>{signals.open}</div>
          <div className="text-[11px] text-[#64748B]">Open Tasks</div>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <div className={`text-xl font-bold ${signals.blocked > 0 ? 'text-[#DC2626]' : 'text-[#16A36A]'}`}>{signals.blocked}</div>
          <div className="text-[11px] text-[#64748B]">Blocked Tasks</div>
        </div>
      </div>

      {/* ROW 3: 8 cols Form + 4 cols Context */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <section className="lg:col-span-8 ops-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="ops-title">Report Items ({definition.fields.length})</h3>
            <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-[11px]">
              {['all', 'missing', 'entered'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setItemFilter(f)}
                  className={`px-2.5 py-1 rounded-md font-semibold capitalize ${itemFilter === f ? 'bg-[#2878E5] text-white' : 'text-slate-600'}`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          {!showForm ? (
            <div className="py-4 space-y-2">
              {definition.fields.map((field, idx) => {
                const entered = Boolean(String(values[field] ?? '').trim());
                if (itemFilter === 'missing' && entered) return null;
                if (itemFilter === 'entered' && !entered) return null;
                return (
                  <div key={field} className={`flex items-center justify-between px-3 py-2 rounded-lg border border-slate-100 border-l-4 text-xs ${entered ? 'border-l-[#16A36A] bg-emerald-50/30' : 'border-l-[#EA8A27] bg-amber-50/30'}`}>
                    <span className="font-medium text-[#172B4D]">{idx + 1}. {field}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${entered ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {entered ? 'Entered' : 'Missing'}
                    </span>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-3 w-full py-2.5 rounded-xl bg-[#2878E5] hover:bg-[#1769AA] text-white text-xs font-semibold"
              >
                {submitted ? 'View Report' : record ? 'Edit Report' : 'Start Report'}
              </button>
            </div>
          ) : (<>
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#172B4D]">
                  {submitted ? 'View Report' : record ? 'Edit Report' : 'Add Daily Report'}
                </h3>
                <p className="text-[11px] text-slate-500">{definition.role} · {frequency === 'daily' ? date : reportKey}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
              >
                Close
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              {loadState === 'loading' ? <p className="py-8 text-center text-xs text-slate-500">Loading report…</p> : loadState === 'error' ? <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{message}</p> : <div>{definition.fields.map((field,index) => { const value = String(values[field] ?? ''); const suggestion = frequency === 'daily' ? reportFieldSuggestion(field, signals, bookings.companySales) : null; return <div key={field} className="border-t border-slate-100 first:border-t-0 py-3"><div className="flex items-start gap-3"><span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded ${value.trim() ? 'bg-green-600 text-white' : 'border border-slate-300 text-slate-400'}`}>{value.trim() ? <Check size={13}/> : <span className="text-[10px]">{index + 1}</span>}</span><div className="min-w-0 flex-1"><label htmlFor={`report-field-${index}`} className="block text-xs font-semibold">{field}</label><textarea id={`report-field-${index}`} rows={2} disabled={submitted} value={value} onChange={event => updateField(field,event.target.value)} className="task-form-input disabled:bg-slate-50" placeholder={`Enter ${field.toLowerCase()}`}/>{suggestion && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 px-3 py-2 text-[11px] text-blue-800"><span>Recorded bookings: {suggestion}</span>{!submitted && <button type="button" disabled={Boolean(value.trim())} onClick={() => updateField(field,suggestion)} className="font-bold disabled:opacity-40">Use value</button>}</div>}</div><span className={`hidden rounded-full px-2.5 py-1 text-[10px] font-semibold sm:block ${value.trim() ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>{value.trim() ? 'Entered' : 'Missing'}</span></div></div>; })}</div>}
              {message && loadState !== 'error' && <p role="status" className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{message}</p>}
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              {loadState === 'ready' && !submitted ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={saving} onClick={() => save('submitted')} className="rounded-lg bg-[#1968c3] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Submit report'}</button>
                  <button type="button" disabled={saving} onClick={() => save('draft')} className={buttonStyle}>Save draft</button>
                </div>
              ) : (
                <p className="flex items-center gap-2 text-xs text-slate-500"><LockKeyhole size={14}/> Submitted reports are read-only.</p>
              )}
              <button type="button" onClick={() => setShowForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700">Close</button>
            </div>
          </div>
        </div>
      )}
      </>)}</section>
      <div className="lg:col-span-4 space-y-4"><section className="ops-panel flex items-center gap-4"><div className="grid h-20 w-20 shrink-0 place-items-center rounded-full" style={{background:`conic-gradient(#2da263 ${percentage}%, #e2e8f0 0)`}}><span className="grid h-16 w-16 place-items-center rounded-full bg-white text-lg font-bold">{percentage}%</span></div><div><strong className="text-sm">{filled} of {definition.fields.length} items filled</strong><p className="mt-1 text-xs text-slate-500">{frequency === 'daily' ? date : reportKey}</p></div></section><section className="ops-panel"><h3 className="ops-title flex items-center gap-2"><CalendarDays size={16}/> Reporting details</h3><div className="mt-3 space-y-3 text-xs"><div className="flex justify-between gap-3"><span className="text-slate-500">Your role</span><strong className="text-right">{definition.role}</strong></div><div className="flex justify-between gap-3"><span className="text-slate-500">Reporting role</span><strong className="text-right">{definition.reportsTo || 'Not specified'}</strong></div><div className="flex justify-between gap-3"><span className="text-slate-500">Period</span><strong className="text-right capitalize">{frequency}</strong></div></div><p className="mt-3 text-[11px] leading-5 text-slate-500">Access follows the reporting manager configured on employee accounts. A role label alone does not deliver or approve a report.</p></section><section className="ops-panel"><h3 className="ops-title flex items-center gap-2"><ClipboardList size={16}/> Recorded work</h3><p className="mt-1 text-[11px] text-slate-500">Tasks assigned to you; current status</p><div className="mt-2 space-y-2 text-xs"><div className="flex justify-between"><span>Due on selected date</span><strong>{signals.due}</strong></div><div className="flex justify-between"><span>Completed among those due</span><strong>{signals.done}</strong></div><div className="flex justify-between"><span>Open tasks</span><strong>{signals.open}</strong></div><div className="flex justify-between"><span>Blocked tasks</span><strong>{signals.blocked}</strong></div></div>{bookings.status === 'ready' && frequency === 'daily' && <p className="mt-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">{bookings.companySales ? 'Company' : 'Your'} bookings on selected date: {signals.bookingCount} · {signals.bookedDoors} doors.</p>}{bookings.status === 'error' && <p className="mt-3 text-[11px] text-red-700">Booking records could not be loaded.</p>}<p className="mt-3 text-[11px] leading-5 text-slate-500">Amounts, stock, complaints and other fields require their own recorded data or your input.</p></section></div></div>
    </div>
  </div>;
}
