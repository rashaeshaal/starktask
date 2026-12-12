import React, { useState, useMemo } from 'react';
import {
  CheckCircle2, Clock, AlertCircle, ClipboardList, TrendingUp,
  Search, X, Send, Save, Lock, AlertTriangle, Bell, User
} from 'lucide-react';
import { getTodayDateString, isBusinessDateLocked } from '../dateUtils';
import { StatCard, StatusBadge, PriorityBadge } from '../components/ui/EnterpriseUI';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function isDone(status) {
  const s = String(status || '').toLowerCase();
  return s === 'done' || s === 'completed' || s === 'approved';
}

export function EmployeeDashboardView({
  currentUser,
  myTasks = [],
  todayLog,
  onNavigate
}) {
  const todayStr = getTodayDateString();
  const isLocked = isBusinessDateLocked(todayStr);
  const name = currentUser?.name || currentUser?.employeeName || 'Employee';

  const stats = useMemo(() => {
    const total = myTasks.length;
    const completed = myTasks.filter((t) => isDone(t.status)).length;
    const inProgress = myTasks.filter((t) =>
      ['in_progress', 'in progress', 'doing', 'accepted'].includes(String(t.status || '').toLowerCase())
    ).length;
    const overdue = myTasks.filter(
      (t) => !isDone(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
    ).length;
    const todo = Math.max(0, total - completed - inProgress);
    return { total, todo, inProgress, completed, overdue };
  }, [myTasks, todayStr]);

  const todaysPriorities = useMemo(
    () => myTasks.filter((t) => !isDone(t.status) && (t.dueDate || '').slice(0, 10) === todayStr),
    [myTasks, todayStr]
  );

  const logStatus = isLocked
    ? 'Locked (11:59 PM IST)'
    : todayLog?.status === 'submitted'
      ? 'Submitted'
      : todayLog?.status === 'draft'
        ? 'Draft'
        : 'Not Started';

  return (
    <div className="space-y-5">
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172B40]">
            {getGreeting()}, {name}
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            {currentUser?.role || 'Employee'} · {currentUser?.department || currentUser?.departmentId || 'Department'} · {todayStr}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('emp_tasks')}
            className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold hover:bg-[#F3F6FA]"
          >
            View My Schedule
          </button>
          <button
            onClick={() => onNavigate('emp_today')}
            className="px-3.5 py-2 rounded-xl bg-[#087F8C] text-white text-xs font-semibold hover:bg-[#1D3854]"
          >
            Update Today's Work
          </button>
          <button
            onClick={() => onNavigate('emp_daily_log')}
            className="px-3.5 py-2 rounded-xl bg-[#14283F] text-white text-xs font-semibold hover:bg-[#1D3854]"
          >
            Submit Daily Work Log
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard label="Total Assigned" value={stats.total} icon={ClipboardList} tone="navy" onClick={() => onNavigate('emp_tasks')} />
        <StatCard label="To Do" value={stats.todo} icon={Clock} tone="warning" onClick={() => onNavigate('emp_tasks')} />
        <StatCard label="In Progress" value={stats.inProgress} icon={TrendingUp} tone="teal" onClick={() => onNavigate('emp_board')} />
        <StatCard label="Completed" value={stats.completed} icon={CheckCircle2} tone="success" onClick={() => onNavigate('emp_tasks')} />
        <StatCard label="Overdue" value={stats.overdue} icon={AlertCircle} tone="danger" onClick={() => onNavigate('emp_today')} />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#172B40]">Today's Priorities</h3>
            <button onClick={() => onNavigate('emp_today')} className="text-xs font-semibold text-[#087F8C]">
              Open Planner
            </button>
          </div>
          {todaysPriorities.length === 0 ? (
            <p className="text-xs text-[#64748B]">No pending tasks due today.</p>
          ) : (
            <div className="space-y-2">
              {todaysPriorities.slice(0, 5).map((t) => (
                <div key={t.id} className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between text-xs">
                  <span className="font-semibold text-[#172B40]">{t.title}</span>
                  <StatusBadge status={t.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#172B40] mb-2">Daily Work Log Status</h3>
            <p className="text-xs text-[#64748B]">
              Today ({todayStr}) status: <span className="font-bold text-[#172B40]">{logStatus}</span>
            </p>
          </div>
          <button
            onClick={() => onNavigate('emp_daily_log')}
            className="mt-4 w-full py-2 rounded-xl bg-[#14283F] text-white text-xs font-semibold"
          >
            {todayLog?.status === 'submitted' ? 'View Submitted Log' : 'Open Daily Work Log'}
          </button>
        </div>
      </section>
    </div>
  );
}

export function EmployeeMyTasksView({ myTasks = [], onUpdateTaskStatus }) {
  const [statusTab, setStatusTab] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);
  const todayStr = getTodayDateString();

  const filtered = useMemo(() => {
    return myTasks.filter((t) => {
      const s = String(t.status || 'assigned').toLowerCase();
      if (statusTab === 'overdue') {
        if (isDone(s) || !t.dueDate || t.dueDate.slice(0, 10) >= todayStr) return false;
      } else if (statusTab !== 'all' && s !== statusTab) {
        return false;
      }
      if (search.trim() && !`${t.title || ''} ${t.description || ''}`.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [myTasks, statusTab, search, todayStr]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 bg-[#F3F6FA] p-1 rounded-xl">
          {['all', 'assigned', 'accepted', 'in_progress', 'under_review', 'completed', 'overdue'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusTab(tab)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                statusTab === tab ? 'bg-[#14283F] text-white' : 'text-[#64748B]'
              }`}
            >
              {tab.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search my tasks..."
            className="pl-9 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-xl bg-[#F3F6FA]"
          />
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 font-semibold">Task</th>
                <th className="px-4 py-3 font-semibold">Assigned By</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold">Deadline</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                    No tasks found.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} onClick={() => setSelectedTask(t)} className="hover:bg-[#F3F6FA]/60 cursor-pointer">
                    <td className="px-4 py-3 font-semibold text-[#172B40]">{t.title}</td>
                    <td className="px-4 py-3 text-[#64748B]">{t.assignedByName || 'Manager'}</td>
                    <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                    <td className="px-4 py-3 text-[#64748B]">{t.dueDate?.slice(0, 10) || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35">
          <div className="w-full max-w-md bg-white h-full p-6 overflow-y-auto shadow-xl space-y-4">
            <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#172B40]">{selectedTask.title}</h3>
                <p className="text-xs text-[#64748B] mt-0.5">Assigned by {selectedTask.assignedByName || 'Manager'}</p>
              </div>
              <button onClick={() => setSelectedTask(null)} className="p-1 rounded-lg hover:bg-[#F3F6FA]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#172B40]">{selectedTask.description || 'No description.'}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                onClick={() => {
                  onUpdateTaskStatus?.(selectedTask.id, 'accepted');
                  setSelectedTask(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#087F8C] text-white text-xs font-semibold"
              >
                Accept Task
              </button>
              <button
                onClick={() => {
                  onUpdateTaskStatus?.(selectedTask.id, 'in_progress');
                  setSelectedTask(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#14283F] text-white text-xs font-semibold"
              >
                Start Work
              </button>
              <button
                onClick={() => {
                  onUpdateTaskStatus?.(selectedTask.id, 'under_review');
                  setSelectedTask(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                Submit for Review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function EmployeeTodaysWorkView({ myTasks = [], onUpdateTaskStatus }) {
  const todayStr = getTodayDateString();
  const dueToday = myTasks.filter((t) => (t.dueDate || '').slice(0, 10) === todayStr);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3">
      <h3 className="text-sm font-bold text-[#172B40]">Today's Work Planner ({todayStr})</h3>
      {dueToday.length === 0 ? (
        <p className="text-xs text-[#64748B]">No tasks scheduled for today.</p>
      ) : (
        dueToday.map((t) => (
          <div key={t.id} className="p-3.5 rounded-xl bg-[#F3F6FA] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#172B40]">{t.title}</div>
              <div className="text-[11px] text-[#64748B]">{t.priority || 'Normal'} · {t.status || 'assigned'}</div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => onUpdateTaskStatus?.(t.id, 'in_progress')}
                className="px-3 py-1 rounded-lg bg-[#14283F] text-white text-xs font-semibold"
              >
                Start
              </button>
              <button
                onClick={() => onUpdateTaskStatus?.(t.id, 'under_review')}
                className="px-3 py-1 rounded-lg bg-[#087F8C] text-white text-xs font-semibold"
              >
                Submit for Review
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function EmployeeWorkBoardView({ myTasks = [], onUpdateTaskStatus }) {
  const cols = [
    { id: 'assigned', label: 'Assigned' },
    { id: 'accepted', label: 'Accepted' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'on_hold', label: 'On Hold' },
    { id: 'under_review', label: 'Under Review' },
    { id: 'completed', label: 'Completed' }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
      {cols.map((col) => {
        const items = myTasks.filter((t) => String(t.status || 'assigned').toLowerCase() === col.id);
        return (
          <div key={col.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-3">
            <div className="text-xs font-bold text-[#172B40] pb-2 mb-2 border-b border-[#E2E8F0] flex justify-between">
              <span>{col.label}</span>
              <span className="text-[#64748B]">{items.length}</span>
            </div>
            <div className="space-y-2">
              {items.map((t) => (
                <div key={t.id} className="p-2.5 rounded-xl bg-[#F3F6FA] text-xs space-y-1.5">
                  <div className="font-semibold text-[#172B40]">{t.title}</div>
                  <div className="text-[11px] text-[#64748B]">{t.dueDate?.slice(0, 10) || '—'}</div>
                  {col.id !== 'completed' && col.id !== 'under_review' && (
                    <button
                      onClick={() => onUpdateTaskStatus?.(t.id, col.id === 'assigned' ? 'in_progress' : 'under_review')}
                      className="text-[11px] font-semibold text-[#087F8C] hover:underline"
                    >
                      {col.id === 'assigned' ? 'Start Work →' : 'Submit Review →'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function EmployeeDailyWorkLogView({ todayLog, onSaveLog }) {
  const todayStr = getTodayDateString();
  const isLocked = isBusinessDateLocked(todayStr);
  const [form, setForm] = useState({
    completedWork: todayLog?.completedWork || '',
    inProgressWork: todayLog?.inProgressWork || '',
    pendingWork: todayLog?.pendingWork || '',
    blockers: todayLog?.blockers || '',
    notes: todayLog?.notes || ''
  });

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[#172B40]">Daily Work Log — {todayStr}</h3>
          <p className="text-xs text-[#64748B]">Locks automatically at 11:59 PM IST.</p>
        </div>
        {isLocked && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" /> Locked
          </span>
        )}
      </div>

      {[
        { key: 'completedWork', label: 'Work Completed' },
        { key: 'inProgressWork', label: 'Work In Progress' },
        { key: 'pendingWork', label: 'Pending Work' },
        { key: 'blockers', label: 'Blockers' },
        { key: 'notes', label: 'Additional Notes' }
      ].map((f) => (
        <div key={f.key}>
          <label className="block text-xs font-semibold text-[#172B40] mb-1">{f.label}</label>
          <textarea
            rows={2}
            disabled={isLocked}
            value={form[f.key]}
            onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl bg-[#F3F6FA] disabled:opacity-60"
          />
        </div>
      ))}

      {!isLocked && (
        <div className="flex gap-2 pt-2">
          <button
            onClick={() => onSaveLog?.({ ...form, status: 'draft', workDate: todayStr })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            onClick={() => onSaveLog?.({ ...form, status: 'submitted', workDate: todayStr })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14283F] text-white text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" /> Submit Daily Work Log
          </button>
        </div>
      )}
    </div>
  );
}

export function EmployeeMyReportsView({ logs = [] }) {
  const [tab, setTab] = useState('daily');
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
      <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] p-1">
        {['daily', 'weekly', 'monthly'].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
              tab === t ? 'bg-[#14283F] text-white' : 'text-[#64748B]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      {logs.length === 0 ? (
        <p className="text-xs text-[#64748B]">No {tab} reports submitted yet.</p>
      ) : (
        <div className="space-y-2">
          {logs.map((l) => (
            <div key={l.id} className="p-3 rounded-xl bg-[#F3F6FA] text-xs flex justify-between">
              <span className="font-semibold text-[#172B40]">{l.workDate || 'Report'}</span>
              <StatusBadge status={l.status || 'submitted'} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmployeeBlockersView({ blockers = [], onRaiseBlocker }) {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onRaiseBlocker?.({ title, description: desc, status: 'open', createdAt: new Date().toISOString() });
    setTitle('');
    setDesc('');
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <form onSubmit={handleSubmit} className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172B40] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#D99A27]" /> Raise a Blocker
        </h3>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Blocker title..."
          className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl"
        />
        <textarea
          rows={2}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Describe the issue and help required..."
          className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl"
        />
        <button type="submit" className="px-4 py-2 rounded-xl bg-[#14283F] text-white text-xs font-semibold">
          Submit Blocker
        </button>
      </form>

      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-2">
        {blockers.length === 0 ? (
          <p className="text-xs text-[#64748B]">No blockers raised.</p>
        ) : (
          blockers.map((b, i) => (
            <div key={b.id || i} className="p-3 rounded-xl bg-[#F3F6FA] text-xs flex justify-between">
              <span className="font-semibold text-[#172B40]">{b.title}</span>
              <StatusBadge status={b.status || 'open'} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function EmployeeNotificationsView({ notifications = [] }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-2">
      <h3 className="text-sm font-bold text-[#172B40] flex items-center gap-2 mb-2">
        <Bell className="w-4 h-4 text-[#087F8C]" /> Notifications
      </h3>
      {notifications.length === 0 ? (
        <p className="text-xs text-[#64748B]">No new notifications.</p>
      ) : (
        notifications.map((n, i) => (
          <div key={n.id || i} className="p-3 rounded-xl bg-[#F3F6FA] text-xs">
            <div className="font-semibold text-[#172B40]">{n.title || n.message || 'Update'}</div>
          </div>
        ))
      )}
    </div>
  );
}

export function EmployeeProfileView({ currentUser }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 max-w-xl space-y-3 text-xs">
      <h3 className="text-sm font-bold text-[#172B40] flex items-center gap-2">
        <User className="w-4 h-4 text-[#087F8C]" /> My Profile
      </h3>
      <div className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between">
        <span className="text-[#64748B]">Name</span>
        <span className="font-semibold text-[#172B40]">{currentUser?.name || currentUser?.employeeName}</span>
      </div>
      <div className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between">
        <span className="text-[#64748B]">Designation</span>
        <span className="font-semibold text-[#172B40]">{currentUser?.role || 'Employee'}</span>
      </div>
      <div className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between">
        <span className="text-[#64748B]">Department</span>
        <span className="font-semibold text-[#172B40]">{currentUser?.department || currentUser?.departmentId || '—'}</span>
      </div>
    </div>
  );
}
