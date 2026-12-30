import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Phone,
  PhoneCall,
  PhoneMissed,
  Search,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { subscribeToDealers } from '../firestoreService';
import { STARK_DEALER_DIRECTORY } from '../dealerDirectory';
import { getTodayDateString } from '../dateUtils';
import { coordinatorDealers } from './coordinatorDealers';

const ORDER_STATUSES = [
  { id: 'new_order', label: 'New Order' },
  { id: 'order_expected', label: 'Order Expected' },
  { id: 'no_order', label: 'No Order' }
];

const PAYMENT_STATUSES = [
  { id: 'paid', label: 'Paid' },
  { id: 'promised', label: 'Promised' },
  { id: 'disputed', label: 'Disputed' }
];

export default function SalesCoordinatorCallsView({ currentUser, dealers: propDealers = [] }) {
  const [today, setToday] = useState(getTodayDateString);
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const userRegion = String(currentUser?.region || currentUser?.state || '').trim().toLowerCase();
  const isManager = ['asm', 'ssm', 'cso', 'chief sales officer', 'gm', 'general manager', 'md', 'managing director', 'admin'].some((r) =>
    String(currentUser?.role || '').toLowerCase().includes(r)
  );

  const [dealers, setDealers] = useState(() => coordinatorDealers(propDealers, currentUser));
  const [callLogs, setCallLogs] = useState([]);
  const [yesterdayCalledIds, setYesterdayCalledIds] = useState(new Set());
  const [dealerTargets, setDealerTargets] = useState({});
  const [bookedDoors, setBookedDoors] = useState({});
  const [progressError, setProgressError] = useState(false);
  const month = today.slice(0, 7);
  useEffect(() => onSnapshot(doc(db, 'salesCoordinatorTargets', `${uid}_${month}`), snap => setDealerTargets(snap.exists() ? snap.data().dealerSplits || {} : {}), () => setProgressError(true)), [uid, month]);
  useEffect(() => onSnapshot(collection(db, 'dealerBookings'), snap => {
    const totals = {};
    snap.docs.forEach(item => {
      const booking = item.data();
      if (String(booking.bookingDate || booking.bookedAt || '').slice(0, 7) !== month || ['cancelled', 'canceled'].includes(String(booking.status || '').toLowerCase())) return;
      const id = String(booking.dealerId || '');
      if (id) totals[id] = (totals[id] || 0) + (Number(booking.totalQuantity) || (booking.lines || []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0));
    });
    setBookedDoors(totals);
  }, () => setProgressError(true)), [month]);
  const [dealerChecks, setDealerChecks] = useState({});
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // all | remaining | answered | overdue
  const [selectedDealer, setSelectedDealer] = useState(null);
  const [noCallDealer, setNoCallDealer] = useState(null);
  const [noCallReasonInput, setNoCallReasonInput] = useState('');
  const [noCallReasonOption, setNoCallReasonOption] = useState('');
  const [saving, setSaving] = useState(false);

  // Call form state
  const [orderStatus, setOrderStatus] = useState('new_order');
  const [expectedDate, setExpectedDate] = useState('');
  const [noOrderReason, setNoOrderReason] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('promised');
  const [promisedDate, setPromisedDate] = useState('');
  const [promisedAmount, setPromisedAmount] = useState('');
  const [note, setNote] = useState('');
  const [overdueReply, setOverdueReply] = useState('');

  useEffect(() => {
    const apply = list => setDealers(coordinatorDealers(list, currentUser));
    if (propDealers.length > 0) { apply(propDealers); return undefined; }
    apply([]);
    return subscribeToDealers(apply, currentUser);
  }, [currentUser, userRegion, uid, propDealers]);

  useEffect(() => {
    const q = isManager
      ? query(collection(db, 'salesCoordinatorCallLogs'), where('date', '==', today))
      : query(
          collection(db, 'salesCoordinatorCallLogs'),
          where('uid', '==', uid),
          where('date', '==', today)
        );
    const unsub = onSnapshot(q, (snap) => {
      setCallLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [uid, today, isManager]);

  useEffect(() => {
    if (!uid || !today) return undefined;
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    const yesterday = d.toISOString().slice(0, 10);
    const q = isManager
      ? query(collection(db, 'salesCoordinatorCallLogs'), where('date', '==', yesterday))
      : query(
          collection(db, 'salesCoordinatorCallLogs'),
          where('userId', '==', uid),
          where('date', '==', yesterday)
        );
    return onSnapshot(q, (snap) => {
      const ids = new Set();
      snap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.callResult === 'spoke' || data.callResult === 'not_called') {
          ids.add(String(data.dealerId));
        }
      });
      setYesterdayCalledIds(ids);
    });
  }, [uid, today, isManager]);

  useEffect(() => {
    const q = query(
      collection(db, 'salesCoordinatorDealerChecklist'),
      where('uid', '==', uid),
      where('date', '==', today)
    );
    const unsub = onSnapshot(q, (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        const data = d.data();
        map[String(data.dealerId)] = data;
      });
      setDealerChecks(map);
    });
    return () => unsub();
  }, [uid, today]);

  const handleToggleDealerCheck = async (dealer, field) => {
    const dealerId = String(dealer.id);
    const current = dealerChecks[dealerId] || {};
    const nextVal = !current[field];
    await setDoc(
      doc(db, 'salesCoordinatorDealerChecklist', `${uid}_${today}_${dealerId}`),
      {
        uid,
        date: today,
        dealerId,
        dealerName: dealer.dealerName || dealer.name || 'Dealer',
        [field]: nextVal,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  };

  const callsByDealer = useMemo(() => {
    const map = {};
    callLogs.forEach((log) => {
      const key = String(log.dealerId);
      if (!map[key]) map[key] = [];
      map[key].push(log);
    });
    return map;
  }, [callLogs]);

  const stats = useMemo(() => {
    let attempted = 0;
    let answered = 0;
    dealers.forEach((d) => {
      const logs = callsByDealer[String(d.id)] || [];
      if (logs.length > 0) attempted += 1;
      if (logs.some((l) => l.callResult === 'spoke')) answered += 1;
    });
    return {
      total: dealers.length,
      attempted,
      answered,
      remaining: Math.max(0, dealers.length - answered)
    };
  }, [dealers, callsByDealer]);

  const filteredDealers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = dealers.filter((d) => {
      const name = String(d.dealerName || d.name || '').toLowerCase();
      const phone = String(d.phone || d.mobile || '').toLowerCase();
      if (q && !name.includes(q) && !phone.includes(q)) return false;

      const logs = callsByDealer[String(d.id)] || [];
      const isAnswered = logs.some((l) => l.callResult === 'spoke');
      const isOverdue = Number(d.overdueAmount || d.pendingBalance || 0) > 0 && Number(d.overdueDays || 0) > 0;

      if (filterMode === 'remaining') return !isAnswered;
      if (filterMode === 'answered') return isAnswered;
      if (filterMode === 'overdue') return isOverdue;
      return true;
    });
    return list.sort((a, b) => {
      const logsA = callsByDealer[String(a.id)] || [];
      const logsB = callsByDealer[String(b.id)] || [];
      const doneA = logsA.some((l) => l.callResult === 'spoke' || l.callResult === 'not_called') ? 1 : 0;
      const doneB = logsB.some((l) => l.callResult === 'spoke' || l.callResult === 'not_called') ? 1 : 0;
      if (doneA !== doneB) return doneA - doneB;
      if (yesterdayCalledIds.size > 0) {
        const missedA = yesterdayCalledIds.has(String(a.id)) ? 1 : 0;
        const missedB = yesterdayCalledIds.has(String(b.id)) ? 1 : 0;
        if (missedA !== missedB) return missedA - missedB;
      }
      return 0;
    });
  }, [dealers, search, filterMode, callsByDealer, yesterdayCalledIds]);

  const openCallModal = (dealer) => {
    setSelectedDealer(dealer);
    setOrderStatus('new_order');
    setExpectedDate('');
    setNoOrderReason('');
    setPaymentStatus('promised');
    setPromisedDate('');
    setPromisedAmount('');
    setNote('');
    setOverdueReply('');
  };

  const handleQuickToggleCalled = async (dealer, currentlyCalled) => {
    if (currentlyCalled) return;
    const dealerId = String(dealer.id);
    await addDoc(collection(db, 'salesCoordinatorCallLogs'), {
      uid,
      coordinatorName: currentUser?.fullName || currentUser?.name || 'Sales Coordinator',
      date: today,
      dealerId,
      dealerName: dealer.dealerName || dealer.name || 'Dealer',
      callResult: 'spoke',
      orderStatus: 'no_order',
      note: 'Quick-ticked as called',
      loggedAt: serverTimestamp()
    });
    const updatedAttempted = new Set(callLogs.map((l) => String(l.dealerId)));
    updatedAttempted.add(dealerId);
    if (dealers.length > 0 && updatedAttempted.size >= dealers.length) {
      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', `${uid}_${today}`),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            dealer_calls: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `All ${dealers.length} dealers accounted for today`
            }
          }
        },
        { merge: true }
      );
    }
  };

  const handleSaveNoCallReason = async (dealer, reasonText) => {
    if (!reasonText.trim()) return;
    const dealerId = String(dealer.id);
    await addDoc(collection(db, 'salesCoordinatorCallLogs'), {
      uid,
      coordinatorName: currentUser?.fullName || currentUser?.name || 'Sales Coordinator',
      date: today,
      dealerId,
      dealerName: dealer.dealerName || dealer.name || 'Dealer',
      callResult: 'not_called',
      noCallReason: reasonText.trim(),
      loggedAt: serverTimestamp()
    });
    const updatedAttempted = new Set(callLogs.map((l) => String(l.dealerId)));
    updatedAttempted.add(dealerId);
    if (dealers.length > 0 && updatedAttempted.size >= dealers.length) {
      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', `${uid}_${today}`),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            dealer_calls: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `All ${dealers.length} dealers accounted for today`
            }
          }
        },
        { merge: true }
      );
    }
  };

  const handleSaveCall = async (e) => {
    e.preventDefault();
    if (!selectedDealer) return;
    setSaving(true);
    try {
      const dealerId = String(selectedDealer.id);
      const hasPending = Number(selectedDealer.pendingBalance || selectedDealer.overdueAmount || 0) > 0;

      await addDoc(collection(db, 'salesCoordinatorCallLogs'), {
        uid,
        coordinatorName: currentUser?.fullName || currentUser?.name || 'Sales Coordinator',
        date: today,
        dealerId,
        dealerName: selectedDealer.dealerName || selectedDealer.name || 'Dealer',
        callResult: 'spoke',
        orderStatus,
        expectedDate: orderStatus === 'order_expected' ? expectedDate : null,
        noOrderReason: orderStatus === 'no_order' ? noOrderReason : null,
        paymentStatus: hasPending ? paymentStatus : null,
        promisedDate: hasPending && paymentStatus === 'promised' ? promisedDate : null,
        promisedAmount: hasPending && paymentStatus === 'promised' ? Number(promisedAmount || 0) : null,
        overdueReply: overdueReply.trim() || null,
        note: note.trim() || null,
        loggedAt: serverTimestamp()
      });

      // Auto-tick duty #5 (dealer_calls) if all dealers have been attempted today
      const updatedAttempted = new Set(callLogs.map((l) => String(l.dealerId)));
      updatedAttempted.add(dealerId);
      if (dealers.length > 0 && updatedAttempted.size >= dealers.length) {
        await setDoc(
          doc(db, 'salesCoordinatorDutyLogs', `${uid}_${today}`),
          {
            uid,
            date: today,
            updatedAt: serverTimestamp(),
            duties: {
              dealer_calls: {
                status: 'completed',
                completedAt: serverTimestamp(),
                proofSummary: `All ${dealers.length} dealers called`
              }
            }
          },
          { merge: true }
        );
      }

      setSelectedDealer(null);
    } finally {
      setSaving(false);
    }
  };

  const remainingDealers = useMemo(
    () => dealers.filter((d) => !(callsByDealer[String(d.id)] || []).some((l) => l.callResult === 'spoke' || l.callResult === 'not_called')),
    [dealers, callsByDealer]
  );

  const progressPct = stats.total > 0 ? Math.round(((stats.total - stats.remaining) / stats.total) * 100) : 0;

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dealer calls</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {today} · {currentUser?.region || currentUser?.state || 'All Regions'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={today}
            onChange={(e) => setToday(e.target.value || getTodayDateString())}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs"
          />
          <button
            type="button"
            disabled={remainingDealers.length === 0}
            onClick={() => remainingDealers[0] && openCallModal(remainingDealers[0])}
            className="rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
          >
            Start calling next dealer
          </button>
        </div>
      </header>

      {/* Dark Navy Hero Banner */}
      <section className="rounded-2xl bg-[#0B1B36] p-5 text-white shadow-sm space-y-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="text-2xl font-bold">{stats.remaining} left to call</span>
          <span className="text-xs text-slate-300">
            {stats.attempted} attempted · {stats.answered} answered · {stats.total} dealers
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${Math.max(2, progressPct)}%` }} />
        </div>
      </section>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dealer name or phone"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['all', `All ${stats.total}`],
            ['remaining', `Remaining ${stats.remaining}`],
            ['answered', `Answered ${stats.answered}`],
            ['overdue', 'Overdue payment']
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
                filterMode === id ? 'bg-[#1D63D8] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Dealer Table Card */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="hidden md:grid md:grid-cols-[1.4fr_1.2fr_0.7fr_auto] gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] font-semibold text-slate-500">
          <span>Dealer</span>
          <span>Sent to dealer</span>
          <span>Booked / target</span>
          <span className="text-right pr-2">Call</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredDealers.map((dealer) => {
            const logs = callsByDealer[String(dealer.id)] || [];
            const answered = logs.some((l) => l.callResult === 'spoke');
            const notCalledLog = logs.find((l) => l.callResult === 'not_called');
            const pendingAmt = Number(dealer.pendingBalance || dealer.overdueAmount || 0);
            const overdueDays = Number(dealer.overdueDays || 0);
            const isOverdue = pendingAmt > 0 && overdueDays > 0;

            return (
              <div
                key={dealer.id}
                className={`grid grid-cols-1 md:grid-cols-[1.4fr_1.2fr_0.7fr_auto] items-center gap-3 px-4 py-3.5 ${
                  answered ? 'bg-emerald-50/30' : isOverdue ? 'bg-rose-50/30' : 'bg-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {dealer.dealerName || dealer.name || 'Unnamed Dealer'}
                    </span>
                    {answered && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 size={10} /> Called
                      </span>
                    )}
                    {notCalledLog && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        Skipped: {notCalledLog.noCallReason}
                      </span>
                    )}
                    {isOverdue && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        Overdue {overdueDays}d
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#1D63D8] font-medium">
                    {dealer.phone || dealer.mobile || '+ Add phone number'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    ['stockListSent', 'Stock list'],
                    ['mediaSent', 'Photo / video'],
                    ['updatesSent', 'Updates']
                  ].map(([field, label]) => {
                    const checked = Boolean(dealerChecks[String(dealer.id)]?.[field]);
                    return (
                      <label key={field} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                        <input type="checkbox" checked={checked} onChange={() => handleToggleDealerCheck(dealer, field)} className="h-3.5 w-3.5 accent-blue-700" />
                        {label}
                      </label>
                    );
                  })}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                    <input type="checkbox" checked={answered} onChange={() => { if (!answered) openCallModal(dealer); }} className="h-3.5 w-3.5 accent-blue-700" />
                    Answered
                  </label>
                </div>

                <div className="text-xs text-slate-700"><span className="md:hidden">Booked / target: </span>{progressError ? 'Unavailable' : <><strong>{bookedDoors[String(dealer.id)] || 0}</strong> / {Number(dealerTargets[String(dealer.id)] || 0)} doors</>}{!progressError && Number(dealerTargets[String(dealer.id)] || 0) > 0 && (bookedDoors[String(dealer.id)] || 0) >= Number(dealerTargets[String(dealer.id)]) && <span className="ml-2 font-semibold text-emerald-700">Target met</span>}</div>

                <div className="flex items-center justify-end gap-2">
                  {!answered && !notCalledLog && (
                    <button
                      type="button"
                      onClick={() => {
                        setNoCallDealer(dealer);
                        setNoCallReasonInput('');
                        setNoCallReasonOption('');
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Skip with reason
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filteredDealers.length === 0 && (
            <div className="py-10 text-center text-xs text-slate-500">
              No dealers match the current filter.
            </div>
          )}
        </div>
      </div>

      {/* Call Log Modal */}
      {selectedDealer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={(e) => handleSaveCall(e, false)} className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-[#0B1B36] px-5 py-4 text-white flex items-start justify-between">
              <div>
                <div className="text-[11px] text-slate-300">
                  Dealer {Math.max(1, remainingDealers.findIndex((d) => String(d.id) === String(selectedDealer.id)) + 1)} of {remainingDealers.length || stats.total} remaining
                </div>
                <h3 className="mt-1 text-lg font-bold tracking-tight">
                  {selectedDealer.dealerName || selectedDealer.name}
                </h3>
                <div className="mt-0.5 text-xs text-blue-300">
                  {selectedDealer.phone || selectedDealer.mobile || '+ Add phone number'}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedDealer(null)} className="text-slate-300 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">Order</label>
                <div className="grid grid-cols-3 gap-2">
                  {ORDER_STATUSES.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setOrderStatus(o.id)}
                      className={`rounded-xl border py-2 px-2 text-xs font-semibold cursor-pointer ${
                        orderStatus === o.id
                          ? 'border-[#1D63D8] bg-[#1D63D8] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                {orderStatus === 'order_expected' && (
                  <input
                    type="date"
                    required
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                )}
                {orderStatus === 'no_order' && (
                  <input
                    type="text"
                    required
                    value={noOrderReason}
                    onChange={(e) => setNoOrderReason(e.target.value)}
                    placeholder="Reason for no order..."
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                )}
              </div>

              {Number(selectedDealer.pendingBalance || selectedDealer.overdueAmount || 0) > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 space-y-2">
                  <label className="block text-xs font-bold text-rose-800">
                    Payment Status (Pending: ₹{Number(selectedDealer.pendingBalance || selectedDealer.overdueAmount).toLocaleString()})
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PAYMENT_STATUSES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPaymentStatus(p.id)}
                        className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
                          paymentStatus === p.id ? 'bg-rose-600 text-white' : 'bg-white border border-rose-200 text-rose-700'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  {paymentStatus === 'promised' && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        required
                        value={promisedDate}
                        onChange={(e) => setPromisedDate(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        required
                        value={promisedAmount}
                        onChange={(e) => setPromisedAmount(e.target.value)}
                        placeholder="Promised ₹"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}
                  {Number(selectedDealer.overdueDays || 0) > 0 && (
                    <textarea
                      rows={2}
                      required
                      value={overdueReply}
                      onChange={(e) => setOverdueReply(e.target.value)}
                      placeholder="Formal Question: Why has this overdue payment not come?"
                      className="w-full rounded-lg border border-rose-300 bg-white p-2 text-xs"
                    />
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">Note</label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Complaint, stock request, payment promise"
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 px-5 py-3.5 bg-white">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={(e) => handleSaveCall(e, true)}
                className="rounded-xl bg-[#1D63D8] py-2.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save and next dealer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* No-Call Reason Modal */}
      {noCallDealer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!noCallReasonOption) return;
              await handleSaveNoCallReason(noCallDealer, [noCallReasonOption, noCallReasonInput.trim()].filter(Boolean).join(': '));
              setNoCallDealer(null);
              setNoCallReasonInput('');
              setNoCallReasonOption('');
            }}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">No-Call Reason</h3>
                <p className="text-xs text-slate-500">{noCallDealer.dealerName || noCallDealer.name}</p>
              </div>
              <button type="button" onClick={() => setNoCallDealer(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <label className="block text-xs font-bold text-slate-800">What happened?
              <select required value={noCallReasonOption} onChange={(e) => setNoCallReasonOption(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 p-2.5 text-xs">
                <option value="">Select a reason</option>
                <option value="No answer">No answer</option>
                <option value="Busy">Busy</option>
                <option value="Switched off">Switched off</option>
                <option value="Call back">Call back</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <textarea
              rows={3}
              autoFocus
              value={noCallReasonInput}
              onChange={(e) => setNoCallReasonInput(e.target.value)}
              placeholder="Add details (optional)..."
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoCallDealer(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!noCallReasonOption}
                className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
              >
                Save Reason
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
