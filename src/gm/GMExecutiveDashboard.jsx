import React, { useMemo } from 'react';
import {
  CheckCircle2, Clock, AlertCircle, AlertTriangle, ClipboardList,
  FileCheck2, ArrowRight, PlusCircle, Building2, Users, TrendingUp,
  Activity, ShieldAlert, Calendar
} from 'lucide-react';
import { getTodayDateString } from '../dateUtils';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function isDoneStatus(status) {
  const s = String(status || '').toLowerCase();
  return s === 'done' || s === 'completed' || s === 'approved';
}

function isInProgressStatus(status) {
  const s = String(status || '').toLowerCase();
  return s === 'in_progress' || s === 'in progress' || s === 'doing' || s === 'review' || s === 'awaiting_review';
}

function isBlockedStatus(status) {
  const s = String(status || '').toLowerCase();
  return s === 'blocked' || s === 'returned';
}

export default function GMExecutiveDashboard({
  currentUser,
  tasks = [],
  employees = [],
  reports = [],
  period = 'today',
  onPeriodChange,
  onNavigate,
  onOpenDepartment,
  onOpenAssignModal
}) {
  const todayStr = getTodayDateString();
  const userName = currentUser?.name || currentUser?.employeeName || 'General Manager';

  const scopedTasks = useMemo(() => {
    if (!Array.isArray(tasks)) return [];
    if (period === 'today') {
      return tasks.filter((t) => (t.dueDate || t.taskDate || '').slice(0, 10) === todayStr);
    }
    if (period === 'week') {
      const now = new Date();
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 7);
      const weekStr = weekAgo.toISOString().slice(0, 10);
      return tasks.filter((t) => (t.dueDate || t.taskDate || '').slice(0, 10) >= weekStr);
    }
    if (period === 'month') {
      const monthPrefix = todayStr.slice(0, 7);
      return tasks.filter((t) => (t.dueDate || t.taskDate || '').slice(0, 7) === monthPrefix);
    }
    return tasks;
  }, [tasks, period, todayStr]);

  const kpis = useMemo(() => {
    const total = scopedTasks.length;
    const completed = scopedTasks.filter((t) => isDoneStatus(t.status)).length;
    const inProgress = scopedTasks.filter((t) => isInProgressStatus(t.status)).length;
    const overdue = scopedTasks.filter(
      (t) => !isDoneStatus(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
    ).length;
    const pending = Math.max(0, total - completed - inProgress);
    const awaitingReview = Array.isArray(reports)
      ? reports.filter((r) => ['submitted', 'under_review'].includes(String(r.status || '').toLowerCase())).length
      : 0;
    return { total, completed, inProgress, pending, overdue, awaitingReview };
  }, [scopedTasks, reports, todayStr]);

  const deptCards = useMemo(() => {
    const specs = [
      {
        key: 'sales',
        title: 'SALES — CSO',
        deptIds: ['sales', 'marketing'],
        headRoles: ['cso', 'chief sales officer', 'sales head']
      },
      {
        key: 'operations',
        title: 'OPERATIONS — OPERATIONS MANAGER',
        deptIds: ['operations', 'warehouse', 'transportation', 'service', 'inventory', 'purchase', 'qc', 'hr_admin'],
        headRoles: ['operations manager', 'operations head', 'regional operations manager']
      },
      {
        key: 'finance',
        title: 'FINANCE — CFO',
        deptIds: ['finance'],
        headRoles: ['cfo', 'chief finance officer', 'finance manager', 'accounts manager']
      }
    ];

    return specs.map((spec) => {
      const deptEmployees = employees.filter((e) =>
        spec.deptIds.includes(String(e.departmentId || e.department || '').toLowerCase())
      );
      const head =
        employees.find((e) => spec.headRoles.includes(String(e.role || e.designation || '').toLowerCase())) ||
        deptEmployees[0];
      const deptTasks = scopedTasks.filter((t) =>
        spec.deptIds.includes(String(t.departmentId || t.department || '').toLowerCase())
      );
      const completed = deptTasks.filter((t) => isDoneStatus(t.status)).length;
      const overdue = deptTasks.filter(
        (t) => !isDoneStatus(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
      ).length;
      const pending = Math.max(0, deptTasks.length - completed);
      const latestReport = (reports || []).find((r) =>
        spec.deptIds.includes(String(r.departmentId || r.department || '').toLowerCase())
      );
      const rate = deptTasks.length > 0 ? Math.round((completed / deptTasks.length) * 100) : 0;
      const status =
        overdue > 2 ? 'Needs Attention' : rate >= 75 ? 'On Track' : deptTasks.length === 0 ? 'No Tasks' : 'In Progress';

      return {
        ...spec,
        headName: head?.name || head?.employeeName || 'Unassigned',
        employeeCount: deptEmployees.length,
        total: deptTasks.length,
        completed,
        pending,
        overdue,
        rate,
        latestReportStatus: latestReport?.status || 'Not submitted',
        status
      };
    });
  }, [employees, scopedTasks, reports, todayStr]);

  const attentionItems = useMemo(() => {
    const blocked = scopedTasks.filter((t) => isBlockedStatus(t.status) || t.isEscalated);
    const overdue = scopedTasks.filter(
      (t) => !isDoneStatus(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
    );
    const pendingReports = (reports || []).filter((r) =>
      ['submitted', 'under_review'].includes(String(r.status || '').toLowerCase())
    );
    return {
      blocked: blocked.slice(0, 5),
      overdue: overdue.slice(0, 5),
      pendingReports: pendingReports.slice(0, 5)
    };
  }, [scopedTasks, reports, todayStr]);

  const kpiCards = [
    {
      label: 'Total Company Tasks',
      value: kpis.total,
      icon: ClipboardList,
      tone: 'text-[#14283F] bg-emerald-50',
      target: 'gm_task_oversight'
    },
    {
      label: 'Completed Tasks',
      value: kpis.completed,
      icon: CheckCircle2,
      tone: 'text-emerald-700 bg-emerald-50',
      target: 'gm_task_oversight'
    },
    {
      label: 'In Progress',
      value: kpis.inProgress,
      icon: TrendingUp,
      tone: 'text-sky-700 bg-sky-50',
      target: 'gm_task_oversight'
    },
    {
      label: 'Pending Tasks',
      value: kpis.pending,
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50',
      target: 'gm_task_oversight'
    },
    {
      label: 'Overdue Tasks',
      value: kpis.overdue,
      icon: AlertCircle,
      tone: 'text-rose-700 bg-rose-50',
      target: 'gm_escalations'
    },
    {
      label: 'Reports Awaiting Review',
      value: kpis.awaitingReview,
      icon: FileCheck2,
      tone: 'text-indigo-700 bg-indigo-50',
      target: 'gm_report_reviews'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Executive Welcome Header */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#172B40]">
              {getGreeting()}, {userName}
            </h2>
            <p className="text-sm text-[#64748B] mt-1">
              General Manager | Level 4 | STARK STEEL DOORS
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] p-1">
              {[
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'custom', label: 'Custom Range' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => onPeriodChange?.(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    period === opt.id ? 'bg-[#14283F] text-white' : 'text-[#64748B] hover:text-[#172B40]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => onOpenAssignModal?.()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14283F] hover:bg-[#087F8C] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              Assign Strategic Task
            </button>
            <button
              onClick={() => onNavigate('gm_report_reviews')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F3F6FA] text-[#172B40] text-xs sm:text-sm font-semibold transition-colors"
            >
              <FileCheck2 className="w-4 h-4 text-[#087F8C]" />
              Review Reports
            </button>
          </div>
        </div>
      </section>

      {/* 6 KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              onClick={() => onNavigate(card.target)}
              className="text-left bg-white border border-[#E2E8F0] rounded-2xl p-4 hover:border-[#087F8C]/40 hover:shadow-sm transition-all flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.tone}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
              </div>
              <div className="mt-3">
                <div className="text-2xl font-bold text-[#172B40]">{card.value}</div>
                <div className="text-xs font-medium text-[#64748B] mt-0.5">{card.label}</div>
              </div>
            </button>
          );
        })}
      </section>

      {/* 3 Large Department Overview Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {deptCards.map((dept) => (
          <div
            key={dept.key}
            className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between shadow-xs"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold tracking-wider text-[#087F8C] uppercase">{dept.title}</div>
                  <div className="text-sm font-semibold text-[#172B40] mt-1">Head: {dept.headName}</div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    dept.status === 'Needs Attention'
                      ? 'bg-rose-50 text-rose-700'
                      : dept.status === 'On Track'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {dept.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 mt-4 text-center">
                <div className="bg-[#F3F6FA] rounded-xl p-2.5">
                  <div className="text-base font-bold text-[#172B40]">{dept.employeeCount}</div>
                  <div className="text-[11px] text-[#64748B]">Employees</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2.5">
                  <div className="text-base font-bold text-[#172B40]">{dept.total}</div>
                  <div className="text-[11px] text-[#64748B]">Total Tasks</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2.5">
                  <div className="text-base font-bold text-emerald-700">{dept.completed}</div>
                  <div className="text-[11px] text-[#64748B]">Completed</div>
                </div>
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-[#64748B]">
                <div className="flex justify-between">
                  <span>Pending Tasks</span>
                  <span className="font-semibold text-[#172B40]">{dept.pending}</span>
                </div>
                <div className="flex justify-between">
                  <span>Overdue Tasks</span>
                  <span className="font-semibold text-rose-600">{dept.overdue}</span>
                </div>
                <div className="flex justify-between">
                  <span>Latest Report</span>
                  <span className="font-semibold text-[#172B40] capitalize">{dept.latestReportStatus}</span>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-[11px] text-[#64748B] mb-1">
                  <span>Completion Rate</span>
                  <span className="font-semibold text-[#172B40]">{dept.rate}%</span>
                </div>
                <div className="w-full h-2 bg-[#F3F6FA] rounded-full overflow-hidden">
                  <div className="h-full bg-[#14283F] rounded-full" style={{ width: `${dept.rate}%` }} />
                </div>
              </div>
            </div>

            <button
              onClick={() => onOpenDepartment?.(dept.key)}
              className="mt-5 w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] hover:bg-[#14283F] hover:text-white text-xs font-semibold text-[#172B40] transition-colors"
            >
              View Department <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </section>

      {/* Management Attention Area */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#172B40] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" /> Critical Escalations & Blockers
            </h3>
            <button onClick={() => onNavigate('gm_escalations')} className="text-xs font-semibold text-[#087F8C]">
              View all
            </button>
          </div>
          {attentionItems.blocked.length === 0 ? (
            <p className="text-xs text-[#64748B]">No critical escalations or blocked tasks.</p>
          ) : (
            <ul className="space-y-2.5">
              {attentionItems.blocked.map((t) => (
                <li key={t.id} className="p-2.5 rounded-xl bg-[#F3F6FA] text-xs">
                  <div className="font-semibold text-[#172B40] truncate">{t.title}</div>
                  <div className="text-[#64748B] mt-0.5">
                    {t.assigneeName || 'Unassigned'} · {t.department || t.departmentId || 'General'}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#172B40] flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-indigo-600" /> Reports Pending GM Review
            </h3>
            <button onClick={() => onNavigate('gm_report_reviews')} className="text-xs font-semibold text-[#087F8C]">
              Review
            </button>
          </div>
          {attentionItems.pendingReports.length === 0 ? (
            <p className="text-xs text-[#64748B]">No reports awaiting GM review.</p>
          ) : (
            <ul className="space-y-2.5">
              {attentionItems.pendingReports.map((r) => (
                <li key={r.id} className="p-2.5 rounded-xl bg-[#F3F6FA] text-xs">
                  <div className="font-semibold text-[#172B40] truncate">
                    {r.department || 'Department'} · {r.periodType || 'Daily'}
                  </div>
                  <div className="text-[#64748B] mt-0.5">By {r.submittedByName || 'Manager'}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#172B40] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Overdue Strategic Tasks
            </h3>
            <button onClick={() => onNavigate('gm_task_oversight')} className="text-xs font-semibold text-[#087F8C]">
              Open Oversight
            </button>
          </div>
          {attentionItems.overdue.length === 0 ? (
            <p className="text-xs text-[#64748B]">No overdue tasks in the selected period.</p>
          ) : (
            <ul className="space-y-2.5">
              {attentionItems.overdue.map((t) => (
                <li key={t.id} className="p-2.5 rounded-xl bg-[#F3F6FA] text-xs">
                  <div className="font-semibold text-[#172B40] truncate">{t.title}</div>
                  <div className="text-rose-600 mt-0.5">
                    Due {t.dueDate?.slice(0, 10)} · {t.assigneeName || 'Unassigned'}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
