import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Check, ChevronDown, ChevronRight, Download, FileSpreadsheet, Printer, Search } from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { db } from './firebase';

const isPaymentVerified = (booking = {}) =>
  booking.accountsCleared === true ||
  booking.paymentVerified === true ||
  String(booking.accountsStatus || '').trim().toLowerCase() === 'cleared';

const itemQty = (item) =>
  Number(item.totalQuantity) ||
  (item.lines || []).reduce((s, l) => s + (Number(l.quantity) || 0), 0) ||
  0;

const routeDoors = (route) => (route.items || []).reduce((s, i) => s + itemQty(i), 0);

const fmtDate = (val) => {
  if (!val) return '—';
  const d = val?.toDate ? val.toDate() : new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10) || '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
};

export async function prepareRoute(routeName, orders) {
  if (!routeName || !orders.length) return null;
  if (orders.some((order) => !isPaymentVerified(order))) {
    throw new Error('All orders must be verified by Accounts before completing this route.');
  }
  const items = orders.map((o) => ({
    id: o.id,
    bookingCode: o.bookingCode || o.id,
    dealerName: o.dealerName || '',
    dealerPhone: o.dealerPhone || '',
    customerName: o.customerName || '',
    siteAddressDetail: o.siteAddressDetail || o.deliveryAddress || '',
    sitePhone: o.sitePhone || '',
    sitePincode: o.sitePincode || '',
    region: o.region || '',
    bookingDate: o.bookingDate || o.bookedAt || '',
    totalQuantity: itemQty(o),
    accountsCleared: isPaymentVerified(o),
    lines: o.lines || [],
  }));
  const ref = await addDoc(collection(db, 'dispatchRoutes'), {
    name: routeName,
    state: 'prepared',
    orderIds: orders.map((o) => o.id),
    items,
    createdAt: new Date().toISOString(),
    createdServerAt: serverTimestamp(),
  });
  await runTransaction(db, async (tx) => {
    orders.forEach((o) =>
      tx.update(doc(db, 'dealerBookings', o.id), {
        routeDispatchId: ref.id,
        routeName,
        status: 'Route Prepared',
      })
    );
  });
  return ref.id;
}

