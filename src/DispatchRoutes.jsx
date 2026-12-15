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
  return <section className="space-y-4"><div><h2 className="text-lg font-bold text-slate-900">Route reports</h2><p className="mt-1 text-xs text-slate-500">Review the orders in each prepared route.</p></div>{error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{!routes.length && <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">No route reports yet.</p>}{routes.map((route) => <article key={route.id} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold text-slate-900">{route.name}</h3><p className="mt-1 text-xs text-slate-500">{route.items?.length || 0} orders · {({ prepared: 'Awaiting driver', driver_assigned: 'Ready for QC loading', loaded: 'Awaiting Accounts dispatch', dispatched: 'Dispatched' })[route.state] || route.state}</p>{route.driverName && <p className="mt-1 text-xs text-slate-600">Driver: {route.driverName} · Vehicle: {route.vehicleNumber}</p>}</div>{stage === 'transportation' && route.state === 'prepared' && <button type="button" onClick={() => { setDriverRoute(route.id); setDriverName(''); setVehicle(''); setError(''); }} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white">Add driver details</button>}{stage === 'qc' && <button type="button" disabled={route.state !== 'driver_assigned' || !!busy} onClick={() => transition(route, 'loaded')} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">{route.state === 'loaded' || route.state === 'dispatched' ? 'Loaded' : 'Mark loaded'}</button>}{stage === 'accounts' && isNihas && route.state === 'loaded' && <button type="button" disabled={!!busy} onClick={() => transition(route, 'dispatch')} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Complete & dispatch</button>}</div>{stage === 'qc' && route.state === 'prepared' && <p className="mt-3 text-xs text-amber-700">Driver details are required before this route can be marked loaded.</p>}{driverRoute === route.id && <form onSubmit={(e) => { e.preventDefault(); transition(route, 'driver'); }} className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3"><label className="text-xs font-semibold">Driver name<input required value={driverName} onChange={(e) => setDriverName(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white p-2" /></label><label className="text-xs font-semibold">Vehicle number<input required value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white p-2" /></label><button disabled={!!busy} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white">Save driver</button><button type="button" onClick={() => setDriverRoute(null)} className="rounded-lg px-3 py-2 text-xs">Cancel</button></form>}<div className="mt-4 space-y-2">{(route.items || []).map((item, index) => <div key={item.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"><p className="font-bold text-slate-900">{index + 1}. {item.dealerName || 'Order'} · #{String(item.bookingCode).slice(-8)}</p><p className="mt-1 text-slate-600">{item.customerName || 'Customer not recorded'} · {item.siteAddressDetail || 'Address not recorded'} · PIN {item.sitePincode || 'not recorded'} · {item.sitePhone || 'Phone not recorded'}</p><p className="mt-1 text-slate-700">{(item.lines || []).map((line) => `${line.quantity || 1} × ${line.model || 'Door'} / ${line.size || line.sizeVariant || 'size not recorded'} / ${line.hand || 'hand not recorded'} / ${line.category || 'category not recorded'}`).join('; ') || 'Products not recorded'}</p></div>)}</div></article>)}</section>;
}
