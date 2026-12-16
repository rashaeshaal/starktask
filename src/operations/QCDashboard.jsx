import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  PackageCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString, getDateOffset } from '../dateUtils';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const qtyOf = (b) =>
  Number(b.totalQuantity) ||
  (b.lines || []).reduce((s, l) => s + (Number(l.quantity) || 0), 0);

const dateStrOf = (val) => {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  const d = val?.toDate ? val.toDate() : new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

export default function QCDashboard({
  currentUser,
  tasks = [],
  notifications = [],
  onNavigate,
  onOpenTaskDetails,
  onMarkNotificationRead,
}) {
  const [period, setPeriod] = useState('today');
  const [customStart, setCustomStart] = useState(getTodayDateString());
  const [customEnd, setCustomEnd] = useState(getTodayDateString());
  const [routeFilter, setRouteFilter] = useState('all');
  const [bookings, setBookings] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  const todayStr = getTodayDateString();
  const yesterdayStr = getDateOffset(-1);
  const firstName = String(currentUser?.fullName || currentUser?.name || 'Supervisor').trim().split(' ')[0];
  const roleLabel = currentUser?.role || currentUser?.designation || 'QC Dispatch Supervisor';
  const deptLabel = currentUser?.department || 'Quality Control';

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'dealerBookings'), (snap) => {
      setBookings(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    const u2 = onSnapshot(collection(db, 'dispatchRoutes'), (snap) => {
      setRoutes(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => {
      u1();
      u2();
    };
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifOpen]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const filteredBookings = useMemo(() => {
    if (period === 'today') {
      return bookings.filter((b) => dateStrOf(b.bookingDate || b.bookedAt || b.createdAt) === todayStr);
    }
    if (period === 'yesterday') {
      return bookings.filter((b) => dateStrOf(b.bookingDate || b.bookedAt || b.createdAt) === yesterdayStr);
    }
    if (period === 'week') {
      const start = getDateOffset(-6);
      return bookings.filter((b) => {
        const ds = dateStrOf(b.bookingDate || b.bookedAt || b.createdAt);
        return ds >= start && ds <= todayStr;
      });
    }
    if (period === 'month') {
      const m = todayStr.slice(0, 7);
      return bookings.filter((b) => dateStrOf(b.bookingDate || b.bookedAt || b.createdAt).startsWith(m));
    }
    return bookings.filter((b) => {
      const ds = dateStrOf(b.bookingDate || b.bookedAt || b.createdAt);
      return (!customStart || ds >= customStart) && (!customEnd || ds <= customEnd);
    });
  }, [bookings, period, todayStr, yesterdayStr, customStart, customEnd]);

  const kpis = useMemo(() => {
    const received = filteredBookings.length;
    const passedList = filteredBookings.filter((b) => b.qcCompleted || b.qcStage === 'completed');
    const failedList = filteredBookings.filter((b) => b.qcStage === 'declined');
    const pendingList = filteredBookings.filter((b) => !b.qcCompleted && b.qcStage !== 'completed' && b.qcStage !== 'declined');
    const readyList = passedList.filter((b) => !b.dispatchCompleted && String(b.status || '').toLowerCase() !== 'dispatched');
    const dispatchedList = filteredBookings.filter((b) => b.dispatchCompleted || String(b.status || '').toLowerCase() === 'dispatched');
    const loadedOrders = routes.filter((r) => r.state === 'loaded').reduce((s, r) => s + (r.items?.length || 0), 0);

    const doorsInspected = [...passedList, ...failedList].reduce((s, b) => s + qtyOf(b), 0);
    const doorsReady = readyList.reduce((s, b) => s + qtyOf(b), 0);
    const doorsDispatched = dispatchedList.reduce((s, b) => s + qtyOf(b), 0);

    return {
      received,
      passed: passedList.length,
      failed: failedList.length,
      pending: pendingList.length,
      ready: readyList.length,
      loaded: loadedOrders,
      dispatched: dispatchedList.length,
      doorsInspected,
      doorsReady,
      doorsDispatched,
      pendingDispatch: Math.max(0, received - dispatchedList.length),
    };
  }, [filteredBookings, routes]);

  const pipeline = useMemo(() => {
    const qcVerified = bookings.filter((b) => (b.qcCompleted || b.qcStage === 'completed') && !b.routeDispatchId).length;
    const prepared = routes.filter((r) => r.state === 'prepared').length;
    const driverAssigned = routes.filter((r) => r.state === 'driver_assigned').length;
    const loaded = routes.filter((r) => r.state === 'loaded').length;
    const dispatched = routes.filter((r) => r.state === 'dispatched').length;
    return [
      { label: 'QC Verified (Orders)', count: qcVerified, cls: 'bg-blue-50 text-blue-700 border-blue-200' },
      { label: 'Route Prepared', count: prepared, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
      { label: 'Driver Assigned', count: driverAssigned, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
      { label: 'Loaded', count: loaded, cls: 'bg-purple-50 text-purple-700 border-purple-200' },
      { label: 'Dispatched', count: dispatched, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    ];
  }, [bookings, routes]);

  const attentionOrders = useMemo(() => {
    return bookings
      .filter((b) => b.qcStage === 'declined' || String(b.accountsStatus || b.status || '').toLowerCase().includes('hold'))
      .slice(0, 8);
  }, [bookings]);

  const visibleRoutes = useMemo(() => {
    if (routeFilter === 'all') return routes;
    return routes.filter((r) => r.state === routeFilter);
  }, [routes, routeFilter]);

  return (
    <div className="min-h-full bg-[#F8FAF9] text-[#10172A] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5">
        <div>
          <h1 className="text-xl font-bold text-[#05331F]">QC &amp; Dispatch Dashboard</h1>
          <p className="mt-1 text-xs text-slate-500">
            {getGreeting()}, <strong className="text-slate-800">{firstName}</strong> · {roleLabel} · {deptLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-[#F8FAF9] px-3 text-xs font-semibold text-slate-700"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="custom">Custom Range</option>
          </select>

          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="h-10 rounded-xl border border-slate-200 px-2.5 text-xs" />
              <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="h-10 rounded-xl border border-slate-200 px-2.5 text-xs" />
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate?.('daily_report')}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="h-4 w-4 text-[#05331F]" /> Daily Report
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('qc_orders')}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#05331F] px-4 text-xs font-semibold text-white hover:bg-[#07472b] cursor-pointer"
          >
            <PackageCheck className="h-4 w-4" /> QC Orders
          </button>

          {/* Notification Bell */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((p) => !p)}
              aria-label="Notifications"
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-xs font-bold">Notifications</span>
                  {unreadCount > 0 && <span className="text-[10px] font-semibold text-blue-600">{unreadCount} unread</span>}
                </div>
                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-slate-500">No notifications yet.</p>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onMarkNotificationRead?.(n.id);
                          setNotifOpen(false);
                          if (n.taskId) {
                            const found = tasks.find((t) => t.id === n.taskId);
                            if (found) onOpenTaskDetails?.(found);
                          } else if (n.bookingId) {
                            onNavigate?.('qc_orders');
                          }
                        }}
                        className={`w-full px-4 py-3 text-left hover:bg-slate-50 cursor-pointer ${!n.read ? 'bg-blue-50/50' : ''}`}
                      >
                        <p className="text-xs font-bold text-slate-900">{n.title || 'Notification'}</p>
                        {n.message && <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{n.message}</p>}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 6 Primary KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'QC Orders Received', val: kpis.received, icon: ClipboardCheck, cls: 'border-blue-200 text-blue-700' },
            { label: 'QC Passed', val: kpis.passed, icon: CheckCircle2, cls: 'border-emerald-200 text-emerald-700' },
            { label: 'QC Failed', val: kpis.failed, icon: XCircle, cls: 'border-rose-200 text-rose-700' },
            { label: 'Ready for Dispatch', val: kpis.ready, icon: Clock3, cls: 'border-amber-200 text-amber-700' },
            { label: 'Orders Loaded', val: kpis.loaded, icon: PackageCheck, cls: 'border-purple-200 text-purple-700' },
            { label: 'Orders Dispatched', val: kpis.dispatched, icon: Truck, cls: 'border-teal-200 text-teal-700' },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => onNavigate?.('qc_orders')}
                className={`rounded-xl border bg-white p-4 text-left transition hover:shadow-xs cursor-pointer ${c.cls}`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>{c.label}</span>
                  <Icon className="h-4 w-4" />
                </div>
                <strong className="mt-2 block text-2xl font-bold text-slate-900">{c.val}</strong>
              </button>
            );
          })}
        </section>
      )}

      {/* Dispatch Pipeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#05331F]">Dispatch Pipeline</h2>
          <button type="button" onClick={() => onNavigate?.('qc_orders')} className="inline-flex items-center gap-1 text-xs font-semibold text-[#05331F] hover:underline cursor-pointer">
            Open QC Orders <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {pipeline.map((p) => (
            <div key={p.label} className={`rounded-xl border p-3.5 ${p.cls}`}>
              <p className="text-[11px] font-semibold">{p.label}</p>
              <strong className="mt-1 block text-xl font-bold">{p.count}</strong>
            </div>
          ))}
        </div>
      </section>

      {/* Route Status Overview & Quality Issues */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#05331F]">Route Status Overview</h2>
            <select
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-[#F8FAF9] px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="all">All Routes</option>
              <option value="prepared">Awaiting Driver</option>
              <option value="driver_assigned">Driver Assigned</option>
              <option value="loaded">Loaded</option>
              <option value="dispatched">Dispatched</option>
            </select>
          </div>

          {visibleRoutes.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No routes match this filter.</p>
          ) : (
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto text-xs">
              {visibleRoutes.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold capitalize text-slate-900">{r.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {r.items?.length || 0} orders · Driver: {r.driverName || 'Unassigned'} {r.vehicleNumber ? `(${r.vehicleNumber})` : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-700">
                    {r.state}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-rose-700 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" /> Quality Issues &amp; Attention Required
            </h2>
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
              {attentionOrders.length}
            </span>
          </div>

          {attentionOrders.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No failed or held orders right now.</p>
          ) : (
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto text-xs">
              {attentionOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold text-slate-900">{o.dealerName || 'Order'} · #{String(o.bookingCode || o.id).slice(-6)}</p>
                    <p className="text-[11px] text-rose-600">
                      {o.qcStage === 'declined' ? `QC Declined: ${o.qcDeclineReason || 'No reason'}` : 'Accounts Payment Hold'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('qc_orders')}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#05331F] hover:bg-slate-50 cursor-pointer"
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
