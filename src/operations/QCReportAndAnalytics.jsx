import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  Truck,
  AlertTriangle,
  BarChart3,
  Clock3,
  PackageCheck,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { getReportingPeriodKey } from '../config/departmentReportingSpecs';
import Modal from '../components/common/Modal';

const DEFECT_CATEGORIES = [
  'Surface / Paint Defect',
  'Welding Defect',
  'Measurement Issue',
  'Lock / Hardware Issue',
  'Frame Defect',
  'Damage During Handling',
  'Other',
];

const emptyDefect = () => ({
  orderId: '',
  dealerName: '',
  model: '',
  size: '',
  qty: 1,
  category: DEFECT_CATEGORIES[0],
  description: '',
  decision: 'Rework',
  correctiveAction: '',
  responsibleDept: 'Production',
  status: 'Open',
});

const emptyIssue = () => ({
  description: '',
  category: 'Quality',
  relatedRef: '',
  priority: 'Medium',
  responsible: '',
  actionTaken: '',
  pendingAction: '',
  expectedDate: '',
  status: 'Open',
});

const qtyOf = (b) =>
  Number(b.totalQuantity) ||
  (b.lines || []).reduce((s, l) => s + (Number(l.quantity) || 0), 0);

const dateStrOf = (val) => {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  const d = val?.toDate ? val.toDate() : new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

export default function QCReportAndAnalytics({ currentUser }) {
  const [frequency, setFrequency] = useState('daily');
  const [date, setDate] = useState(getTodayDateString());
  const [bookings, setBookings] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [existingReport, setExistingReport] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // Manual form sections
  const [reinspectionDone, setReinspectionDone] = useState(0);
  const [reinspectionPending, setReinspectionPending] = useState(0);
  const [defects, setDefects] = useState([]);
  const [issues, setIssues] = useState([]);
  const [remarks, setRemarks] = useState({
    achievements: '',
    qualityConcerns: '',
    dispatchChallenges: '',
    supportWarehouse: '',
    supportOperations: '',
    tomorrowPlan: '',
  });

  const uid = auth.currentUser?.uid || currentUser?.uid || currentUser?.id;
  const reportKey = getReportingPeriodKey(frequency, date);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'dealerBookings'), (snap) => {
      setBookings(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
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
    if (!uid || !reportKey) return undefined;
    return onSnapshot(doc(db, 'users', uid, 'dailyReports', reportKey), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setExistingReport(data);
        if (Array.isArray(data.defects)) setDefects(data.defects);
        if (Array.isArray(data.issues)) setIssues(data.issues);
        if (data.remarks) setRemarks((prev) => ({ ...prev, ...data.remarks }));
        if (data.reinspectionDone !== undefined) setReinspectionDone(data.reinspectionDone);
        if (data.reinspectionPending !== undefined) setReinspectionPending(data.reinspectionPending);
      } else {
        setExistingReport(null);
      }
    });
  }, [uid, reportKey]);

  const periodBookings = useMemo(() => {
    if (frequency === 'daily') {
      return bookings.filter((b) => dateStrOf(b.bookingDate || b.bookedAt || b.createdAt) === date);
    }
    if (frequency === 'weekly') {
      const end = new Date(`${date}T23:59:59`);
      const start = new Date(end);
      start.setDate(end.getDate() - 6);
      const startStr = start.toISOString().slice(0, 10);
      return bookings.filter((b) => {
        const ds = dateStrOf(b.bookingDate || b.bookedAt || b.createdAt);
        return ds >= startStr && ds <= date;
      });
    }
    const monthPrefix = date.slice(0, 7);
    return bookings.filter((b) => dateStrOf(b.bookingDate || b.bookedAt || b.createdAt).startsWith(monthPrefix));
  }, [bookings, frequency, date]);

  const kpis = useMemo(() => {
    const totalReceived = periodBookings.length;
    const totalDoors = periodBookings.reduce((s, b) => s + qtyOf(b), 0);
    const qcPassed = periodBookings.filter((b) => b.qcCompleted || b.qcStage === 'completed').length;
    const qcFailed = periodBookings.filter((b) => b.qcStage === 'declined').length;
    const qcInspected = qcPassed + qcFailed;
    const qcPending = totalReceived - qcInspected;
    const readyForDispatch = periodBookings.filter(
      (b) => (b.qcCompleted || b.qcStage === 'completed') && !b.dispatchCompleted
    ).length;
    const ordersLoaded = routes.filter((r) => r.state === 'loaded').reduce((s, r) => s + (r.items?.length || 0), 0);
    const ordersDispatched = periodBookings.filter(
      (b) => b.dispatchCompleted || String(b.status || '').toLowerCase() === 'dispatched'
    ).length;
    const dispatchPending = Math.max(0, totalReceived - ordersDispatched);
    const passRate = qcInspected > 0 ? Math.round((qcPassed / qcInspected) * 100) : 0;

    return {
      totalReceived,
      totalDoors,
      qcInspected,
      qcPassed,
      qcFailed,
      qcPending,
      readyForDispatch,
      ordersLoaded,
      ordersDispatched,
      dispatchPending,
      passRate,
    };
  }, [periodBookings, routes]);

  const defectDistribution = useMemo(() => {
    const map = {};
    DEFECT_CATEGORIES.forEach((c) => {
      map[c] = 0;
    });
    defects.forEach((d) => {
      map[d.category] = (map[d.category] || 0) + (Number(d.qty) || 1);
    });
    return Object.entries(map).filter(([, v]) => v > 0);
  }, [defects]);

  const isLocked = existingReport?.status === 'submitted' || existingReport?.status === 'reviewed';

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!uid || !reportKey || isLocked) return;
    setSaving(true);
    setMsg('');
    try {
      await setDoc(
        doc(db, 'users', uid, 'dailyReports', reportKey),
        {
          ownerUid: uid,
          employeeName: currentUser?.fullName || currentUser?.name || 'QC Dispatch Supervisor',
          role: currentUser?.role || 'QC Dispatch Supervisor',
          department: currentUser?.department || 'Quality Control',
          reportingPeriod: reportKey,
          frequency,
          kpis,
          reinspectionDone: Number(reinspectionDone) || 0,
          reinspectionPending: Number(reinspectionPending) || 0,
          defects,
          issues,
          remarks,
          status: 'submitted',
          submittedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setMsg('Report submitted successfully.');
    } catch (err) {
      setMsg(err.message || 'Failed to submit report.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPDF = () => {
    const docPdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const w = docPdf.internal.pageSize.getWidth();
    docPdf.setFillColor(5, 51, 31);
    docPdf.rect(0, 0, w, 56, 'F');
    docPdf.setTextColor(255, 255, 255);
    docPdf.setFontSize(14);
    docPdf.setFont('helvetica', 'bold');
    docPdf.text(`STARK STEEL DOORS — ${frequency.toUpperCase()} QC & DISPATCH REPORT`, 32, 26);
    docPdf.setFontSize(9);
    docPdf.setFont('helvetica', 'normal');
    docPdf.text(`Period: ${reportKey}   |   Supervisor: ${currentUser?.fullName || currentUser?.name || 'QC Supervisor'}`, 32, 42);

    autoTable(docPdf, {
      startY: 74,
      head: [['Metric', 'Value']],
      body: [
        ['Total Orders Received for QC', kpis.totalReceived],
        ['Total Doors', kpis.totalDoors],
        ['QC Inspected', kpis.qcInspected],
        ['QC Passed', kpis.qcPassed],
        ['QC Failed / Declined', kpis.qcFailed],
        ['Pending QC', kpis.qcPending],
        ['Ready for Dispatch', kpis.readyForDispatch],
        ['Orders Loaded', kpis.ordersLoaded],
        ['Orders Dispatched', kpis.ordersDispatched],
        ['QC Pass Rate', `${kpis.passRate}%`],
      ],
      theme: 'grid',
      headStyles: { fillColor: [5, 51, 31] },
    });

    if (defects.length > 0) {
      autoTable(docPdf, {
        startY: (docPdf.lastAutoTable?.finalY || 200) + 18,
        head: [['Order ID', 'Dealer', 'Model', 'Qty', 'Category', 'Decision', 'Status']],
        body: defects.map((d) => [d.orderId, d.dealerName, d.model, d.qty, d.category, d.decision, d.status]),
        theme: 'grid',
        headStyles: { fillColor: [180, 18, 60] },
      });
    }

    docPdf.save(`QC_Dispatch_${frequency}_${reportKey}.pdf`);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const wsKpi = XLSX.utils.json_to_sheet([
      { Metric: 'Total Orders Received', Value: kpis.totalReceived },
      { Metric: 'Total Doors', Value: kpis.totalDoors },
      { Metric: 'QC Inspected', Value: kpis.qcInspected },
      { Metric: 'QC Passed', Value: kpis.qcPassed },
      { Metric: 'QC Failed', Value: kpis.qcFailed },
      { Metric: 'Pending QC', Value: kpis.qcPending },
      { Metric: 'Ready for Dispatch', Value: kpis.readyForDispatch },
      { Metric: 'Orders Loaded', Value: kpis.ordersLoaded },
      { Metric: 'Orders Dispatched', Value: kpis.ordersDispatched },
      { Metric: 'QC Pass Rate (%)', Value: kpis.passRate },
    ]);
    XLSX.utils.book_append_sheet(wb, wsKpi, 'KPI Summary');

    const wsDefects = XLSX.utils.json_to_sheet(defects.length ? defects : [emptyDefect()]);
    XLSX.utils.book_append_sheet(wb, wsDefects, 'Quality Defect Register');

    const wsRoutes = XLSX.utils.json_to_sheet(
      routes.map((r) => ({
        Route: r.name,
        State: r.state,
        Orders: r.items?.length || 0,
        Driver: r.driverName || '—',
        Vehicle: r.vehicleNumber || '—',
      }))
    );
    XLSX.utils.book_append_sheet(wb, wsRoutes, 'Route Dispatch Summary');

    XLSX.writeFile(wb, `QC_Dispatch_${frequency}_${reportKey}.xlsx`);
  };

  return (
    <div className="space-y-5 text-[#10172A]">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h1 className="text-xl font-bold text-[#05331F]">QC &amp; Dispatch Report &amp; Analytics</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Reports to Warehouse Supervisor → Operations Manager · Period: <strong>{reportKey}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-[#F8FAF9] p-1">
            {['daily', 'weekly', 'monthly'].map((freq) => (
              <button
                key={freq}
                type="button"
                onClick={() => setFrequency(freq)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  frequency === freq ? 'bg-[#05331F] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {freq}
              </button>
            ))}
          </div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          />
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#05331F] hover:bg-emerald-100 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#05331F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#07472b] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() => setIsReportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1651B5] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> {isLocked ? 'View Report' : 'Submit Report'}
          </button>
        </div>
      </div>

      {/* Live KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-blue-200 bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700">
            Received for QC <ClipboardCheck className="h-4 w-4" />
          </div>
          <strong className="mt-1.5 block text-2xl font-bold">{kpis.totalReceived}</strong>
          <p className="text-[11px] text-slate-500">{kpis.totalDoors} total doors</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700">
            QC Passed <CheckCircle2 className="h-4 w-4" />
          </div>
          <strong className="mt-1.5 block text-2xl font-bold text-emerald-700">{kpis.qcPassed}</strong>
          <p className="text-[11px] text-slate-500">{kpis.passRate}% pass rate</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-rose-700">
            QC Failed <AlertTriangle className="h-4 w-4" />
          </div>
          <strong className="mt-1.5 block text-2xl font-bold text-rose-700">{kpis.qcFailed}</strong>
          <p className="text-[11px] text-slate-500">{defects.length} logged defects</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-700">
            Pending QC <Clock3 className="h-4 w-4" />
          </div>
          <strong className="mt-1.5 block text-2xl font-bold text-amber-700">{kpis.qcPending}</strong>
          <p className="text-[11px] text-slate-500">{kpis.readyForDispatch} ready for dispatch</p>
        </div>
        <div className="rounded-xl border border-purple-200 bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-purple-700">
            Dispatched <Truck className="h-4 w-4" />
          </div>
          <strong className="mt-1.5 block text-2xl font-bold text-purple-700">{kpis.ordersDispatched}</strong>
          <p className="text-[11px] text-slate-500">{kpis.ordersLoaded} loaded</p>
        </div>
      </div>

      {/* Analytics Visuals */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#05331F]">
            <BarChart3 className="h-4 w-4" /> QC &amp; Dispatch Breakdown
          </div>
          {[
            ['QC Passed', kpis.qcPassed, kpis.totalReceived, 'bg-emerald-500'],
            ['QC Pending', kpis.qcPending, kpis.totalReceived, 'bg-amber-500'],
            ['QC Failed', kpis.qcFailed, kpis.totalReceived, 'bg-rose-500'],
            ['Dispatched', kpis.ordersDispatched, kpis.totalReceived, 'bg-purple-600'],
          ].map(([label, val, max, cls]) => {
            const pct = max > 0 ? Math.round((val / max) * 100) : 0;
            return (
              <div key={label} className="space-y-1 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>{label}</span>
                  <span>{val} ({pct}%)</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100">
                  <div className={`h-2 rounded-full ${cls}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#05331F]">
            <PackageCheck className="h-4 w-4" /> Route-wise Dispatch Summary ({routes.length})
          </div>
          {routes.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No dispatch routes recorded yet.</p>
          ) : (
            <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto text-xs">
              {routes.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2">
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
        </div>
      </div>

      {/* Report Submission Modal */}
      <Modal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        title={`${frequency.charAt(0).toUpperCase() + frequency.slice(1)} QC & Dispatch Report`}
        subtitle={`Period: ${reportKey}`}
        size="lg"
        hideFooter={isLocked}
        formId="qc-report-form"
        primaryLabel={`Submit ${frequency} report`}
        isSubmitting={saving}
      >
        <form id="qc-report-form" onSubmit={handleSubmitReport} className="space-y-4">

        {/* Re-inspection counts */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">
            Re-inspection Completed
            <input
              type="number"
              min="0"
              disabled={isLocked}
              value={reinspectionDone}
              onChange={(e) => setReinspectionDone(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Re-inspection Pending
            <input
              type="number"
              min="0"
              disabled={isLocked}
              value={reinspectionPending}
              onChange={(e) => setReinspectionPending(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </label>
        </div>

        {/* Quality Issues Register */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800">Quality Issues ({defects.length})</h3>
            {!isLocked && (
              <button
                type="button"
                onClick={() => setDefects((p) => [...p, emptyDefect()])}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#05331F] hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Quality Issue
              </button>
            )}
          </div>
          {defects.map((d, idx) => (
            <div key={idx} className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#F8FAF9] p-3 sm:grid-cols-4 text-xs">
              <input placeholder="Order ID" disabled={isLocked} value={d.orderId} onChange={(e) => setDefects((p) => p.map((x, i) => (i === idx ? { ...x, orderId: e.target.value } : x)))} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5" />
              <input placeholder="Dealer Name" disabled={isLocked} value={d.dealerName} onChange={(e) => setDefects((p) => p.map((x, i) => (i === idx ? { ...x, dealerName: e.target.value } : x)))} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5" />
              <input placeholder="Model & Size" disabled={isLocked} value={d.model} onChange={(e) => setDefects((p) => p.map((x, i) => (i === idx ? { ...x, model: e.target.value } : x)))} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5" />
              <div className="flex gap-1">
                <select disabled={isLocked} value={d.category} onChange={(e) => setDefects((p) => p.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))} className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
                  {DEFECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                {!isLocked && (
                  <button type="button" onClick={() => setDefects((p) => p.filter((_, i) => i !== idx))} className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Remarks */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <label className="font-semibold text-slate-700">
            Major Achievements
            <textarea rows={2} disabled={isLocked} value={remarks.achievements} onChange={(e) => setRemarks((p) => ({ ...p, achievements: e.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          <label className="font-semibold text-slate-700">
            Quality Concerns
            <textarea rows={2} disabled={isLocked} value={remarks.qualityConcerns} onChange={(e) => setRemarks((p) => ({ ...p, qualityConcerns: e.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          <label className="font-semibold text-slate-700">
            Dispatch Challenges
            <textarea rows={2} disabled={isLocked} value={remarks.dispatchChallenges} onChange={(e) => setRemarks((p) => ({ ...p, dispatchChallenges: e.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          <label className="font-semibold text-slate-700">
            Support Required (Warehouse / Operations)
            <textarea rows={2} disabled={isLocked} value={remarks.supportWarehouse} onChange={(e) => setRemarks((p) => ({ ...p, supportWarehouse: e.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
        </div>

        {msg && <p className="text-xs font-semibold text-[#05331F]">{msg}</p>}
      </form>
      </Modal>
    </div>
  );
}
