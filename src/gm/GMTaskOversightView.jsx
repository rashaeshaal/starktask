import React, { useState, useMemo } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  Kanban, Table2, List, Calendar as CalendarIcon, Search, X, PlusCircle
} from 'lucide-react';
import { PriorityBadge } from '../components/ui/EnterpriseUI';
import { getTodayDateString } from '../dateUtils';

function normalizeStatus(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'done' || s === 'completed' || s === 'approved') return 'done';
  if (['review', 'awaiting_review', 'pending review', 'pending_review', 'pending approval'].includes(s)) return 'review';
  if (s === 'in_progress' || s === 'in progress' || s === 'doing') return 'in_progress';
  if (s === 'blocked' || s === 'returned') return 'todo';
  return 'todo';
}

const statusStyles = {
  todo: { label: 'To Do', badge: 'bg-slate-100 text-slate-700', card: 'bg-slate-50 border-slate-200' },
  in_progress: { label: 'In Progress', badge: 'bg-emerald-100 text-emerald-800', card: 'bg-emerald-50 border-emerald-200' },
  review: { label: 'Review', badge: 'bg-amber-100 text-amber-800', card: 'bg-amber-50 border-amber-200' },
  done: { label: 'Done', badge: 'bg-sky-100 text-sky-800', card: 'bg-sky-50 border-sky-200' }
};

