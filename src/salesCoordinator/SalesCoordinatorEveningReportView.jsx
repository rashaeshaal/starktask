import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where
} from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  FileText,
  Send
} from 'lucide-react';
import { db } from '../firebase';
import { subscribeToDealers } from '../firestoreService';
import { getTodayDateString } from '../dateUtils';
import { COMPULSORY_DUTIES } from './dailyDutiesConfig';

function getBookingDoors(b) {
  return Number(b?.totalQuantity) || (b?.lines || []).reduce((s, l) => s + (Number(l?.quantity) || 0), 0);
}

function formatTs(ts) {
  if (!ts) return '—';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
}

export default function SalesCoordinatorEveningReportView({ currentUser }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const userRegion = String(currentUser?.region || currentUser?.state || '').trim().toLowerCase();
  const isManager = ['admin', 'gm', 'general manager', 'md', 'managing director', 'cso', 'chief sales officer', 'asm', 'ssm'].some((r) =>
    String(currentUser?.role || '').toLowerCase().includes(r)
  );

  const [selectedDate, setSelectedDate] = useState(today);
  const [dealers, setDealers] = useState([]);
  const [dutyLog, setDutyLog] = useState(null);
  const [callLogs, setCallLogs] = useState([]);
  const [ordersToday, setOrdersToday] = useState([]);
  const [allReports, setAllReports] = useState([]);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  useEffect(() => {
    const unsub = subscribeToDealers((list) => {
      const all = list || [];
      const scoped = userRegion
        ? all.filter((d) =>
            String(d.region || d.state || d.district || '').toLowerCase().includes(userRegion) ||
            String(d.coordinatorId || '') === uid
          )
        : all;
      setDealers(scoped.length > 0 ? scoped : all);
    }, currentUser);
    return () => unsub?.();
  }, [currentUser, userRegion, uid]);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'salesCoordinatorDutyLogs', `${uid}_${selectedDate}`), (snap) => {
      setDutyLog(snap.exists() ? snap.data() : null);
    });
    return () => unsub();
  }, [uid, selectedDate]);

  useEffect(() => {
    const q = query(
      collection(db, 'salesCoordinatorCallLogs'),
      where('uid', '==', uid),
      where('date', '==', selectedDate)
    );
    const unsub = onSnapshot(q, (snap) => {
      setCallLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [uid, selectedDate]);

  useEffect(() => {
    const q = query(
      collection(db, 'dealerBookings'),
      where('createdByUid', '==', uid),
      where('bookingDate', '==', selectedDate)
    );
    const unsub = onSnapshot(q, (snap) => {
      setOrdersToday(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((b) => !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()))
      );
    });
    return () => unsub();
  }, [uid, selectedDate]);

  useEffect(() => {
    if (!isManager) return;
    const q = query(collection(db, 'salesCoordinatorEveningReports'), where('date', '==', selectedDate));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.missedDutiesCount || 0) - (a.missedDutiesCount || 0));
      setAllReports(list);
    });
    return () => unsub();
  }, [isManager, selectedDate]);

  const dutiesState = dutyLog?.duties || {};
  const missedDuties = useMemo(
    () => COMPULSORY_DUTIES.filter((d) => d.id !== 'evening_report' && d.id !== 'check_out' && dutiesState[d.id]?.status !== 'completed'),
    [dutiesState]
  );

  const callSummary = useMemo(() => {
    const attemptedIds = new Set(callLogs.map((l) => String(l.dealerId)));
    const answeredIds = new Set(callLogs.filter((l) => l.callResult === 'spoke').map((l) => String(l.dealerId)));
    const notCalled = dealers.filter((d) => !attemptedIds.has(String(d.id))).map((d) => d.dealerName || d.name);
    const promisedAmount = callLogs.reduce((s, l) => s + Number(l.promisedAmount || 0), 0);
    return {
      total: dealers.length,
      attempted: attemptedIds.size,
      answered: answeredIds.size,
      notCalled,
      promisedAmount
    };
  }, [dealers, callLogs]);

  const totalDoorsToday = useMemo(
    () => ordersToday.reduce((s, o) => s + getBookingDoors(o), 0),
    [ordersToday]
  );

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmittedMsg('');
    try {
      await setDoc(
        doc(db, 'salesCoordinatorEveningReports', `${uid}_${selectedDate}`),
        {
          uid,
          coordinatorName: currentUser?.fullName || currentUser?.name || 'Sales Coordinator',
          region: currentUser?.region || currentUser?.state || '',
          date: selectedDate,
          checkInTime: formatTs(dutiesState.check_in?.completedAt),
          checkOutTime: formatTs(dutiesState.check_out?.completedAt),
          callsTotal: callSummary.total,
          callsAttempted: callSummary.attempted,
          callsAnswered: callSummary.answered,
          ordersCount: ordersToday.length,
          doorsCount: totalDoorsToday,
          promisedAmount: callSummary.promisedAmount,
          missedDutiesCount: missedDuties.length,
          missedDutyTitles: missedDuties.map((d) => d.title),
          remarks: remarks.trim() || null,
          submittedAt: serverTimestamp()
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', `${uid}_${selectedDate}`),
        {
          uid,
          date: selectedDate,
          updatedAt: serverTimestamp(),
          duties: {
            evening_report: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `Evening report submitted (${ordersToday.length} orders, ${callSummary.answered} answered calls)`
            }
          }
        },
        { merge: true }
      );

      setSubmittedMsg('Evening report submitted and Duty #8 marked complete.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const rows = isManager && allReports.length > 0
      ? allReports
      : [{
          coordinatorName: currentUser?.fullName || currentUser?.name || 'Coordinator',
          date: selectedDate,
          checkInTime: formatTs(dutiesState.check_in?.completedAt),
          callsAttempted: callSummary.attempted,
          callsAnswered: callSummary.answered,
          ordersCount: ordersToday.length,
          doorsCount: totalDoorsToday,
          missedDutiesCount: missedDuties.length,
          remarks
        }];
    const headers = ['Coordinator', 'Date', 'Check In', 'Calls Attempted', 'Calls Answered', 'Orders', 'Doors', 'Missed Duties', 'Remarks'];
    const csv = [
      headers.join(','),
      ...rows.map((r) => [
        `"${r.coordinatorName || ''}"`,
        r.date || selectedDate,
        r.checkInTime || '—',
        r.callsAttempted ?? 0,
        r.callsAnswered ?? 0,
        r.ordersCount ?? 0,
        r.doorsCount ?? 0,
        r.missedDutiesCount ?? 0,
        `"${String(r.remarks || '').replace(/"/g, '""')}"`
      ].join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evening-report-${selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Auto-Filled Evening Report</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Numbers are auto-populated from today's calls, uploads, and orders. Add remarks only.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download size={14} /> Export Excel (CSV)
          </button>
        </div>
      </header>

      {/* Auto-filled Summary */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Check-In / Out</div>
          <div className="mt-1 text-sm font-bold text-slate-900">
            {formatTs(dutiesState.check_in?.completedAt)} / {formatTs(dutiesState.check_out?.completedAt)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Dealer Calls</div>
          <div className="mt-1 text-sm font-bold text-slate-900">
            {callSummary.answered} answered / {callSummary.attempted} attempted ({callSummary.total} total)
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Orders Taken</div>
          <div className="mt-1 text-sm font-bold text-slate-900">
            {ordersToday.length} orders · {totalDoorsToday} Doors
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Promised Payments</div>
          <div className="mt-1 text-sm font-bold text-slate-900">
            ₹{callSummary.promisedAmount.toLocaleString()}
          </div>
        </div>
      </section>

      {missedDuties.length > 0 && (
        <section className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-xs text-rose-900">
          <div className="font-bold">Missed Duties ({missedDuties.length}):</div>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {missedDuties.map((d) => <li key={d.id}>{d.title}</li>)}
          </ul>
        </section>
      )}

      <form onSubmit={handleSubmitReport} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <FileText size={16} className="text-[#1D63D8]" />
          <h2 className="text-sm font-bold text-slate-900">Coordinator Remarks & Reasons</h2>
        </div>
        <textarea
          rows={3}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Add reasons for any missed duties or remarks for management..."
          className="w-full rounded-xl border border-slate-300 p-3 text-xs"
        />
        {submittedMsg && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 size={14} /> {submittedMsg}
          </div>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
          >
            <Send size={14} /> {submitting ? 'Submitting...' : 'Submit Evening Report'}
          </button>
        </div>
      </form>

      {isManager && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Management View — All Coordinators ({allReports.length})</h2>
          {allReports.length > 0 ? (
            <div className="divide-y divide-slate-100 text-xs">
              {allReports.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-bold text-slate-900">{r.coordinatorName}</div>
                    <div className="text-[11px] text-slate-500">
                      Calls: {r.callsAnswered}/{r.callsTotal} · Orders: {r.ordersCount} ({r.doorsCount} Doors) · Check-in: {r.checkInTime}
                    </div>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    (r.missedDutiesCount || 0) > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {r.missedDutiesCount || 0} Missed
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No evening reports submitted for {selectedDate} yet.</p>
          )}
        </section>
      )}
    </div>
  );
}
