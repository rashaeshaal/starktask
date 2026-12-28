import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Package,
  ShoppingCart,
  Truck,
  Users,
  Warehouse
} from 'lucide-react';
import { db } from '../firebase';
import { subscribeToEmployees } from '../firestoreService';
import { getTodayDateString } from '../dateUtils';

function getBookingDoors(b) {
  return Number(b?.totalQuantity) || (b?.lines || []).reduce((s, l) => s + (Number(l?.quantity) || 0), 0);
}

function getBookingDate(b) {
  return String(b?.bookingDate || b?.bookedAt || b?.createdAt || '').slice(0, 10);
}

function isCancelled(b) {
  return ['cancelled', 'canceled'].includes(String(b?.status || '').toLowerCase());
}

function isDispatched(b) {
  const s = String(b?.status || b?.dispatchStatus || '').toLowerCase();
  return s.includes('dispatch') || s.includes('deliver') || s === 'completed';
}

function isDelivered(b) {
  const s = String(b?.status || b?.dispatchStatus || '').toLowerCase();
  return s.includes('deliver') || s === 'completed';
}

function pickReportMetric(report, keys) {
  if (!report) return null;
  const sources = [report, report.metrics || {}, report.data || {}, report.fields || {}];
  for (const src of sources) {
    for (const k of keys) {
      if (src[k] !== undefined && src[k] !== null && src[k] !== '') return src[k];
    }
  }
  return null;
}

const OPS_DEPT_KEYWORDS = [
  'warehouse', 'transport', 'purchase', 'service', 'hr',
  'inventory', 'qc', 'dispatch', 'driver', 'technician', 'operations'
];

function isOpsScoped(text = '') {
  const s = String(text || '').toLowerCase();
  return OPS_DEPT_KEYWORDS.some((kw) => s.includes(kw));
}

