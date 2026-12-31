import React, { useState, useMemo, useEffect, useRef } from 'react';
import { doc, updateDoc, addDoc, collection } from 'firebase/firestore';
import { db } from '../firebase';
import TaskCreateModal from '../TaskCreateModal';
import {
  Table2, List, Calendar as CalendarIcon, Clock, Search, X, PlusCircle,
  ChevronLeft, ChevronRight, AlertTriangle, MapPin, Users
} from 'lucide-react';
import { getTodayDateString } from '../dateUtils';

const SCHEDULE_TYPES = ['Meeting', 'Site Visit', 'Call', 'Event', 'Personal'];

function normalizeStatus(status) {
  const s = String(status || '').toLowerCase().trim();
  if (s === 'done' || s === 'completed' || s === 'approved') return 'completed';
  if (s === 'postponed') return 'postponed';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  return 'planned';
}

const statusStyles = {
  planned: { label: 'Planned', badge: 'bg-blue-50 text-blue-700', card: 'bg-blue-50/60 border-blue-200' },
  completed: { label: 'Completed', badge: 'bg-emerald-100 text-emerald-800', card: 'bg-emerald-50 border-emerald-200' },
  postponed: { label: 'Postponed', badge: 'bg-amber-100 text-amber-800', card: 'bg-amber-50 border-amber-200' },
  cancelled: { label: 'Cancelled', badge: 'bg-rose-100 text-rose-800', card: 'bg-rose-50 border-rose-200' }
};

function StatusBadge({ status }) {
  const style = statusStyles[normalizeStatus(status)];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${style.badge}`}>{style.label}</span>;
}

const toLocalYmd = (val) => {
  if (!val) return '';
  if (val?.toDate) return val.toDate().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  if (val instanceof Date) return val.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return String(val).slice(0, 10);
};

const getScheduleRange = (t) => {
  const rawStart = toLocalYmd(t.date || t.startDate || t.taskDate);
  const rawEnd = toLocalYmd(t.endDate || t.dueDate || t.deadlineDate || t.createdAt);
  const start = rawStart || rawEnd;
  const end = rawEnd || rawStart;
  return { start, end };
};

const formatScheduleDate = (value) => {
  const key = toLocalYmd(value);
  if (!key) return '—';
  const date = new Date(`${key}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? key
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
};

