import React, { useMemo } from 'react';
import { ArrowLeft, ArrowRight, Users, TrendingUp, AlertTriangle, CheckCircle2, Store, Megaphone, Compass, Wallet, Settings, Warehouse, Boxes, Truck, ShoppingCart, Headphones, UserRound, Building2, Monitor, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { DIRECTOR_DEPARTMENTS, matchesDepartment, normalizeDepartment, taskSummary } from './departmentData';

const departmentIcons = { sales: Store, marketing: Megaphone, expansion: Compass, finance: Wallet, operations: Settings, warehouse: Warehouse, inventory: Boxes, transport: Truck, purchase: ShoppingCart, service: Headphones, hr: Users, admin: Building2, it: Monitor, sop: ClipboardCheck, quality: ShieldCheck };
const cardTones = [
  { background: '#E9E2FF', accent: '#5137AD' }, { background: '#FFE3D3', accent: '#9A3412' },
  { background: '#DBEAFE', accent: '#1D4ED8' }, { background: '#D8F1E6', accent: '#1D6B55' },
  { background: '#FDF0C8', accent: '#854D0E' }, { background: '#FBE0EA', accent: '#9D174D' }
];

const valueDate = (value) =>
  typeof value === 'string'
    ? value.slice(0, 10)
    : value?.toDate
      ? value.toDate().toISOString().slice(0, 10)
      : '';

const amount = (booking) =>
  Number(booking.totalQuantity) ||
  (booking.lines || []).reduce((n, item) => n + (Number(item.quantity) || 0), 0);

export default function DepartmentWorkspace({
  selectedDepartment,
  selectedDate,
  tasks = [],
  employees = [],
  bookings = [],
  departmentReports = [],
  departmentReportsStatus = 'loading',
  onSelect,
  onNavigate
}) {
  const department = DIRECTOR_DEPARTMENTS.find((item) => item.id === selectedDepartment);

  const data = useMemo(() => {
    if (!department) return null;
    const matches = (item) =>
      matchesDepartment(department, item.departmentId) ||
      matchesDepartment(department, item.department) ||
      matchesDepartment(department, item.departmentName);
    const departmentTasks = tasks.filter(matches);
    const departmentEmployees = employees.filter(matches);
    const reports = departmentReports.filter((report) => {
      const date = valueDate(report.reportDate || report.date);
      const identity = normalizeDepartment(report.departmentId || report.department || report.leaderRole);
      return date === selectedDate && (department.reportKeys.some((key) => identity === normalizeDepartment(key)) || matches(report));
    });
    const dailyBookings =
      department.id === 'sales'
        ? bookings.filter(
            (b) =>
              valueDate(b.bookingDate || b.bookedAt) === selectedDate &&
              !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase())
          )
        : [];
    const summary = taskSummary(departmentTasks, selectedDate);
    const completionPct = summary.total > 0 ? Math.round((summary.complete / summary.total) * 100) : 0;
    return {
      tasks: departmentTasks,
      employees: departmentEmployees,
      reports,
      summary,
      completionPct,
      doorsBooked: dailyBookings.reduce((sum, b) => sum + amount(b), 0),
      bookingCount: dailyBookings.length
    };
  }, [department, tasks, employees, bookings, departmentReports, selectedDate]);

  if (!department) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 px-1">
          <div><h2 className="text-xl font-bold text-[#1F2340]">All Departments</h2><p className="mt-1 text-sm text-[#475069]">Select a department to view its work and reports.</p></div>
          <span className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#475069] shadow-sm">{DIRECTOR_DEPARTMENTS.length} departments</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {DIRECTOR_DEPARTMENTS.map((item, index) => {
            const filtered = tasks.filter(task => matchesDepartment(item, task.departmentId) || matchesDepartment(item, task.department) || matchesDepartment(item, task.departmentName));
            const summary = taskSummary(filtered, selectedDate);
            const pct = summary.total > 0 ? Math.round((summary.complete / summary.total) * 100) : 0;
            const Icon = departmentIcons[item.id] || UserRound;
            const tone = cardTones[index % cardTones.length];
            return (
              <button key={item.id} type="button" onClick={() => onSelect(item.id)} style={{ backgroundColor: tone.background }} className="group flex min-h-48 flex-col rounded-[24px] p-5 text-left text-[#1F2340] shadow-[0_10px_28px_rgba(31,35,64,0.08)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(31,35,64,0.13)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <span className="flex w-full items-start justify-between gap-3"><span className="bento-icon" style={{ color: tone.accent }}><Icon size={21} strokeWidth={2} /></span><ArrowRight size={19} className="shrink-0 text-[#475069] transition-transform group-hover:translate-x-1 motion-reduce:transition-none" /></span>
                <strong className="mt-4 text-base font-bold">{item.name}</strong>
                <span className="mt-3 flex w-full items-center justify-between gap-2 text-xs font-semibold"><span>{summary.complete} / {summary.total} completed</span><span>{pct}%</span></span>
                <span className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/75"><span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: tone.accent }} /></span>
                <span className="mt-3 text-xs font-medium text-[#475069]">{summary.open} open <span aria-hidden="true">&middot;</span> {summary.overdue} overdue</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const kpis = [
    { label: 'Total Workload', value: data.summary.total, cls: 'bg-blue-50/80 border-blue-200 text-[#2878E5]' },
    { label: 'Completed', value: data.summary.complete, cls: 'bg-emerald-50/80 border-emerald-200 text-[#16A36A]' },
    { label: 'Open / In Progress', value: data.summary.open, cls: 'bg-purple-50/80 border-purple-200 text-[#805AD5]' },
    { label: 'Overdue', value: data.summary.overdue, cls: 'bg-orange-50/80 border-orange-200 text-[#EA8A27]' },
    { label: 'Blocked', value: data.summary.blocked, cls: 'bg-rose-50/80 border-rose-200 text-[#DC2626]' },
    { label: 'Completion Rate', value: `${data.completionPct}%`, cls: 'bg-teal-50/80 border-teal-200 text-[#0D9488]' }
  ];

  const dist = [
    { label: 'Completed', count: data.summary.complete, color: 'bg-[#16A36A]' },
    { label: 'Open / In Progress', count: data.summary.open, color: 'bg-[#805AD5]' },
    { label: 'Overdue', count: data.summary.overdue, color: 'bg-[#EA8A27]' },
    { label: 'Blocked', count: data.summary.blocked, color: 'bg-[#DC2626]' }
  ];

  return (
    <div className="space-y-4 text-[#172B4D]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => onSelect(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2878E5] hover:underline"
        >
          <ArrowLeft size={14} /> All departments
        </button>
        <span className="text-xs text-slate-500">
          {department.name} Â· {selectedDate}
        </span>
      </div>

      {/* 6 Colorful KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className={`rounded-[24px] p-4 shadow-[0_10px_28px_rgba(31,35,64,0.08)] ${k.cls}`}>
            <span className="block text-[11px] font-medium text-slate-600">{k.label}</span>
            <strong className="mt-1 block text-xl font-bold">{k.value}</strong>
          </div>
        ))}
      </div>

      {department.id === 'sales' && (
        <section className="ops-panel">
          <h3 className="ops-title">Sales Bookings on {selectedDate}</h3>
          <p className="mt-2 text-sm font-bold text-[#2878E5]">
            {data.bookingCount} bookings Â· {data.doorsBooked.toLocaleString('en-IN')} doors
          </p>
        </section>
      )}

      {/* Analytics + Reporting + Capacity (NO individual employee task table) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="ops-panel space-y-4">
          <h3 className="ops-title flex items-center gap-2">
            <TrendingUp size={16} className="text-[#2878E5]" /> Overall Progress & Workload Distribution
          </h3>
          <div className="flex items-center gap-4">
            <svg className="w-20 h-20 -rotate-90 shrink-0" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15" fill="none" stroke="#E4E7EC" strokeWidth="3.5" />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke="#16A36A"
                strokeWidth="3.5"
                strokeDasharray={`${data.completionPct}, 100`}
                strokeLinecap="round"
              />
            </svg>
            <div className="text-xs space-y-1">
              <div className="text-lg font-bold text-[#172B4D]">{data.completionPct}% Complete</div>
              <div className="text-slate-500">
                {data.summary.complete} of {data.summary.total} activities completed
              </div>
            </div>
          </div>
          <div className="space-y-2.5 pt-2">
            {dist.map((row) => {
              const pct = data.summary.total > 0 ? Math.round((row.count / data.summary.total) * 100) : 0;
              return (
                <div key={row.label} className="text-xs">
                  <div className="flex justify-between mb-1">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-semibold text-slate-900">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="space-y-4">
          <section className="ops-panel">
            <div className="flex justify-between items-center gap-2 mb-2">
              <h3 className="ops-title">Department Reporting Overview</h3>
              <button onClick={() => onNavigate('doo_role_report')} className="ops-link">
                View reports <ArrowRight size={14} />
              </button>
            </div>
            {departmentReportsStatus === 'loading' ? (
              <p className="py-3 text-xs text-slate-500">Loading reportsâ€¦</p>
            ) : data.reports.length > 0 ? (
              data.reports.map((report) => (
                <div key={report.id} className="border-t border-slate-100 py-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <strong className="text-[#172B4D]">
                      {report.submittedByName || report.leaderRole || department.name}
                    </strong>
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 size={13} /> {report.status || 'Submitted'}
                    </span>
                  </div>
                  {(report.summary || report.notes) && (
                    <p className="mt-1 text-slate-600">{report.summary || report.notes}</p>
                  )}
                </div>
              ))
            ) : (
              <p className="py-3 text-xs text-amber-700 flex items-center gap-1.5">
                <AlertTriangle size={14} /> No department report submitted for {selectedDate}.
              </p>
            )}
          </section>

          <section className="ops-panel">
            <h3 className="ops-title flex items-center gap-2">
              <Users size={16} className="text-[#805AD5]" /> Department Capacity Summary
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F3F6FC] border border-[#E4E7EC]">
                <div className="text-slate-500">Total Staff</div>
                <div className="text-lg font-bold text-[#172B4D] mt-0.5">{data.employees.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F3F6FC] border border-[#E4E7EC]">
                <div className="text-slate-500">Active Staff</div>
                <div className="text-lg font-bold text-[#16A36A] mt-0.5">
                  {
                    data.employees.filter(
                      (e) => !['inactive', 'disabled', 'resigned'].includes(String(e.status || e.employmentStatus || '').toLowerCase())
                    ).length
                  }
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

