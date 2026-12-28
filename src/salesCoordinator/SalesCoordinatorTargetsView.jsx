import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { subscribeToDealers } from '../firestoreService';
import { STARK_DEALER_DIRECTORY } from '../dealerDirectory';
import { getTodayDateString } from '../dateUtils';
import { useSalesMonthlyTarget } from '../components/SalesStaffTargets';
import { coordinatorDealers } from './coordinatorDealers';

export default function SalesCoordinatorTargetsView({ currentUser, dealers: propDealers = [] }) {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const target = useSalesMonthlyTarget(month);
  const [dealers, setDealers] = useState(() => coordinatorDealers(propDealers, currentUser));
  const [splits, setSplits] = useState({});
  const [saved, setSaved] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');
  useEffect(() => {
    const apply = list => setDealers(coordinatorDealers(list, currentUser));
    if (propDealers.length) { apply(propDealers); return undefined; }
    apply([]);
    return subscribeToDealers(apply, currentUser);
  }, [currentUser, propDealers, uid]);
  useEffect(() => {
    setLoaded(false);
    return onSnapshot(doc(db, 'salesCoordinatorTargets', `${uid}_${month}`), snap => {
      setSplits(snap.exists() ? snap.data().dealerSplits || {} : {});
      setLoaded(true);
    }, () => { setLoaded(false); setSaved('Could not load dealer targets.'); });
  }, [uid, month]);
  const monthlyTarget = target.status === 'ready' ? Number(target.target) : 0;
  const total = Object.values(splits).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const visible = useMemo(() => dealers.filter(d => String(d.dealerName || d.name || '').toLowerCase().includes(search.toLowerCase())), [dealers, search]);
  const save = async () => {
    if (!loaded || target.status !== 'ready' || total > monthlyTarget || Object.values(splits).some(n => !Number.isSafeInteger(Number(n)) || Number(n) < 0)) return;
    setSaving(true); setSaved('');
    try {
      await setDoc(doc(db, 'salesCoordinatorTargets', `${uid}_${month}`), { uid, month, dealerSplits: splits, updatedAt: serverTimestamp() }, { merge: true });
      setSaved('Dealer targets saved.');
    } catch { setSaved('Could not save dealer targets. Check your connection.'); }
    finally { setSaving(false); }
  };
  return <div className="space-y-4 text-[#142444]">
    <header className="ops-panel flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-bold">Dealer Targets</h1><p className="mt-1 text-xs text-slate-500">Allocate your assigned monthly target across dealers.</p></div><label className="text-xs font-semibold">Target month<input type="month" className="task-form-input" value={month} onChange={e => { setMonth(e.target.value); setSaved(''); }} /></label></header>
    <section className="ops-panel space-y-4">
      <div className="flex flex-wrap justify-between gap-3"><div><h2 className="ops-title">Divide target among dealers</h2><p className="mt-1 text-xs">Your target: <strong>{target.status === 'ready' ? `${monthlyTarget} doors` : target.status === 'loading' ? 'Loading...' : 'Not available'}</strong> | Allocated: <strong>{total} doors</strong> | Remaining: <strong>{Math.max(0, monthlyTarget - total)} doors</strong></p></div>
        <button type="button" onClick={save} disabled={!loaded || saving || target.status !== 'ready' || total > monthlyTarget} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Saving...' : 'Save dealer targets'}</button></div>
      {total > monthlyTarget && <p role="alert" className="text-xs text-red-700">Dealer targets cannot exceed your assigned target.</p>}
      {saved && <p role="status" className="text-xs">{saved}</p>}
      <input className="task-form-input max-w-sm" placeholder="Search dealers" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="divide-y divide-slate-100">{visible.map(d => <label key={d.id} className="flex items-center justify-between gap-4 py-2 text-xs"><span className="font-semibold">{d.dealerName || d.name}</span><span className="flex items-center gap-2">Target <input type="number" min="0" step="1" className="task-form-input w-24" value={splits[String(d.id)] ?? ''} onChange={e => setSplits(prev => ({ ...prev, [String(d.id)]: e.target.value === '' ? '' : Number(e.target.value) }))} /></span></label>)}{!visible.length && <p className="py-4 text-xs text-slate-500">No dealers found.</p>}</div>
    </section>
  </div>;
}