const timeToMinutes = (hhmm) => {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export default function GMTaskOversightView({
  tasks = [],
  currentUser,
  onOpenAssignModal,
  onEditSchedule,
  onUpdateStatus,
  onDeleteSchedule,
  loadState = 'ready',
  hideMetrics = false
}) {
  const [viewMode, setViewMode] = useState('month_plan'); // 'month_plan' | 'day' | 'table' | 'list'
  const [dateFilter, setDateFilter] = useState(getTodayDateString);
  const [selectedDay, setSelectedDay] = useState(getTodayDateString);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [rangeStart, setRangeStart] = useState(getTodayDateString);
  const [selectedTask, setSelectedTask] = useState(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [postponeModal, setPostponeModal] = useState(null); // { task, newDate }
  const [deleteConfirmTask, setDeleteConfirmTask] = useState(null);
  const [localCreateDate, setLocalCreateDate] = useState(null); // string | null
  const [localEditTask, setLocalEditTask] = useState(null);
  const notifiedRef = useRef(new Set());

  const openAddModal = (dateStr) => {
    if (onOpenAssignModal) {
      onOpenAssignModal(dateStr);
    } else {
      setLocalEditTask(null);
      setLocalCreateDate(dateStr || today);
    }
  };

  const today = getTodayDateString();
  const myIds = useMemo(() => new Set([currentUser?.id, currentUser?.uid, currentUser?.employeeId].filter(Boolean).map(String)), [currentUser]);

  const columns = [
    { id: 'planned', label: 'Planned' },
    { id: 'completed', label: 'Completed' },
    { id: 'postponed', label: 'Postponed' },
    { id: 'cancelled', label: 'Cancelled' }
  ];

  const mySchedules = useMemo(() => {
    return tasks.filter(t => {
      if (t.isWorkLog || t.selfLogged) return false;
      const isSched = Boolean(t.isSchedule) || SCHEDULE_TYPES.includes(t.type);
      if (!isSched) return false;
      const ids = [t.assignedToId, t.assignedTo, t.assigneeId, t.createdById, ...(Array.isArray(t.assigneeIds) ? t.assigneeIds : [])].filter(Boolean).map(String);
      return ids.length === 0 || ids.some(id => myIds.has(id));
    });
  }, [tasks, myIds]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return undefined;
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    const offsetMap = { '10 min before': 10, '30 min before': 30, '1 hour before': 60 };
    const checkReminders = () => {
      if (Notification.permission !== 'granted') return;
      const now = new Date();
      const todayKey = getTodayDateString();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      mySchedules.forEach((t) => {
        if (normalizeStatus(t.status) !== 'planned') return;
        const offset = offsetMap[t.reminder];
        if (!offset || !t.startTime) return;
        const { start } = getScheduleRange(t);
        if (start !== todayKey) return;
        const startMins = timeToMinutes(t.startTime);
        if (startMins === null) return;
        const triggerMins = startMins - offset;
        const key = `${t.id}_${todayKey}_${t.reminder}`;
        if (nowMins >= triggerMins && nowMins <= startMins && !notifiedRef.current.has(key)) {
          notifiedRef.current.add(key);
          new Notification(`Upcoming: ${t.title}`, {
            body: `${t.type || 'Schedule'} at ${t.startTime}${t.location ? ` · ${t.location}` : ''}`
          });
        }
      });
    };
    checkReminders();
    const timer = setInterval(checkReminders, 30000);
    return () => clearInterval(timer);
  }, [mySchedules]);

  const filteredTasks = useMemo(() => {
    return mySchedules.filter(t => {
      if (statusFilter !== 'all' && normalizeStatus(t.status) !== statusFilter) return false;
      if (typeFilter !== 'all' && String(t.type || 'Meeting') !== typeFilter) return false;
      if (dateFilter && viewMode !== 'month_plan' && viewMode !== 'day') {
        const { start, end } = getScheduleRange(t);
        if (!start || !end) return false;
        const inRange = start <= end ? (dateFilter >= start && dateFilter <= end) : end === dateFilter;
        if (!inRange) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !String(t.title || '').toLowerCase().includes(q) &&
          !String(t.location || '').toLowerCase().includes(q) &&
          !String(t.participants || '').toLowerCase().includes(q)
        ) return false;
      }
      return true;
    });
  }, [mySchedules, statusFilter, typeFilter, dateFilter, viewMode, search]);

  const applyStatusUpdate = async (task, nextStatusKey, extra = {}) => {
    const labelMap = { planned: 'Planned', completed: 'Completed', postponed: 'Postponed', cancelled: 'Cancelled' };
    const statusLabel = labelMap[nextStatusKey] || 'Planned';
    setStatusError('');
    setSavingStatus(true);
    try {
      const payload = { status: statusLabel, lastUpdated: new Date().toISOString(), ...extra };
      await updateDoc(doc(db, 'tasks', task.id), payload);
      setSelectedTask(cur => cur?.id === task.id ? { ...cur, ...payload } : cur);
    } catch (err) {
      setStatusError(err?.message || 'Could not update schedule status.');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleStatusChange = (task, nextStatusKey) => {
    if (savingStatus || normalizeStatus(task.status) === nextStatusKey) return;
    if (nextStatusKey === 'postponed') {
      const { start } = getScheduleRange(task);
      setPostponeModal({ task, newDate: start || today });
      return;
    }
    applyStatusUpdate(task, nextStatusKey);
  };

  const statusControl = (task) => (
    <select
      aria-label={`Status for ${task.title}`}
      value={normalizeStatus(task.status)}
      disabled={savingStatus}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        e.stopPropagation();
        handleStatusChange(task, e.target.value);
      }}
      className={`min-h-9 rounded-lg border border-transparent px-2 text-xs font-semibold ${statusStyles[normalizeStatus(task.status)].badge}`}
    >
      {columns.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
    </select>
  );

  // Day view items & participant overlap detection
  const dayViewData = useMemo(() => {
    const items = filteredTasks.filter(t => {
      const { start, end } = getScheduleRange(t);
      if (!start || !end) return false;
      return start <= end ? (selectedDay >= start && selectedDay <= end) : end === selectedDay;
    });
    const allDayItems = items.filter(t => t.allDay !== false && !t.startTime);
    const timedItems = items
      .filter(t => t.allDay === false || Boolean(t.startTime))
      .sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));

    const overlapWarnings = [];
    for (let i = 0; i < timedItems.length; i++) {
      for (let j = i + 1; j < timedItems.length; j++) {
        const a = timedItems[i];
        const b = timedItems[j];
        const aStart = timeToMinutes(a.startTime);
        const aEnd = timeToMinutes(a.endTime) ?? (aStart !== null ? aStart + 60 : null);
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime) ?? (bStart !== null ? bStart + 60 : null);
        if (aStart === null || bStart === null || aEnd === null || bEnd === null) continue;
        if (aStart < bEnd && bStart < aEnd) {
          const pA = String(a.participants || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
          const pB = String(b.participants || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
          const shared = pA.filter(p => pB.includes(p));
          if (shared.length > 0) {
            overlapWarnings.push(`"${a.title}" and "${b.title}" overlap for participant(s): ${shared.join(', ')}`);
          }
        }
      }
    }
    return { allDayItems, timedItems, overlapWarnings };
  }, [filteredTasks, selectedDay]);

  const addDaysYmd = (ymd, delta) => {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return dt.toISOString().slice(0, 10);
  };

  const monthDates = useMemo(() => {
    return Array.from({ length: 30 }, (_, i) => addDaysYmd(rangeStart, i));
  }, [rangeStart]);

  const formatDayCardLabel = (ymd) => {
    const dt = new Date(`${ymd}T12:00:00Z`);
    return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(dt);
  };

  return (
    <div className="space-y-4">
      {!hideMetrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {columns.map(col => {
            const count = mySchedules.filter(t => normalizeStatus(t.status) === col.id).length;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => setStatusFilter(statusFilter === col.id ? 'all' : col.id)}
                className={`rounded-xl border bg-white px-4 py-3 text-left transition cursor-pointer ${
                  statusFilter === col.id ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs text-slate-500">{col.label}</div>
                <div className="text-xl font-bold text-[#142444] mt-0.5">{count}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter & View Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search schedules..."
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-[#142444] focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#142444]"
          >
            <option value="all">All Statuses</option>
            {columns.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#142444]"
          >
            <option value="all">All Types</option>
            {SCHEDULE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>

          {viewMode !== 'month_plan' && (
            <input
              type="date"
              value={viewMode === 'day' ? selectedDay : dateFilter}
              onChange={(e) => viewMode === 'day' ? setSelectedDay(e.target.value || today) : setDateFilter(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#142444]"
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'month_plan', icon: CalendarIcon, label: 'Month' },
              { id: 'day', icon: Clock, label: 'Day' },
              { id: 'table', icon: Table2, label: 'Table' },
              { id: 'list', icon: List, label: 'List' }
            ].map(m => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.label}
                  onClick={() => setViewMode(m.id)}
                  className={`p-2 rounded-lg transition cursor-pointer ${
                    viewMode === m.id ? 'bg-[#14283F] text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => openAddModal(viewMode === 'day' ? selectedDay : today)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Add Schedule
          </button>
        </div>
      </div>

      {statusError && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{statusError}</div>}

      {/* 30-Day Calendar View */}
      {loadState !== 'loading' && viewMode === 'month_plan' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-[#142444]">30-Day Schedule Plan</div>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRangeStart(today)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#142444] hover:bg-slate-200 cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Previous 30 days"
                onClick={() => setRangeStart(prev => addDaysYmd(prev, -30))}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[#142444] hover:bg-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[180px] text-center text-xs font-bold text-[#142444]">
                {formatScheduleDate(monthDates[0])} – {formatScheduleDate(monthDates[monthDates.length - 1])}
              </span>
              <button
                type="button"
                aria-label="Next 30 days"
                onClick={() => setRangeStart(prev => addDaysYmd(prev, 30))}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[#142444] hover:bg-slate-200 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5" aria-label="Schedule status colors">
            {columns.map(col => <StatusBadge key={col.id} status={col.id} />)}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
            {monthDates.map((iso) => {
              const dayTasks = filteredTasks.filter(t => {
                const { start, end } = getScheduleRange(t);
                if (!start || !end) return false;
                return start <= end ? (iso >= start && iso <= end) : end === iso;
              });
              const isPast = iso < today;
              return (
                <div
                  key={iso}
                  onClick={() => {
                    setSelectedDay(iso);
                    setViewMode('day');
                  }}
                  className={`p-2.5 rounded-xl border flex flex-col justify-between min-h-[100px] cursor-pointer transition hover:border-blue-400 ${
                    iso === today
                      ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-500'
                      : isPast
                      ? 'border-slate-200 bg-slate-100/70 opacity-75'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-[#142444]">
                      {formatDayCardLabel(iso)}
                      {iso === today && <span className="ml-1 text-[10px] text-sky-700">Today</span>}
                    </span>
                    {!isPast && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openAddModal(iso);
                        }}
                        className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayTasks.length === 0 ? (
                      <div className="text-[10px] text-slate-400 italic">No schedules</div>
                    ) : (
                      dayTasks.slice(0, 3).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTask(t);
                          }}
                          className={`w-full text-left px-1.5 py-1 rounded border text-[10px] font-semibold truncate cursor-pointer ${statusStyles[normalizeStatus(t.status)].card}`}
                        >
                          <span className="text-[9px] opacity-75 mr-1">
                            {t.allDay !== false && !t.startTime ? 'All day' : t.startTime}
                          </span>
                          {t.title}
                        </button>
                      ))
                    )}
                    {dayTasks.length > 3 && (
                      <div className="text-[10px] text-slate-500 font-medium">+{dayTasks.length - 3} more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day View */}
      {loadState !== 'loading' && viewMode === 'day' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-[#142444]">{formatScheduleDate(selectedDay)}</h2>
              <p className="text-xs text-slate-500">Day timeline &amp; all-day plans</p>
            </div>
            <button
              type="button"
              onClick={() => setViewMode('month_plan')}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              ← Back to Month
            </button>
          </div>

          {dayViewData.overlapWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Participant Time Overlap Detected
              </div>
              {dayViewData.overlapWarnings.map((w, i) => <p key={i}>{w}</p>)}
            </div>
          )}

          {/* All-day items */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">All Day</h3>
            {dayViewData.allDayItems.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No all-day schedules.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {dayViewData.allDayItems.map(t => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTask(t)}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 cursor-pointer ${statusStyles[normalizeStatus(t.status)].card}`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#142444] truncate">{t.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{t.type || 'Meeting'}{t.location ? ` · ${t.location}` : ''}</p>
                    </div>
                    {statusControl(t)}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Time-slot timeline */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Timeline</h3>
            {dayViewData.timedItems.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No timed schedules for this day.</p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {dayViewData.timedItems.map(t => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTask(t)}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-24 shrink-0 text-xs font-bold text-blue-700">
                        {t.startTime}{t.endTime ? ` – ${t.endTime}` : ''}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#142444] truncate">{t.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {t.type || 'Meeting'}
                          {t.location ? ` · ${t.location}` : ''}
                          {t.participants ? ` · ${t.participants}` : ''}
                        </p>
                      </div>
                    </div>
                    {statusControl(t)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Table View */}
      {loadState !== 'loading' && viewMode === 'table' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-4">Schedule</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">No schedules match the current filters.</td></tr>
              ) : filteredTasks.map(t => (
                <tr key={t.id} onClick={() => setSelectedTask(t)} className="hover:bg-slate-50 cursor-pointer">
                  <td className="py-3 px-4 font-bold text-[#142444]">{t.title}</td>
                  <td className="py-3 px-4 text-slate-600">{t.type || 'Meeting'}</td>
                  <td className="py-3 px-4 text-slate-600">{formatScheduleDate(getScheduleRange(t).start)}</td>
                  <td className="py-3 px-4 text-slate-600">{t.allDay !== false && !t.startTime ? 'All day' : `${t.startTime}${t.endTime ? ` – ${t.endTime}` : ''}`}</td>
                  <td className="py-3 px-4">{statusControl(t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* List View */}
      {loadState !== 'loading' && viewMode === 'list' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {filteredTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No schedules match the current filters.</p>
          ) : filteredTasks.map(t => (
            <div key={t.id} onClick={() => setSelectedTask(t)} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#142444]">{t.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t.type || 'Meeting'} · {formatScheduleDate(getScheduleRange(t).start)} · {t.allDay !== false && !t.startTime ? 'All day' : `${t.startTime}${t.endTime ? ` – ${t.endTime}` : ''}`}
                </p>
              </div>
              {statusControl(t)}
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setSelectedTask(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-semibold text-blue-700">{selectedTask.type || 'Meeting'}</span>
                <h3 className="text-base font-bold text-[#142444]">{selectedTask.title}</h3>
              </div>
              <button onClick={() => setSelectedTask(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <p><strong>Date:</strong> {formatScheduleDate(getScheduleRange(selectedTask).start)}{getScheduleRange(selectedTask).end !== getScheduleRange(selectedTask).start ? ` → ${formatScheduleDate(getScheduleRange(selectedTask).end)}` : ''}</p>
              <p><strong>Time:</strong> {selectedTask.allDay !== false && !selectedTask.startTime ? 'All day' : `${selectedTask.startTime}${selectedTask.endTime ? ` – ${selectedTask.endTime}` : ''}`}</p>
              {selectedTask.location && <p className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-slate-400" /> {selectedTask.location}</p>}
              {selectedTask.participants && <p className="flex items-center gap-1"><Users className="w-3.5 h-3.5 text-slate-400" /> {selectedTask.participants}</p>}
              {(selectedTask.notes || selectedTask.description) && <p className="rounded-xl bg-slate-50 p-3 text-slate-600">{selectedTask.notes || selectedTask.description}</p>}
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {statusControl(selectedTask)}
              <div className="flex items-center gap-2">
                {onEditSchedule && (
                  <button
                    type="button"
                    onClick={() => {
                      const t = selectedTask;
                      setSelectedTask(null);
                      onEditSchedule(t);
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Edit
                  </button>
                )}
                {onDeleteSchedule && (
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmTask(selectedTask)}
                    className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmTask && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-2xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-rose-100 p-2 text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#142444]">Delete Schedule</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Are you sure you want to delete <strong>{deleteConfirmTask.title}</strong>? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmTask(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = deleteConfirmTask;
                  setDeleteConfirmTask(null);
                  await onDeleteSchedule(target.id);
                  setSelectedTask(null);
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Postpone Date Modal */}
      {postponeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-[#142444]">Postpone Schedule</h3>
            <p className="text-xs text-slate-500">Choose a new date for <strong>{postponeModal.task.title}</strong>:</p>
            <input
              type="date"
              value={postponeModal.newDate}
              onChange={(e) => setPostponeModal(prev => ({ ...prev, newDate: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#142444]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPostponeModal(null)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { task, newDate } = postponeModal;
                  if (!newDate) return;
                  setPostponeModal(null);
                  await applyStatusUpdate(task, 'postponed', {
                    date: newDate,
                    startDate: newDate,
                    dueDate: newDate,
                    deadlineDate: newDate,
                    taskDate: newDate
                  });
                }}
                className="rounded-xl bg-[#14283F] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Move Schedule
              </button>
            </div>
          </div>
        </div>
      )}

      <TaskCreateModal
        isOpen={Boolean(localCreateDate || localEditTask)}
        initialDate={localCreateDate || ''}
        initialTask={localEditTask}
        onClose={() => {
          setLocalCreateDate(null);
          setLocalEditTask(null);
        }}
        onSubmit={async (payload) => {
          const nowIso = new Date().toISOString();
          const myId = currentUser?.id || currentUser?.uid || '';
          const myName = currentUser?.fullName || currentUser?.name || 'User';
          if (localEditTask?.id) {
            await updateDoc(doc(db, 'tasks', localEditTask.id), { ...payload, lastUpdated: nowIso });
          } else {
            await addDoc(collection(db, 'tasks'), {
              ...payload,
              assignedToId: myId,
              assignedTo: myId,
              assignedToName: myName,
              createdById: myId,
              createdByName: myName,
              createdAt: nowIso,
              lastUpdated: nowIso
            });
          }
        }}
      />
    </div>
  );
}
