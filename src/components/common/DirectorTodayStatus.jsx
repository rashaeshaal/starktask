import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronRight, ArrowRight } from 'lucide-react';
import { getTodayDateString } from '../../dateUtils';

const DEPARTMENTS = [
  { id: 'sales', name: 'Sales' },
  { id: 'operations', name: 'Operations' },
  { id: 'warehouse', name: 'Warehouse' },
  { id: 'transportation', name: 'Transportation' },
  { id: 'service', name: 'Service' },
  { id: 'inventory', name: 'Inventory' },
  { id: 'qc', name: 'Quality Control (QC)' },
  { id: 'purchase', name: 'Purchase' },
  { id: 'finance', name: 'Finance & Accounts' },
  { id: 'marketing', name: 'Marketing' },
  { id: 'hr_admin', name: 'HR & Admin' }
];

function mapTaskStatus(rawStatus) {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (s === 'completed' || s === 'done' || s === 'approved') return 'Done';
  if (s === 'blocked' || s === 'overdue') return 'Blocked';
  if (s === 'in progress' || s === 'pending review' || s === 'review' || s === 'paused') return 'In progress';
  return 'Not started';
}

const STATUS_PILL_STYLES = {
  Done: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'In progress': 'bg-amber-50 text-amber-700 border-amber-200',
  'Not started': 'bg-amber-50 text-amber-700 border-amber-200',
  Blocked: 'bg-rose-50 text-rose-700 border-rose-200'
};

