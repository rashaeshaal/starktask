import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Map,
  Printer,
  Search,
  Truck,
  CheckCircle2,
  Clock3,
  PackageCheck,
  Users,
  Building2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const formatDate = (val) => {
  if (!val) return '—';
  const d = val?.toDate ? val.toDate() : new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10) || '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(d);
};

const getOrderQty = (b) => {
  const linesSum = (b.lines || []).reduce((s, l) => s + (Number(l.quantity) || 0), 0);
  return Number(b.totalQuantity) || linesSum || 0;
};

const isAccountsVerified = (b) =>
  Boolean(
    b.accountsCleared ||
      b.paymentVerified ||
      ['accounts cleared', 'ready for dispatch', 'dispatched', 'delivered', 'completed'].includes(
        String(b.status || '').trim().toLowerCase()
      )
  );

const isPaymentHold = (b) =>
  String(b.accountsStatus || b.status || '').trim().toLowerCase().includes('hold');

const isDispatched = (b) =>
  Boolean(
    b.dispatchCompleted ||
      ['dispatched', 'delivered', 'completed'].includes(String(b.status || '').trim().toLowerCase())
  );

export default function RouteOrderDetailsView({
  routeName,
  orders = [],
  dispatchRoute = null,
  onBack,
  onOpenMap,
}) {
  const [search, setSearch] = useState('');
  const [verifFilter, setVerifFilter] = useState('all');
  const [dispatchFilter, setDispatchFilter] = useState('all');
  const [sortBy, setSortBy] = useState('stop');
  const [expandedIds, setExpandedIds] = useState({});
  const [selectedIds, setSelectedIds] = useState({});

  const toggleExpand = (id) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleSelect = (id) =>
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const kpis = useMemo(() => {
    const totalOrders = orders.length;
    const totalDoors = orders.reduce((s, o) => s + getOrderQty(o), 0);
    const totalDealers = new Set(orders.map((o) => String(o.dealerName || o.dealerId || '').trim()).filter(Boolean)).size;
    const accountsVerified = orders.filter(isAccountsVerified).length;
    const pendingVerification = totalOrders - accountsVerified;
    const dispatchedOrders = orders.filter(isDispatched).length;
    return { totalOrders, totalDoors, totalDealers, accountsVerified, pendingVerification, dispatchedOrders };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders
      .map((o, idx) => ({ ...o, _stopNumber: idx + 1 }))
      .filter((o) => {
        if (verifFilter === 'verified' && !isAccountsVerified(o)) return false;
        if (verifFilter === 'pending' && (isAccountsVerified(o) || isPaymentHold(o))) return false;
        if (verifFilter === 'hold' && !isPaymentHold(o)) return false;

        if (dispatchFilter === 'dispatched' && !isDispatched(o)) return false;
        if (dispatchFilter === 'pending' && isDispatched(o)) return false;

        if (!q) return true;
        const hay = [
          o.bookingCode,
          o.id,
          o.customerName,
          o.dealerName,
          o.sitePhone,
          o.sitePincode,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });

    if (sortBy === 'dealer') {
      list.sort((a, b) => String(a.dealerName || '').localeCompare(String(b.dealerName || '')));
    } else if (sortBy === 'qty') {
      list.sort((a, b) => getOrderQty(b) - getOrderQty(a));
    } else {
      list.sort((a, b) => a._stopNumber - b._stopNumber);
    }
    return list;
  }, [orders, search, verifFilter, dispatchFilter, sortBy]);

  const exportOrders = useMemo(() => {
    const picked = filteredOrders.filter((o) => selectedIds[o.id]);
    return picked.length > 0 ? picked : filteredOrders;
  }, [filteredOrders, selectedIds]);

  const allVisibleSelected =
    filteredOrders.length > 0 && filteredOrders.every((o) => selectedIds[o.id]);

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds({});
    } else {
      const next = {};
      filteredOrders.forEach((o) => {
        next[o.id] = true;
      });
      setSelectedIds(next);
    }
  };

  const routeStatus = dispatchRoute?.state
    ? ({
        prepared: 'Awaiting Driver',
        driver_assigned: 'Driver Assigned',
        loaded: 'Loaded',
        dispatched: 'Dispatched',
      }[dispatchRoute.state] || dispatchRoute.state)
    : 'In Planning';

  const driverName = dispatchRoute?.driverName || orders.find((o) => o.driverName)?.driverName || 'Not assigned';
  const vehicleNumber = dispatchRoute?.vehicleNumber || orders.find((o) => o.vehicleNumber)?.vehicleNumber || 'Not assigned';
  const createdDate = formatDate(dispatchRoute?.createdAt || orders[0]?.bookedAt || orders[0]?.createdAt);

  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const generatedAt = formatDate(new Date());

    doc.setFillColor(5, 51, 31);
    doc.rect(0, 0, pageWidth, 58, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('STARK STEEL DOORS — ROUTE DISPATCH MANIFEST', 36, 28);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Route: ${routeName}   |   Status: ${routeStatus}   |   Generated: ${generatedAt}`, 36, 44);

    doc.setTextColor(16, 23, 42);
    doc.setFontSize(9);
    doc.text(
      `Driver: ${driverName}   |   Vehicle: ${vehicleNumber}   |   Orders: ${exportOrders.length}   |   Total Doors: ${exportOrders.reduce((s, o) => s + getOrderQty(o), 0)}`,
      36,
      78
    );

    const rows = exportOrders.map((o) => [
      o._stopNumber,
      String(o.bookingCode || o.id).slice(-8),
      o.dealerName || '—',
      `${o.customerName || '—'}\n${o.sitePhone || '—'}`,
      `${o.siteAddressDetail || o.deliveryAddress || '—'}\nPIN: ${o.sitePincode || '—'}`,
      (o.lines || [])
        .map((l) => `${l.quantity || 1}x ${l.model || 'Door'} (${[l.size, l.hand, l.category].filter(Boolean).join(', ')})`)
        .join('\n') || '—',
      getOrderQty(o),
      isAccountsVerified(o) ? 'Verified' : 'Pending',
      isDispatched(o) ? 'Dispatched' : o.status || 'Pending',
    ]);

    autoTable(doc, {
      startY: 92,
      head: [['Stop', 'Order ID', 'Dealer', 'Customer & Phone', 'Delivery Address & PIN', 'Product Breakdown', 'Qty', 'Accounts', 'Dispatch']],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [5, 51, 31], textColor: 255, fontSize: 8, fontStyle: 'bold' },
      styles: { fontSize: 7.5, cellPadding: 4, overflow: 'linebreak' },
      showHead: 'everyPage',
      didDrawPage: (data) => {
        const pageCount = doc.internal.getNumberOfPages();
        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(`Page ${data.pageNumber} of ${pageCount}`, pageWidth - 80, doc.internal.pageSize.getHeight() - 18);
      },
    });

    const finalY = (doc.lastAutoTable?.finalY || 120) + 32;
    if (finalY < doc.internal.pageSize.getHeight() - 60) {
      doc.setFontSize(9);
      doc.setTextColor(16, 23, 42);
      doc.text('Driver Signature: ___________________________', 36, finalY);
      doc.text('Customer Receiving Signature: ___________________________', pageWidth - 300, finalY);
    }

    doc.save(`${String(routeName || 'route').replace(/\s+/g, '_')}_orders.pdf`);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryData = [
      ['STARK STEEL DOORS — ROUTE SUMMARY'],
      ['Route Name', routeName],
      ['Route Status', routeStatus],
      ['Driver Name', driverName],
      ['Vehicle Number', vehicleNumber],
      ['Route Created', createdDate],
      ['Exported Orders', exportOrders.length],
      ['Total Door Quantity', exportOrders.reduce((s, o) => s + getOrderQty(o), 0)],
      ['Total Dealers', new Set(exportOrders.map((o) => o.dealerName).filter(Boolean)).size],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    wsSummary['!cols'] = [{ wch: 24 }, { wch: 36 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Route Summary');

    const orderRows = exportOrders.map((o) => ({
      'Stop #': o._stopNumber,
      'Order ID': String(o.bookingCode || o.id).slice(-8),
      'Order Date': formatDate(o.bookingDate || o.bookedAt),
      Dealer: o.dealerName || '',
      Customer: o.customerName || '',
      Phone: o.sitePhone || '',
      'PIN Code': o.sitePincode || '',
      'Total Qty': getOrderQty(o),
      Accounts: isAccountsVerified(o) ? 'Verified' : 'Pending',
      'Dispatch Status': isDispatched(o) ? 'Dispatched' : o.status || 'Pending',
    }));
    const wsOrders = XLSX.utils.json_to_sheet(orderRows);
    wsOrders['!freeze'] = { xSplit: 0, ySplit: 1 };
    wsOrders['!autofilter'] = { ref: `A1:J${orderRows.length + 1}` };
    wsOrders['!cols'] = [
      { wch: 8 }, { wch: 14 }, { wch: 14 }, { wch: 26 }, { wch: 20 },
      { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsOrders, 'Order Details');

    const productRows = [];
    exportOrders.forEach((o) => {
      (o.lines || []).forEach((l) => {
        productRows.push({
          'Stop #': o._stopNumber,
          'Order ID': String(o.bookingCode || o.id).slice(-8),
          Dealer: o.dealerName || '',
          Model: l.model || '',
          Size: l.size || l.sizeVariant || '',
          Hand: l.hand || '',
          Category: l.category || '',
          Quantity: Number(l.quantity) || 1,
        });
      });
    });
    const wsProducts = XLSX.utils.json_to_sheet(productRows);
    wsProducts['!freeze'] = { xSplit: 0, ySplit: 1 };
    wsProducts['!cols'] = [
      { wch: 8 }, { wch: 14 }, { wch: 26 }, { wch: 16 },
      { wch: 18 }, { wch: 8 }, { wch: 14 }, { wch: 10 },
    ];
    XLSX.utils.book_append_sheet(wb, wsProducts, 'Product Breakdown');

    const customerRows = exportOrders.map((o) => ({
      'Stop #': o._stopNumber,
      'Order ID': String(o.bookingCode || o.id).slice(-8),
      Customer: o.customerName || '',
      Phone: o.sitePhone || '',
      'Delivery Address': o.siteAddressDetail || o.deliveryAddress || '',
      District: o.region || '',
      'PIN Code': o.sitePincode || '',
    }));
    const wsCustomer = XLSX.utils.json_to_sheet(customerRows);
    wsCustomer['!freeze'] = { xSplit: 0, ySplit: 1 };
    wsCustomer['!cols'] = [
      { wch: 8 }, { wch: 14 }, { wch: 22 }, { wch: 14 },
      { wch: 36 }, { wch: 18 }, { wch: 10 },
    ];
    XLSX.utils.book_append_sheet(wb, wsCustomer, 'Customer & Delivery Details');

    const dispatchRows = exportOrders.map((o) => ({
      'Stop #': o._stopNumber,
      'Order ID': String(o.bookingCode || o.id).slice(-8),
      Dealer: o.dealerName || '',
      'Accounts Verified': isAccountsVerified(o) ? 'Yes' : 'No',
      'QC Completed': o.qcCompleted ? 'Yes' : 'No',
      'Dispatch Status': isDispatched(o) ? 'Dispatched' : o.status || 'Pending',
      Driver: driverName,
      Vehicle: vehicleNumber,
    }));
    const wsDispatch = XLSX.utils.json_to_sheet(dispatchRows);
    wsDispatch['!freeze'] = { xSplit: 0, ySplit: 1 };
    wsDispatch['!cols'] = [
      { wch: 8 }, { wch: 14 }, { wch: 26 }, { wch: 16 },
      { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDispatch, 'Dispatch Status');

    XLSX.writeFile(wb, `${String(routeName || 'route').replace(/\s+/g, '_')}_orders.xlsx`);
  };

  return (
    <div className="space-y-4 text-[#10172A]">
      {/* Route Header */}
      <header className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAF9] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to By Route
              </button>
              <h1 className="text-xl font-bold text-[#05331F] capitalize">{routeName} Route</h1>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#05331F]">
                {routeStatus}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Created: {createdDate} · Driver: <strong className="text-slate-700">{driverName}</strong> · Vehicle: <strong className="text-slate-700">{vehicleNumber}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={onOpenMap}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Map className="h-3.5 w-3.5" />
              View Route Map
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#05331F] hover:bg-emerald-100 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#05331F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#07472b] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export PDF {Object.values(selectedIds).filter(Boolean).length > 0 ? `(${exportOrders.length})` : ''}
            </button>
          </div>
        </div>
      </header>

      {/* 6 KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            Total Orders <PackageCheck className="h-3.5 w-3.5 text-[#05331F]" />
          </div>
          <strong className="mt-1.5 block text-xl font-bold text-slate-900">{kpis.totalOrders}</strong>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            Total Door Qty <Truck className="h-3.5 w-3.5 text-[#05331F]" />
          </div>
          <strong className="mt-1.5 block text-xl font-bold text-slate-900">{kpis.totalDoors}</strong>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            Total Dealers <Building2 className="h-3.5 w-3.5 text-[#05331F]" />
          </div>
          <strong className="mt-1.5 block text-xl font-bold text-slate-900">{kpis.totalDealers}</strong>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            Accounts Verified <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <strong className="mt-1.5 block text-xl font-bold text-emerald-700">{kpis.accountsVerified}</strong>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            Pending Verif. <Clock3 className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <strong className="mt-1.5 block text-xl font-bold text-amber-700">{kpis.pendingVerification}</strong>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            Dispatched <Users className="h-3.5 w-3.5 text-[#05331F]" />
          </div>
          <strong className="mt-1.5 block text-xl font-bold text-[#05331F]">{kpis.dispatchedOrders}</strong>
        </div>
      </section>

      {/* Search, Filters & Sorting */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#F8FAF9] px-4 py-3 print:hidden">
          <label className="relative flex-1 min-w-56">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, customer, dealer, phone, PIN..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-[#05331F] focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={verifFilter}
              onChange={(e) => setVerifFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">All Verification</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
              <option value="hold">On Hold</option>
            </select>
            <select
              value={dispatchFilter}
              onChange={(e) => setDispatchFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="all">All Dispatch</option>
              <option value="dispatched">Dispatched</option>
              <option value="pending">Not Dispatched</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="stop">Sort: Stop Sequence</option>
              <option value="dealer">Sort: Dealer</option>
              <option value="qty">Sort: Quantity</option>
            </select>
          </div>
        </div>

        {/* Detailed Order Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F8FAF9] text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-3 print:hidden">
                  <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} aria-label="Select all orders" />
                </th>
                <th className="px-3 py-3">Stop</th>
                <th className="px-3 py-3">Order ID</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Dealer</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Phone</th>
                <th className="px-3 py-3">PIN</th>
                <th className="px-3 py-3 text-right">Qty</th>
                <th className="px-3 py-3">Accounts</th>
                <th className="px-3 py-3">Dispatch</th>
                <th className="px-3 py-3 text-right print:hidden">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-xs text-slate-500">
                    No orders match the current filters on this route.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const expanded = Boolean(expandedIds[o.id]);
                  const verified = isAccountsVerified(o);
                  const dispatched = isDispatched(o);
                  return (
                    <React.Fragment key={o.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 print:hidden">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedIds[o.id])}
                            onChange={() => toggleSelect(o.id)}
                            aria-label={`Select order ${o.id}`}
                          />
                        </td>
                        <td className="px-3 py-3 font-bold text-[#05331F]">{o._stopNumber}</td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-700">{String(o.bookingCode || o.id).slice(-8)}</td>
                        <td className="px-3 py-3 text-slate-500">{formatDate(o.bookingDate || o.bookedAt)}</td>
                        <td className="px-3 py-3 font-semibold text-slate-900">{o.dealerName || '—'}</td>
                        <td className="px-3 py-3 text-slate-700">{o.customerName || '—'}</td>
                        <td className="px-3 py-3 text-slate-600">{o.sitePhone || '—'}</td>
                        <td className="px-3 py-3 font-semibold text-slate-700">{o.sitePincode || '—'}</td>
                        <td className="px-3 py-3 text-right font-bold text-slate-900">{getOrderQty(o)}</td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                            {verified ? 'Verified' : 'Pending'}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${dispatched ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}>
                            {dispatched ? 'Dispatched' : o.status || 'Pending'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right print:hidden">
                          <button
                            type="button"
                            onClick={() => toggleExpand(o.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            {expanded ? 'Hide' : 'View'}
                          </button>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="bg-[#F8FAF9]">
                          <td colSpan={12} className="px-6 py-4">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <div className="space-y-1 text-xs">
                                <p className="font-bold text-slate-900">Customer & Delivery</p>
                                <p className="text-slate-600">Customer: {o.customerName || '—'} · Phone: {o.sitePhone || '—'}</p>
                                <p className="text-slate-600">Address: {o.siteAddressDetail || o.deliveryAddress || '—'}</p>
                                <p className="text-slate-600">District: {o.region || '—'} · PIN: {o.sitePincode || '—'}</p>
                              </div>
                              <div className="space-y-1 text-xs">
                                <p className="font-bold text-slate-900">Product Line Items (Total: {getOrderQty(o)} Doors)</p>
                                {(o.lines || []).length ? (
                                  <ul className="space-y-1 text-slate-700">
                                    {(o.lines || []).map((l, idx) => (
                                      <li key={idx}>
                                        <strong>{l.quantity || 1} × {l.model || 'Door'}</strong> — Size: {l.size || l.sizeVariant || '—'} · Hand: {l.hand || '—'} · Category: {l.category || '—'}
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-slate-500">No line items recorded.</p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
