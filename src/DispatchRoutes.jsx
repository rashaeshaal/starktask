import React, { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { isPaymentVerified } from './paymentStatus';

export async function prepareRoute(name, orders) {
  if (!orders.length) throw new Error('Add orders to this route first.');
  const routeRef = doc(collection(db, 'dispatchRoutes'));
  await runTransaction(db, async (tx) => {
    const snaps = await Promise.all(orders.map((order) => tx.get(doc(db, 'dealerBookings', order.id))));
    if (snaps.some((snap) => !snap.exists() || snap.data().routeName !== name || snap.data().routeDispatchId)) throw new Error('Route orders changed or are already in a route report. Refresh and try again.');
    if (snaps.some((snap) => !isPaymentVerified(snap.data()))) throw new Error('Accounts must verify every order before the route can be completed.');
    const items = snaps.map((snap) => { const b = snap.data(); return { id: snap.id, bookingCode: b.bookingCode || snap.id, dealerName: b.dealerName || '', customerName: b.customerName || '', siteAddressDetail: b.siteAddressDetail || '', sitePhone: b.sitePhone || '', sitePincode: b.sitePincode || '', lines: b.lines || [], totalQuantity: Number(b.totalQuantity || 0) }; });
    tx.set(routeRef, { name, items, bookingIds: items.map((item) => item.id), state: 'prepared', createdAt: new Date().toISOString() });
    snaps.forEach((snap) => tx.update(snap.ref, { routeDispatchId: routeRef.id }));
  });
}

export default function DispatchRoutes({ stage, currentUser }) {
  const [routes, setRoutes] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [driverRoute, setDriverRoute] = useState(null);
  const [driverName, setDriverName] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [driverFilter, setDriverFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [collapsedRoutes, setCollapsedRoutes] = useState({});
  const [drivers, setDrivers] = useState([]);
  useEffect(() => onSnapshot(collection(db, 'employees'), (snap) => {
    const list = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((e) => {
        const role = String(e.role || e.designation || '').toLowerCase();
        const dept = String(e.department || '').toLowerCase();
        const active = String(e.status || 'active').toLowerCase() === 'active';
        return active && (role.includes('driver') || dept.includes('transport'));
      })
      .map((e) => String(e.fullName || e.name || '').trim())
      .filter(Boolean);
    setDrivers(Array.from(new Set(list)).sort());
  }), []);
  useEffect(() => onSnapshot(collection(db, 'dispatchRoutes'), (snap) => {
    setRoutes(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))));
    setLoading(false);
  }, (err) => { console.error(err); setError('Could not load route reports. Check access and connection.'); setLoading(false); }), []);
  const isNihas = String(currentUser?.employeeId || '') === '178' || String(currentUser?.email || '').toLowerCase() === 'muhammed.nihas@starkdoors.com';
  const transition = async (route, action) => {
    setBusy(route.id); setError('');
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'dispatchRoutes', route.id);
        const routeSnap = await tx.get(ref);
        if (!routeSnap.exists()) throw new Error('Route report no longer exists.');
        const data = routeSnap.data();
        const bookingSnaps = await Promise.all(data.bookingIds.map((id) => tx.get(doc(db, 'dealerBookings', id))));
        if (bookingSnaps.some((snap) => !snap.exists() || snap.data().routeDispatchId !== route.id)) throw new Error('A route order is missing or has changed.');
        if (action === 'driver') {
          if (data.state !== 'prepared') throw new Error('This route is no longer awaiting driver details.');
          if (bookingSnaps.some((snap) => !isPaymentVerified(snap.data()))) throw new Error('All orders must be verified by Accounts before adding driver details.');
          if (!driverName.trim() || !vehicle.trim()) throw new Error('Enter the driver name and vehicle number.');
          tx.update(ref, { state: 'driver_assigned', driverName: driverName.trim(), vehicleNumber: vehicle.trim(), driverAssignedAt: new Date().toISOString() });
        } else if (action === 'loaded') {
          if (data.state !== 'driver_assigned' || !data.driverName || !data.vehicleNumber) throw new Error('Driver details are required before loading.');
          if (bookingSnaps.some((snap) => !isPaymentVerified(snap.data()))) throw new Error('All orders must remain verified before loading.');
          tx.update(ref, { state: 'loaded', loadedAt: new Date().toISOString() });
        } else {
          if (!isNihas || data.state !== 'loaded') throw new Error('Only Nihas can complete a loaded route.');
          if (bookingSnaps.some((snap) => !isPaymentVerified(snap.data()))) throw new Error('All orders must remain verified before dispatch.');
          tx.update(ref, { state: 'dispatched', dispatchedAt: new Date().toISOString() });
          bookingSnaps.forEach((snap) => tx.update(snap.ref, { status: 'Dispatched', dispatchCompleted: true, dispatchedAt: new Date().toISOString(), driverName: data.driverName, vehicleNumber: data.vehicleNumber }));
        }
      });
      setDriverRoute(null); setDriverName(''); setVehicle('');
    } catch (err) { console.error(err); setError(err.message || 'Could not update the route. Please try again.'); }
    finally { setBusy(''); }
  };
  const driverOptions = Array.from(new Set(routes.map((r) => String(r.driverName || '').trim()).filter(Boolean))).sort();
  const visibleRoutes = driverFilter === 'all'
    ? routes
    : driverFilter === '__unassigned__'
      ? routes.filter((r) => !String(r.driverName || '').trim())
      : routes.filter((r) => String(r.driverName || '').trim() === driverFilter);

  const [selectedRouteId, setSelectedRouteId] = useState('');
  const activeRoute = visibleRoutes.find((r) => r.id === selectedRouteId) || visibleRoutes[0] || null;
  const routeSteps = [
    { key: 'prepared', label: 'Awaiting driver' },
    { key: 'driver_assigned', label: 'Driver assigned' },
    { key: 'loaded', label: 'Loaded' },
    { key: 'dispatched', label: 'Dispatched' },
  ];
  const stepIndex = (state) => Math.max(0, routeSteps.findIndex((s) => s.key === state));

  return (
    <section className="space-y-4">
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">{error}</p>}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr] items-start">
          {/* Left: Driver filter + Route list */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5">
            <select
              aria-label="Filter by driver"
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0877C9] focus:outline-none"
            >
              <option value="all">All drivers</option>
              <option value="__unassigned__">Awaiting driver</option>
              {driverOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            {!visibleRoutes.length ? (
              <p className="py-8 text-center text-xs text-slate-500">No route reports match this filter.</p>
            ) : (
              <div className="space-y-1.5">
                {visibleRoutes.map((route) => {
                  const isSelected = activeRoute?.id === route.id;
                  const statusText = ({ prepared: 'Awaiting driver', driver_assigned: 'Driver assigned', loaded: 'Loaded', dispatched: 'Dispatched' })[route.state] || route.state;
                  const statusCls = route.state === 'dispatched' || route.state === 'loaded'
                    ? 'text-emerald-600'
                    : route.state === 'driver_assigned'
                      ? 'text-blue-600'
                      : 'text-amber-600';
                  return (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => setSelectedRouteId(route.id)}
                      className={`w-full rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
                        isSelected ? 'border-blue-200 bg-blue-50/70' : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 capitalize">{route.name}</span>
                        <span className="text-[11px] text-slate-500">{route.items?.length || 0} {route.items?.length === 1 ? 'order' : 'orders'}</span>
                      </div>
                      <p className={`mt-1 text-[11px] font-semibold ${statusCls}`}>{statusText}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Selected route detail */}
          {activeRoute ? (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 capitalize">{activeRoute.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {activeRoute.items?.length || 0} {activeRoute.items?.length === 1 ? 'order' : 'orders'}
                    {activeRoute.driverName ? ` · Driver: ${activeRoute.driverName} (${activeRoute.vehicleNumber})` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {stage === 'transportation' && activeRoute.state === 'prepared' && (
                    <button type="button" onClick={() => { setDriverRoute(activeRoute.id); setDriverName(''); setVehicle(''); setError(''); }} className="rounded-xl bg-[#0877C9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0663A8] cursor-pointer">
                      Add driver details
                    </button>
                  )}
                  {stage === 'qc' && (
                    activeRoute.state === 'loaded' || activeRoute.state === 'dispatched' ? (
                      <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
                        {activeRoute.state === 'dispatched' ? 'Dispatched' : 'Loaded'}
                      </span>
                    ) : (
                      <button type="button" disabled={activeRoute.state !== 'driver_assigned' || !!busy} onClick={() => transition(activeRoute, 'loaded')} className="rounded-xl bg-[#0877C9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0663A8] disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer">
                        {busy === activeRoute.id ? 'Updating...' : 'Mark loaded'}
                      </button>
                    )
                  )}
                  {stage === 'accounts' && isNihas && activeRoute.state === 'loaded' && (
                    <button type="button" disabled={!!busy} onClick={() => transition(activeRoute, 'dispatch')} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">
                      {busy === activeRoute.id ? 'Updating...' : 'Complete & dispatch'}
                    </button>
                  )}
                </div>
              </div>

              {/* 4-step progress bar */}
              <div className="grid grid-cols-4 gap-2">
                {routeSteps.map((step, idx) => {
                  const activeIdx = stepIndex(activeRoute.state);
                  const done = idx <= activeIdx;
                  const barCls = done
                    ? (activeRoute.state === 'prepared' ? 'bg-amber-500' : activeRoute.state === 'dispatched' || activeRoute.state === 'loaded' ? 'bg-emerald-500' : 'bg-[#0877C9]')
                    : 'bg-slate-200';
                  return (
                    <div key={step.key}>
                      <div className={`h-1.5 w-full rounded-full ${barCls}`} />
                      <p className={`mt-1.5 text-[11px] font-medium ${done ? 'text-slate-800' : 'text-slate-400'}`}>{step.label}</p>
                    </div>
                  );
                })}
              </div>

              {stage === 'qc' && activeRoute.state === 'prepared' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
                  Driver details are required before this route can be marked loaded.
                </div>
              )}

              {driverRoute === activeRoute.id && (
                <form onSubmit={(e) => { e.preventDefault(); transition(activeRoute, 'driver'); }} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <label className="min-w-44 flex-1 text-xs font-semibold text-slate-700">
                    Driver name
                    <select required value={driverName} onChange={(e) => setDriverName(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0877C9] focus:outline-none">
                      <option value="">-- Select driver --</option>
                      {drivers.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>
                  <label className="min-w-40 flex-1 text-xs font-semibold text-slate-700">
                    Vehicle number
                    <input required placeholder="e.g. KL 10 AB 1234" value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0877C9] focus:outline-none" />
                  </label>
                  <div className="flex items-center gap-2">
                    <button disabled={!!busy} className="rounded-xl bg-[#0877C9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0663A8] cursor-pointer">Save driver</button>
                    <button type="button" onClick={() => setDriverRoute(null)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">Cancel</button>
                  </div>
                </form>
              )}

              {/* Numbered stops */}
              <div className="space-y-2.5">
                {(activeRoute.items || []).map((item, index) => (
                  <div key={item.id} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#14283F] text-[11px] font-bold text-white">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">
                          {item.dealerName || 'Order'} <span className="font-normal text-slate-400">· #{String(item.bookingCode).slice(-8)}</span>
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          {item.customerName || 'Customer not recorded'} · {item.siteAddressDetail || 'Address not recorded'} · {item.sitePhone || 'Phone not recorded'}
                        </p>
                        <p className="mt-1 font-medium text-slate-700">
                          {(item.lines || []).map((line) => `${line.quantity || 1} × ${line.model || 'Door'} / ${line.size || line.sizeVariant || 'size not recorded'} / ${line.hand || 'hand not recorded'} / ${line.category || 'category not recorded'}`).join('; ') || 'Products not recorded'}
                        </p>
                      </div>
                    </div>
                    {item.sitePincode && (
                      <span className="shrink-0 text-xs font-semibold text-slate-600">PIN {item.sitePincode}</span>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Select a route to view its stops and status.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
