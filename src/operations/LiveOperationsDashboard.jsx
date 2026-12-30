import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where, Timestamp } from 'firebase/firestore';
import {
  ArrowRight, BadgeCheck, Boxes, Target, CircleDollarSign, Activity, Wallet, BarChart3,
  CheckCircle2, ClipboardCheck, Clock3, DoorOpen, FileCheck2, Package,
  Truck, Users
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { calculateSalesProgress } from './salesProgress';
import { buildSalesEmployeeBreakdown } from './salesEmployeeBreakdown';
import { ENTERPRISE_EMPLOYEE_DIRECTORY } from '../employeeDirectory';
import { isPaymentVerified } from '../paymentStatus';
import { dailyTaskSummary, DIRECTOR_DEPARTMENTS, matchesDepartment, taskDateKey } from './departmentData';

const dateKey = value => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
};

const dayOffset = (date, offset) => {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + offset);
  return result.toISOString().slice(0, 10);
};

const EMPTY_SOURCE_DATA = { bookings: null, events: null };

const quantity = booking => Number(booking.totalQuantity) ||
  (booking.lines || []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);

const isFinished = task => ['completed', 'done', 'approved', 'cancelled', 'canceled']
  .includes(String(task.status || '').trim().toLowerCase());

const formatTime = value => {
  if (!value) return '';
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata'
  }).format(date);
};

function ProgressRing({ value, label, detail, size = 86, color = '#2FA66A' }) {
  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const percent = Math.max(0, Math.min(Number(value) || 0, 100));

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={`${label}: ${percent}%`}>
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#E5EAF0" strokeWidth="9" />
        <circle
          className="bento-ring"
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <strong className="text-sm leading-none text-slate-900">{label}</strong>
        {detail && <span className="mt-1 text-[9px] text-slate-500">{detail}</span>}
      </div>
    </div>
  );
}

