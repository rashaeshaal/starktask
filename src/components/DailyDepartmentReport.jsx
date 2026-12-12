import React, { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { getDailyReportingDefinition } from '../config/dailyReportingStructure';

export default function DailyDepartmentReport({ currentUser, employees = [] }) {
  const [date, setDate] = useState(getTodayDateString());
  const [record, setRecord] = useState(null);
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [view, setView] = useState('mine');
  const [reporteeId, setReporteeId] = useState('');
  const [reporteeReport, setReporteeReport] = useState(null);
  const [reporteeState, setReporteeState] = useState('idle');
  const uid = auth.currentUser?.uid;
  const definition = getDailyReportingDefinition(currentUser?.role || currentUser?.designation);
  const companyHead = ['managing director', 'director operations', 'executive director', 'general manager'].includes(String(currentUser?.role || '').toLowerCase());
  const managerIds = [uid, currentUser?.id, currentUser?.employeeId].filter(Boolean).map(String);
  const reportees = employees.filter(e => (e.uid || e.authUid || e.id) && (companyHead || managerIds.includes(String(e.reportingManagerId || ''))));
  useEffect(() => {
    if (view !== 'team' || !reporteeId || !date) { setReporteeReport(null); setReporteeState('idle'); return undefined; }
    setReporteeState('loading');
    return onSnapshot(doc(db, 'users', reporteeId, 'dailyReports', date), snapshot => {
      const report = snapshot.exists() ? snapshot.data() : null;
      setReporteeReport(report?.status === 'submitted' ? report : null); setReporteeState('ready');
    }, () => { setReporteeReport(null); setReporteeState('error'); });
  }, [view, reporteeId, date]);
  useEffect(() => {
    if (!uid || !date) { setLoading(false); setMessage(!uid ? 'Sign in to access your daily report.' : 'Select a report date.'); return undefined; }
    setLoading(true); setMessage(''); setRecord(null); setValues({});
    return onSnapshot(doc(db, 'users', uid, 'dailyReports', date), snapshot => {
      const report = snapshot.exists() ? snapshot.data() : null;
      setRecord(report); setValues(report?.values || {}); setLoading(false);
    }, () => { setMessage('Could not load your report. Check your connection or report access.'); setLoading(false); });
  }, [uid, date]);
  const save = async status => {
    if (!uid || !definition || saving || record?.status === 'submitted') return;
    if (status === 'submitted' && definition.fields.some(field => !String(values[field] || '').trim())) { setMessage('Complete every report item before submitting.'); return; }
    setSaving(true); setMessage('');
    try {
      await setDoc(doc(db, 'users', uid, 'dailyReports', date), {
        reportDate: date, reporterId: uid, reporterName: currentUser?.fullName || currentUser?.name || '',
        role: currentUser?.role || currentUser?.designation || '', reportsToRole: definition.reportsTo,
        department: currentUser?.department || currentUser?.departmentId || '', values, status,
        updatedAt: serverTimestamp(), ...(status === 'submitted' ? { submittedAt: serverTimestamp() } : {})
      });
      setMessage(status === 'submitted' ? 'Report submitted.' : 'Draft saved.');
    } catch { setMessage('Could not save the report. Check your connection or report access.'); }
    finally { setSaving(false); }
  };
  if (view === 'team') return <div className="space-y-4"><button onClick={() => setView('mine')} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">My daily report</button><section className="ops-panel"><h2 className="ops-title">Submitted team reports</h2><div className="mt-3 flex flex-wrap gap-3"><select value={reporteeId} onChange={e => setReporteeId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"><option value="">Select a team member</option>{reportees.map(e => <option key={e.uid || e.authUid || e.id} value={e.uid || e.authUid || e.id}>{e.fullName || e.name || e.role || 'Team member'}</option>)}</select><input aria-label="Report date" type="date" value={date} onChange={e => setDate(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"/></div>{reporteeState === 'loading' && <p className="mt-4 text-xs text-slate-500">Loading report…</p>}{reporteeState === 'error' && <p role="alert" className="mt-4 text-xs text-red-700">Unable to load this report. The reporting manager must be configured with a matching account ID and have access.</p>}{reporteeState === 'ready' && !reporteeReport && <p className="mt-4 text-xs text-slate-500">No submitted report for this date.</p>}{reporteeReport && <div className="mt-4"><h3 className="text-sm font-bold">{reporteeReport.reporterName} · {reporteeReport.role}</h3>{Object.entries(reporteeReport.values || {}).map(([field,value]) => <div key={field} className="border-t border-slate-100 py-3 text-xs"><strong>{field}</strong><p className="mt-1 whitespace-pre-wrap text-slate-600">{value}</p></div>)}</div>}</section></div>;
  if (!definition) return <section className="ops-panel"><h2 className="ops-title">Daily report</h2><p className="mt-3 text-xs text-slate-500">No reporting form is configured for {currentUser?.role || currentUser?.designation || 'your role'}. Ask an administrator to check your designation.</p>{reportees.length > 0 && <button onClick={() => setView('team')} className="mt-4 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">View team reports</button>}</section>;
  const filled = definition.fields.filter(field => String(values[field] || '').trim()).length;
  return <div className="space-y-4 text-[#142444]"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Daily Report To-Do</h2><p className="mt-1 text-xs text-slate-500">{definition.role}{definition.reportsTo ? ` · Reports to ${definition.reportsTo}` : ''}</p></div><div className="flex gap-2">{reportees.length > 0 && <button onClick={() => setView('team')} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold">View team reports</button>}<label className="text-xs text-slate-500">Report date <input aria-label="Report date" type="date" value={date} onChange={e => setDate(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"/></label></div></div><div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]"><section className="ops-panel"><h3 className="ops-title">Report items to fill</h3>{loading ? <p className="py-5 text-xs text-slate-500">Loading report…</p> : <div className="mt-3 space-y-3">{definition.fields.map(field => <label key={field} className="block border-t border-slate-100 pt-3 text-xs font-semibold">{field}<textarea rows={2} disabled={record?.status === 'submitted'} value={values[field] || ''} onChange={e => setValues({...values,[field]:e.target.value})} className="task-form-input disabled:bg-slate-50" placeholder={`Enter ${field.toLowerCase()}`} /></label>)}</div>}{message && <p role="status" className="mt-3 text-xs text-slate-600">{message}</p>}{!loading && record?.status !== 'submitted' && <div className="mt-4 flex gap-2"><button disabled={saving} onClick={() => save('draft')} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold disabled:opacity-50">Save draft</button><button disabled={saving} onClick={() => save('submitted')} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Submit report</button></div>}</section><section className="ops-panel"><h3 className="ops-title">Report progress</h3><p className="mt-4 text-xl font-bold">{filled} / {definition.fields.length}</p><p className="mt-1 text-xs text-slate-500">Items filled · {record?.status === 'submitted' ? 'Submitted' : 'Draft'}</p><p className="mt-4 text-xs leading-5 text-slate-500">{definition.reportsTo ? `Reporting role: ${definition.reportsTo}.` : 'Top of the reporting chain.'} Submitted reports cannot be edited.</p></section></div></div>;
}
