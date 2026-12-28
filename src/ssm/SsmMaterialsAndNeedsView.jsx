import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Package,
  Plus,
  RotateCcw,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { STARK_DEALER_DIRECTORY } from '../dealerDirectory';
import { getTodayDateString } from '../dateUtils';

const MATERIAL_TYPES = ['Catalogues', 'Posters', 'Name Boards', 'Door Samples', 'Display Stands', 'Price Lists'];
const NEED_TYPES = [
  'Display doors', 'New models', 'Damaged goods', 'Service', 'Delivery',
  'Price', 'Payment terms', 'Sales materials', 'Advertising support', 'Training'
];

export default function SsmMaterialsAndNeedsView({ currentUser, dealers: propDealers = [] }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const dealers = useMemo(() => (propDealers.length > 0 ? propDealers : STARK_DEALER_DIRECTORY), [propDealers]);

  const [tab, setTab] = useState('materials'); // materials | needs
  const [stock, setStock] = useState({
    Catalogues: 50,
    Posters: 30,
    'Name Boards': 10,
    'Door Samples': 15,
    'Display Stands': 8,
    'Price Lists': 40
  });
  const [needs, setNeeds] = useState([]);
  const [showDeliver, setShowDeliver] = useState(false);
  const [showNeedForm, setShowNeedForm] = useState(false);

  // Deliver form
  const [delDealerId, setDelDealerId] = useState('');
  const [delItem, setDelItem] = useState('Catalogues');
  const [delQty, setDelQty] = useState(10);
  const [delSigned, setDelSigned] = useState(false);

  // Need form
  const [needDealerId, setNeedDealerId] = useState('');
  const [needType, setNeedType] = useState('Display doors');
  const [needDetails, setNeedDetails] = useState('');
  const [needUrgency, setNeedUrgency] = useState('Normal');

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'ssmMaterialStock', uid), (snap) => {
      if (snap.exists() && snap.data()?.items) {
        setStock(snap.data().items);
      }
    });
    return () => unsub();
  }, [uid]);

  useEffect(() => {
    const q = query(collection(db, 'ssmDealerNeeds'), where('ssmUid', '==', uid));
    const unsub = onSnapshot(q, (snap) => {
      setNeeds(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [uid]);

  const handleDeliverMaterial = async (e) => {
    e.preventDefault();
    if (!delDealerId || !delSigned || Number(delQty) < 1) return;
    const dealer = dealers.find((d) => String(d.id) === String(delDealerId));
    const nextQty = Math.max(0, Number(stock[delItem] || 0) - Number(delQty));
    const nextStock = { ...stock, [delItem]: nextQty };

    await setDoc(doc(db, 'ssmMaterialStock', uid), { uid, items: nextStock, updatedAt: serverTimestamp() }, { merge: true });
    await addDoc(collection(db, 'ssmMaterialHandovers'), {
      ssmUid: uid,
      dealerId: String(delDealerId),
      dealerName: dealer?.dealerName || dealer?.name || 'Dealer',
      item: delItem,
      quantity: Number(delQty),
      date: today,
      dealerSigned: true,
      deliveredAt: serverTimestamp()
    });
    setShowDeliver(false);
    setDelSigned(false);
  };

  const handleAddNeed = async (e) => {
    e.preventDefault();
    if (!needDealerId || !needDetails.trim()) return;
    const dealer = dealers.find((d) => String(d.id) === String(needDealerId));
    await addDoc(collection(db, 'ssmDealerNeeds'), {
      ssmUid: uid,
      requestNumber: `REQ-${Math.floor(1000 + Math.random() * 9000)}`,
      dealerId: String(needDealerId),
      dealerName: dealer?.dealerName || dealer?.name || 'Dealer',
      type: needType,
      details: needDetails.trim(),
      urgency: needUrgency,
      status: 'Open',
      dealerSatisfied: false,
      date: today,
      createdAt: serverTimestamp()
    });
    await setDoc(
      doc(db, 'ssmDutyLogs', `${uid}_${today}`),
      {
        uid,
        date: today,
        updatedAt: serverTimestamp(),
        duties: {
          ssm_dealer_needs: {
            status: 'completed',
            completedAt: serverTimestamp(),
            proofSummary: `Logged dealer need for ${dealer?.dealerName || dealer?.name}`
          }
        }
      },
      { merge: true }
    );
    setShowNeedForm(false);
    setNeedDetails('');
  };

  const handleConfirmSatisfied = async (need) => {
    await updateDoc(doc(db, 'ssmDealerNeeds', need.id), {
      dealerSatisfied: true,
      status: 'Closed',
      closedAt: serverTimestamp()
    });
  };

  const handleReopenNeed = async (need) => {
    await updateDoc(doc(db, 'ssmDealerNeeds', need.id), {
      dealerSatisfied: false,
      status: 'Open'
    });
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales Materials & Dealer Needs</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Track materials held, log dealer handovers, and close dealer needs only after dealer satisfaction.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('materials')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === 'materials' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Sales Materials
          </button>
          <button
            type="button"
            onClick={() => setTab('needs')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === 'needs' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Dealer Needs ({needs.length})
          </button>
        </div>
      </header>

      {tab === 'materials' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowDeliver(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
            >
              <Package size={14} /> Deliver to Dealer
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {MATERIAL_TYPES.map((m) => (
              <div key={m} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="text-xs font-semibold text-slate-500">{m}</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">{stock[m] ?? 0}</div>
                <div className="text-[11px] text-slate-500">Held by SSM</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'needs' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowNeedForm(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
            >
              <Plus size={14} /> Raise Dealer Need
            </button>
          </div>
          <div className="space-y-2.5">
            {needs.map((n) => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div>
                  <div className="flex items-center gap-2">
                    <AlertCircle size={15} className="text-[#1D63D8]" />
                    <span className="text-sm font-bold text-slate-900">{n.requestNumber} · {n.dealerName}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${n.status === 'Closed' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {n.status}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">{n.type} ({n.urgency}) — {n.details}</div>
                </div>
                <div className="flex gap-2">
                  {n.status !== 'Closed' ? (
                    <button
                      type="button"
                      onClick={() => handleConfirmSatisfied(n)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 size={13} /> Dealer Satisfied & Close
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleReopenNeed(n)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw size={13} /> Reopen
                    </button>
                  )}
                </div>
              </div>
            ))}
            {needs.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">
                No dealer needs raised yet.
              </div>
            )}
          </div>
        </div>
      )}

      {showDeliver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleDeliverMaterial} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Deliver Sales Material</h3>
              <button type="button" onClick={() => setShowDeliver(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={18} /></button>
            </div>
            <select required value={delDealerId} onChange={(e) => setDelDealerId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="">Select Dealer *</option>
              {dealers.slice(0, 100).map((d) => <option key={d.id} value={d.id}>{d.dealerName || d.name}</option>)}
            </select>
            <select value={delItem} onChange={(e) => setDelItem(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              {MATERIAL_TYPES.map((m) => <option key={m} value={m}>{m} (Available: {stock[m] ?? 0})</option>)}
            </select>
            <input required type="number" min={1} value={delQty} onChange={(e) => setDelQty(e.target.value)} placeholder="Quantity *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={delSigned} onChange={(e) => setDelSigned(e.target.checked)} className="h-4 w-4 accent-[#1D63D8]" />
              <span>Dealer signed receipt on screen *</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowDeliver(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" disabled={!delSigned} className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer">Confirm Delivery</button>
            </div>
          </form>
        </div>
      )}

      {showNeedForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleAddNeed} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Raise Dealer Need</h3>
              <button type="button" onClick={() => setShowNeedForm(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={18} /></button>
            </div>
            <select required value={needDealerId} onChange={(e) => setNeedDealerId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="">Select Dealer *</option>
              {dealers.slice(0, 100).map((d) => <option key={d.id} value={d.id}>{d.dealerName || d.name}</option>)}
            </select>
            <select value={needType} onChange={(e) => setNeedType(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              {NEED_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={needUrgency} onChange={(e) => setNeedUrgency(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>Normal</option>
              <option>High</option>
              <option>Urgent</option>
            </select>
            <textarea required rows={3} value={needDetails} onChange={(e) => setNeedDetails(e.target.value)} placeholder="Describe the dealer's need *" className="w-full rounded-lg border border-slate-300 p-2.5 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowNeedForm(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">Submit Need</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
