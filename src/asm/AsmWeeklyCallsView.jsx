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
  PhoneCall,
  Search,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { STARK_DEALER_DIRECTORY } from '../dealerDirectory';
import { getTodayDateString } from '../dateUtils';

function getWeekPrefix(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  return d.toLocaleDateString('en-CA');
}

export default function AsmWeeklyCallsView({ currentUser, dealers: propDealers = [] }) {
  const today = getTodayDateString();
  const weekStart = getWeekPrefix(today);
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const asmState = String(currentUser?.state || currentUser?.region || '').trim().toLowerCase();

  const [weeklyLogs, setWeeklyLogs] = useState([]);
  const [coordLogsToday, setCoordLogsToday] = useState([]);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('remaining'); // remaining | all | contacted | mismatch
  const [selectedDealer, setSelectedDealer] = useState(null);
  const [saving, setSaving] = useState(false);

  const [result, setResult] = useState('spoke');
  const [coordContact, setCoordContact] = useState('yes');
  const [stockReceived, setStockReceived] = useState('yes');
  const [note, setNote] = useState('');

  const dealers = useMemo(() => {
    const source = propDealers.length > 0 ? propDealers : STARK_DEALER_DIRECTORY;
    if (!asmState) return source;
    const scoped = source.filter((d) =>
      String(d.state || d.region || d.district || '').toLowerCase().includes(asmState)
    );
    return scoped.length > 0 ? scoped : source;
  }, [propDealers, asmState]);

  useEffect(() => {
    const q = query(collection(db, 'asmWeeklyCallLogs'), where('weekStart', '==', weekStart));
    const unsub = onSnapshot(q, (snap) => {
      setWeeklyLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [weekStart]);

  useEffect(() => {
    const q = query(collection(db, 'salesCoordinatorCallLogs'), where('date', '==', today));
    const unsub = onSnapshot(q, (snap) => {
      setCoordLogsToday(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [today]);

  const logsByDealer = useMemo(() => {
    const map = {};
    weeklyLogs.forEach((l) => {
      const k = String(l.dealerId);
      if (!map[k]) map[k] = [];
      map[k].push(l);
    });
    return map;
  }, [weeklyLogs]);

  const coordCalledSet = useMemo(
    () => new Set(coordLogsToday.filter((l) => l.callResult === 'spoke').map((l) => String(l.dealerId))),
    [coordLogsToday]
  );

  const stats = useMemo(() => {
    let contacted = 0;
    let mismatches = 0;
    dealers.forEach((d) => {
      const logs = logsByDealer[String(d.id)] || [];
      if (logs.some((l) => l.result === 'spoke')) contacted += 1;
      if (logs.some((l) => l.isMismatch)) mismatches += 1;
    });
    return {
      total: dealers.length,
      contacted,
      remaining: Math.max(0, dealers.length - contacted),
      dailyShare: Math.ceil(dealers.length / 6),
      mismatches
    };
  }, [dealers, logsByDealer]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dealers.filter((d) => {
      const name = String(d.dealerName || d.name || '').toLowerCase();
      if (q && !name.includes(q)) return false;
      const logs = logsByDealer[String(d.id)] || [];
      const isContacted = logs.some((l) => l.result === 'spoke');
      const hasMismatch = logs.some((l) => l.isMismatch);
      if (filterMode === 'remaining') return !isContacted;
      if (filterMode === 'contacted') return isContacted;
      if (filterMode === 'mismatch') return hasMismatch;
      return true;
    });
  }, [dealers, search, filterMode, logsByDealer]);

  const handleSaveCall = async (e) => {
    e.preventDefault();
    if (!selectedDealer) return;
    setSaving(true);
    try {
      const dealerId = String(selectedDealer.id);
      const coordClaimedCall = coordCalledSet.has(dealerId);
      const isMismatch = (coordContact === 'no' && coordClaimedCall) || stockReceived === 'no';

      await addDoc(collection(db, 'asmWeeklyCallLogs'), {
        asmUid: uid,
        asmName: currentUser?.fullName || currentUser?.name || 'ASM',
        weekStart,
        date: today,
        dealerId,
        dealerName: selectedDealer.dealerName || selectedDealer.name || 'Dealer',
        result,
        coordContact,
        stockReceived,
        isMismatch,
        note: note.trim() || null,
        loggedAt: serverTimestamp()
      });

      await setDoc(
        doc(db, 'asmDutyLogs', `${uid}_${today}`),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            asm_dealer_calls: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `Weekly call logged for ${selectedDealer.dealerName || selectedDealer.name}`
            }
          }
        },
        { merge: true }
      );

      setSelectedDealer(null);
      setNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">ASM Weekly Dealer Calls & Mismatch Check</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Week of {weekStart} · Target ~{stats.dailyShare} calls/day across 6 working days.
          </p>
        </div>
        <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
          {today}
        </span>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">State Dealers</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-emerald-700">Contacted This Week</div>
          <div className="mt-1 text-2xl font-bold text-emerald-900">{stats.contacted}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-amber-700">Remaining</div>
          <div className="mt-1 text-2xl font-bold text-amber-900">{stats.remaining}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-rose-700">Mismatches</div>
          <div className="mt-1 text-2xl font-bold text-rose-900">{stats.mismatches}</div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dealer..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
          />
        </div>
        <div className="flex gap-1.5">
          {[
            ['remaining', 'Remaining'],
            ['all', 'All'],
            ['contacted', 'Contacted'],
            ['mismatch', 'Mismatches']
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                filterMode === id ? 'bg-[#1D63D8] text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {filtered.slice(0, 80).map((d) => {
          const logs = logsByDealer[String(d.id)] || [];
          const contacted = logs.some((l) => l.result === 'spoke');
          const mismatch = logs.some((l) => l.isMismatch);

          return (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{d.dealerName || d.name}</span>
                  {contacted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <CheckCircle2 size={10} /> Spoke
                    </span>
                  )}
                  {mismatch && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                      <AlertTriangle size={10} /> Mismatch
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500">{d.district || d.region || d.state || 'Region'}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDealer(d)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
              >
                <PhoneCall size={14} /> Log Weekly Call
              </button>
            </div>
          );
        })}
      </div>

      {selectedDealer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleSaveCall} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">{selectedDealer.dealerName || selectedDealer.name}</h3>
              <button type="button" onClick={() => setSelectedDealer(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Call Result</label>
              <div className="grid grid-cols-4 gap-1.5">
                {[['spoke', 'Spoke'], ['no_answer', 'No Answer'], ['busy', 'Busy'], ['call_back', 'Call Back']].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setResult(id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${result === id ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Does the coordinator call you every day?</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[['yes', 'Yes'], ['sometimes', 'Sometimes'], ['no', 'No']].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCoordContact(id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${coordContact === id ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Do you receive stock list & photos?</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[['yes', 'Yes'], ['sometimes', 'Sometimes'], ['no', 'No']].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStockReceived(id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${stockReceived === id ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Orders, payment promise, or complaint..."
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs"
            />

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelectedDealer(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer">
                {saving ? 'Saving...' : 'Save Weekly Call'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
