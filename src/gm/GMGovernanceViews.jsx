import React, { useState, useMemo } from 'react';
import { Award, Calendar, Activity, Bell, User, Settings } from 'lucide-react';
import { getTodayDateString } from '../dateUtils';

function isDone(status) {
  const s = String(status || '').toLowerCase();
  return s === 'done' || s === 'completed' || s === 'approved';
}

export function GMScorecardsView({ departments = [], tasks = [] }) {
  const todayStr = getTodayDateString();
  const rows = useMemo(() => {
    return departments.map((d) => {
      const deptTasks = tasks.filter(
        (t) => String(t.departmentId || t.department || '').toLowerCase() === String(d.id || '').toLowerCase()
      );
      const completed = deptTasks.filter((t) => isDone(t.status)).length;
      const overdue = deptTasks.filter(
        (t) => !isDone(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
      ).length;
      const rate = deptTasks.length ? Math.round((completed / deptTasks.length) * 100) : 0;
      return { id: d.id, name: d.name, total: deptTasks.length, completed, overdue, rate };
    });
  }, [departments, tasks, todayStr]);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
      <div className="p-4 border-b border-[#E2E8F0] flex items-center gap-2">
        <Award className="w-4 h-4 text-[#087F8C]" />
        <h3 className="text-sm font-bold text-[#172B40]">Department Scorecards</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
            <tr>
              <th className="px-4 py-3 font-semibold">Department</th>
              <th className="px-4 py-3 font-semibold">Total Tasks</th>
              <th className="px-4 py-3 font-semibold">Completed</th>
              <th className="px-4 py-3 font-semibold">Overdue</th>
              <th className="px-4 py-3 font-semibold">Completion Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-[#F3F6FA]/60">
                <td className="px-4 py-3 font-semibold text-[#172B40]">{r.name}</td>
                <td className="px-4 py-3">{r.total}</td>
                <td className="px-4 py-3 text-emerald-700 font-semibold">{r.completed}</td>
                <td className="px-4 py-3 text-rose-600 font-semibold">{r.overdue}</td>
                <td className="px-4 py-3 font-semibold">{r.rate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function GMCalendarView({ tasks = [] }) {
  const [mode, setMode] = useState('agenda');
  const upcoming = useMemo(
    () => tasks.filter((t) => t.dueDate).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))).slice(0, 20),
    [tasks]
  );

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#172B40] flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#087F8C]" /> Management Calendar
        </h3>
        <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] p-1">
          {['month', 'week', 'agenda'].map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                mode === m ? 'bg-[#14283F] text-white' : 'text-[#64748B]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {upcoming.length === 0 ? (
        <p className="text-xs text-[#64748B]">No scheduled deadlines found.</p>
      ) : (
        <div className="space-y-2">
          {upcoming.map((t) => (
            <div key={t.id} className="p-3 rounded-xl bg-[#F3F6FA] flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-[#172B40]">{t.title}</div>
                <div className="text-[#64748B]">
                  {t.department || t.departmentId || 'General'} · {t.assigneeName || 'Unassigned'}
                </div>
              </div>
              <span className="font-semibold text-[#14283F]">{t.dueDate?.slice(0, 10)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GMAuditHistoryView({ tasks = [] }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
      <h3 className="text-sm font-bold text-[#172B40] mb-4 flex items-center gap-2">
        <Activity className="w-4 h-4 text-[#087F8C]" /> Activity & Audit History
      </h3>
      {tasks.length === 0 ? (
        <p className="text-xs text-[#64748B]">No recorded activity yet.</p>
      ) : (
        <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
          {tasks.slice(0, 25).map((t) => (
            <div key={t.id} className="p-3 rounded-xl bg-[#F3F6FA] text-xs flex justify-between gap-3">
              <div>
                <div className="font-semibold text-[#172B40]">{t.title}</div>
                <div className="text-[#64748B]">
                  Assigned to {t.assigneeName || 'Unassigned'} · Status: {t.status || 'todo'}
                </div>
              </div>
              <span className="text-[#64748B] shrink-0">{t.dueDate?.slice(0, 10) || '—'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GMNotificationsView({ notifications = [] }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
      <h3 className="text-sm font-bold text-[#172B40] mb-4 flex items-center gap-2">
        <Bell className="w-4 h-4 text-[#087F8C]" /> Notifications Center
      </h3>
      {notifications.length === 0 ? (
        <p className="text-xs text-[#64748B]">You are all caught up. No new notifications.</p>
      ) : (
        <div className="space-y-2">
          {notifications.map((n, idx) => (
            <div key={n.id || idx} className="p-3 rounded-xl bg-[#F3F6FA] text-xs">
              <div className="font-semibold text-[#172B40]">{n.title || n.message || 'Notification'}</div>
              {n.body && <div className="text-[#64748B] mt-0.5">{n.body}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GMProfileSettingsView({ currentUser, mode = 'profile' }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 max-w-2xl">
      <h3 className="text-sm font-bold text-[#172B40] mb-4 flex items-center gap-2">
        {mode === 'profile' ? <User className="w-4 h-4 text-[#087F8C]" /> : <Settings className="w-4 h-4 text-[#087F8C]" />}
        {mode === 'profile' ? 'My Profile' : 'Executive Settings'}
      </h3>
      <div className="space-y-3 text-xs">
        <div className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between">
          <span className="text-[#64748B]">Name</span>
          <span className="font-semibold text-[#172B40]">{currentUser?.name || currentUser?.employeeName || 'General Manager'}</span>
        </div>
        <div className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between">
          <span className="text-[#64748B]">Designation</span>
          <span className="font-semibold text-[#172B40]">{currentUser?.role || 'General Manager'}</span>
        </div>
        <div className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between">
          <span className="text-[#64748B]">Reporting Level</span>
          <span className="font-semibold text-[#172B40]">Level 4</span>
        </div>
      </div>
    </div>
  );
}
