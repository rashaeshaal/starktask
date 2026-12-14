import React, { useState, useMemo } from 'react';
import {
  FileCheck2, AlertTriangle, CheckCircle2, Clock, Send, Save,
  RotateCcw, Network, BarChart3, Scale, DoorOpen, Truck, BadgeCheck, Users, Store, Package, Headphones, Coins, ArrowRight, TrendingUp, Check, Layers, Download, Printer
} from 'lucide-react';
import { StatusBadge } from '../components/ui/EnterpriseUI';
import { exportReportToExcel, exportReportToPDF } from '../utils/reportExport';

function findLeaderReport(reports, leaderKey, dateStr) {
  return reports.find(
    (r) =>
      String(r.leaderRole || r.departmentId || '').toLowerCase().includes(leaderKey) &&
      (!dateStr || (r.reportDate || r.date || '').slice(0, 10) === dateStr)
  );
}

export function DOODashboardView({ selectedDate, departmentReports = [], tasks = [], onNavigate }) {
  const [taskTab, setTaskTab] = useState('Today');
  const cards = [
    { label: 'Sales (Today)', value: '160', unit: 'Doors', note: '? +12% vs Yesterday', icon: DoorOpen, color: 'blue' },
    { label: 'Dispatch', value: '145', unit: 'Doors', note: '? +8% vs Yesterday', icon: Truck, color: 'green' },
    { label: 'QC Passed', value: '98%', note: 'Target ? 95%', icon: BadgeCheck, color: 'purple' },
    { label: 'Active Dealers', value: '75', note: '? +20% vs Last Month', icon: Users, color: 'amber' },
    { label: 'Showrooms', value: '38', note: '? +3 New', icon: Store, color: 'blue' },
    { label: 'Pending / Attention', value: '12', note: 'View Details ?', icon: AlertTriangle, color: 'red', page: 'doo_followups' }
  ];
  const departments = [
    { label: 'Sales & Dealers', value: '160 Doors', sub: 'Target: 800', icon: Users, color: 'blue', badge: '20%', page: 'doo_sales_overview' },
    { label: 'Inventory', value: '3,820 Doors', sub: 'Healthy', icon: Package, color: 'green', page: 'doo_ops_overview' },
    { label: 'Dispatch', value: '145 Doors', sub: 'Target: 150', icon: Truck, color: 'green', badge: '97%', page: 'doo_ops_overview' },
    { label: 'QC & Quality', value: '98% Pass', sub: 'Target: ? 95%', icon: BadgeCheck, color: 'purple', page: 'doo_ops_overview' },
    { label: 'Customer Service', value: '18 Tickets', sub: 'Open: 4', icon: Headphones, color: 'blue', page: 'doo_ops_overview' },
    { label: 'Accounts', value: '?1.22 Cr', sub: 'Collection Today', icon: Coins, color: 'amber', page: 'doo_finance_overview' }
  ];
  const activities = [
    { title: 'New Dealer Order ? 20 Doors', detail: 'Kozhikode Dealer ? 10:24 AM', icon: Package, color: 'amber' },
    { title: 'QC Completed ? 48 Doors', detail: 'QC Team ? 02:15 PM', icon: Check, color: 'green' },
    { title: 'Dispatch ? 40 Doors', detail: 'To Thrissur ? 03:05 PM', icon: Truck, color: 'blue' },
    { title: 'Stock Updated', detail: 'Available: 3,820 Doors ? 03:20 PM', icon: Layers, color: 'green' }
  ];
  const kpis = [['Sales (Doors)', '1,600 / 5,000', 32], ['Revenue (? Cr)', '4.00 / 12.50', 32], ['Dispatch', '1,450 / 5,000', 29], ['QC Pass Rate', '98% / 95%', 103], ['Collections (? Cr)', '4.20 / 10.00', 42]];
  const visibleTasks = tasks.filter(t => {
    const status = String(t.status || '').toLowerCase();
    if (status === 'completed' || status === 'done') return false;
    const due = String(t.dueDate || t.deadline || '').slice(0, 10);
    if (taskTab === 'Overdue') return due && due < selectedDate;
    if (taskTab === 'Today') return due === selectedDate;
    if (taskTab === 'This Week') { const end = new Date(`${selectedDate}T12:00:00`); end.setDate(end.getDate() + 6); return due >= selectedDate && due <= end.toLocaleDateString('en-CA'); }
    return true;
  }).slice(0, 5);
  return (
    <div className="ops-dashboard space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#718096]">Your operations at a glance</p><h2 className="mt-1 text-2xl font-bold text-[#101828]">Director of Operations Overview <span className="text-[#667085] font-normal">? Today</span></h2></div><span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">Illustrative metrics ? sample data</span></div>
      <section className="grid grid-cols-2 xl:grid-cols-6 gap-3">{cards.map(({icon: Icon, ...card}) => <button key={card.label} onClick={() => card.page && onNavigate(card.page)} className={`ops-metric ops-${card.color} text-left ${card.page ? 'cursor-pointer' : 'cursor-default'}`}><Icon className="h-8 w-8 shrink-0" strokeWidth={1.7}/><div><div className="text-xs font-semibold text-[#344054]">{card.label}</div><div className="mt-1 text-2xl font-bold text-[#101828] leading-none">{card.value} <span className="text-sm">{card.unit}</span></div><div className={`mt-2 text-[11px] font-semibold ${card.color === 'red' ? 'text-blue-700' : card.color === 'purple' ? 'text-slate-600' : 'text-green-700'}`}>{card.note}</div></div></button>)}</section>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2.2fr)_minmax(300px,.95fr)] gap-4">
        <div className="space-y-4">
          <section className="ops-panel"><div className="grid md:grid-cols-2 gap-5"><div><h3 className="ops-title">Monthly Progress</h3><div className="flex items-center gap-6 mt-4"><div className="ops-ring"><div><strong>32%</strong><span>of target</span></div></div><div className="text-xs leading-6 text-[#667085]"><div className="text-lg font-bold text-[#101828]">1,600 / 5,000 <span className="text-sm">Doors</span></div><div>Target: 5,000 Doors</div><div>Balance: 3,400 Doors</div><div>Daily Run Rate: 192 Doors</div></div></div></div><div className="md:border-l md:pl-5 border-slate-200"><h3 className="ops-title">Trend <span className="text-xs font-normal text-slate-500">(Last 7 Days)</span></h3><div className="mt-4"><svg viewBox="0 0 400 115" className="w-full h-[110px]" role="img" aria-label="Sample sales trend rising over seven days"><defs><linearGradient id="opsChartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#70b7ed" stopOpacity=".65"/><stop offset="100%" stopColor="#70b7ed" stopOpacity=".06"/></linearGradient></defs>{[15,40,65,90].map(y => <line key={y} x1="0" y1={y} x2="400" y2={y} stroke="#e6edf2"/>)}<path d="M0 90 L66 76 L133 63 L200 65 L266 47 L333 42 L400 20 L400 105 L0 105 Z" fill="url(#opsChartFill)"/><path d="M0 90 L66 76 L133 63 L200 65 L266 47 L333 42 L400 20" fill="none" stroke="#1880ca" strokeWidth="2.5"/>{[[0,90],[66,76],[133,63],[200,65],[266,47],[333,42],[400,20]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="4" fill="#1880ca" stroke="white" strokeWidth="2"/>)}</svg><div className="flex justify-between text-[10px] text-slate-500">{['6 Dec','7 Dec','8 Dec','9 Dec','10 Dec','11 Dec','12 Dec'].map(d => <span key={d}>{d}</span>)}</div></div></div></div></section>
          <section className="ops-panel"><div className="flex justify-between items-center mb-3"><h3 className="ops-title">Department Performance <span className="text-slate-400 font-normal">? Today</span></h3><button onClick={() => onNavigate('doo_dept_oversight')} className="ops-link">View Details <ArrowRight size={15}/></button></div><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">{departments.map(({icon: Icon, ...d}) => <button onClick={() => onNavigate(d.page)} key={d.label} className="ops-department"><span className={`ops-icon ops-${d.color}`}><Icon size={25}/></span><span className="min-w-0 text-left flex-1"><span className="block text-xs font-semibold">{d.label}</span><strong className="block text-base leading-5">{d.value}</strong><span className="block text-[11px] text-slate-500">{d.sub}</span></span><span className="ops-status">{d.badge || <Check size={16}/>}</span></button>)}</div></section>
        </div>
        <section className="ops-panel"><div className="flex items-center justify-between"><h3 className="ops-title">Today?s Key Activities</h3><span className="rounded-full bg-green-50 px-2 py-1 text-[10px] font-bold text-green-700">? Sample</span></div><div className="mt-3">{activities.map(({icon: Icon, ...a}) => <div key={a.title} className="flex items-center gap-3 py-3 border-b border-slate-100"><span className={`ops-icon ops-${a.color}`}><Icon size={22}/></span><div className="min-w-0 flex-1"><div className="text-xs font-bold">{a.title}</div><div className="mt-1 text-[11px] text-slate-500">{a.detail}</div></div><span className="text-slate-400">?</span></div>)}</div><button onClick={() => onNavigate('doo_ops_overview')} className="ops-link mx-auto mt-5">View Operations <ArrowRight size={15}/></button></section>
      </div>
      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4"><section className="ops-panel"><div className="flex items-center justify-between"><h3 className="ops-title">My Schedule <span className="text-slate-400 font-normal">? Director Operations</span></h3><button onClick={() => onNavigate('doo_tasks')} className="ops-link">View Tasks <ArrowRight size={15}/></button></div><div className="flex gap-5 border-b border-slate-200 mt-3">{['Today','This Week','Overdue'].map(tab => <button key={tab} onClick={() => setTaskTab(tab)} className={`pb-2 text-xs font-semibold ${taskTab === tab ? 'text-blue-700 border-b-2 border-blue-600' : 'text-slate-500'}`}>{tab}</button>)}</div>{visibleTasks.length ? visibleTasks.map((task, i) => <div key={task.id || i} className="flex items-center gap-3 py-2.5 border-b border-slate-100 text-xs"><span className="h-4 w-4 rounded border border-slate-300"/><span className="flex-1 font-medium">{task.title || task.taskName || task.name || 'Untitled task'}</span><span className="text-slate-500">{String(task.dueDate || task.deadline || '').slice(0,10)}</span></div>) : <div className="py-8 text-center text-xs text-slate-500">No {taskTab.toLowerCase()} tasks to show.</div>}</section><section className="ops-panel"><div className="flex items-center justify-between"><h3 className="ops-title">Monthly KPI Summary</h3><span className="text-xs text-slate-500">Dec 2026 ? Sample</span></div><div className="mt-3">{kpis.map(([label,value,percent]) => <div key={label} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_105px_1fr_36px] items-center gap-2 py-2 border-b border-slate-100 text-xs"><span className="font-semibold">{label}</span><span className="text-slate-600 text-right">{value}</span><span className="hidden sm:block h-2 rounded-full bg-slate-200 overflow-hidden"><span className={`block h-full rounded-full ${percent > 100 ? 'bg-green-500' : 'bg-blue-500'}`} style={{width: `${Math.min(percent,100)}%`}}/></span><strong className="hidden sm:block text-right">{percent}%</strong></div>)}</div></section></div>
    </div>
  );
}

