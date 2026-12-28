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
  Camera,
  CheckCircle2,
  MapPin,
  Search,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { STARK_DEALER_DIRECTORY } from '../dealerDirectory';
import { getTodayDateString } from '../dateUtils';

export default function SsmDealerVisitsView({ currentUser, dealers: propDealers = [] }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const ssmState = String(currentUser?.state || currentUser?.region || '').trim().toLowerCase();

  const [visitsToday, setVisitsToday] = useState([]);
  const [search, setSearch] = useState('');
  const [activeDealer, setActiveDealer] = useState(null);
  const [checkInLoc, setCheckInLoc] = useState('');
  const [displayDoors, setDisplayDoors] = useState('');
  const [nameBoard, setNameBoard] = useState('Present & Good');
  const [materialsGiven, setMaterialsGiven] = useState('');
  const [dealerNeeds, setDealerNeeds] = useState('');
  const [otherBrands, setOtherBrands] = useState('');
  const [nextVisitDate, setNextVisitDate] = useState('');
  const [livePhotoName, setLivePhotoName] = useState('');
  const [dealerSigned, setDealerSigned] = useState(false);
  const [saving, setSaving] = useState(false);

  const dealers = useMemo(() => {
    const source = propDealers.length > 0 ? propDealers : STARK_DEALER_DIRECTORY;
    if (!ssmState) return source;
    const scoped = source.filter((d) =>
      String(d.state || d.region || d.district || '').toLowerCase().includes(ssmState)
    );
    return scoped.length > 0 ? scoped : source;
  }, [propDealers, ssmState]);

  useEffect(() => {
    const q = query(collection(db, 'ssmDealerVisits'), where('ssmUid', '==', uid), where('date', '==', today));
    const unsub = onSnapshot(q, (snap) => {
      setVisitsToday(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [uid, today]);

  const visitedIds = useMemo(() => new Set(visitsToday.map((v) => String(v.dealerId))), [visitsToday]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dealers.filter((d) => !q || String(d.dealerName || d.name || '').toLowerCase().includes(q));
  }, [dealers, search]);

  const startVisit = (dealer) => {
    setActiveDealer(dealer);
    setCheckInLoc('Capturing GPS...');
    setLivePhotoName('');
    setDealerSigned(false);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCheckInLoc(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`),
        () => setCheckInLoc('GPS unavailable'),
        { timeout: 5000 }
      );
    } else {
      setCheckInLoc('GPS unavailable');
    }
  };

  const handleSaveVisit = async (e) => {
    e.preventDefault();
    if (!activeDealer || !dealerSigned) return;
    setSaving(true);
    try {
      await addDoc(collection(db, 'ssmDealerVisits'), {
        ssmUid: uid,
        ssmName: currentUser?.fullName || currentUser?.name || 'SSM',
        date: today,
        dealerId: String(activeDealer.id),
        dealerName: activeDealer.dealerName || activeDealer.name || 'Dealer',
        checkInLocation: checkInLoc,
        livePhotoName: livePhotoName || 'Live shop photo',
        displayDoors: displayDoors.trim(),
        nameBoard,
        materialsGiven: materialsGiven.trim(),
        dealerNeeds: dealerNeeds.trim(),
        otherBrands: otherBrands.trim(),
        nextVisitDate: nextVisitDate || null,
        dealerSigned: true,
        checkedOutAt: serverTimestamp()
      });

      await setDoc(
        doc(db, 'ssmDutyLogs', `${uid}_${today}`),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            ssm_dealer_visits: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `Visited ${activeDealer.dealerName || activeDealer.name}`
            }
          }
        },
        { merge: true }
      );

      setActiveDealer(null);
      setDisplayDoors('');
      setMaterialsGiven('');
      setDealerNeeds('');
      setOtherBrands('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">SSM Dealer Visits ({visitsToday.length} Today)</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Check in at the shop with GPS, take a live photo, complete the visit form, and get dealer sign-off.
          </p>
        </div>
        <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">{today}</span>
      </header>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search dealer to visit..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
        />
      </div>

      <div className="space-y-2">
        {filtered.slice(0, 60).map((d) => {
          const visited = visitedIds.has(String(d.id));
          return (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{d.dealerName || d.name}</span>
                  {visited && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <CheckCircle2 size={10} /> Visited Today
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500">{d.district || d.region || d.state || 'Region'}</div>
              </div>
              <button
                type="button"
                onClick={() => startVisit(d)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
              >
                <MapPin size={14} /> Check In & Visit
              </button>
            </div>
          );
        })}
      </div>

      {activeDealer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleSaveVisit} className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">{activeDealer.dealerName || activeDealer.name}</h3>
                <p className="text-xs text-slate-500">GPS Check-in: {checkInLoc}</p>
              </div>
              <button type="button" onClick={() => setActiveDealer(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={18} /></button>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 cursor-pointer">
              <span className="inline-flex items-center gap-1.5"><Camera size={14} /> {livePhotoName || 'Take Live Shop Photo (Camera Only)'}</span>
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setLivePhotoName(e.target.files?.[0]?.name || '')} />
            </label>

            <input required value={displayDoors} onChange={(e) => setDisplayDoors(e.target.value)} placeholder="Stark doors on display & condition *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select value={nameBoard} onChange={(e) => setNameBoard(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>Present & Good</option>
              <option>Damaged</option>
              <option>Missing</option>
            </select>
            <input value={materialsGiven} onChange={(e) => setMaterialsGiven(e.target.value)} placeholder="Sales materials given / needed" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input value={dealerNeeds} onChange={(e) => setDealerNeeds(e.target.value)} placeholder="Dealer needs & complaints" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input value={otherBrands} onChange={(e) => setOtherBrands(e.target.value)} placeholder="Other brands on display & prices" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="date" value={nextVisitDate} onChange={(e) => setNextVisitDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={dealerSigned} onChange={(e) => setDealerSigned(e.target.checked)} className="h-4 w-4 accent-[#1D63D8]" />
              <span>Dealer confirmed & signed visit on screen *</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setActiveDealer(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving || !dealerSigned} className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer">
                {saving ? 'Saving...' : 'Check Out & Save Visit'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
