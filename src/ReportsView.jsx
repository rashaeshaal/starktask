import React, { useState, useMemo } from 'react';
import {
  Download, Calendar, CheckCircle2, Clock, TrendingUp,
  BarChart2, AlertTriangle, Layers, ArrowLeft, Eye, Activity
} from 'lucide-react';
import { getTodayDateString, getDateOffset } from './dateUtils';
import { COMPANY_DEPARTMENTS } from './orgTree';
import { getScope, SCOPES, normalizeRoleName, getReportingLevel, getVisibleUserIds } from './permissions';
import { calculateEmployeeTaskReport, isTaskCompleted } from './utils/taskReportEngine';

export default function ReportsView({ tasks = [], employees = [], currentUser }) {
  const todayStr = getTodayDateString();
  const [period, setPeriod] = useState('today'); // 'today' | 'week' | 'month' | 'custom'
  const [customStart, setCustomStart] = useState(getDateOffset(-7));
  const [customEnd, setCustomEnd] = useState(todayStr);
  const [drillEmployee, setDrillEmployee] = useState(null);
  const [taskFilter, setTaskFilter] = useState('all'); // all | completed | in_progress | pending | overdue

  const userRole = normalizeRoleName(currentUser?.role || '');
  const scope = getScope(currentUser);
  const reportingLevel = getReportingLevel(currentUser);

  const { startDate, endDate } = useMemo(() => {
    if (period === 'today') return { startDate: todayStr, endDate: todayStr };
    if (period === 'week') return { startDate: getDateOffset(-7), endDate: todayStr };
    if (period === 'month') return { startDate: getDateOffset(-30), endDate: todayStr };
    return { startDate: customStart || todayStr, endDate: customEnd || todayStr };
  }, [period, todayStr, customStart, customEnd]);

  // Authorized employees for Manager / Executive / GM / MD views
  const authorizedEmployees = useMemo(() => {
    if (scope === SCOPES.COMPANY) return employees;
    if (scope === SCOPES.DEPARTMENT) {
      const dept = (currentUser?.department || currentUser?.departmentId || '').toLowerCase();
      return employees.filter(
        (e) => (e.department || e.departmentId || '').toLowerCase() === dept
      );
    }
    const visibleIds = new Set(getVisibleUserIds(currentUser, employees).map(String));
    return employees.filter((e) => visibleIds.has(String(e.id || e.uid || e.employeeId)));
  }, [scope, employees, currentUser]);

  // Target employee for personal / drill-down report
  const activeReportEmployee = drillEmployee || currentUser;

  const personalReport = useMemo(
    () => calculateEmployeeTaskReport(tasks, activeReportEmployee, startDate, endDate, todayStr),
    [tasks, activeReportEmployee, startDate, endDate, todayStr]
  );

  // Team / Company employee reports (Level >= 2)
  const teamReports = useMemo(() => {
    if (reportingLevel < 2) return [];
    return authorizedEmployees.map((emp) => ({
      employee: emp,
      ...calculateEmployeeTaskReport(tasks, emp, startDate, endDate, todayStr)
    }));
  }, [reportingLevel, authorizedEmployees, tasks, startDate, endDate, todayStr]);

  // Aggregate team KPIs
  const teamTotals = useMemo(() => {
    const agg = { assigned: 0, completed: 0, inProgress: 0, pending: 0, overdue: 0 };
    teamReports.forEach((r) => {
      agg.assigned += r.metrics.assigned;
      agg.completed += r.metrics.completed;
      agg.inProgress += r.metrics.inProgress;
      agg.pending += r.metrics.pending;
      agg.overdue += r.metrics.overdue;
    });
    agg.completionRate = agg.assigned > 0 ? Math.round((agg.completed / agg.assigned) * 100) : 0;
    return agg;
  }, [teamReports]);

  // Department Breakdown (Level >= 3)
  const deptBreakdown = useMemo(() => {
    return COMPANY_DEPARTMENTS.map((d) => {
      const dTasks = tasks.filter((t) => {
        const dept = (t.department || t.departmentName || t.departmentId || '').toLowerCase();
        const tDate = (t.taskDate || t.deadlineDate || t.createdAt || '').slice(0, 10);
        const inDate = !tDate || (tDate >= startDate && tDate <= endDate);
        return inDate && (dept.includes(d.id.toLowerCase()) || dept.includes(d.name.toLowerCase()));
      });
      const dTotal = dTasks.length;
      const dDone = dTasks.filter(isTaskCompleted).length;
      const dRate = dTotal > 0 ? Math.round((dDone / dTotal) * 100) : 0;
      return { ...d, total: dTotal, done: dDone, rate: dRate };
    });
  }, [tasks, startDate, endDate]);

  const filteredPersonalTasks = useMemo(() => {
    return personalReport.tasks.filter((t) => {
      const done = isTaskCompleted(t);
      const s = String(t.status || '').toLowerCase();
      if (taskFilter === 'completed') return done;
      if (taskFilter === 'in_progress') return !done && (s === 'in progress' || s === 'paused');
      if (taskFilter === 'pending') return !done && s !== 'in progress' && s !== 'paused';
      if (taskFilter === 'overdue') return !done && t._dueDate && t._dueDate < todayStr;
      return true;
    });
  }, [personalReport.tasks, taskFilter, todayStr]);

  const handleExport = () => {
    const rows =
      reportingLevel >= 2 && !drillEmployee
        ? [
            ['Employee', 'Designation', 'Assigned', 'Completed', 'In Progress', 'Pending', 'Overdue', 'Completion Rate'],
            ...teamReports.map((r) => [
              r.employee.fullName || r.employee.name,
              r.employee.role || r.employee.designation || '',
              r.metrics.assigned,
              r.metrics.completed,
              r.metrics.inProgress,
              r.metrics.pending,
              r.metrics.overdue,
              `${r.metrics.completionRate}%`
            ])
          ]
        : [
            ['Task Title', 'Assigned By', 'Due Date', 'Priority', 'Status', 'Completed Date'],
            ...personalReport.tasks.map((t) => [
              `"${(t.title || '').replace(/"/g, '""')}"`,
              t.assignedByName || '',
              t._dueDate || '',
              t.priority || 'Medium',
              t.status || 'Pending',
              t._completedDate || ''
            ])
          ];

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `StarkSteel_Work_Report_${period}_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const showPersonalView = reportingLevel === 1 || Boolean(drillEmployee);

  return (
    <div className="space-y-6 pb-16">
      {/* HEADER */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            {drillEmployee && (
              <button
                type="button"
                onClick={() => setDrillEmployee(null)}
                className="p-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F3F6FA] text-[#14283F] cursor-pointer"
                title="Back to Team Work Reports"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h1 className="text-xl sm:text-2xl font-bold text-[#172B40] tracking-tight">
              {showPersonalView
                ? drillEmployee
                  ? `${drillEmployee.fullName || drillEmployee.name} – Work Report`
                  : 'My Work Reports'
                : reportingLevel === 2
                ? 'Team Work Reports'
                : 'Corporate Work Reports'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#14283F] text-[#D6B45C]">
              Level {reportingLevel}
            </span>
          </div>
          <p className="text-xs text-[#64748B]">
            Task-driven performance report · {activeReportEmployee?.fullName || activeReportEmployee?.name} ({activeReportEmployee?.role || userRole}) · {activeReportEmployee?.department || 'Operations'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="h-10 px-4 rounded-xl bg-[#14283F] hover:bg-[#1D3854] text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer self-start lg:self-auto"
        >
          <Download className="w-4 h-4 text-[#D6B45C]" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* PERIOD SELECTOR */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#F3F6FA] border border-[#E2E8F0] rounded-xl self-start flex-wrap">
          {[
            { id: 'today', label: 'Today' },
            { id: 'week', label: 'This Week' },
            { id: 'month', label: 'This Month' },
            { id: 'custom', label: 'Custom Range' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                period === tab.id ? 'bg-[#14283F] text-white' : 'text-[#64748B] hover:text-[#172B40]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {period === 'custom' ? (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F3F6FA]"
            />
            <span className="text-[#64748B]">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F3F6FA]"
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <Calendar className="w-4 h-4 text-[#14283F]" />
            <span>
              {startDate} to {endDate}
            </span>
          </div>
        )}
      </div>

      {/* PERSONAL / DRILL-DOWN TASK REPORT */}
      {showPersonalView ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { id: 'all', label: 'Assigned Tasks', value: personalReport.metrics.assigned, icon: Layers, color: 'text-[#172B40]' },
              { id: 'completed', label: 'Completed', value: personalReport.metrics.completed, icon: CheckCircle2, color: 'text-emerald-700' },
              { id: 'in_progress', label: 'In Progress', value: personalReport.metrics.inProgress, icon: Clock, color: 'text-amber-700' },
              { id: 'pending', label: 'Pending', value: personalReport.metrics.pending, icon: Layers, color: 'text-slate-700' },
              { id: 'overdue', label: 'Overdue', value: personalReport.metrics.overdue, icon: AlertTriangle, color: 'text-rose-700' },
              { id: 'all', label: 'Completion Rate', value: `${personalReport.metrics.completionRate}%`, icon: TrendingUp, color: 'text-[#14283F]' }
            ].map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setTaskFilter(kpi.id)}
                  className={`text-left bg-white p-3.5 rounded-xl border transition cursor-pointer ${
                    taskFilter === kpi.id && kpi.label !== 'Completion Rate'
                      ? 'border-[#14283F] ring-1 ring-[#14283F]/20'
                      : 'border-[#E2E8F0] hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#64748B]">{kpi.label}</span>
                    <Icon className="w-3.5 h-3.5 text-[#64748B]" />
                  </div>
                  <p className={`text-xl font-bold mt-1 ${kpi.color}`}>{kpi.value}</p>
                </button>
              );
            })}
          </div>

          {/* My Assigned Tasks Table */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#172B40]">
                My Assigned Tasks ({filteredPersonalTasks.length})
              </h2>
              {taskFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setTaskFilter('all')}
                  className="text-xs font-semibold text-[#14283F] hover:underline cursor-pointer"
                >
                  Show all
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F3F6FA] border-b border-[#E2E8F0] text-[#64748B] font-semibold text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Task Title</th>
                    <th className="py-3 px-4">Assigned By</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Completed Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredPersonalTasks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#64748B]">
                        No tasks recorded for this period.
                      </td>
                    </tr>
                  ) : (
                    filteredPersonalTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-[#F3F6FA]">
                        <td className="py-3 px-4 font-semibold text-[#172B40]">{t.title || 'Untitled Task'}</td>
                        <td className="py-3 px-4 text-[#64748B]">{t.assignedByName || '—'}</td>
                        <td className="py-3 px-4 text-[#64748B]">{t._dueDate || '—'}</td>
                        <td className="py-3 px-4 capitalize text-[#64748B]">{t.priority || 'Medium'}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                            {t.status || 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#64748B]">{t._completedDate || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Performance Summary & Work Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-[#172B40]">Performance Summary</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0]">
                  <span className="text-[#64748B]">On-Time Completion</span>
                  <p className="text-lg font-bold text-[#14283F] mt-0.5">{personalReport.metrics.onTimeRate}%</p>
                </div>
                <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0]">
                  <span className="text-[#64748B]">Carried-Forward Tasks</span>
                  <p className="text-lg font-bold text-[#172B40] mt-0.5">{personalReport.metrics.carriedForward}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172B40]">Work Activity History</h3>
                <Activity className="w-4 h-4 text-[#14283F]" />
              </div>
              {personalReport.activities.length === 0 ? (
                <p className="text-xs text-[#64748B]">No task activity logs recorded for this period.</p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {personalReport.activities.map((act) => (
                    <div key={act.id} className="p-2.5 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0] text-xs">
                      <p className="font-semibold text-[#172B40]">{act.taskTitle}</p>
                      <p className="text-[#64748B] mt-0.5">
                        {act.action} · {act.details}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* MANAGER / EXECUTIVE / GM / MD VIEW */
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Team Tasks', value: teamTotals.assigned },
              { label: 'Completed', value: teamTotals.completed },
              { label: 'In Progress', value: teamTotals.inProgress },
              { label: 'Pending', value: teamTotals.pending },
              { label: 'Overdue', value: teamTotals.overdue },
              { label: 'Team Completion', value: `${teamTotals.completionRate}%` }
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white p-3.5 rounded-xl border border-[#E2E8F0]">
                <span className="text-[11px] font-semibold text-[#64748B]">{kpi.label}</span>
                <p className="text-xl font-bold text-[#172B40] mt-1">{kpi.value}</p>
              </div>
            ))}
          </div>

          {userRole !== 'operations head' && (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0]">
              <h2 className="text-sm font-bold text-[#172B40]">
                Employee Task Performance ({teamReports.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F3F6FA] border-b border-[#E2E8F0] text-[#64748B] font-semibold text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Designation</th>
                    <th className="py-3 px-4">Assigned</th>
                    <th className="py-3 px-4">Completed</th>
                    <th className="py-3 px-4">In Progress</th>
                    <th className="py-3 px-4">Pending</th>
                    <th className="py-3 px-4">Overdue</th>
                    <th className="py-3 px-4">Rate</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {teamReports.map(({ employee, metrics }) => {
                    const eid = employee.id || employee.uid || employee.employeeId;
                    return (
                      <tr key={eid} className="hover:bg-[#F3F6FA]">
                        <td className="py-3 px-4 font-bold text-[#172B40]">
                          {employee.fullName || employee.name}
                        </td>
                        <td className="py-3 px-4 text-[#64748B]">{employee.role || employee.designation}</td>
                        <td className="py-3 px-4 font-semibold">{metrics.assigned}</td>
                        <td className="py-3 px-4 text-emerald-700 font-semibold">{metrics.completed}</td>
                        <td className="py-3 px-4 text-amber-700">{metrics.inProgress}</td>
                        <td className="py-3 px-4">{metrics.pending}</td>
                        <td className="py-3 px-4 text-rose-700 font-semibold">{metrics.overdue}</td>
                        <td className="py-3 px-4 font-bold text-[#14283F]">{metrics.completionRate}%</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDrillEmployee(employee)}
                            className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] hover:bg-white text-[#14283F] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Report</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {reportingLevel >= 3 && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#172B40]">Department Performance Analytics</h2>
                <BarChart2 className="w-5 h-5 text-[#14283F]" />
              </div>
              <div className="space-y-3">
                {deptBreakdown.map((dept) => (
                  <div key={dept.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#172B40]">{dept.name}</span>
                      <span className="text-[#64748B]">
                        {dept.done}/{dept.total} tasks (<strong className="text-[#14283F]">{dept.rate}%</strong>)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#F3F6FA] rounded-full overflow-hidden border border-[#E2E8F0]">
                      <div
                        className="h-full bg-[#14283F] rounded-full transition-all duration-300"
                        style={{ width: `${dept.rate}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