export function DOODailyOperationsReportView({
  selectedDate,
  departmentReports = [],
  onSaveOverallReport
}) {
  const cso = findLeaderReport(departmentReports, 'cso', selectedDate) ||
    findLeaderReport(departmentReports, 'sales', selectedDate);
  const ops = findLeaderReport(departmentReports, 'operations', selectedDate);
  const cfo = findLeaderReport(departmentReports, 'cfo', selectedDate) ||
    findLeaderReport(departmentReports, 'finance', selectedDate);

  const [form, setForm] = useState({
    overallSummary: '',
    majorAchievements: '',
    majorIssues: '',
    pendingActivities: '',
    decisionsRequired: '',
    correctiveActions: '',
    tomorrowPlan: '',
    missingExplanation: ''
  });
  const [statusMsg, setStatusMsg] = useState('');
  const reportFields = [
    { key: 'overallSummary', label: 'Overall Operations Summary' },
    { key: 'majorAchievements', label: 'Major Achievements' },
    { key: 'majorIssues', label: 'Major Issues & Cross-Department Problems' },
    { key: 'pendingActivities', label: 'Pending Activities' },
    { key: 'decisionsRequired', label: 'Decisions Required from MD' },
    { key: 'correctiveActions', label: 'Corrective Actions' },
    { key: 'tomorrowPlan', label: "Tomorrow's Priority Plan" }
  ];
  const filledCount = reportFields.filter(field => form[field.key].trim()).length;

  const missing = [
    !cso && 'CSO (Sales Performance)',
    !ops && 'Operations Head (Operations Performance)',
    !cfo && 'CFO (Financial Performance)'
  ].filter(Boolean);

  const handleAction = async (status) => {
    setStatusMsg('');
    try {
      await onSaveOverallReport?.({
      ...form,
      reportDate: selectedDate,
      status,
      csoReportId: cso?.id || null,
      opsReportId: ops?.id || null,
      cfoReportId: cfo?.id || null,
      missingDepartments: missing
      });
      setStatusMsg(status === 'submitted' ? 'Overall Operations Report saved as submitted.' : 'Draft saved.');
    } catch {
      setStatusMsg('Could not save the report. Check your access and try again.');
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      <h2 className="text-xl font-bold text-[#142444]">Today's report checklist</h2>
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><section className="ops-panel"><h3 className="ops-title">Report items to fill</h3><div className="mt-3">{reportFields.map(field => <div key={field.key} className="flex items-center gap-3 border-t border-slate-100 py-3 text-xs"><span className={`h-4 w-4 rounded border ${form[field.key].trim() ? 'border-green-600 bg-green-600' : 'border-slate-400'}`}/><span className="flex-1 font-semibold">{field.label}</span><span className={`rounded-full px-3 py-1 font-semibold ${form[field.key].trim() ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'}`}>{form[field.key].trim() ? 'Entered' : 'Missing'}</span><a href={`#report-${field.key}`} className="rounded-lg border border-blue-400 px-3 py-1 text-blue-700">{form[field.key].trim() ? 'Edit' : 'Add'}</a></div>)}</div></section><section className="ops-panel h-fit"><h3 className="ops-title">Report progress</h3><div className="mt-4 flex items-center gap-4"><div className="ops-ring" style={{background:`conic-gradient(#30ad70 0 ${Math.round(filledCount / reportFields.length * 100)}%, #e4e9f1 0)`}}><div><strong>{Math.round(filledCount / reportFields.length * 100)}%</strong></div></div><div><strong className="text-sm">{filledCount} of {reportFields.length} items filled</strong><p className="text-xs text-slate-500">Report date: {selectedDate}</p></div></div></section></div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          { label: 'SECTION A — SALES STATUS (CSO)', rep: cso },
          { label: 'SECTION B — OPERATIONS STATUS (OPS HEAD)', rep: ops },
          { label: 'SECTION C — FINANCIAL STATUS (CFO)', rep: cfo }
        ].map((s) => (
          <div key={s.label} className="bg-white border border-[#E4E7EC] rounded-xl p-4 text-xs">
            <div className="font-bold text-[#0868AE] mb-1">{s.label}</div>
            <div className="text-[#667085] mb-2">Status: {s.rep?.status || 'Not Submitted'}</div>
            <div className="p-2.5 rounded-lg bg-[#F4F6F9] text-[#101828]">
              {s.rep?.summary || 'Pending submission from department leader.'}
            </div>
          </div>
        ))}
      </div>

      {missing.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Missing submissions for {selectedDate}: <strong>{missing.join(', ')}</strong>.
        </div>
      )}

      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#101828]">SECTION D — OVERALL OPERATIONS REVIEW</h3>
        {reportFields.map((f) => (
          <div key={f.key} id={`report-${f.key}`}>
            <label className="block text-xs font-semibold text-[#101828] mb-1">{f.label}</label>
            <textarea
              rows={2}
              value={form[f.key]}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded-lg bg-[#F4F6F9]"
            />
          </div>
        ))}

        {statusMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold">{statusMsg}</div>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            onClick={() => handleAction('draft')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E4E7EC] text-xs font-semibold"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            onClick={() => handleAction('submitted')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1769AA] text-white text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" /> Submit to Managing Director
          </button>
        </div>
      </div>
    </div>
  );
}

