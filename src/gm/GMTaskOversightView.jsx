import React, { useState, useMemo } from 'react';
import {
  Kanban, Table2, List, Calendar as CalendarIcon, Search, X, PlusCircle
} from 'lucide-react';
import { PriorityBadge } from '../components/ui/EnterpriseUI';

function normalizeStatus(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'done' || s === 'completed' || s === 'approved') return 'done';
  if (['review', 'awaiting_review', 'pending review', 'pending_review', 'pending approval'].includes(s)) return 'review';
  if (s === 'in_progress' || s === 'in progress' || s === 'doing') return 'in_progress';
  if (s === 'blocked' || s === 'returned') return 'blocked';
  return 'todo';
}

export default function GMTaskOversightView({
  tasks = [],
  currentUser = null,
  departments = [],
  employees = [],
  crossDeptOnly = false,
  onOpenAssignModal,
  onOpenCreateModal
}) {
  const [scheduleTab, setScheduleTab] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [viewMode, setViewMode] = useState('kanban');
  const [dateFilter, setDateFilter] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  const [planMonth, setPlanMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);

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

      if (!isDirectorOps && !isMine && !isAssignedByMe && !isTeam) {
        return false;
      }
      if (scheduleTab === 'mine') return isMine;
      if (scheduleTab === 'assigned_by_me') return isAssignedByMe;
      return true;
    });
  }, [tasks, myIds, teamIds, isDirectorOps, scheduleTab]);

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
      if (priorityFilter !== 'all' && String(t.priority || '').toLowerCase() !== priorityFilter) return false;
      if (dateFilter) {
        const dVal = t.deadlineDate || t.dueDate || t.taskDate || t.date || t.createdAt;
        const dStr = dVal?.toDate ? dVal.toDate().toISOString().slice(0, 10) : String(dVal || '').slice(0, 10);
        if (dStr !== dateFilter) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${t.title || ''} ${t.assigneeName || ''} ${t.department || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tabTasks, crossDeptOnly, deptFilter, employeeFilter, statusFilter, priorityFilter, dateFilter, search]);

  const columns = [
    { id: 'todo', label: 'To Do', color: 'border-slate-400' },
    { id: 'in_progress', label: 'In Progress', color: 'border-emerald-500' },
    { id: 'review', label: 'Pending Approval', color: 'border-amber-500' },
    { id: 'done', label: 'Done', color: 'border-sky-500' }
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#142444]">{viewMode === 'kanban' ? 'Schedule' : 'All Schedule'}</h2>
        <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
          {[
            { id: 'all', label: 'All' },
            { id: 'mine', label: 'My Schedule' },
            { id: 'assigned_by_me', label: 'Assigned by Me' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScheduleTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                scheduleTab === tab.id ? 'bg-[#14283F] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-3">{[['All tasks', tasks.length], ['Due today', tasks.filter(t => (t.deadlineDate || t.dueDate || '').slice(0, 10) === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })).length], ['Pending approval', tasks.filter(t => normalizeStatus(t.status) === 'review').length], ['Completed', tasks.filter(t => normalizeStatus(t.status) === 'done').length]].map(([label, count]) => <div key={label} className="min-w-24 rounded-xl border border-slate-200 bg-white px-4 py-3"><div className="text-xs text-slate-500">{label}</div><div className="text-xl font-bold">{count}</div></div>)}</div>
      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="pl-9 pr-3 py-1.5 text-xs bg-[#F3F6FA] border border-[#E2E8F0] rounded-xl w-48"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-xl bg-white"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-[#172B40] focus:outline-none"
          >
            <option value="all">All Employees</option>
            {employees.map((emp) => {
              const eid = emp.id || emp.uid || emp.employeeId;
              return (
                <option key={eid} value={eid}>
                  {emp.fullName || emp.name}
                </option>
              );
            })}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-xl bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="review">Review</option>
            <option value="done">Done</option>
            <option value="blocked">Blocked</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-xl bg-white"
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
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#142444]"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] p-1">
            {[
              { id: 'month_plan', icon: CalendarIcon, label: 'Month Plan' },
              { id: 'kanban', icon: Kanban, label: 'Kanban' },
              { id: 'table', icon: Table2, label: 'Table' },
              { id: 'list', icon: List, label: 'List' }
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setViewMode(m.id)}
                  title={m.label}
                  className={`p-1.5 rounded-lg text-xs ${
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#14283F] bg-white text-[#14283F] text-xs font-semibold"
          >
            <PlusCircle className="w-3.5 h-3.5" /> Add Schedule
          </button>
        </div>
      </div>

      {viewMode === 'month_plan' && (() => {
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
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
              {dates.map((iso) => {
                const dayTasks = filteredTasks.filter((t) => (t.dueDate || t.taskDate || '').slice(0, 10) === iso);
                return (
                  <div key={iso} className="p-2.5 rounded-xl border border-[#E5ECE7] bg-[#F5F7F6]/60 flex flex-col justify-between min-h-[96px]">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-[#17251E]">{iso.slice(8)}</span>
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
                        <div className="text-[10px] text-[#718078]">No tasks</div>
                      ) : (
                        dayTasks.slice(0, 2).map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setSelectedTask(t)}
                            className="w-full text-left px-1.5 py-1 rounded bg-white border border-[#E5ECE7] text-[10px] font-medium text-[#17251E] truncate"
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

      {/* Views */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {columns.map((col) => {
            const colTasks = filteredTasks.filter((t) => normalizeStatus(t.status) === col.id);
            return (
              <div key={col.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5">
                <div className={`pb-2 mb-3 border-b-2 ${col.color} flex items-center justify-between`}>
                  <span className="text-xs font-bold text-[#172B40]">{col.label}</span>
                  <span className="text-[11px] font-semibold text-[#64748B]">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                  {colTasks.length === 0 ? (
                    <div className="text-xs text-[#64748B] text-center py-6 border border-dashed border-[#E2E8F0] rounded-xl">
                      No tasks
                    </div>
                  ) : (
                    colTasks.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setSelectedTask(t)}
                        className="w-full text-left p-3 rounded-xl bg-[#F3F6FA] hover:bg-emerald-50/50 border border-transparent hover:border-[#087F8C]/30 transition-all"
                      >
                        <div className="text-xs font-semibold text-[#172B40] line-clamp-2">{t.title}</div>
                        <div className="text-[11px] text-[#64748B] mt-1">
                          {t.assignedToName || t.assigneeName || 'Unassigned'} · {(t.deadlineDate || t.dueDate || '').slice(0, 10) || 'No date'}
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

      {viewMode === 'table' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Task</th>
                  <th className="px-4 py-3 font-semibold">Assignee</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">
                      No tasks match the current filters.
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
                      <td className="px-4 py-3 text-[#64748B]">{t.assigneeName || 'Unassigned'}</td>
                      <td className="px-4 py-3 text-[#64748B]">{t.department || t.departmentId || '—'}</td>
                      <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                      <td className="px-4 py-3 text-[#64748B]">{t.dueDate?.slice(0, 10) || '—'}</td>
                      <td className="px-4 py-3 capitalize">{t.status || 'todo'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(viewMode === 'list' || viewMode === 'calendar') && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2">
          {filteredTasks.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-6">No tasks to display.</p>
          ) : (
            filteredTasks.map((t) => (
              <div
                key={t.id}
                onClick={() => setSelectedTask(t)}
                className="p-3 rounded-xl bg-[#F3F6FA] hover:bg-emerald-50/40 flex items-center justify-between text-xs cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-[#172B40]">{t.title}</div>
                  <div className="text-[#64748B]">
                    {t.assigneeName || 'Unassigned'} · {t.department || t.departmentId || 'General'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-medium text-[#172B40]">{t.dueDate?.slice(0, 10) || 'No due date'}</div>
                  <div className="text-[#64748B] capitalize">{t.status || 'todo'}</div>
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
                  {selectedTask.department || selectedTask.departmentId || 'General'} · {selectedTask.priority || 'Medium'}
                </p>
              </div>
              <button onClick={() => setSelectedTask(null)} className="p-1.5 rounded-lg hover:bg-[#F3F6FA]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <span className="font-semibold text-[#64748B]">Description:</span>
                <p className="text-[#172B40] mt-1">{selectedTask.description || 'No description provided.'}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 bg-[#F3F6FA] p-3 rounded-xl">
                <div>
                  <div className="text-[#64748B]">Assignee</div>
                  <div className="font-semibold text-[#172B40]">{selectedTask.assigneeName || 'Unassigned'}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">Status</div>
                  <div className="font-semibold text-[#172B40] capitalize">{selectedTask.status || 'todo'}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">Due Date</div>
                  <div className="font-semibold text-[#172B40]">{selectedTask.dueDate?.slice(0, 10) || '—'}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">Assigned By</div>
                  <div className="font-semibold text-[#172B40]">{selectedTask.assignedByName || 'Manager'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