export default function OperationsHeadDashboard({ currentUser, tasks = [], bookings = [], onNavigate }) {
  const [dailyReports, setDailyReports] = useState([]);
  const [employees, setEmployees] = useState([]);
  const today = getTodayDateString();
  const monthPrefix = today.slice(0, 7);

  useEffect(() => {
    const q = query(collection(db, 'dailyReports'), where('reportDate', '==', today));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setDailyReports(all.filter((r) => isOpsScoped(`${r.department || ''} ${r.deptKey || ''} ${r.role || ''}`)));
    }, () => {});
    return () => unsub();
  }, [today]);

  useEffect(() => {
    const unsub = subscribeToEmployees((list) => {
      const opsStaff = (list || []).filter((e) =>
        isOpsScoped(`${e.department || ''} ${e.role || ''} ${e.designation || ''}`)
      );
      setEmployees(opsStaff);
    }, currentUser);
    return () => unsub?.();
  }, [currentUser]);

  const ids = [currentUser?.id, currentUser?.uid, currentUser?.employeeId].filter(Boolean).map(String);
  const myPendingTasks = useMemo(() => tasks.filter((t) =>
    [t.assignedToId, t.assignedTo, t.assigneeId, ...(t.assigneeIds || [])].some((id) => id && ids.includes(String(id))) &&
    !['done', 'completed', 'approved'].includes(String(t.status || '').toLowerCase()) &&
    String(t.deadlineDate || t.dueDate || t.taskDate || '').slice(0, 10) === today
  ), [tasks, ids, today]);

  const activeBookings = useMemo(() => bookings.filter((b) => !isCancelled(b)), [bookings]);
  const orderPipeline = useMemo(() => {
    const stages = {
      booked: { label: 'Booked / Pending', orders: 0, doors: 0, tone: 'bg-slate-100 text-slate-700 border-slate-200' },
      processing: { label: 'In Production / Approved', orders: 0, doors: 0, tone: 'bg-blue-50 text-blue-700 border-blue-200' },
      ready: { label: 'Ready for Dispatch', orders: 0, doors: 0, tone: 'bg-amber-50 text-amber-700 border-amber-200' },
      dispatched: { label: 'Dispatched / Delivered', orders: 0, doors: 0, tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
    };
    activeBookings.forEach((b) => {
      const s = String(b?.status || b?.dispatchStatus || '').toLowerCase();
      const doors = getBookingDoors(b);
      if (s.includes('dispatch') || s.includes('deliver') || s === 'completed') {
        stages.dispatched.orders += 1;
        stages.dispatched.doors += doors;
      } else if (s.includes('ready') || s.includes('qc') || s.includes('pack')) {
        stages.ready.orders += 1;
        stages.ready.doors += doors;
      } else if (s.includes('prod') || s.includes('process') || s.includes('confirm') || s.includes('approv')) {
        stages.processing.orders += 1;
        stages.processing.doors += doors;
      } else {
        stages.booked.orders += 1;
        stages.booked.doors += doors;
      }
    });
    return Object.values(stages);
  }, [activeBookings]);
  const monthBookings = useMemo(() => activeBookings.filter((b) => getBookingDate(b).startsWith(monthPrefix)), [activeBookings, monthPrefix]);
  const todayBookings = useMemo(() => activeBookings.filter((b) => getBookingDate(b) === today), [activeBookings, today]);

  const monthDispatchedBookings = useMemo(() => monthBookings.filter(isDispatched), [monthBookings]);
  const monthDeliveredBookings = useMemo(() => monthBookings.filter(isDelivered), [monthBookings]);
  const monthDoorsBooked = useMemo(() => monthBookings.reduce((s, b) => s + getBookingDoors(b), 0), [monthBookings]);
  const monthDoorsDispatched = useMemo(() => monthDispatchedBookings.reduce((s, b) => s + getBookingDoors(b), 0), [monthDispatchedBookings]);

  const todayDispatchedDoors = useMemo(() => todayBookings.filter(isDispatched).reduce((s, b) => s + getBookingDoors(b), 0), [todayBookings]);
  const todayPendingDispatch = useMemo(() => todayBookings.filter((b) => !isDispatched(b)).length, [todayBookings]);

  const openIssues = useMemo(() => tasks.filter((t) => {
    const s = String(t.status || '').toLowerCase();
    const due = String(t.deadlineDate || t.dueDate || t.taskDate || '').slice(0, 10);
    return !['done', 'completed', 'approved'].includes(s) && (t.isEscalated || s === 'blocked' || (due && due < today));
  }), [tasks, today]);

  const serviceTasks = useMemo(() => tasks.filter((t) =>
    String(t.department || t.category || '').toLowerCase().includes('service') ||
    String(t.title || '').toLowerCase().includes('complaint')
  ), [tasks]);
  const openServiceTasks = serviceTasks.filter((t) => !['done', 'completed', 'approved'].includes(String(t.status || '').toLowerCase()));
  const resolvedServiceTasks = serviceTasks.filter((t) => ['done', 'completed', 'approved'].includes(String(t.status || '').toLowerCase()));

  const findDeptReport = (dept) => dailyReports.find((r) =>
    String(r.department || r.deptKey || r.role || '').toLowerCase().includes(dept)
  );

  const whReport = findDeptReport('warehouse');
  const trReport = findDeptReport('transport');
  const puReport = findDeptReport('purchase');
  const svReport = findDeptReport('service');
  const hrReport = findDeptReport('hr');

  const warehouseStockVal = pickReportMetric(whReport, ['closingStock', 'totalStock', 'stock']);
  const transportVehiclesVal = pickReportMetric(trReport, ['vehiclesOnRoute', 'activeVehicles', 'vehicles']);
  const purchaseOrdersVal = pickReportMetric(puReport, ['purchaseOrders', 'ordersRaised', 'orders']);
  const stockAccuracyVal = pickReportMetric(whReport, ['stockAccuracy', 'accuracy']);
  const activeEmployeesCount = employees.filter((e) => String(e.employmentStatus || 'active').toLowerCase() === 'active').length;

  const dispatchPct = monthDoorsBooked > 0 ? Math.round((monthDoorsDispatched / monthDoorsBooked) * 100) : 0;
  const dayOfMonth = Math.max(1, Number(today.slice(8, 10)) || 1);
  const dailyRunRate = Math.round(monthDoorsDispatched / dayOfMonth);

  const kpiCards = [
    {
      label: 'Monthly Dispatch',
      value: `${monthDoorsDispatched.toLocaleString()}`,
      sub: `of ${monthDoorsBooked.toLocaleString()} booked doors`,
      badge: `${dispatchPct}%`,
      accent: 'text-blue-700 bg-blue-50'
    },
    {
      label: 'Deliveries',
      value: `${monthDeliveredBookings.length}`,
      sub: `of ${monthDispatchedBookings.length || monthBookings.length} orders`,
      badge: 'This Month',
      accent: 'text-emerald-700 bg-emerald-50'
    },
    {
      label: 'Stock Accuracy',
      value: stockAccuracyVal !== null ? `${stockAccuracyVal}%` : (whReport ? 'Submitted' : 'Pending'),
      sub: whReport ? 'From Warehouse report' : 'Awaiting daily report',
      badge: whReport ? 'Live' : 'Report',
      accent: 'text-violet-700 bg-violet-50'
    },
    {
      label: 'Complaints Resolved',
      value: `${resolvedServiceTasks.length} / ${serviceTasks.length}`,
      sub: `${openServiceTasks.length} currently open`,
      badge: 'Service',
      accent: 'text-amber-700 bg-amber-50'
    }
  ];

  const todayPulse = [
    {
      label: 'Warehouse Stock',
      value: warehouseStockVal !== null ? `${warehouseStockVal}` : `${todayPendingDispatch}`,
      unit: warehouseStockVal !== null ? 'Doors' : 'Pending',
      sub: warehouseStockVal !== null ? 'From Warehouse report' : 'Awaiting dispatch today',
      icon: Warehouse,
      tone: 'bg-blue-50 text-blue-600'
    },
    {
      label: 'Dispatch Today',
      value: `${todayDispatchedDoors}`,
      unit: 'Doors',
      sub: `${todayBookings.length} bookings today`,
      icon: Package,
      tone: 'bg-emerald-50 text-emerald-600'
    },
    {
      label: 'Transport',
      value: transportVehiclesVal !== null ? `${transportVehiclesVal}` : `${monthDeliveredBookings.length}`,
      unit: transportVehiclesVal !== null ? 'Vehicles' : 'Delivered',
      sub: trReport ? 'From Transport report' : 'Live booking deliveries',
      icon: Truck,
      tone: 'bg-violet-50 text-violet-600'
    },
    {
      label: 'Purchase Orders',
      value: purchaseOrdersVal !== null ? String(purchaseOrdersVal) : (puReport ? 'In' : '0'),
      unit: 'Today',
      sub: puReport ? 'From Purchase report' : 'No report today',
      icon: ShoppingCart,
      tone: 'bg-amber-50 text-amber-600'
    },
    {
      label: 'Service Complaints',
      value: `${serviceTasks.length}`,
      unit: 'Total',
      sub: `Open: ${openServiceTasks.length}`,
      icon: CheckCircle2,
      tone: 'bg-sky-50 text-sky-600'
    },
    {
      label: 'Pending Issues',
      value: `${openIssues.length}`,
      unit: 'Action',
      sub: 'Overdue & blocked tasks',
      icon: AlertTriangle,
      tone: 'bg-rose-50 text-rose-600'
    }
  ];

  const departments = [
    {
      name: 'Warehouse',
      value: whReport ? (warehouseStockVal !== null ? `${warehouseStockVal} Doors` : 'Report In') : `${todayPendingDispatch} Pending`,
      sub: whReport ? 'Daily report submitted' : 'Awaiting daily report',
      ready: Boolean(whReport)
    },
    {
      name: 'Transport',
      value: trReport ? (transportVehiclesVal !== null ? `${transportVehiclesVal} Vehicles` : 'Report In') : `${todayDispatchedDoors} Doors`,
      sub: trReport ? 'Daily report submitted' : 'Dispatched today',
      ready: Boolean(trReport)
    },
    {
      name: 'Purchase',
      value: puReport ? (purchaseOrdersVal !== null ? `${purchaseOrdersVal} Orders` : 'Report In') : 'Pending',
      sub: puReport ? 'Daily report submitted' : 'Awaiting daily report',
      ready: Boolean(puReport)
    },
    {
      name: 'Service',
      value: svReport ? 'Report In' : `${openServiceTasks.length} Open`,
      sub: `${resolvedServiceTasks.length} resolved`,
      ready: Boolean(svReport)
    },
    {
      name: 'HR',
      value: hrReport ? 'Report In' : `${activeEmployeesCount} Staff`,
      sub: hrReport ? 'Daily report submitted' : 'Active employees',
      ready: Boolean(hrReport)
    },
    {
      name: 'Daily Reports',
      value: `${dailyReports.length} Submitted`,
      sub: `${todayBookings.length} bookings today`,
      ready: dailyReports.length > 0
    }
  ];

  const activities = useMemo(() => {
    const items = [];
    dailyReports.slice(0, 5).forEach((r) => {
      items.push({
        title: `${r.department || r.role || 'Department'} Report Submitted`,
        detail: `${r.submittedByName || r.employeeName || 'Staff'} · ${String(r.updatedAt || r.createdAt || today).slice(11, 16) || 'Today'}`,
        type: 'report'
      });
    });
    todayBookings.slice(0, 4).forEach((b) => {
      items.push({
        title: `Booking ${b.bookingNumber || b.id?.slice(0, 6) || ''} · ${getBookingDoors(b)} Doors`,
        detail: `${b.dealerName || 'Dealer'} · ${b.status || 'Booked'}`,
        type: 'booking'
      });
    });
    return items.slice(0, 7);
  }, [dailyReports, todayBookings, today]);

  return (
    <div className="space-y-5 text-[#142444]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Operations Head</h1>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">Live</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {['Warehouse', 'Transport', 'Purchase', 'Service', 'HR'].map((dept) => (
              <span key={dept} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {dept}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            {today}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('daily_report')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
          >
            <ClipboardList size={14} /> Daily Reports
          </button>
        </div>
      </header>

      {/* Pending Schedule Alert */}
      {myPendingTasks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 shadow-2xs">
          <div className="flex items-center gap-2.5 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-white"><Bell size={16} /></span>
            <span>You have {myPendingTasks.length} pending task{myPendingTasks.length > 1 ? 's' : ''} in My Schedule</span>
          </div>
          <button type="button" onClick={() => onNavigate('my_tasks')} className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700 cursor-pointer">
            Open My Schedule
          </button>
        </div>
      )}

      {/* Sales Order Pipeline (Booking -> Dispatch) */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Sales Order Status (Booking → Dispatch)</h2>
            <p className="text-xs text-slate-500">Live pipeline across {activeBookings.length} active orders</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63D8] hover:underline cursor-pointer"
          >
            View Door Bookings <ArrowRight size={14} />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {orderPipeline.map((stage) => (
            <div key={stage.label} className={`rounded-xl border p-3.5 ${stage.tone}`}>
              <div className="text-xs font-semibold">{stage.label}</div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold">{stage.orders}</span>
                <span className="text-xs font-medium opacity-80">orders</span>
              </div>
              <div className="mt-0.5 text-[11px] font-medium opacity-80">{stage.doors.toLocaleString()} Doors</div>
            </div>
          ))}
        </div>
      </section>

      {/* Top KPI Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((k) => (
          <div key={k.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">{k.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${k.accent}`}>{k.badge}</span>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{k.value}</div>
            <div className="mt-1 text-[11px] text-slate-500">{k.sub}</div>
          </div>
        ))}
      </section>

      {/* Main 2-Column Executive Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Left 2 Columns */}
        <div className="space-y-5 xl:col-span-2">
          {/* Monthly Progress */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Monthly Dispatch Progress</h2>
                <p className="text-xs text-slate-500">Booked vs. dispatched doors for {monthPrefix}</p>
              </div>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{dispatchPct}%</span>
            </div>
            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-[#1D63D8] transition-all" style={{ width: `${Math.min(100, dispatchPct)}%` }} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-xs">
              <div>
                <span className="text-slate-500">Dispatched</span>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{monthDoorsDispatched.toLocaleString()} Doors</div>
              </div>
              <div>
                <span className="text-slate-500">Balance</span>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{Math.max(0, monthDoorsBooked - monthDoorsDispatched).toLocaleString()} Doors</div>
              </div>
              <div>
                <span className="text-slate-500">Daily Run Rate</span>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{dailyRunRate} Doors/day</div>
              </div>
            </div>
          </section>

          {/* Today's Operational Pulse */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Overview · Today</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {todayPulse.map(({ label, value, unit, sub, icon: Icon, tone }) => (
                <div key={label} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <span className="text-xl font-bold text-slate-900">{value}</span>
                      <span className="text-[11px] font-medium text-slate-500">{unit}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Department Performance */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Department Performance · Today</h2>
              <button
                type="button"
                onClick={() => onNavigate('daily_report')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63D8] hover:underline cursor-pointer"
              >
                View Reports <ArrowRight size={14} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {departments.map((d) => (
                <div key={d.name} className="rounded-xl border border-slate-100 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">{d.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${d.ready ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {d.ready ? 'Report In' : 'Live'}
                    </span>
                  </div>
                  <div className="mt-1.5 text-base font-bold text-slate-900">{d.value}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{d.sub}</div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Today's Key Activities */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-[#1D63D8]" />
              <h2 className="text-sm font-bold text-slate-900">Today's Key Activities</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              {activities.length}
            </span>
          </div>
          {activities.length > 0 ? (
            <div className="mt-2 divide-y divide-slate-100">
              {activities.map((a, idx) => (
                <div key={idx} className="flex items-start gap-2.5 py-3 text-xs">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.type === 'report' ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800">{a.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{a.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center py-12 text-center text-xs text-slate-400">
              No department reports or bookings logged yet today.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