export function DOODepartmentReportsView({
  selectedDate,
  departmentReports = [],
  initialTab = 'cso',
  onReviewReport
}) {
  const [tab, setTab] = useState(initialTab);
  const [comment, setComment] = useState('');

  const report =
    tab === 'cso'
      ? findLeaderReport(departmentReports, 'cso', selectedDate) || findLeaderReport(departmentReports, 'sales', selectedDate)
      : tab === 'operations'
        ? findLeaderReport(departmentReports, 'operations', selectedDate)
        : findLeaderReport(departmentReports, 'cfo', selectedDate) || findLeaderReport(departmentReports, 'finance', selectedDate);

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-xl border border-[#E4E7EC] bg-white p-1">
        {[
          { id: 'cso', label: 'CSO — Sales Performance' },
          { id: 'operations', label: 'Operations Head — Operations Performance' },
          { id: 'cfo', label: 'CFO — Financial Performance' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              tab === t.id ? 'bg-[#0868AE] text-white' : 'text-[#667085]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 space-y-4">
        {!report ? (
          <p className="text-xs text-[#667085]">No report submitted for {selectedDate} in this tab.</p>
        ) : (
          <>
            <div className="flex justify-between items-center">
              <div>
                <div className="text-sm font-bold text-[#101828]">{report.submittedByName || tab.toUpperCase()}</div>
                <div className="text-xs text-[#667085]">Date: {report.reportDate || selectedDate}</div>
              </div>
              <StatusBadge status={report.status} />
            </div>
            <div className="p-3 rounded-lg bg-[#F4F6F9] text-xs text-[#101828]">
              {report.summary || report.notes || 'Report details recorded.'}
            </div>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add DOO review comments..."
              className="w-full p-2.5 text-xs border border-[#E4E7EC] rounded-lg"
            />
            <div className="flex gap-2">
              <button
                onClick={() => onReviewReport?.(report.id, 'accepted', comment)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Accept Report
              </button>
              <button
                onClick={() => onReviewReport?.(report.id, 'returned', comment)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Request Correction
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function DOOSubmissionStatusView({ selectedDate, departmentReports = [] }) {
  const leaders = [
    { key: 'cso', name: 'CSO', dept: 'Sales' },
    { key: 'operations', name: 'Operations Head', dept: 'Operations' },
    { key: 'cfo', name: 'CFO', dept: 'Finance' }
  ];
  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      <table className="w-full text-left text-xs">
        <thead className="bg-[#F4F6F9] text-[#667085] border-b border-[#E4E7EC]">
          <tr>
            <th className="px-4 py-3 font-semibold">Reporting Leader</th>
            <th className="px-4 py-3 font-semibold">Department</th>
            <th className="px-4 py-3 font-semibold">Report Date</th>
            <th className="px-4 py-3 font-semibold">Submission Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E4E7EC]">
          {leaders.map((l) => {
            const rep = findLeaderReport(departmentReports, l.key, selectedDate);
            return (
              <tr key={l.key}>
                <td className="px-4 py-3 font-semibold text-[#101828]">{l.name}</td>
                <td className="px-4 py-3 text-[#667085]">{l.dept}</td>
                <td className="px-4 py-3 text-[#667085]">{selectedDate}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={rep?.status || 'Not Started'} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function DOOSalesDealersView({ bookings = [], dealers = [], selectedDate }) {
  const todayBookings = useMemo(
    () => bookings.filter((b) => String(b.bookingDate || b.createdAt || '').slice(0, 10) === selectedDate),
    [bookings, selectedDate]
  );
  const monthPrefix = String(selectedDate || '').slice(0, 7);
  const monthBookings = useMemo(
    () => bookings.filter((b) => String(b.bookingDate || b.createdAt || '').slice(0, 7) === monthPrefix),
    [bookings, monthPrefix]
  );
  const todayTurnover = todayBookings.reduce(
    (sum, b) => sum + (Number(b.totalAmount || b.amount || b.orderValue || 0) || 0),
    0
  );
  const monthTurnover = monthBookings.reduce(
    (sum, b) => sum + (Number(b.totalAmount || b.amount || b.orderValue || 0) || 0),
    0
  );
  const activeDealers = dealers.filter((d) => String(d.status || 'active').toLowerCase() !== 'inactive');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Today's Sales</div>
          <div className="text-xl font-bold text-[#2878E5] mt-1">{todayBookings.length} orders</div>
          <div className="text-[11px] text-[#64748B] mt-0.5">Turnover: ₹{todayTurnover.toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Monthly Sales ({monthPrefix})</div>
          <div className="text-xl font-bold text-[#0D9488] mt-1">{monthBookings.length} orders</div>
          <div className="text-[11px] text-[#64748B] mt-0.5">Turnover: ₹{monthTurnover.toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Active Dealers</div>
          <div className="text-xl font-bold text-[#805AD5] mt-1">{activeDealers.length}</div>
          <div className="text-[11px] text-[#64748B] mt-0.5">Total registered: {dealers.length}</div>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Pending / Hold Orders</div>
          <div className="text-xl font-bold text-[#EA8A27] mt-1">
            {bookings.filter((b) => /pending|hold/i.test(String(b.paymentStatus || b.status || ''))).length}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">Awaiting accounts/dispatch</div>
        </div>
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E4E7EC] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#172B4D]">Dealer Status & Recent Bookings</h3>
          <span className="text-xs text-[#64748B]">{dealers.length} dealers</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3F6FC] text-[#64748B] border-b border-[#E4E7EC]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Dealer</th>
                <th className="px-4 py-2.5 font-semibold">Zone / Region</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Orders</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {dealers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[#64748B]">
                    No dealers recorded yet.
                  </td>
                </tr>
              ) : (
                dealers.slice(0, 25).map((d) => {
                  const dealerOrders = bookings.filter((b) => b.dealerId === d.id || b.dealerName === d.name).length;
                  return (
                    <tr key={d.id} className="hover:bg-[#F3F6FC]/60">
                      <td className="px-4 py-2.5 font-semibold text-[#172B4D]">{d.name || d.dealerName || 'Dealer'}</td>
                      <td className="px-4 py-2.5 text-[#64748B]">{d.zone || d.region || d.district || '—'}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={d.status || 'active'} /></td>
                      <td className="px-4 py-2.5 font-semibold">{dealerOrders}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function DOODepartmentOversightView({ employees = [], departments = [], departmentReports = [] }) {
  const leaders = ['CSO', 'Operations Head', 'CFO'];
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {leaders.map((roleLabel) => {
        const head = employees.find((e) =>
          String(e.role || e.designation || '').toLowerCase().includes(roleLabel.toLowerCase())
        );
        const deptList = departments.filter((d) => {
          const id = String(d.id || '').toLowerCase();
          if (roleLabel === 'CSO') return ['sales', 'marketing'].includes(id);
          if (roleLabel === 'CFO') return id === 'finance';
          return !['sales', 'marketing', 'finance', 'management'].includes(id);
        });
        const rep = departmentReports.find((r) =>
          String(r.leaderRole || r.departmentId || '').toLowerCase().includes(roleLabel.toLowerCase().split(' ')[0])
        );
        return (
          <div key={roleLabel} className="bg-white border border-[#E4E7EC] rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-bold text-[#0868AE] flex items-center gap-1.5">
                <Network className="w-4 h-4" /> {roleLabel}
              </div>
              <StatusBadge status={rep?.status || 'Not Started'} />
            </div>
            <div className="text-[11px] text-[#667085] mb-2">
              Head: {head?.name || head?.employeeName || 'Unassigned'}
            </div>
            <ul className="space-y-1.5 text-xs text-[#101828]">
              {deptList.length === 0 ? (
                <li className="p-2 rounded-lg bg-[#F4F6F9] text-[#667085]">No departments loaded</li>
              ) : (
                deptList.map((d) => {
                  const count = employees.filter(
                    (e) => String(e.departmentId || e.department || '').toLowerCase() === String(d.id || '').toLowerCase()
                  ).length;
                  return (
                    <li key={d.id} className="p-2 rounded-lg bg-[#F4F6F9] flex justify-between">
                      <span>{d.name}</span>
                      <span className="text-[#667085]">{count} staff</span>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export function DOOAnalyticsView({ departmentReports = [], overallReports = [] }) {
  const approvedCount = overallReports.filter((r) => r.status === 'approved').length;
  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-[#101828]">Performance & Analytics</h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              exportReportToExcel(
                'doo-performance-analytics',
                [
                  { Metric: 'Department Reports Logged', Count: departmentReports.length },
                  { Metric: 'Overall Operations Reports', Count: overallReports.length },
                  { Metric: 'Approved by MD', Count: approvedCount }
                ],
                'Analytics'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold hover:bg-[#F4F6F9]"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportReportToPDF('Performance & Analytics', [
                { heading: 'Department Reports Logged', content: String(departmentReports.length) },
                { heading: 'Overall Operations Reports', content: String(overallReports.length) },
                { heading: 'Approved by MD', content: String(approvedCount) }
              ])
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold hover:bg-[#F4F6F9]"
          >
            <Printer className="w-3.5 h-3.5" /> Export PDF
          </button>
        </div>
      </div>
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-lg bg-[#F4F6F9]">
          <div className="text-[#667085]">Department Reports Logged</div>
          <div className="text-2xl font-bold text-[#101828] mt-1">{departmentReports.length}</div>
        </div>
        <div className="p-4 rounded-lg bg-[#F4F6F9]">
          <div className="text-[#667085]">Overall Operations Reports</div>
          <div className="text-2xl font-bold text-[#0868AE] mt-1">{overallReports.length}</div>
        </div>
        <div className="p-4 rounded-lg bg-[#F4F6F9]">
          <div className="text-[#667085]">Approved by MD</div>
          <div className="text-2xl font-bold text-[#16A34A] mt-1">{approvedCount}</div>
        </div>
      </div>
    </div>
  );
}