function StatusBadge({ status }) {
  const style = statusStyles[normalizeStatus(status)];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${style.badge}`}>{style.label}</span>;
}

function scheduleDate(task) {
  const value = task.deadlineDate || task.dueDate || task.startDate || task.taskDate || task.date || task.createdAt;
  return value?.toDate ? getTodayDateString(value.toDate()) : String(value || '').slice(0, 10);
}

function dueDate(task) {
  const value = task.deadlineDate || task.dueDate;
  return value?.toDate ? getTodayDateString(value.toDate()) : String(value || '').slice(0, 10);
}

function formatScheduleDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'No date';
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)));
}

export default function GMTaskOversightView({
  hideMetrics = false,
  tasks = [],
  loadState = 'ready',
  currentUser = null,
  departments = [],
  employees = [],
  crossDeptOnly = false,
  myScheduleOnly = false,
  onOpenAssignModal,
  onOpenCreateModal,
  onUpdateStatus,
  onEditSchedule,
  onDeleteSchedule
}) {
  const [scheduleTab, setScheduleTab] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [viewMode, setViewMode] = useState('kanban');
  const [dateFilter, setDateFilter] = useState(getTodayDateString);
  const [planMonth, setPlanMonth] = useState(() => getTodayDateString().slice(0, 7));
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);
  const [draggedTask, setDraggedTask] = useState(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [summaryFilter, setSummaryFilter] = useState('all');
  const today = getTodayDateString();
  const isOverdue = task => Boolean(dueDate(task) && dueDate(task) < today && normalizeStatus(task.status) !== 'done');

  const myIds = useMemo(() => new Set(
    [currentUser?.id, currentUser?.uid, currentUser?.employeeId].filter(Boolean).map(String)
  ), [currentUser]);

  const roleLower = String(currentUser?.role || currentUser?.designation || '').toLowerCase();
  const isDirectorOps =
    roleLower.includes('director operations') ||
    roleLower.includes('executive director') ||
    roleLower.includes('general manager');

  const teamIds = useMemo(() => {
    const ids = new Set();
    employees.forEach(emp => {
      const mgr = String(emp.reportingManagerId || emp.managerId || '');
      if (mgr && myIds.has(mgr)) {
        [emp.id, emp.uid, emp.employeeId].filter(Boolean).forEach(id => ids.add(String(id)));
      }
    });
    return ids;
  }, [employees, myIds]);

  const tabTasks = useMemo(() => {
    return tasks.filter((t) => {
      const assigneeIds = [
        t.assigneeId,
        t.assignedTo,
        t.assignedToId,
        ...(Array.isArray(t.assigneeIds) ? t.assigneeIds : [])
      ].filter(Boolean).map(String);
      const assignerIds = [t.assignedById, t.createdById, t.assignedBy].filter(Boolean).map(String);

      const isMine = assigneeIds.some(id => myIds.has(id));
      const isAssignedByMe = assignerIds.some(id => myIds.has(id));
      const isTeam = assigneeIds.some(id => teamIds.has(id));

      if (myScheduleOnly) return isMine;
      if (!isMine && !(assigneeIds.length === 0 && isAssignedByMe)) {
        return false;
      }
      return true;
    });
  }, [tasks, myIds, teamIds, isDirectorOps, scheduleTab, myScheduleOnly]);

  const filteredTasks = useMemo(() => {
    return tabTasks.filter((t) => {
      if (crossDeptOnly && !t.isCrossDepartment && !t.crossDepartment) return false;
      if (deptFilter !== 'all') {
        const tDept = String(t.departmentId || t.department || '').toLowerCase();
        if (tDept !== deptFilter.toLowerCase()) return false;
      }
      if (employeeFilter !== 'all') {
        const tEmp = String(t.assignedToId || t.assigneeId || t.assignedTo || '');
        if (tEmp !== employeeFilter) return false;
      }
      if (statusFilter !== 'all' && normalizeStatus(t.status) !== statusFilter) return false;
      if (summaryFilter === 'today' && dueDate(t) !== today) return false;
      if (summaryFilter === 'overdue' && !isOverdue(t)) return false;
      if (summaryFilter === 'completed' && normalizeStatus(t.status) !== 'done') return false;
      if (priorityFilter !== 'all' && String(t.priority || '').toLowerCase() !== priorityFilter) return false;
      if (dateFilter) {
        const dVal = t.deadlineDate || t.dueDate || t.startDate || t.taskDate || t.date || t.createdAt;
        const dStr = dVal?.toDate
          ? dVal.toDate().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
          : String(dVal || '').slice(0, 10);
        if (dStr !== dateFilter) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${t.title || ''} ${t.assigneeName || ''} ${t.department || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tabTasks, crossDeptOnly, deptFilter, employeeFilter, statusFilter, priorityFilter, dateFilter, search, summaryFilter, today]);

  const columns = [
    { id: 'todo', label: 'To Do', color: 'border-slate-400' },
    { id: 'in_progress', label: 'In Progress', color: 'border-emerald-500' },
    { id: 'review', label: 'Review', color: 'border-amber-400' },
    { id: 'done', label: 'Done', color: 'border-sky-500' }
  ];

  const moveTask = async (task, status) => {
    if (savingStatus || normalizeStatus(task.status) === status) return;
    setStatusError('');
    setSavingStatus(true);
    try {
      if (onUpdateStatus) {
        await onUpdateStatus(task, status);
      } else {
        await updateDoc(doc(db, 'tasks', task.id), { status, lastUpdated: new Date().toISOString() });
      }
      setSelectedTask(current => current?.id === task.id ? { ...current, status } : current);
    } catch (error) {
      setStatusError(error?.message || 'Could not update the schedule status. Please try again.');
    } finally {
      setSavingStatus(false);
    }
  };

  const canManageSchedule = task => task && !task.isWorkLog && !task.selfLogged && [task.createdById, task.assignedById].filter(Boolean).some(id => myIds.has(String(id))) && ![task.assigneeId, task.assignedTo, task.assignedToId, ...(Array.isArray(task.assigneeIds) ? task.assigneeIds : [])].filter(Boolean).some(id => !myIds.has(String(id)));

  const deleteSchedule = async () => {
    if (!onDeleteSchedule || !window.confirm('Delete this schedule? This cannot be undone.')) return;
    setStatusError('');
    setDeleting(true);
    try {
      await onDeleteSchedule(selectedTask);
      setSelectedTask(null);
    } catch (error) {
      setStatusError(error?.message || 'Could not delete the schedule. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const statusControl = task => <select aria-label={`Status for ${task.title}`} value={normalizeStatus(task.status)} disabled={savingStatus} onClick={event => event.stopPropagation()} onChange={event => { event.stopPropagation(); moveTask(task, event.target.value); }} className={`min-h-11 max-w-full rounded-lg border border-transparent px-2 text-xs font-semibold ${statusStyles[normalizeStatus(task.status)].badge}`}>{columns.map(col => <option key={col.id} value={col.id}>{col.label}</option>)}</select>;
  const dateLabel = task => <span className={isOverdue(task) ? 'font-semibold text-red-700' : 'text-slate-500'}>{formatScheduleDate(dueDate(task))}</span>;
  const scheduleCard = task => <div key={task.id} className="rounded-xl border border-slate-200 bg-white p-3"><button type="button" onClick={() => setSelectedTask(task)} className="min-h-11 w-full text-left text-sm font-semibold text-[#142444]">{task.title}</button><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><PriorityBadge priority={task.priority} />{statusControl(task)}</div><div className="mt-2 text-xs">Due {dateLabel(task)}</div></div>;

  return (
    <div className="space-y-4">
      {!hideMetrics && <div className="grid grid-cols-4 gap-2 sm:gap-3">{[['all', 'All', tabTasks.length], ['today', 'Due today', tabTasks.filter(t => dueDate(t) === today).length], ['overdue', 'Overdue', tabTasks.filter(isOverdue).length], ['completed', 'Completed', tabTasks.filter(t => normalizeStatus(t.status) === 'done').length]].map(([id, label, count]) => <button type="button" key={id} aria-pressed={summaryFilter === id} onClick={() => { setSummaryFilter(id); setDateFilter(''); setStatusFilter('all'); }} className={`min-w-0 min-h-16 rounded-xl border bg-white px-2 py-2 text-left sm:px-4 ${summaryFilter === id ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200'}`}><div className="text-[10px] sm:text-xs text-slate-500">{label}</div><div className={`text-lg sm:text-xl font-bold ${id === 'overdue' && count ? 'text-red-700' : 'text-[#142444]'}`}>{count}</div></button>)}</div>}
      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full xl:w-auto min-w-0">
          <div className="relative col-span-2 sm:col-span-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search schedules..."
              aria-label="Search schedules"
              className="min-h-11 w-full sm:w-48 pl-9 pr-3 text-sm bg-[#F3F6FA] border border-[#E2E8F0] rounded-xl"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-w-0 min-h-11 px-3 text-sm border border-[#E2E8F0] rounded-xl bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="review">Review</option>
            <option value="done">Done</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            className="min-w-0 min-h-11 px-3 text-sm border border-[#E2E8F0] rounded-xl bg-white"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <input
            type="date"
            aria-label="Filter schedule by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="col-span-2 sm:col-span-1 min-w-0 w-full sm:w-auto min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#142444]"
          />
        </div>

        <div className="flex items-center justify-between gap-2 w-full xl:w-auto">
          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] p-1">
            {[
              { id: 'month_plan', icon: CalendarIcon, label: 'Calendar' },
              { id: 'kanban', icon: Kanban, label: 'Board' },
              { id: 'table', icon: Table2, label: 'Table' },
              { id: 'list', icon: List, label: 'List' }
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => { if (m.id === 'month_plan' && viewMode !== 'month_plan') setPlanMonth(getTodayDateString().slice(0, 7)); setViewMode(m.id); }}
                  title={m.label}
                  aria-label={`${m.label} view`}
                  aria-pressed={viewMode === m.id}
                  className={`grid h-11 w-11 place-items-center rounded-lg text-xs ${
                    viewMode === m.id ? 'bg-[#14283F] text-white' : 'text-[#64748B]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onOpenCreateModal?.()}
            className="fixed z-40 bottom-20 right-4 md:static inline-flex min-h-11 items-center justify-center gap-2 px-4 rounded-full md:rounded-xl bg-[#0877C9] text-white text-sm font-semibold shadow-lg md:shadow-none"
          >
            <PlusCircle className="w-3.5 h-3.5" /> Add Schedule
          </button>
        </div>
      </div>

      {loadState === 'loading' && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading schedulesâ€¦</div>}
      {loadState === 'error' && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">Some schedules could not be loaded. Check your connection and refresh the page.</div>}
      {loadState !== 'loading' && viewMode === 'month_plan' && (() => {
        const [yr, mo] = planMonth.split('-').map(Number);
        const daysInMonth = new Date(yr, mo, 0).getDate();
        const dates = Array.from({ length: daysInMonth }, (_, i) => {
          const d = String(i + 1).padStart(2, '0');
          return `${planMonth}-${d}`;
        });
        return (
          <div className="bg-white border border-[#E5ECE7] rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-bold text-[#17251E]">1-Month Schedule Plan</div>
              <input
                type="month"
                value={planMonth}
                onChange={(e) => setPlanMonth(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#E5ECE7] rounded-xl bg-[#F5F7F6] font-semibold"
              />
            </div>
            <div className="flex flex-wrap gap-1.5" aria-label="Schedule status colors">
              {columns.map(col => <StatusBadge key={col.id} status={col.id} />)}
            </div>
            <div className="md:hidden space-y-3">
              {dates.map(iso => {
                const dayTasks = filteredTasks.filter(t => scheduleDate(t) === iso);
                return dayTasks.length ? <section key={iso}><h3 className="mb-2 text-xs font-semibold text-slate-600">{formatScheduleDate(iso)}{iso === today ? ' Â· Today' : ''}</h3><div className="space-y-2">{dayTasks.map(scheduleCard)}</div></section> : null;
              })}
              {!filteredTasks.some(t => scheduleDate(t).startsWith(planMonth)) && <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">No schedules for this month with the current filters.</p>}
            </div>
            <div className="hidden md:grid grid-cols-7 gap-2.5">
              {dates.map((iso) => {
                const dayTasks = filteredTasks.filter((t) => (t.dueDate || t.taskDate || '').slice(0, 10) === iso);
                return (
                  <div key={iso} className={`p-2.5 rounded-xl border flex flex-col justify-between min-h-[96px] ${iso === getTodayDateString() ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-500' : 'border-[#E5ECE7] bg-[#F5F7F6]/60'}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-[#17251E]">{iso.slice(8)}{iso === getTodayDateString() && <span className="ml-1 text-[10px] text-sky-700">Today</span>}</span>
                      <button
                        type="button"
                        onClick={() => onOpenCreateModal?.({ dueDate: iso })}
                        className="text-[10px] font-semibold text-[#087F8C] hover:underline"
                      >
                        + Add
                      </button>
                    </div>
                    <div className="space-y-1">
                      {dayTasks.length === 0 ? (
                        <div className="text-[10px] text-[#718078]">No schedules</div>
                      ) : (
                        dayTasks.slice(0, 2).map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setSelectedTask(t)}
                            title={`${t.title} â€” ${statusStyles[normalizeStatus(t.status)].label}`}
                            className={`w-full text-left px-1.5 py-1 rounded border text-[10px] font-semibold truncate ${statusStyles[normalizeStatus(t.status)].card} ${statusStyles[normalizeStatus(t.status)].badge}`}
                          >
                            {t.title}
                          </button>
                        ))
                      )}
                      {dayTasks.length > 2 && (
                        <div className="text-[10px] text-[#718078]">+{dayTasks.length - 2} more</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {statusError && <div role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{statusError}</div>}
      {/* Views */}
      {loadState !== 'loading' && viewMode === 'kanban' && (
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-3 md:grid md:grid-cols-2 xl:grid-cols-4 md:overflow-visible">
          {columns.map((col) => {
            const colTasks = filteredTasks.filter((t) => normalizeStatus(t.status) === col.id);
            return (
              <div key={col.id} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (draggedTask) moveTask(draggedTask, col.id); setDraggedTask(null); }} className="w-[85%] max-w-[320px] shrink-0 snap-start md:w-auto md:max-w-none bg-white border border-[#E2E8F0] rounded-2xl p-3.5">
                <div className={`pb-2 mb-3 border-b-2 ${col.color} flex items-center justify-between`}>
                  <StatusBadge status={col.id} />
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusStyles[col.id].badge}`}>{colTasks.length}</span>
                </div>
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                  {colTasks.length === 0 ? (
                    <div className="text-xs text-[#64748B] text-center py-6 border border-dashed border-[#E2E8F0] rounded-xl">
                      No schedules
                    </div>
                  ) : (
                    colTasks.map((t) => (
                      <button
                        key={t.id}
                        draggable={!savingStatus}
                        onDragStart={() => setDraggedTask(t)}
                        onDragEnd={() => setDraggedTask(null)}
                        onClick={() => setSelectedTask(t)}
                        className={`w-full text-left p-3 rounded-xl border ${statusStyles[col.id].card} hover:brightness-95 transition-all`}
                      >
                        <div className="text-xs font-semibold text-[#172B40] line-clamp-2">{t.title}</div>
                        <div className="text-[11px] text-[#64748B] mt-1">
                          {dateLabel(t)}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loadState !== 'loading' && viewMode === 'table' && (
        <div>
          <div className="space-y-2 md:hidden">{filteredTasks.length ? filteredTasks.map(scheduleCard) : <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No schedules match the current filters.</p>}</div>
          <div className="hidden md:block bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Schedule</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#64748B]">
                      No schedules match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedTask(t)}
                      className="hover:bg-[#F3F6FA]/60 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-semibold text-[#172B40]">{t.title}</td>
                      <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                      <td className="px-4 py-3">{dateLabel(t)}</td>
                      <td className="px-4 py-3">{statusControl(t)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {loadState !== 'loading' && (viewMode === 'list' || viewMode === 'calendar') && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2">
          {filteredTasks.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-6">No schedules to display.</p>
          ) : (
            filteredTasks.map((t) => (
              <div
                key={t.id}
                onClick={() => setSelectedTask(t)}
                className="p-3 rounded-xl bg-[#F3F6FA] hover:bg-emerald-50/40 flex items-center justify-between text-xs cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-[#172B40]">{t.title}</div>
                </div>
                <div className="text-right">
                  <div className="font-medium">{dateLabel(t)}</div>
                  <div className="mt-1"><StatusBadge status={t.status} /></div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Task Detail Drawer */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35">
          <div className="w-full max-w-md bg-white h-full p-6 overflow-y-auto shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <h3 className="text-base font-bold text-[#172B40]">{selectedTask.title}</h3>
                <p className="text-xs text-[#64748B] mt-1">
                  {selectedTask.priority || 'Medium'} priority
                </p>
              </div>
              <button onClick={() => setSelectedTask(null)} className="p-1.5 rounded-lg hover:bg-[#F3F6FA]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {statusError && <div role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{statusError}</div>}
              {canManageSchedule(selectedTask) && (onEditSchedule || onDeleteSchedule) && <div className="flex gap-2">{onEditSchedule && <button type="button" onClick={() => { onEditSchedule(selectedTask); setSelectedTask(null); }} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-700">Edit schedule</button>}{onDeleteSchedule && <button type="button" disabled={deleting} onClick={deleteSchedule} className="rounded-lg border border-red-200 px-3 py-2 font-semibold text-red-700 disabled:opacity-50">{deleting ? 'Deletingâ€¦' : 'Delete schedule'}</button>}</div>}
              <div>
                <span className="font-semibold text-[#64748B]">Description:</span>
                <p className="text-[#172B40] mt-1">{selectedTask.description || 'No description provided.'}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 bg-[#F3F6FA] p-3 rounded-xl">
                <div>
                  <div className="text-[#64748B]">Status</div>
                  <select aria-label="Schedule status" value={normalizeStatus(selectedTask.status)} disabled={savingStatus} onChange={event => moveTask(selectedTask, event.target.value)} className={`mt-1 w-full rounded border border-slate-300 p-1 font-semibold ${statusStyles[normalizeStatus(selectedTask.status)].badge}`}>{columns.map(col => <option key={col.id} value={col.id}>{col.label}</option>)}</select>
                </div>
                <div>
                  <div className="text-[#64748B]">Due Date</div>
                  <div className="font-semibold">{dateLabel(selectedTask)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