export default function DispatchRoutes({ stage, currentUser }) {
  const [routes, setRoutes] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [driverRoute, setDriverRoute] = useState(null);
  const [driverName, setDriverName] = useState('');
  const [vehicle, setVehicle] = useState('');

  const [routeSearch, setRouteSearch] = useState('');
  const [driverFilter, setDriverFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState('');

  const [orderSearch, setOrderSearch] = useState('');
  const [expandedOrders, setExpandedOrders] = useState({});
  const [drivers, setDrivers] = useState([]);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'employees'), (snap) => {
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
    });
    const u2 = onSnapshot(
      collection(db, 'dispatchRoutes'),
      (snap) => {
        setRoutes(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        );
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('Could not load route reports. Check access and connection.');
        setLoading(false);
      }
    );
    return () => {
      u1();
      u2();
    };
  }, []);

  const isNihas =
    String(currentUser?.employeeId || '') === '178' ||
    String(currentUser?.email || '').toLowerCase() === 'muhammed.nihas@starkdoors.com';

  const transition = async (route, action) => {
    setBusy(route.id);
    setError('');
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'dispatchRoutes', route.id);
        const routeSnap = await tx.get(ref);
        if (!routeSnap.exists()) throw new Error('Route report was not found.');
        const data = routeSnap.data();
        const bookingSnaps = await Promise.all(
          (data.orderIds || []).map((id) => tx.get(doc(db, 'dealerBookings', id)))
        );
        if (action === 'driver') {
          if (bookingSnaps.some((snap) => !isPaymentVerified(snap.data())))
            throw new Error('All orders must be verified by Accounts before adding driver details.');
          if (!driverName.trim() || !vehicle.trim())
            throw new Error('Enter the driver name and vehicle number.');
          tx.update(ref, {
            state: 'driver_assigned',
            driverName: driverName.trim(),
            vehicleNumber: vehicle.trim(),
            driverAssignedAt: new Date().toISOString(),
          });
        } else if (action === 'loaded') {
          if (data.state !== 'driver_assigned' || !data.driverName || !data.vehicleNumber)
            throw new Error('Driver details are required before loading.');
          if (bookingSnaps.some((snap) => !isPaymentVerified(snap.data())))
            throw new Error('All orders must remain verified before loading.');
          tx.update(ref, { state: 'loaded', loadedAt: new Date().toISOString() });
        } else {
          if (!isNihas || data.state !== 'loaded')
            throw new Error('Only Nihas can complete a loaded route.');
          if (bookingSnaps.some((snap) => !isPaymentVerified(snap.data())))
            throw new Error('All orders must remain verified before dispatch.');
          tx.update(ref, { state: 'dispatched', dispatchedAt: new Date().toISOString() });
          bookingSnaps.forEach((snap) =>
            tx.update(snap.ref, {
              status: 'Dispatched',
              dispatchCompleted: true,
              dispatchedAt: new Date().toISOString(),
              driverName: data.driverName,
              vehicleNumber: data.vehicleNumber,
            })
          );
        }
      });
      setDriverRoute(null);
      setDriverName('');
      setVehicle('');
    } catch (err) {
      console.error(err);
      setError(err.message || 'Could not update the route. Please try again.');
    } finally {
      setBusy('');
    }
  };

  const kpis = useMemo(() => {
    return {
      totalRoutes: routes.length,
      totalOrders: routes.reduce((s, r) => s + (r.items?.length || 0), 0),
      totalDoors: routes.reduce((s, r) => s + routeDoors(r), 0),
      awaitingDriver: routes.filter((r) => r.state === 'prepared').length,
      driverAssigned: routes.filter((r) => r.state === 'driver_assigned').length,
      loaded: routes.filter((r) => r.state === 'loaded').length,
      dispatched: routes.filter((r) => r.state === 'dispatched').length,
    };
  }, [routes]);

  const driverOptions = useMemo(
    () => Array.from(new Set(routes.map((r) => String(r.driverName || '').trim()).filter(Boolean))).sort(),
    [routes]
  );

  const visibleRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    return routes.filter((r) => {
      if (driverFilter === '__unassigned__' && String(r.driverName || '').trim()) return false;
      if (driverFilter !== 'all' && driverFilter !== '__unassigned__' && String(r.driverName || '').trim() !== driverFilter) return false;
      if (statusFilter !== 'all' && r.state !== statusFilter) return false;
      if (dateFilter && String(r.createdAt || '').slice(0, 10) !== dateFilter) return false;
      if (q && !String(r.name || '').toLowerCase().includes(q) && !String(r.driverName || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [routes, driverFilter, statusFilter, routeSearch]);

  const activeRoute = visibleRoutes.find((r) => r.id === selectedRouteId) || visibleRoutes[0] || null;

  const filteredItems = useMemo(() => {
    if (!activeRoute) return [];
    const q = orderSearch.trim().toLowerCase();
    return (activeRoute.items || [])
      .map((item, idx) => ({ ...item, _stop: idx + 1 }))
      .filter((item) => {
        if (!q) return true;
        return [item.bookingCode, item.id, item.customerName, item.dealerName, item.sitePhone, item.sitePincode]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [activeRoute, orderSearch]);

  const productSummary = useMemo(() => {
    if (!activeRoute) return [];
    const map = new Map();
    (activeRoute.items || []).forEach((item) => {
      (item.lines || []).forEach((l) => {
        const key = `${l.model || 'Door'}|${l.size || l.sizeVariant || '—'}|${l.hand || '—'}|${l.category || '—'}`;
        const prev = map.get(key) || {
          model: l.model || 'Door',
          size: l.size || l.sizeVariant || '—',
          hand: l.hand || '—',
          category: l.category || '—',
          qty: 0,
        };
        prev.qty += Number(l.quantity) || 1;
        map.set(key, prev);
      });
    });
    return Array.from(map.values());
  }, [activeRoute]);

  const routeSteps = [
    { key: 'prepared', label: 'Awaiting Driver' },
    { key: 'driver_assigned', label: 'Driver Assigned' },
    { key: 'loaded', label: 'Loaded' },
    { key: 'dispatched', label: 'Dispatched' },
  ];

  const statusMeta = (state) =>
    ({
      prepared: { label: 'Awaiting Driver', pill: 'bg-amber-50 text-amber-700 border-amber-200', text: 'text-amber-700' },
      driver_assigned: { label: 'Driver Assigned', pill: 'bg-blue-50 text-blue-700 border-blue-200', text: 'text-blue-700' },
      loaded: { label: 'Loaded', pill: 'bg-purple-50 text-purple-700 border-purple-200', text: 'text-purple-700' },
      dispatched: { label: 'Dispatched', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: 'text-emerald-700' },
    }[state] || { label: state, pill: 'bg-slate-100 text-slate-700 border-slate-200', text: 'text-slate-700' });

  const handleExportPDF = () => {
    if (!activeRoute) return;
    const docPdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const w = docPdf.internal.pageSize.getWidth();
    docPdf.setFillColor(5, 51, 31);
    docPdf.rect(0, 0, w, 56, 'F');
    docPdf.setTextColor(255, 255, 255);
    docPdf.setFontSize(15);
    docPdf.setFont('helvetica', 'bold');
    docPdf.text(`STARK STEEL DOORS — ROUTE DISPATCH SHEET (${String(activeRoute.name).toUpperCase()})`, 32, 26);
    docPdf.setFontSize(9);
    docPdf.setFont('helvetica', 'normal');
    docPdf.text(
      `Route ID: ${activeRoute.id}  |  Driver: ${activeRoute.driverName || '—'}  |  Vehicle: ${activeRoute.vehicleNumber || '—'}  |  Total Doors: ${routeDoors(activeRoute)}`,
      32,
      43
    );

    autoTable(docPdf, {
      startY: 72,
      head: [['Stop', 'Dealer', 'Customer & Phone', 'Delivery Address & PIN', 'Product Breakdown', 'Qty']],
      body: filteredItems.map((it) => [
        it._stop,
        it.dealerName || '—',
        `${it.customerName || '—'}\n${it.sitePhone || '—'}`,
        `${it.siteAddressDetail || '—'}\nPIN: ${it.sitePincode || '—'}`,
        (it.lines || []).map((l) => `${l.quantity || 1}x ${l.model || 'Door'} (${[l.size, l.hand, l.category].filter(Boolean).join(', ')})`).join('\n') || '—',
        itemQty(it),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [5, 51, 31] },
      styles: { fontSize: 8 },
    });

    const y = (docPdf.lastAutoTable?.finalY || 120) + 28;
    if (y < docPdf.internal.pageSize.getHeight() - 40) {
      docPdf.setFontSize(9);
      docPdf.setTextColor(16, 23, 42);
      docPdf.text('Driver Signature: _______________________', 32, y);
      docPdf.text('Receiver Signature: _______________________', w - 260, y);
    }
    docPdf.save(`${String(activeRoute.name).replace(/\s+/g, '_')}_dispatch_report.pdf`);
  };

  const handleExportExcel = () => {
    if (!activeRoute) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['STARK STEEL DOORS — ROUTE SUMMARY'],
        ['Route Name', activeRoute.name],
        ['Route ID', activeRoute.id],
        ['Status', statusMeta(activeRoute.state).label],
        ['Driver', activeRoute.driverName || '—'],
        ['Vehicle', activeRoute.vehicleNumber || '—'],
        ['Total Orders', activeRoute.items?.length || 0],
        ['Total Doors', routeDoors(activeRoute)],
      ]),
      'Route Summary'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        filteredItems.map((it) => ({
          Stop: it._stop,
          Dealer: it.dealerName || '',
          Customer: it.customerName || '',
          Phone: it.sitePhone || '',
          Address: it.siteAddressDetail || '',
          PIN: it.sitePincode || '',
          Products: (it.lines || []).map((l) => `${l.quantity || 1}x ${l.model || 'Door'} (${[l.size, l.hand, l.category].filter(Boolean).join(', ')})`).join('; '),
          Doors: itemQty(it),
        }))
      ),
      'Order & Customer Details'
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(productSummary), 'Product Breakdown');
    XLSX.writeFile(wb, `${String(activeRoute.name).replace(/\s+/g, '_')}_dispatch_report.xlsx`);
  };

  return (
    <section className="space-y-4 text-[#10172A]">
      {/* Page Header & KPIs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#05331F]">Route Dispatch Management</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Monitor route assignments, customer orders, loading and dispatch progress.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {[
            ['Total Routes', kpis.totalRoutes, 'text-slate-900'],
            ['Total Orders', kpis.totalOrders, 'text-slate-900'],
            ['Total Doors', kpis.totalDoors, 'text-[#05331F]'],
            ['Awaiting Driver', kpis.awaitingDriver, 'text-amber-700'],
            ['Driver Assigned', kpis.driverAssigned, 'text-blue-700'],
            ['Loaded', kpis.loaded, 'text-purple-700'],
            ['Dispatched', kpis.dispatched, 'text-emerald-700'],
          ].map(([label, val, cls]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-[#F8FAF9] px-3 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">{label}</p>
              <strong className={`mt-0.5 block text-lg font-bold ${cls}`}>{val}</strong>
            </div>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">{error}</p>}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
          <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr] items-start">
          {/* Left Panel: Route List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5">
            <input
              value={routeSearch}
              onChange={(e) => setRouteSearch(e.target.value)}
              placeholder="Search route or driver..."
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAF9] px-3 py-2 text-xs focus:border-[#05331F] focus:bg-white focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="Filter by driver" value={driverFilter} onChange={(e) => setDriverFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700">
                <option value="all">All drivers</option>
                <option value="__unassigned__">Awaiting driver</option>
                {driverOptions.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700">
                <option value="all">All statuses</option>
                <option value="prepared">Awaiting driver</option>
                <option value="driver_assigned">Driver assigned</option>
                <option value="loaded">Loaded</option>
                <option value="dispatched">Dispatched</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="Filter by date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {!visibleRoutes.length ? (
              <p className="py-8 text-center text-xs text-slate-500">No route reports match this filter.</p>
            ) : (
              <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-0.5">
                {visibleRoutes.map((route) => {
                  const meta = statusMeta(route.state);
                  const isSelected = activeRoute?.id === route.id;
                  return (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => setSelectedRouteId(route.id)}
                      className={`w-full rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
                        isSelected ? 'border-[#05331F] bg-emerald-50/50' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 capitalize">{route.name}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.pill}`}>
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {route.items?.length || 0} orders · <strong>{routeDoors(route)} doors</strong>
                      </p>
                      {route.driverName && (
                        <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                          Driver: {route.driverName} ({route.vehicleNumber})
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Panel: Selected Route Details */}
          {activeRoute ? (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
              {/* Route Info Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-lg font-bold text-[#05331F] capitalize">{activeRoute.name}</h3>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta(activeRoute.state).pill}`}>
                      {statusMeta(activeRoute.state).label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Route ID: {activeRoute.id.slice(-8)} · Created {fmtDate(activeRoute.createdAt)} · {activeRoute.items?.length || 0} orders · {routeDoors(activeRoute)} doors
                  </p>
                  {activeRoute.driverName && (
                    <p className="mt-0.5 text-xs text-slate-700">
                      Driver: <strong>{activeRoute.driverName}</strong> · Vehicle: <strong>{activeRoute.vehicleNumber}</strong>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Printer className="h-3.5 w-3.5" /> Print
                  </button>
                  <button type="button" onClick={handleExportExcel} className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#05331F] hover:bg-emerald-100 cursor-pointer">
                    <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                  </button>
                  <button type="button" onClick={handleExportPDF} className="inline-flex items-center gap-1 rounded-xl bg-[#05331F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#07472b] cursor-pointer">
                    <Download className="h-3.5 w-3.5" /> PDF
                  </button>

                  {stage === 'transportation' && activeRoute.state === 'prepared' && (
                    <button type="button" onClick={() => { setDriverRoute(activeRoute.id); setDriverName(''); setVehicle(''); setError(''); }} className="rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1651B5] cursor-pointer">
                      Add driver details
                    </button>
                  )}
                  {stage === 'qc' && (
                    activeRoute.state === 'loaded' || activeRoute.state === 'dispatched' ? (
                      <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
                        {activeRoute.state === 'dispatched' ? 'Dispatched' : 'Loaded'}
                      </span>
                    ) : (
                      <button type="button" disabled={activeRoute.state !== 'driver_assigned' || !!busy} onClick={() => transition(activeRoute, 'loaded')} className="rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1651B5] disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer">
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

              {/* 4-Step Progress */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {routeSteps.map((step, idx) => {
                  const activeIdx = routeSteps.findIndex((s) => s.key === activeRoute.state);
                  const completed = idx < activeIdx || activeRoute.state === 'dispatched';
                  const current = idx === activeIdx && activeRoute.state !== 'dispatched';
                  return (
                    <div key={step.key} className={`rounded-xl border px-3 py-2.5 text-xs ${completed ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800' : current ? 'border-blue-200 bg-blue-50/60 text-blue-800' : 'border-slate-200 bg-[#F8FAF9] text-slate-400'}`}>
                      <div className="flex items-center gap-1.5 font-semibold">
                        {completed && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                        <span>{idx + 1}. {step.label}</span>
                      </div>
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
                <form onSubmit={(e) => { e.preventDefault(); transition(activeRoute, 'driver'); }} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-[#F8FAF9] p-4">
                  <label className="min-w-44 flex-1 text-xs font-semibold text-slate-700">
                    Driver name
                    <select required value={driverName} onChange={(e) => setDriverName(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                      <option value="">-- Select driver --</option>
                      {drivers.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </label>
                  <label className="min-w-40 flex-1 text-xs font-semibold text-slate-700">
                    Vehicle number
                    <input required placeholder="e.g. KL 10 AB 1234" value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
                  </label>
                  <div className="flex gap-2">
                    <button disabled={!!busy} className="rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Save driver</button>
                    <button type="button" onClick={() => setDriverRoute(null)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
                  </div>
                </form>
              )}

              {/* Order Search & Expand Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <label className="relative flex-1 min-w-52">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order ID, customer, dealer, phone, PIN..."
                    className="w-full rounded-xl border border-slate-200 bg-[#F8FAF9] py-2 pl-9 pr-3 text-xs focus:border-[#05331F] focus:bg-white focus:outline-none"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = {};
                      filteredItems.forEach((it) => { next[it.id] = true; });
                      setExpandedOrders(next);
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Expand all
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedOrders({})}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Collapse all
                  </button>
                </div>
              </div>

              {/* Order Cards */}
              <div className="space-y-3">
                {filteredItems.map((item) => {
                  const isOpen = expandedOrders[item.id] !== false;
                  return (
                    <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <button
                        type="button"
                        onClick={() => setExpandedOrders((p) => ({ ...p, [item.id]: !isOpen }))}
                        className="flex w-full flex-wrap items-center justify-between gap-2 bg-[#F8FAF9] px-4 py-3 text-left text-xs cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          {isOpen ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
                          <span className="font-bold text-[#05331F]">ORDER #{item._stop}</span>
                          <span className="font-semibold text-slate-800">{item.dealerName || 'Dealer'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {item.sitePincode && <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-bold text-amber-900">PIN: {item.sitePincode}</span>}
                          <span className="rounded-md bg-[#05331F] px-2.5 py-0.5 font-bold text-white">{itemQty(item)} DOORS</span>
                        </div>
                      </button>

                      {isOpen && (
                        <div className="space-y-3 p-4 text-xs">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                              <p className="text-[11px] text-slate-400">Customer &amp; Phone</p>
                              <p className="font-semibold text-slate-900">{item.customerName || '—'}</p>
                              <p className="text-slate-600">{item.sitePhone || '—'}</p>
                            </div>
                            <div className="sm:col-span-2">
                              <p className="text-[11px] text-slate-400">Delivery Address</p>
                              <p className="font-medium text-slate-800">{item.siteAddressDetail || 'Address not recorded'}</p>
                            </div>
                          </div>

                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b border-slate-200 bg-[#F8FAF9] text-[11px] font-semibold text-slate-600">
                                <tr>
                                  <th className="px-3 py-2">Model</th>
                                  <th className="px-3 py-2">Size</th>
                                  <th className="px-3 py-2">Hand</th>
                                  <th className="px-3 py-2">Category</th>
                                  <th className="px-3 py-2 text-right">Qty</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(item.lines || []).length ? (item.lines || []).map((l, i) => (
                                  <tr key={i}>
                                    <td className="px-3 py-2 font-semibold text-slate-900">{l.model || 'Door'}</td>
                                    <td className="px-3 py-2 text-slate-600">{l.size || l.sizeVariant || '—'}</td>
                                    <td className="px-3 py-2 text-slate-600">{l.hand || '—'}</td>
                                    <td className="px-3 py-2 text-slate-600">{l.category || '—'}</td>
                                    <td className="px-3 py-2 text-right font-bold text-slate-900">{Number(l.quantity) || 1}</td>
                                  </tr>
                                )) : (
                                  <tr><td colSpan={5} className="px-3 py-2 text-slate-500">Products not recorded</td></tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Route Product Summary */}
              {productSummary.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-[#F8FAF9] p-4 space-y-2">
                  <h4 className="text-xs font-bold text-[#05331F]">Route Product-wise Summary ({routeDoors(activeRoute)} Total Doors)</h4>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Model</th>
                          <th className="px-3 py-2">Size</th>
                          <th className="px-3 py-2">Hand</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2 text-right">Total Qty</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {productSummary.map((p, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-semibold text-slate-900">{p.model}</td>
                            <td className="px-3 py-2 text-slate-600">{p.size}</td>
                            <td className="px-3 py-2 text-slate-600">{p.hand}</td>
                            <td className="px-3 py-2 text-slate-600">{p.category}</td>
                            <td className="px-3 py-2 text-right font-bold text-[#05331F]">{p.qty}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </article>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Select a route to view its orders and dispatch progress.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
