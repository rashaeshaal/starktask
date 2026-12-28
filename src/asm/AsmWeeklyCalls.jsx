import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, onSnapshot, query, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { weeklyDealerCoverage } from '../salesCoordinator/asmCoverage';

function weekStart(date) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export default function AsmWeeklyCalls({ currentUser }) {
  const today = getTodayDateString();
  const start = weekStart(today);
  const uid = String(currentUser?.authUid || currentUser?.uid || currentUser?.id || '');
  const state = String(currentUser?.state || '').trim();
  const [dealers, setDealers] = useState([]);
  const [calls, setCalls] = useState([]);
  const [status, setStatus] = useState('loading');
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState('spoke');
  const [callTime, setCallTime] = useState('');
  const [duration, setDuration] = useState('');
  const [callback, setCallback] = useState('');
  const [contact, setContact] = useState('');
  const [stock, setStock] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!state || !uid) { setDealers([]); setStatus('unconfigured'); return undefined; }
    setStatus('loading');
    return onSnapshot(query(collection(db, 'dealers'), where('state', '==', state)), snap => {
      setDealers(snap.docs.map(d => ({ ...d.data(), id: d.id })));
      setStatus('ready');
    }, () => setStatus('error'));
  }, [state, uid]);
  useEffect(() => {
    if (!uid) return undefined;
    return onSnapshot(query(collection(db, 'asmDealerCalls'), where('uid', '==', uid)), snap => setCalls(snap.docs.map(d => ({ ...d.data(), id: d.id }))), () => setError('Unable to load call records.'));
  }, [uid]);
  const coverage = useMemo(() => weeklyDealerCoverage(dealers, calls, start, today), [dealers, calls, start, today]);
  const submit = async e => {
    e.preventDefault(); if (!selected || !callTime || !duration || (result === 'call_back' && !callback)) return;
    setSaving(true); setError('');
    try {
      await addDoc(collection(db, 'asmDealerCalls'), { uid, state, date: today, dealerId: String(selected.id), dealerName: selected.dealerName || selected.name || '', callResult: result, callTime, durationSeconds: Number(duration), callbackTime: result === 'call_back' ? callback : null, coordinatorCalls: result === 'spoke' ? contact : null, stockList: result === 'spoke' ? stock : null, notes: notes.trim(), createdAt: serverTimestamp() });
      setSelected(null); setCallTime(''); setDuration(''); setCallback(''); setContact(''); setStock(''); setNotes(''); setResult('spoke');
    } catch { setError('Could not save the call. Please try again.'); } finally { setSaving(false); }
  };
  return <div className="space-y-4"><header className="ops-panel"><h1 className="text-xl font-bold">Weekly dealer calls</h1><p className="mt-1 text-xs text-slate-500">{state || 'State not configured'} · {start} to {today}</p></header>
    {status === 'unconfigured' ? <section className="ops-panel">Set your sales state in your employee profile to see its dealers.</section> : status === 'error' ? <section className="ops-panel" role="alert">Unable to load dealers.</section> : status === 'loading' ? <section className="ops-panel">Loading dealers...</section> : <section className="ops-panel"><h2 className="ops-title">Not yet reached: {coverage.notContacted.length} of {dealers.length}</h2><p className="mt-1 text-xs text-slate-500">Only calls where you spoke to the dealer count as weekly contact.</p><div className="mt-3 divide-y">{coverage.notContacted.map(d => <div key={d.id} className="flex items-center justify-between gap-3 py-3 text-xs"><span className="font-semibold">{d.dealerName || d.name}</span><button className="rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white" onClick={() => setSelected(d)}>Record call</button></div>)}{!coverage.notContacted.length && <p className="py-3 text-xs">{dealers.length ? 'All dealers have been reached.' : 'No dealers are assigned to this state.'}</p>}</div></section>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-5 space-y-3"><h2 className="font-bold">Record call: {selected.dealerName || selected.name}</h2><label className="block text-xs font-semibold">Result<select className="task-form-input" value={result} onChange={e => setResult(e.target.value)}><option value="spoke">Spoke</option><option value="no_answer">No answer</option><option value="busy">Busy</option><option value="call_back">Call back</option></select></label><label className="block text-xs font-semibold">Call time<input className="task-form-input" type="time" required value={callTime} onChange={e => setCallTime(e.target.value)} /></label><label className="block text-xs font-semibold">Duration (seconds)<input className="task-form-input" type="number" min="1" step="1" required value={duration} onChange={e => setDuration(e.target.value)} /></label>{result === 'call_back' && <label className="block text-xs font-semibold">Call back at<input className="task-form-input" type="datetime-local" required value={callback} onChange={e => setCallback(e.target.value)} /></label>}{result === 'spoke' && <><label className="block text-xs font-semibold">Does the coordinator call daily?<select required className="task-form-input" value={contact} onChange={e => setContact(e.target.value)}><option value="">Select</option><option value="yes">Yes</option><option value="sometimes">Sometimes</option><option value="no">No</option></select></label><label className="block text-xs font-semibold">Does the dealer receive stock lists and photos?<select required className="task-form-input" value={stock} onChange={e => setStock(e.target.value)}><option value="">Select</option><option value="yes">Yes</option><option value="sometimes">Sometimes</option><option value="no">No</option></select></label></>}<label className="block text-xs font-semibold">Orders, payments, complaints or needs<textarea className="task-form-input" value={notes} onChange={e => setNotes(e.target.value)} /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setSelected(null)} className="rounded border px-3 py-2 text-xs">Cancel</button><button disabled={saving} className="rounded bg-blue-700 px-3 py-2 text-xs font-bold text-white">{saving ? 'Saving...' : 'Save call'}</button></div></form></div>}
  </div>;
}