function SectionHeading({ title, action, onAction }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="ops-title">{title}</h3>
      {action && (
        <button type="button" onClick={onAction} className="ops-link whitespace-nowrap">
          {action} <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
}

export default function LiveOperationsDashboard({
  selectedDate,
  tasks = [],
  employees = [],
  currentUser,
  hierarchyReports = [],
  pendingApprovals = [],
  onNavigate,
  onReviewTask,
  showMonthlyDetails = false
}) {
  const [sourceState, setSourceState] = useState({ date: '', data: EMPTY_SOURCE_DATA, errors: {} });
  const [taskTab, setTaskTab] = useState('Today');
  const [showOpsStaffDetails, setShowOpsStaffDetails] = useState(false);
  const [targetStateData, setTargetStateData] = useState({ month: '', target: null, dailyTarget: null, status: 'loading' });
  const [salesPeopleData, setSalesPeopleData] = useState({ month: '', status: 'loading', people: [] });
  const targetMonth = selectedDate.slice(0, 7);
  const targetState = targetStateData.month === targetMonth ? targetStateData.status : 'loading';
  const salesTarget = targetStateData.month === targetMonth ? targetStateData.target : null;
  const dailySalesTarget = targetStateData.month === targetMonth ? targetStateData.dailyTarget : null;
  const dailyTargetState = { target: dailySalesTarget, status: targetState };
  const data = sourceState.date === selectedDate ? sourceState.data : EMPTY_SOURCE_DATA;
  const errors = sourceState.date === selectedDate ? sourceState.errors : {};

  useEffect(() => {
    let targetUnsubs = [];
    const dailyTotalsByUser = {};
    const usersQuery = query(collection(db, 'users'), where('department', '==', 'sales'));
    const unsubUsers = onSnapshot(
      usersQuery,
      usersSnap => {
        targetUnsubs.forEach(fn => fn());
        targetUnsubs = [];
        Object.keys(dailyTotalsByUser).forEach(key => delete dailyTotalsByUser[key]);
        const people = usersSnap.docs.map(item => ({ ...item.data(), id: item.id }));
        const targetDetails = Object.fromEntries(people.map(person => [person.id, { status: 'loading', target: null }]));
        const updatePeople = () => setSalesPeopleData({ month: targetMonth, status: 'ready', people: people.map(person => ({ ...person, ...targetDetails[person.id] })) });
        updatePeople();
        if (usersSnap.empty) {
          setTargetStateData({ month: targetMonth, target: null, dailyTarget: null, status: 'ready' });
          return;
        }
        const recompute = () => {
          const { rows } = buildSalesEmployeeBreakdown(
            people.map(person => ({ ...person, ...targetDetails[person.id] })),
            [],
            ENTERPRISE_EMPLOYEE_DIRECTORY
          );
          const status = rows.some(person => person.status === 'error' || person.status === 'conflict') ? 'error'
            : rows.some(person => person.status === 'loading') ? 'loading' : 'ready';
          const total = rows.reduce((sum, person) => sum + Math.max(0, (person.target || 0) - person.allocatedTarget), 0);
          const dailyTotal = Object.values(dailyTotalsByUser).reduce((sum, v) => sum + v, 0);
          setTargetStateData({
            month: targetMonth,
            target: total > 0 ? total : null,
            dailyTarget: dailyTotal > 0 ? dailyTotal : null,
            status
          });
        };
        usersSnap.docs.forEach(uDoc => {
          targetUnsubs.push(
            onSnapshot(
              doc(db, 'users', uDoc.id, 'salesTargets', targetMonth),
              snap => {
                targetDetails[uDoc.id] = { status: 'ready', target: snap.exists() && snap.data()?.targetDoors != null ? Number(snap.data().targetDoors) : null, assignedBy: snap.exists() ? (snap.data()?.updatedBy || snap.data()?.assignedById || '') : '' };
                updatePeople();
                recompute();
              },
              () => {
                targetDetails[uDoc.id] = { status: 'error', target: null };
                updatePeople();
                recompute();
              }
            )
          );
          targetUnsubs.push(
            onSnapshot(
              doc(db, 'users', uDoc.id, 'dailySales', selectedDate),
              snap => {
                dailyTotalsByUser[uDoc.id] = snap.exists() ? (Number(snap.data()?.targetDoors) || 0) : 0;
                recompute();
              },
              () => {
                dailyTotalsByUser[uDoc.id] = 0;
                recompute();
              }
            )
          );
        });
      },
      () => { setTargetStateData({ month: targetMonth, target: null, dailyTarget: null, status: 'error' }); setSalesPeopleData({ month: targetMonth, status: 'error', people: [] }); }
    );
    return () => {
      unsubUsers();
      targetUnsubs.forEach(fn => fn());
    };
  }, [targetMonth, selectedDate]);

  useEffect(() => {
    let active = true;
    const firstOfMonth = `${selectedDate.slice(0, 7)}-01`;
    const startDate = firstOfMonth < dayOffset(selectedDate, -6) ? firstOfMonth : dayOffset(selectedDate, -6);
    const from = Timestamp.fromDate(new Date(`${startDate}T00:00:00+05:30`));
    const until = Timestamp.fromDate(new Date(`${dayOffset(selectedDate, 1)}T00:00:00+05:30`));
    const sources = [
      ['bookings', collection(db, 'dealerBookings')],
      ['events', query(collection(db, 'doorEvents'), where('at', '>=', from), where('at', '<', until))]
    ];
    const unsubscribe = sources.map(([key, reference]) => onSnapshot(
      reference,
      snapshot => {
        if (!active) return;
        setSourceState(previous => {
          const current = previous.date === selectedDate
            ? previous
            : { date: selectedDate, data: EMPTY_SOURCE_DATA, errors: {} };
          return {
            ...current,
            data: { ...current.data, [key]: snapshot.docs.map(item => ({ id: item.id, ...item.data() })) },
            errors: { ...current.errors, [key]: null }
          };
        });
      },
      () => {
        if (!active) return;
        setSourceState(previous => {
          const current = previous.date === selectedDate
            ? previous
            : { date: selectedDate, data: EMPTY_SOURCE_DATA, errors: {} };
          return { ...current, errors: { ...current.errors, [key]: true } };
        });
      }
    ));

    return () => {
      active = false;
      unsubscribe.forEach(stop => stop());
    };
  }, [selectedDate]);

  const info = useMemo(() => {
    const bookingDate = booking => dateKey(booking.bookingDate || booking.bookedAt || booking.createdAt || booking.date);
    const bookings = (data.bookings || []).filter(booking =>
      !['cancelled', 'canceled'].includes(String(booking.status || '').toLowerCase())
    );
    const todaysBookings = bookings.filter(booking => bookingDate(booking) === selectedDate);
    const monthBookings = bookings.filter(booking =>
      bookingDate(booking).startsWith(selectedDate.slice(0, 7)) && bookingDate(booking) <= selectedDate
    );
    const selectedEvents = (data.events || []).filter(event => dateKey(event.at) === selectedDate);
    const monthEvents = (data.events || []).filter(event =>
      dateKey(event.at).startsWith(selectedDate.slice(0, 7)) && dateKey(event.at) <= selectedDate
    );
    const dispatched = events => events
      .filter(event => String(event.status || '').toLowerCase() === 'dispatched')
      .reduce((sum, event) => sum + (Number(event.doors) || 0), 0);
    const userIds = new Set([currentUser?.id, currentUser?.uid, currentUser?.employeeId].filter(Boolean).map(String));
    const myTasks = tasks
      .filter(task => !isFinished(task) && [
        task.assignedToId,
        task.assignedTo,
        task.assigneeId,
        ...(Array.isArray(task.assigneeIds) ? task.assigneeIds : [])
      ].some(id => id && userIds.has(String(id))))
      .filter(task => {
        const dueDate = taskDateKey(task);
        if (taskTab === 'Today') return dueDate === selectedDate;
        if (taskTab === 'Overdue') return dueDate && dueDate < selectedDate;
        return dueDate >= selectedDate && dueDate <= dayOffset(selectedDate, 6);
      });
    const trend = Array.from({ length: 7 }, (_, index) => {
      const date = dayOffset(selectedDate, index - 6);
      const value = bookings
        .filter(booking => bookingDate(booking) === date)
        .reduce((sum, booking) => sum + quantity(booking), 0);
      return { date, value };
    });
    const activities = [
      ...bookings.filter(booking => dateKey(booking.bookedAt || booking.createdAt || booking.bookingDate || booking.date) === selectedDate).map(booking => ({
        id: `booking-${booking.id}`,
        title: `New dealer order · ${quantity(booking)} doors`,
        detail: `${booking.dealerName || 'Dealer'} - ${booking.bookingNumber || booking.orderNumber || booking.id}`,
        at: booking.bookedAt || booking.createdAt || booking.bookingDate || booking.date,
        icon: Package,
        color: 'blue'
      })),
      ...tasks.flatMap(task => (Array.isArray(task.auditLogs) ? task.auditLogs : [])
        .filter(log => dateKey(log.timestamp) === selectedDate)
        .map((log, index) => ({
          id: `task-${task.id}-${log.id || index}`,
          title: log.action === 'TASK_CREATED' ? 'Task assigned' : log.action === 'SELF_WORK_LOGGED' ? 'Work logged' : String(log.action || 'Task updated').replace(/^STATUS_UPDATED_/, 'Status: ').replaceAll('_', ' ').toLowerCase().replace(/^./, letter => letter.toUpperCase()),
          detail: task.title || 'Task',
          at: log.timestamp,
          icon: ClipboardCheck,
          color: 'purple'
        }))),
      ...selectedEvents.map(event => ({
        id: `event-${event.id}`,
        title: `${event.title || event.status || 'Door movement'} · ${Number(event.doors) || 0} doors`,
        detail: event.dealerName || event.createdByName || 'Operations',
        at: event.at,
        icon: Truck,
        color: 'green'
      }))
    ].sort((a, b) => {
      const time = value => value?.toDate ? value.toDate().getTime() : new Date(value || 0).getTime() || 0;
      return time(b.at) - time(a.at);
    }).slice(0, 5);

    return {
      booked: todaysBookings.reduce((sum, booking) => sum + quantity(booking), 0),
      todayBookings: todaysBookings,
      bookingCount: todaysBookings.length,
      monthlyBooked: monthBookings.reduce((sum, booking) => sum + quantity(booking), 0),
      monthBookings,
      dispatch: dispatched(selectedEvents),
      monthlyDispatch: dispatched(monthEvents),
      myTasks,
      trend,
      activities
    };
  }, [data, selectedDate, tasks, currentUser, taskTab]);

  const departmentStats = useMemo(() => DIRECTOR_DEPARTMENTS.map(department => {
    const departmentTasks = tasks.filter(task =>
      matchesDepartment(department, task.departmentId) ||
      matchesDepartment(department, task.department) ||
      matchesDepartment(department, task.departmentName)
    );
    return { ...department, ...dailyTaskSummary(departmentTasks, selectedDate) };
  }), [tasks, selectedDate]);

  const reports = useMemo(() => {
    const groups = hierarchyReports.map(role => {
      const people = role.people || [];
      const submitted = people.filter(person => Boolean(person.report)).length;
      const pending = people.filter(person => person.status === 'ready' && !person.report);
      const loading = people.some(person => person.status === 'loading') || role.directoryStatus === 'loading';
      const error = people.some(person => person.status === 'error') || role.directoryStatus === 'error';
      return { ...role, people, submitted, pending, loading, error };
    });
    const people = groups.flatMap(group => group.people);
    const submitted = groups.reduce((sum, group) => sum + group.submitted, 0);
    const pending = groups.flatMap(group => group.pending);
    const loading = groups.some(group => group.loading);
    const error = groups.some(group => group.error);
    const configuredTotal = people.length;
    const total = submitted + pending.length;
    return {
      groups,
      submitted,
      pending,
      loading,
      error,
      configuredTotal,
      total,
      percent: total ? Math.round((submitted / total) * 100) : 0
    };
  }, [hierarchyReports]);

  const todaySummary = dailyTaskSummary(tasks, selectedDate);
  const isSelectedToday = selectedDate === getTodayDateString();
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  }).format(new Date(`${selectedDate}T12:00:00`));
  const maxTrend = Math.max(1, ...info.trend.map(point => point.value));
  const monthlyProgress = data.bookings !== null && !errors.bookings && targetState === 'ready'
    ? calculateSalesProgress(salesTarget, info.monthlyBooked)
    : null;
  const dailyProgress = dailySalesTarget ? calculateSalesProgress(dailySalesTarget, info.booked) : null;
  const metricValue = (key, value, suffix = '') => {
    if (errors[key]) return 'Unavailable';
    if (data[key] === null) return 'Loading…';
    return `${Number(value).toLocaleString('en-IN')}${suffix}`;
  };

  if (showMonthlyDetails) {
    const peopleState = salesPeopleData.month === targetMonth ? salesPeopleData.status : 'loading';
    const { rows, unassignedDoors } = buildSalesEmployeeBreakdown(salesPeopleData.month === targetMonth ? salesPeopleData.people : [], info.monthBookings, ENTERPRISE_EMPLOYEE_DIRECTORY);
    const allocationsComplete = rows.every(person => person.status === 'ready');
    rows.sort((a, b) => String(a.fullName || a.name || a.email || '').localeCompare(String(b.fullName || b.name || b.email || '')));
    return (
      <div className="space-y-4">
        <section className="ops-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="ops-title">Sales employee targets and bookings</h2><p className="mt-1 text-xs text-slate-500">Monthly targets and booked doors through {dateLabel}.</p></div>
            <button type="button" onClick={() => onNavigate('doo_dashboard')} className="ops-link text-xs">Back to dashboard</button>
          </div>
          {peopleState === 'loading' || (data.bookings === null && !errors.bookings) ? <p className="mt-4 text-xs text-slate-500">Loading sales employees and bookings...</p>
            : peopleState === 'error' || errors.bookings ? <p role="alert" className="mt-4 text-xs text-red-700">Could not load sales employees or bookings. Check your access and connection.</p>
            : rows.length === 0 ? <p className="mt-4 text-xs text-slate-500">No sales employee accounts found.</p>
            : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-slate-500"><tr><th className="py-2 pr-3">Sales employee</th><th className="py-2 pr-3">Role</th><th className="py-2 pr-3 text-right">Monthly target</th><th className="py-2 pr-3 text-right">Allocated to team</th><th className="py-2 pr-3 text-right">Remaining target</th><th className="py-2 pr-3 text-right">Own booked doors</th><th className="py-2 text-right">Own progress</th></tr></thead><tbody>{rows.map(person => {
              const remainingTarget = allocationsComplete && person.status === 'ready' && person.target != null ? Math.max(0, person.target - person.allocatedTarget) : null;
              const progress = remainingTarget != null ? calculateSalesProgress(remainingTarget, person.bookedDoors) : null;
              return <tr key={person.id} className="border-t border-slate-100"><td className="py-3 pr-3 font-semibold">{person.fullName || person.name || person.email || 'Sales employee'}</td><td className="py-3 pr-3">{person.role || 'Sales'}</td><td className="py-3 pr-3 text-right">{person.status === 'loading' ? 'Loading...' : person.status === 'error' ? 'Unavailable' : person.status === 'conflict' ? 'Conflicting targets' : person.target == null ? 'Not set' : person.target.toLocaleString('en-IN')}</td><td className="py-3 pr-3 text-right">{allocationsComplete && person.target != null ? person.allocatedTarget.toLocaleString('en-IN') : '-'} </td><td className="py-3 pr-3 text-right">{remainingTarget == null ? '-' : remainingTarget.toLocaleString('en-IN')}</td><td className="py-3 pr-3 text-right">{person.bookedDoors.toLocaleString('en-IN')}</td><td className="py-3 text-right">{progress ? `${progress.percentage}%` : '?'}</td></tr>;
            })}</tbody></table></div>}
          <p className="mt-4 text-xs text-slate-500">Allocated targets are based on the employee who last assigned each target. Remaining target is the monthly target minus targets assigned to team members. Own progress uses the remaining target.</p>
          {peopleState === 'ready' && !errors.bookings && data.bookings !== null && unassignedDoors > 0 && <p className="mt-4 text-xs text-slate-500">{unassignedDoors.toLocaleString('en-IN')} booked doors could not be matched to a sales employee.</p>}
        </section>
      </div>
    );
  }
  const priorityClass = priority => ({
    Critical: 'bg-rose-100 text-rose-700',
    High: 'bg-rose-50 text-rose-700',
    Medium: 'bg-amber-50 text-amber-700',
    Low: 'bg-slate-100 text-slate-600'
  }[priority] || 'bg-slate-100 text-slate-600');

  const reviewReports = () => onNavigate('doo_daily_report');

  return (
    <div className="ops-dashboard bento-dashboard space-y-3">
      {Object.values(errors).some(Boolean) && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          Some live business data could not be loaded. Check your connection or access permissions.
        </p>
      )}

      <div className="bento-row grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {/* Monthly Sales Target */}
        <section className="ops-panel bento-lavender">
          <div className="flex items-center justify-between gap-2">
            <div className="bento-head"><span className="bento-icon text-[#6C4FD8]"><Target /></span><h3 className="ops-title">Monthly Sales Target</h3></div>
            <button type="button" onClick={() => onNavigate('doo_monthly_sales_details')} className="ops-link text-xs">
              View details <ArrowRight size={13} />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <ProgressRing
              value={monthlyProgress?.percentage || 0}
              label={monthlyProgress ? `${Math.min(monthlyProgress.percentage, 999)}%` : '—'}
              detail="of target"
              size={78}
              color={monthlyProgress?.met ? '#2FA66A' : '#2282C6'}
            />
            <div className="min-w-0 flex-1">
              <strong className="block text-base text-slate-900">
                {metricValue('bookings', info.monthlyBooked)} / {monthlyProgress?.target?.toLocaleString('en-IN') || '—'} Doors
              </strong>
              <div className="mt-1 text-xs font-semibold text-[#0D9488]">
                Turnover: ₹{metricValue('bookings', info.monthBookings.reduce((sum, b) => sum + (Number(b.totalAmount || b.amount || b.orderValue || 0) || 0), 0))}
              </div>
              <p className="mt-1 text-[10px] text-slate-500">
                {monthlyProgress
                  ? `${monthlyProgress.remaining.toLocaleString('en-IN')} doors remaining`
                  : targetState === 'error' || errors.bookings
                    ? 'Sales target unavailable'
                    : targetState === 'loading' || data.bookings === null
                      ? 'Loading sales target and bookings…'
                      : 'No monthly sales target configured.'}
              </p>
              {monthlyProgress && (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${monthlyProgress.met ? 'bg-emerald-600' : 'bg-blue-600'}`}
                    style={{ width: `${Math.min(monthlyProgress.percentage, 100)}%` }}
                  />
                </div>
              )}

            </div>
          </div>
        </section>

        <section
          onClick={() => onNavigate('doo_daily_sales_details')}
          className="ops-panel bento-peach cursor-pointer hover:border-blue-300 transition"
        >
          <div className="flex items-center justify-between">
            <div className="bento-head"><span className="bento-icon text-[#C2410C]"><CircleDollarSign /></span><h3 className="ops-title">Today's Sales Report</h3></div>
            <span className="text-[11px] font-semibold text-[#2878E5]">View details →</span>
          </div>
          <div className="mt-3 flex items-center gap-4">
            {(() => {
              const todayDayBookings = info.todayBookings;
              const todayBooked = todayDayBookings.reduce((sum, b) => sum + quantity(b), 0);
              const todayDispatched = todayDayBookings
                .filter(b => ['dispatched', 'delivered', 'completed'].includes(String(b.status || '').trim().toLowerCase()))
                .reduce((sum, b) => sum + quantity(b), 0);
              const dispatchPct = todayBooked > 0 ? Math.min(100, Math.round((todayDispatched / todayBooked) * 100)) : 0;
              return (
                <>
                  <ProgressRing
                    value={dispatchPct}
                    label={metricValue('bookings', todayBooked)}
                    detail="booked"
                    size={78}
                    color="#0D9488"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <strong className="block text-base text-slate-900">
                      {metricValue('bookings', todayDispatched)} / {metricValue('bookings', todayBooked)} Doors
                    </strong>
                    <div className="text-xs font-semibold text-[#0D9488]">
                      Turnover: ₹{metricValue('bookings', todayDayBookings.reduce((sum, b) => sum + (Number(b.totalAmount || b.amount || b.orderValue || 0) || 0), 0))}
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Dispatched / booked doors ({dispatchPct}%)
                    </p>
                  </div>
                </>
              );
            })()}
          </div>
        </section>

        <section
          onClick={() => onNavigate('doo_dept_oversight')}
          className="ops-panel bento-blue cursor-pointer hover:border-purple-300 transition"
        >
          <div className="flex items-center justify-between">
            <div className="bento-head"><span className="bento-icon text-[#1D4ED8]"><Activity /></span><h3 className="ops-title">Operations Progress</h3></div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowOpsStaffDetails(true);
              }}
              className="text-[11px] font-semibold text-[#805AD5] hover:underline cursor-pointer"
            >
              View details →
            </button>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <ProgressRing
              value={todaySummary.completionPercent}
              label={`${todaySummary.completionPercent}%`}
              detail="done"
              size={78}
              color="#805AD5"
            />
            <div className="min-w-0 flex-1 space-y-1 text-xs">
              <strong className="block text-base text-slate-900">
                {todaySummary.complete} / {todaySummary.total} Tasks
              </strong>
              <p className="text-[10px] text-slate-500">
                {todaySummary.open} open · {todaySummary.blocked} blocked
              </p>
            </div>
          </div>
        </section>

        <section className="ops-panel bento-butter">
          <div className="bento-head"><span className="bento-icon text-[#A16207]"><Wallet /></span><h3 className="ops-title">Accounts & Financial Outstanding</h3></div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between bento-white-row px-3 py-2">
              <span className="font-medium text-slate-700">Pending Token Verification</span>
              <strong className="text-[#0D9488]">
                {Array.isArray(data.bookings)
                  ? data.bookings.filter((b) => !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()) && !isPaymentVerified(b) && ![b.paymentStatus, b.accountsClearance, b.status].some(value => String(value || '').toLowerCase().includes('hold'))).length
                  : '—'}
              </strong>
            </div>
            <div className="flex items-center justify-between bento-white-row px-3 py-2">
              <span className="font-medium text-slate-700">Payment Hold Orders</span>
              <strong className="text-rose-700">
                {Array.isArray(data.bookings)
                  ? data.bookings.filter((b) => !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()) && [b.paymentStatus, b.accountsClearance, b.status].some(value => String(value || '').toLowerCase().includes('hold'))).length
                  : '—'}
              </strong>
            </div>
          </div>
        </section>
      </div>

      <div className="bento-row grid items-stretch gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <section className="ops-panel bento-mint">
          <div>
              <h3 className="ops-title bento-head"><span className="bento-icon text-[#1D6B55]"><BarChart3 /></span> Sales Trend <span className="text-[10px] font-normal text-slate-500">(Last 7 Days)</span></h3>
              {data.bookings === null ? (
                <p className="py-8 text-center text-xs text-slate-500">Loading sales trend…</p>
              ) : errors.bookings ? (
                <p className="py-8 text-center text-xs text-rose-700">Sales trend unavailable.</p>
              ) : (
                <>
                  <div className="mt-4 flex h-28 items-end gap-2" role="img" aria-label="Dealer doors booked each day for the last seven days">
                    {info.trend.map(point => <div key={point.date} className="flex h-full min-w-0 flex-1 items-end"><div className="bento-bar w-full rounded-t-full bg-[#1D6B55]" style={{ height: `${point.value / maxTrend * 100}%`, minHeight: point.value ? 4 : 0 }} title={`${point.date}: ${point.value} doors`} /></div>)}
                  </div>
                  <div className="flex justify-between text-[9px] text-slate-500">
                    {info.trend.map(point => <span key={point.date}>{point.date.slice(5)}</span>)}
                  </div>
                </>
              )}
          </div>
        </section>

        <section className="ops-panel">
          <div className="bento-head"><span className="bento-icon text-[#6C4FD8]"><Activity /></span><SectionHeading title={isSelectedToday ? 'Today\'s Key Activities' : `Key Activities - ${dateLabel}`} /></div>
          <div className="mt-2">
            {info.activities.length ? info.activities.map(({ icon: Icon, ...activity }) => (
              <div key={activity.id} className="my-1 flex items-center gap-2.5 rounded-2xl bg-[#F5F4FA] px-3 py-2">
                <span className={`ops-icon ops-${activity.color} h-8 w-8`}>
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <strong className="block truncate text-[10px] text-slate-800">{activity.title}</strong>
                  <span className="mt-0.5 block truncate text-[9px] text-slate-500">{activity.detail}</span>
                </div>
                <time className="shrink-0 text-[9px] text-slate-400">
                  {formatTime(activity.at)}
                </time>
              </div>
            )) : (
              <p className="py-8 text-center text-xs text-slate-500">
                {errors.bookings || errors.events
                  ? 'Some activity data is unavailable.'
                  : data.bookings === null || data.events === null
                    ? 'Activity data is loading...'
                    : 'No recorded activity for this date.'}
              </p>
            )}
          </div>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {isSelectedToday ? 'Live' : 'Selected date'}
          </span>
        </section>
      </div>

        <section className="ops-panel bento-peach">
          <div className="bento-head"><span className="bento-icon text-[#C2410C]"><Truck /></span><SectionHeading title="Monthly Dispatch" /></div>
          <strong className="mt-2 block text-base text-slate-900">{metricValue('events', info.monthlyDispatch, ' Doors')}</strong>
        </section>

      <section className="ops-panel">
        <SectionHeading
          title={<><span className="bento-head"><span className="bento-icon text-[#6C4FD8]"><Users /></span>Department Performance</span> <span className="font-normal text-slate-400">— {isSelectedToday ? 'Today' : dateLabel}</span></>}
          action="View details"
          onAction={() => onNavigate('doo_dept_oversight')}
        />
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {departmentStats.map(department => {
            const isSales = department.id === 'sales';
            const isTransport = department.id === 'transport';
            const value = isSales
              ? metricValue('bookings', info.booked, ' Doors')
              : isTransport
                ? metricValue('events', info.dispatch, ' Doors')
                : `${department.complete} / ${department.total} Tasks`;
            const note = isSales
              ? `${info.bookingCount} dealer bookings today`
              : isTransport
                ? `${department.complete} of ${department.total} tasks complete`
                : `${department.blocked} blocked · ${department.inProgress + department.notStarted} open`;
            const statusColor = department.blocked ? 'text-rose-700' : department.total && department.complete === department.total ? 'text-emerald-700' : 'text-slate-500';
            const Icon = isSales ? DoorOpen : isTransport ? Truck : department.id === 'inventory' ? Boxes : department.id === 'quality' ? BadgeCheck : department.id === 'service' ? Users : FileCheck2;
            return (
              <button
                key={department.id}
                type="button"
                onClick={() => onNavigate(`doo_department_${department.id}`)}
                className="ops-department min-w-0 text-left transition hover:border-blue-300 hover:bg-white"
              >
                <span className={`ops-icon ${isSales ? 'ops-blue' : isTransport ? 'ops-green' : department.id === 'quality' ? 'ops-purple' : 'ops-amber'} h-9 w-9`}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[10px] font-semibold">{department.name}</span>
                  <strong className="block truncate text-xs leading-5 text-slate-900">{value}</strong>
                  <span className="block text-[9px] text-slate-500">{department.complete}/{department.total} tasks done; {department.inProgress} in progress; {department.notStarted} not started; {department.blocked} blocked</span>
                </span>
                <span className="shrink-0">
                  {department.total && department.complete === department.total
                    ? <CheckCircle2 size={16} className="text-emerald-600" />
                    : <span className="text-[9px] font-bold text-slate-400">{department.completionPercent}%</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>


      {showOpsStaffDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Operations Head — Staff Work Details</h3>
                <p className="text-xs text-slate-500">Warehouse, Transport, Purchase, Service & HR staff task breakdown</p>
              </div>
              <button
                type="button"
                onClick={() => setShowOpsStaffDetails(false)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100 text-xs">
              {employees
                .filter((emp) => {
                  const txt = `${emp.department || emp.departmentId || ''} ${emp.role || ''} ${emp.designation || ''}`.toLowerCase();
                  return ['warehouse', 'transport', 'purchase', 'service', 'hr', 'inventory', 'qc', 'dispatch', 'driver', 'technician', 'operations'].some((k) => txt.includes(k));
                })
                .map((emp) => {
                  const empIds = [emp.id, emp.uid, emp.employeeId].filter(Boolean).map(String);
                  const empTasks = tasks.filter((t) =>
                    [t.assignedToId, t.assignedTo, t.assigneeId, ...(t.assigneeIds || [])].some((id) => id && empIds.includes(String(id)))
                  );
                  const done = empTasks.filter((t) => ['done', 'completed', 'approved'].includes(String(t.status || '').toLowerCase())).length;
                  const overdue = empTasks.filter((t) => {
                    const s = String(t.status || '').toLowerCase();
                    const due = String(t.deadlineDate || t.dueDate || t.taskDate || '').slice(0, 10);
                    return !['done', 'completed', 'approved'].includes(s) && due && due < selectedDate;
                  }).length;
                  const pending = Math.max(0, empTasks.length - done);
                  return (
                    <div key={emp.id || emp.uid || emp.email} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <div className="font-bold text-slate-900">{emp.fullName || emp.name}</div>
                        <div className="text-[11px] text-slate-500">{emp.role} · {emp.department || emp.departmentId || 'Operations'}</div>
                      </div>
                      <div className="flex items-center gap-3 font-semibold">
                        <span className="text-slate-700">Total: {empTasks.length}</span>
                        <span className="text-emerald-700">Done: {done}</span>
                        <span className="text-amber-700">Pending: {pending}</span>
                        <span className="text-rose-700">Overdue: {overdue}</span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
