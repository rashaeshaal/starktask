import React, { useState, useMemo } from 'react';
import {
  Layers, CheckCircle2, Clock, AlertTriangle, TrendingUp, Users,
  Building2, Plus, Download, Search, ShieldAlert, Activity, FileText
} from 'lucide-react';
import { getTodayDateString, getDateOffset } from '../../dateUtils';
import { normalizeRoleName } from '../../permissions';
import { calculateEmployeeTaskReport, isTaskCompleted } from '../../utils/taskReportEngine';

export default function GMCommandCenterView({
  currentUser,
  tasks = [],
  employees = [],
  bookings = [],
  initialSubTab = 'dashboard',
  onOpenAssignModal,
  onNavigateToTab,
  onOpenTaskDetails
}) {
  const todayStr = getTodayDateString();
  const [activeSubTab, setActiveSubTab] = useState(initialSubTab); // dashboard | departments | heads | oversight | escalations | employee_reports | reviews | calendar | audit

  React.useEffect(() => {
    setActiveSubTab(initialSubTab || 'dashboard');
  }, [initialSubTab]);
  const [period, setPeriod] = useState('today'); // today | week | month
  const [deptFilter, setDeptFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { startDate, endDate } = useMemo(() => {
    if (period === 'today') return { startDate: todayStr, endDate: todayStr };
    if (period === 'week') return { startDate: getDateOffset(-7), endDate: todayStr };
    return { startDate: getDateOffset(-30), endDate: todayStr };
  }, [period, todayStr]);

  const periodTasks = useMemo(() => {
    return (tasks || []).filter((t) => {
      const d = (t.taskDate || t.deadlineDate || t.createdAt || '').slice(0, 10);
      return !d || (d >= startDate && d <= endDate);
    });
  }, [tasks, startDate, endDate]);

  const kpis = useMemo(() => {
    const total = periodTasks.length;
    const completed = periodTasks.filter(isTaskCompleted).length;
    const inProgress = periodTasks.filter(
      (t) => !isTaskCompleted(t) && String(t.status || '').toLowerCase() === 'in progress'
    ).length;
    const overdue = periodTasks.filter(
      (t) => !isTaskCompleted(t) && t.deadlineDate && t.deadlineDate < todayStr
    ).length;
    const blocked = periodTasks.filter(
      (t) => !isTaskCompleted(t) && String(t.status || '').toLowerCase() === 'blocked'
    ).length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, overdue, blocked, rate };
  }, [periodTasks, todayStr]);

  // 3 Major Divisions overseen by GM: Sales (CSO), Operations (Operations Manager), Finance (CFO)
  const divisions = useMemo(() => {
    const specs = [
      {
        id: 'sales',
        name: 'Sales Division',
        headRole: 'CSO',
        deptKeys: ['sales', 'marketing']
      },
      {
        id: 'operations',
        name: 'Operations Division',
        headRole: 'Operations Manager',
        deptKeys: ['operations', 'warehouse', 'transportation', 'service', 'inventory', 'qc', 'purchase', 'hr_admin']
      },
      {
        id: 'finance',
        name: 'Finance Division',
        headRole: 'CFO',
        deptKeys: ['finance', 'accounts']
      }
    ];

    return specs.map((div) => {
      const divEmployees = (employees || []).filter((e) =>
        div.deptKeys.includes((e.department || e.departmentId || '').toLowerCase())
      );
      const headEmp = (employees || []).find((e) => {
        const nr = normalizeRoleName(e.role || '');
        return nr === div.headRole || (div.id === 'operations' && nr === 'Operations Head');
      });
      const divTasks = periodTasks.filter((t) =>
        div.deptKeys.includes((t.department || t.departmentId || '').toLowerCase())
      );
      const completed = divTasks.filter(isTaskCompleted).length;
      const overdue = divTasks.filter(
        (t) => !isTaskCompleted(t) && t.deadlineDate && t.deadlineDate < todayStr
      ).length;
      const pending = divTasks.length - completed;
      const rate = divTasks.length > 0 ? Math.round((completed / divTasks.length) * 100) : 0;

      return {
        ...div,
        headName: headEmp ? headEmp.fullName || headEmp.name : 'Unassigned',
        headEmployee: headEmp || null,
        employeeCount: divEmployees.length,
        total: divTasks.length,
        completed,
        pending,
        overdue,
        rate,
        tasks: divTasks
      };
    });
  }, [employees, periodTasks, todayStr]);

  const oversightTasks = useMemo(() => {
    return periodTasks.filter((t) => {
      if (deptFilter !== 'all') {
        const d = (t.department || t.departmentId || '').toLowerCase();
        if (!d.includes(deptFilter)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (t.title || '').toLowerCase().includes(q) ||
          (t.assignedToName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [periodTasks, deptFilter, searchQuery]);

  const escalations = useMemo(() => {
    return periodTasks.filter(
      (t) =>
        !isTaskCompleted(t) &&
        (String(t.status || '').toLowerCase() === 'blocked' ||
          (t.deadlineDate && t.deadlineDate < todayStr))
    );
  }, [periodTasks, todayStr]);

  const handleExportConsolidatedCSV = () => {
    const rows = [
      ['Division', 'Executive Head', 'Employees', 'Total Tasks', 'Completed', 'Pending', 'Overdue', 'Completion Rate'],
      ...divisions.map((d) => [
        d.name,
        d.headName,
        d.employeeCount,
        d.total,
        d.completed,
        d.pending,
        d.overdue,
        `${d.rate}%`
      ])
    ];
    const csv = 'data:text/csv;charset=utf-8,' + rows.map((r) => r.join(',')).join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `STARK_GM_Consolidated_Report_${period}_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* GM Executive Header */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[#172B40] tracking-tight">
              General Manager Command Center
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#14283F] text-[#D6B45C]">
              Level 4 · GM
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            {currentUser?.fullName || currentUser?.name} · Consolidated Oversight of Sales (CSO), Operations & Finance (CFO)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex p-1 bg-[#F3F6FA] border border-[#E2E8F0] rounded-xl">
            {[
              { id: 'today', label: 'Daily' },
              { id: 'week', label: 'Weekly' },
              { id: 'month', label: 'Monthly' }
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  period === p.id ? 'bg-[#14283F] text-white' : 'text-[#64748B]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {onOpenAssignModal && (
            <button
              type="button"
              onClick={() => onOpenAssignModal()}
              className="h-9 px-3.5 rounded-xl bg-[#14283F] hover:bg-[#1D3854] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#D6B45C]" />
              <span>Assign Strategic Task</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportConsolidatedCSV}
            className="h-9 px-3.5 rounded-xl border border-[#E2E8F0] hover:bg-[#F3F6FA] text-[#14283F] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export MD Report</span>
          </button>
        </div>
      </div>

      {/* GM Sub-Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'dashboard', label: 'Executive Dashboard' },
          { id: 'departments', label: 'Departments (3)' },
          { id: 'heads', label: 'Department Heads' },
          { id: 'oversight', label: `Task Oversight (${oversightTasks.length})` },
          { id: 'escalations', label: `Escalations (${escalations.length})` }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              activeSubTab === tab.id
                ? 'bg-[#14283F] text-white'
                : 'bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#172B40]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: EXECUTIVE DASHBOARD */}
      {activeSubTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Total Company Tasks', value: kpis.total, icon: Layers, tab: 'oversight' },
              { label: 'Completed Tasks', value: kpis.completed, icon: CheckCircle2, tab: 'oversight' },
              { label: 'In Progress', value: kpis.inProgress, icon: Clock, tab: 'oversight' },
              { label: 'Overdue Tasks', value: kpis.overdue, icon: AlertTriangle, tab: 'escalations' },
              { label: 'Completion Rate', value: `${kpis.rate}%`, icon: TrendingUp, tab: 'departments' }
            ].map((k) => {
              const Icon = k.icon;
              return (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => setActiveSubTab(k.tab)}
                  className="text-left bg-white p-4 rounded-xl border border-[#E2E8F0] hover:border-[#14283F]/40 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#64748B]">{k.label}</span>
                    <Icon className="w-4 h-4 text-[#14283F]" />
                  </div>
                  <p className="text-xl font-bold text-[#172B40] mt-1">{k.value}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {divisions.map((div) => (
              <div
                key={div.id}
                onClick={() => setActiveSubTab('departments')}
                className="bg-white p-5 rounded-2xl border border-[#E2E8F0] hover:border-[#14283F]/40 transition cursor-pointer space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#172B40]">{div.name}</h3>
                    <p className="text-xs text-[#64748B]">
                      {div.headRole}: <strong>{div.headName}</strong>
                    </p>
                  </div>
                  <span className="text-sm font-bold text-[#14283F]">{div.rate}%</span>
                </div>
                <div className="w-full h-2 bg-[#F3F6FA] rounded-full overflow-hidden border border-[#E2E8F0]">
                  <div className="h-full bg-[#14283F]" style={{ width: `${div.rate}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
                  <div className="p-2 rounded-lg bg-[#F3F6FA]">
                    <span className="text-[10px] text-[#64748B]">Total</span>
                    <p className="font-bold text-[#172B40]">{div.total}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F3F6FA]">
                    <span className="text-[10px] text-[#64748B]">Done</span>
                    <p className="font-bold text-emerald-700">{div.completed}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F3F6FA]">
                    <span className="text-[10px] text-[#64748B]">Overdue</span>
                    <p className="font-bold text-rose-700">{div.overdue}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: DEPARTMENTS */}
      {activeSubTab === 'departments' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {divisions.map((div) => (
            <div key={div.id} className="bg-white p-5 rounded-2xl border border-[#E2E8F0] space-y-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#14283F]" />
                <h3 className="text-base font-bold text-[#172B40]">{div.name}</h3>
              </div>
              <div className="text-xs space-y-1.5 text-[#64748B]">
                <p>Department Head: <strong className="text-[#172B40]">{div.headName} ({div.headRole})</strong></p>
                <p>Employees: <strong className="text-[#172B40]">{div.employeeCount}</strong></p>
                <p>Assigned Tasks: <strong className="text-[#172B40]">{div.total}</strong></p>
                <p>Completed: <strong className="text-emerald-700">{div.completed}</strong></p>
                <p>Pending: <strong className="text-amber-700">{div.pending}</strong></p>
                <p>Overdue: <strong className="text-rose-700">{div.overdue}</strong></p>
                <p>Completion Rate: <strong className="text-[#14283F]">{div.rate}%</strong></p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SUB-TAB 3: DEPARTMENT HEADS */}
      {activeSubTab === 'heads' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {divisions.map((div) => {
            const headReport = div.headEmployee
              ? calculateEmployeeTaskReport(tasks, div.headEmployee, startDate, endDate, todayStr)
              : null;
            return (
              <div key={div.id} className="bg-white p-5 rounded-2xl border border-[#E2E8F0] space-y-3">
                <div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-[#14283F]">
                    Level 3 · {div.headRole}
                  </span>
                  <h3 className="text-base font-bold text-[#172B40] mt-2">{div.headName}</h3>
                  <p className="text-xs text-[#64748B]">{div.name}</p>
                </div>
                <div className="text-xs text-[#64748B] space-y-1">
                  <p>Executive Tasks: <strong className="text-[#172B40]">{headReport?.metrics.assigned || 0}</strong></p>
                  <p>Completed: <strong className="text-emerald-700">{headReport?.metrics.completed || 0}</strong></p>
                  <p>Division Rate: <strong className="text-[#14283F]">{div.rate}%</strong></p>
                </div>
                {onOpenAssignModal && div.headEmployee && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAssignModal({
                        assignedToId: div.headEmployee.id || div.headEmployee.uid,
                        department: div.id
                      })
                    }
                    className="w-full py-2 rounded-xl bg-[#14283F] text-white text-xs font-semibold cursor-pointer"
                  >
                    Assign Strategic Task
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SUB-TAB 4: TASK OVERSIGHT */}
      {activeSubTab === 'oversight' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
          <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search company tasks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs bg-[#F3F6FA]"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs bg-white"
            >
              <option value="all">All Departments</option>
              <option value="sales">Sales</option>
              <option value="operations">Operations</option>
              <option value="warehouse">Warehouse</option>
              <option value="transportation">Transportation</option>
              <option value="finance">Finance</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F3F6FA] border-b border-[#E2E8F0] text-[#64748B] font-semibold">
                <tr>
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {oversightTasks.slice(0, 50).map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onOpenTaskDetails && onOpenTaskDetails(t)}
                    className="hover:bg-[#F3F6FA] cursor-pointer"
                  >
                    <td className="py-3 px-4 font-semibold text-[#172B40]">{t.title || 'Untitled'}</td>
                    <td className="py-3 px-4 text-[#64748B]">{t.assignedToName || '—'}</td>
                    <td className="py-3 px-4 capitalize text-[#64748B]">{t.department || '—'}</td>
                    <td className="py-3 px-4 text-[#64748B]">{t.deadlineDate || '—'}</td>
                    <td className="py-3 px-4">{t.status || 'Pending'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: ESCALATIONS */}
      {activeSubTab === 'escalations' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#172B40]">Critical Escalations & Overdue Work</h2>
          {escalations.length === 0 ? (
            <p className="text-xs text-[#64748B]">No critical escalations or overdue tasks.</p>
          ) : (
            <div className="space-y-2">
              {escalations.slice(0, 20).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onOpenTaskDetails && onOpenTaskDetails(t)}
                  className="w-full text-left p-3 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0] hover:border-rose-300 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-bold text-[#172B40]">{t.title}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {t.department || 'Operations'} · {t.assignedToName || 'Unassigned'} · Due: {t.deadlineDate || '—'}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                    {t.status === 'Blocked' ? 'Blocked' : 'Overdue'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
