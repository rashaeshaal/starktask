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
  useEffect(() => onSnapshot(collection(db, 'dispatchRoutes'), (snap) => setRoutes(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))), (err) => { console.error(err); setError('Could not load route reports. Check access and connection.'); }), []);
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

  const statusBadge = (state) => ({
    prepared: 'bg-amber-50 text-amber-700 border-amber-200',
    driver_assigned: 'bg-blue-50 text-blue-700 border-blue-200',
    loaded: 'bg-purple-50 text-purple-700 border-purple-200',
    dispatched: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  }[state] || 'bg-slate-50 text-slate-600 border-slate-200');

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">Route Reports</h2>
          <p className="mt-0.5 text-xs text-slate-500">Review prepared routes, assign drivers, and track dispatch.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            {visibleRoutes.length} {visibleRoutes.length === 1 ? 'route' : 'routes'}
          </span>
          <select
            aria-label="Filter by driver"
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#14283F] focus:bg-white focus:outline-none"
          >
            <option value="all">All drivers</option>
            <option value="__unassigned__">Awaiting driver</option>
            {driverOptions.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">{error}</p>}

      {!visibleRoutes.length && (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No route reports match this filter.
        </div>
      )}

      <div className="space-y-4">
        {visibleRoutes.map((route) => (
          <article key={route.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-sm font-bold text-slate-900 capitalize">{route.name}</h3>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge(route.state)}`}>
                    {({ prepared: 'Awaiting driver', driver_assigned: 'Ready for QC loading', loaded: 'Awaiting Accounts dispatch', dispatched: 'Dispatched' })[route.state] || route.state}
                  </span>
                  <span className="text-xs font-medium text-slate-500">{route.items?.length || 0} orders</span>
                </div>
                {route.driverName && (
                  <p className="text-xs text-slate-600">
                    Driver: <span className="font-semibold text-slate-800">{route.driverName}</span> · Vehicle: <span className="font-semibold text-slate-800">{route.vehicleNumber}</span>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {stage === 'transportation' && route.state === 'prepared' && (
                  <button type="button" onClick={() => { setDriverRoute(route.id); setDriverName(''); setVehicle(''); setError(''); }} className="rounded-xl bg-[#0877C9] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0663A8] cursor-pointer">
                    Add driver details
                  </button>
                )}
                {stage === 'qc' && (
                  <button type="button" disabled={route.state !== 'driver_assigned' || !!busy} onClick={() => transition(route, 'loaded')} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer">
                    {route.state === 'loaded' || route.state === 'dispatched' ? 'Loaded' : 'Mark loaded'}
                  </button>
                )}
                {stage === 'accounts' && isNihas && route.state === 'loaded' && (
                  <button type="button" disabled={!!busy} onClick={() => transition(route, 'dispatch')} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">
                    Complete &amp; dispatch
                  </button>
                )}
              </div>
            </div>

            {stage === 'qc' && route.state === 'prepared' && (
              <p className="border-b border-amber-100 bg-amber-50/70 px-5 py-2 text-xs font-medium text-amber-700">
                Driver details are required before this route can be marked loaded.
              </p>
            )}

            {driverRoute === route.id && (
              <form onSubmit={(e) => { e.preventDefault(); transition(route, 'driver'); }} className="flex flex-wrap items-end gap-3 border-b border-slate-100 bg-blue-50/40 px-5 py-4">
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

            <div className="divide-y divide-slate-100 px-5">
              {(route.items || []).map((item, index) => (
                <div key={item.id} className="py-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">{index + 1}. {item.dealerName || 'Order'} <span className="font-normal text-slate-400">· #{String(item.bookingCode).slice(-8)}</span></p>
                    {item.sitePincode && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">PIN {item.sitePincode}</span>}
                  </div>
                  <p className="mt-1 text-slate-600">{item.customerName || 'Customer not recorded'} · {item.siteAddressDetail || 'Address not recorded'} · {item.sitePhone || 'Phone not recorded'}</p>
                  <p className="mt-1 font-medium text-slate-700">{(item.lines || []).map((line) => `${line.quantity || 1} × ${line.model || 'Door'} / ${line.size || line.sizeVariant || 'size not recorded'} / ${line.hand || 'hand not recorded'} / ${line.category || 'category not recorded'}`).join('; ') || 'Products not recorded'}</p>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