export default function DirectorTodayStatus({
  tasks = [],
  bookings = [],
  onNavigateToTab,
  onOpenTaskDetails
}) {
  const todayStr = getTodayDateString();
  const [expandedDepts, setExpandedDepts] = useState({});

  const toggleDept = (deptId) => {
    setExpandedDepts((prev) => ({ ...prev, [deptId]: !prev[deptId] }));
  };

  // Today's tasks: due date / taskDate / deadlineDate is today
  const todayTasks = useMemo(() => {
    return (tasks || []).filter((t) => {
      const d = (t.deadlineDate || t.taskDate || t.date || t.createdAt || '').slice(0, 10);
      return d === todayStr;
    });
  }, [tasks, todayStr]);

  // Status counts
  const counts = useMemo(() => {
    let done = 0;
    let inProgress = 0;
    let notStarted = 0;
    let blocked = 0;

    todayTasks.forEach((t) => {
      const mapped = mapTaskStatus(t.status);
      if (mapped === 'Done') done++;
      else if (mapped === 'In progress') inProgress++;
      else if (mapped === 'Blocked') blocked++;
      else notStarted++;
    });

    return { total: todayTasks.length, done, inProgress, notStarted, blocked };
  }, [todayTasks]);

  // Summary sentence
  const summarySentence = useMemo(() => {
    if (counts.total === 0) return 'No tasks are scheduled for today.';
    if (counts.done === counts.total) return 'Everything scheduled for today is done.';
    const parts = [`${counts.done} of ${counts.total} tasks done.`];
    const openParts = [];
    if (counts.inProgress > 0) openParts.push(`${counts.inProgress} in progress`);
    if (counts.notStarted > 0) openParts.push(`${counts.notStarted} not started`);
    if (counts.blocked > 0) openParts.push(`${counts.blocked} blocked`);
    if (openParts.length > 0) parts.push(`${openParts.join(', ')}.`);
    return parts.join(' ');
  }, [counts]);

  // Sales line: doors booked today
  const doorsBookedToday = useMemo(() => {
    return (bookings || [])
      .filter((b) => (b.bookingDate || b.bookedAt || '').slice(0, 10) === todayStr)
      .reduce((sum, b) => {
        const qty = (b.lines || []).reduce((s, l) => s + (Number(l.quantity) || 0), 0);
        return sum + (qty || Number(b.totalQuantity) || 0);
      }, 0);
  }, [bookings, todayStr]);

  // Needs your attention: Blocked and Not started tasks
  const attentionTasks = useMemo(() => {
    return todayTasks
      .map((t) => ({ ...t, _mappedStatus: mapTaskStatus(t.status) }))
      .filter((t) => t._mappedStatus === 'Blocked' || t._mappedStatus === 'Not started')
      .sort((a, b) => (a._mappedStatus === 'Blocked' ? -1 : 1));
  }, [todayTasks]);

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-6 text-[15px] text-slate-800">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Today at a glance</h2>
          <p className="text-[15px] text-slate-600 mt-1">{summarySentence}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateToTab && onNavigateToTab('all_tasks')}
          className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#14283F] flex items-center gap-1.5 self-start sm:self-auto cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#10B981]"
        >
          <span>View all tasks</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Sales line */}
      <button
        type="button"
        onClick={() => onNavigateToTab && onNavigateToTab('bookings')}
        className="w-full text-left bg-[#14283F] hover:bg-[#1D3854] text-white px-5 py-3.5 rounded-2xl transition flex items-center justify-between cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#10B981]"
      >
        <span className="text-[15px] font-medium">
          {doorsBookedToday > 0
            ? `Dealers have booked ${doorsBookedToday} ${doorsBookedToday === 1 ? 'door' : 'doors'} today.`
            : 'No dealer door bookings yet today.'}
        </span>
        <ArrowRight className="w-4 h-4 text-[#10B981] shrink-0" />
      </button>

      {/* Needs your attention */}
      {attentionTasks.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Needs your attention</h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
            {attentionTasks.slice(0, 6).map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => onOpenTaskDetails && onOpenTaskDetails(task)}
                className="w-full text-left px-4 py-3 hover:bg-slate-50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer focus:outline-none focus:bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-slate-900 truncate">
                    {task.title || 'Untitled task'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {(task.department || task.departmentName || 'General')} · {(task.assignedToName || 'Unassigned')}
                  </p>
                </div>
                <span
                  className={`text-xs font-medium px-2.5 py-0.5 rounded-full border shrink-0 self-start sm:self-center ${
                    STATUS_PILL_STYLES[task._mappedStatus]
                  }`}
                >
                  {task._mappedStatus}
                </span>
              </button>
            ))}
          </div>
          {attentionTasks.length > 6 && (
            <button
              type="button"
              onClick={() => onNavigateToTab && onNavigateToTab('all_tasks')}
              className="text-xs font-semibold text-[#14283F] hover:underline cursor-pointer"
            >
              and {attentionTasks.length - 6} more
            </button>
          )}
        </div>
      )}

      {/* By department */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">By department</h3>
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
          {DEPARTMENTS.map((dept) => {
            const deptTasks = todayTasks.filter((t) => {
              const d = (t.department || t.departmentId || t.departmentName || '').toLowerCase();
              return d.includes(dept.id.toLowerCase()) || d.includes(dept.name.toLowerCase());
            });
            const dTotal = deptTasks.length;
            const dDone = deptTasks.filter((t) => mapTaskStatus(t.status) === 'Done').length;
            const dBlocked = deptTasks.filter((t) => mapTaskStatus(t.status) === 'Blocked').length;
            const dNotStarted = deptTasks.filter((t) => mapTaskStatus(t.status) === 'Not started').length;

            let dotColor = 'bg-slate-300';
            let statusPhrase = 'No tasks today';

            if (dTotal > 0) {
              if (dBlocked > 0) {
                dotColor = 'bg-rose-500';
                statusPhrase = `${dBlocked} blocked`;
              } else if (dDone === dTotal) {
                dotColor = 'bg-emerald-500';
                statusPhrase = 'All done';
              } else if (dNotStarted === dTotal) {
                dotColor = 'bg-amber-500';
                statusPhrase = 'Not started';
              } else {
                dotColor = 'bg-amber-500';
                statusPhrase = `${dDone} of ${dTotal} done`;
              }
            }

            const isExpanded = Boolean(expandedDepts[dept.id]);

            return (
              <div key={dept.id} className="bg-white">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleDept(dept.id)}
                  className="w-full px-4 py-3 hover:bg-slate-50 transition flex items-center justify-between gap-3 cursor-pointer focus:outline-none focus:bg-slate-50"
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`} />
                    <span className="text-[15px] font-medium text-slate-900">{dept.name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span>{statusPhrase}</span>
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="bg-slate-50/70 px-4 py-2.5 border-t border-slate-100 space-y-2">
                    {deptTasks.length === 0 ? (
                      <p className="text-xs text-slate-500 py-1">No tasks scheduled for {dept.name} today.</p>
                    ) : (
                      deptTasks.map((t) => {
                        const st = mapTaskStatus(t.status);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onOpenTaskDetails && onOpenTaskDetails(t)}
                            className="w-full text-left py-1.5 px-2 rounded-xl hover:bg-white transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-800 truncate">
                                {t.title || 'Untitled task'}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {t.assignedToName || 'Unassigned'}
                              </p>
                            </div>
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${
                                STATUS_PILL_STYLES[st]
                              }`}
                            >
                              {st}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
