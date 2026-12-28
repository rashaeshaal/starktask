import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { getEmployeeProfileByEmail } from '../employeeDirectory';
import { COMPULSORY_DUTIES, DEFAULT_DUTY_DEADLINES } from '../salesCoordinator/dailyDutiesConfig';

const timeNow = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
export default function AsmCoordinatorFollowup({ currentUser }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.authUid || currentUser?.uid || currentUser?.id || '');
  const [coordinators, setCoordinators] = useState([]);
  const [logs, setLogs] = useState({});
  const [actions, setActions] = useState([]);
  const [deadlines, setDeadlines] = useState(DEFAULT_DUTY_DEADLINES);
  const [now, setNow] = useState(timeNow);
  const [status, setStatus] = useState('loading');
  const [selection, setSelection] = useState(null);
  const [action, setAction] = useState('call_or_message');
  const [note, setNote] = useState('');
  const [due, setDue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { const t = setInterval(() => setNow(timeNow()), 30000); return () => clearInterval(t); }, []);
  useEffect(() => onSnapshot(doc(db, 'orgSettings', 'salesCoordinatorDuties'), snap => setDeadlines({ ...DEFAULT_DUTY_DEADLINES, ...(snap.data()?.deadlines || {}) }), () => setError('Could not load duty deadlines.')), []);
  useEffect(() => {
    const dir = getEmployeeProfileByEmail(currentUser?.email);
    const ids = new Set([uid, currentUser?.id, currentUser?.employeeId, dir?.id, dir?.employeeId].filter(Boolean).map(String));
    return onSnapshot(query(collection(db, 'users'), where('department', '==', 'sales')), snap => {
      setCoordinators(snap.docs.map(d => ({ ...d.data(), id: d.id })).filter(p => String(p.role || '').toLowerCase().includes('sales coordinator') && ids.has(String(p.reportingManagerId || p.reportsTo || '')) && !['inactive', 'disabled', 'resigned'].includes(String(p.status || p.employmentStatus || '').toLowerCase())));
      setStatus('ready');
    }, () => setStatus('error'));
  }, [uid, currentUser]);
  useEffect(() => {
    setLogs({});
    const unsub = coordinators.map(person => onSnapshot(doc(db, 'salesCoordinatorDutyLogs', `${person.id}_${today}`), snap => setLogs(prev => ({ ...prev, [person.id]: snap.exists() ? snap.data() : {} })), () => setError('Could not load a coordinator duty record.')));
    return () => unsub.forEach(fn => fn());
  }, [coordinators, today]);
  useEffect(() => {
    if (!uid) return undefined;
    return onSnapshot(query(collection(db, 'asmDutyActions'), where('asmUid', '==', uid), where('date', '==', today)), snap => setActions(snap.docs.map(d => d.data())), () => setError('Could not load recorded actions.'));
  }, [uid, today]);
  const rows = useMemo(() => coordinators.map(person => {
    const duties = logs[person.id]?.duties || {};
    const missed = COMPULSORY_DUTIES.filter(d => deadlines[d.id] && deadlines[d.id] <= now && duties[d.id]?.status !== 'completed').map(duty => ({ ...duty, handled: actions.some(a => a.coordinatorUid === person.id && a.dutyId === duty.id) }));
    return { person, missed, duties };
  }).sort((a, b) => b.missed.filter(d => !d.handled).length - a.missed.filter(d => !d.handled).length), [coordinators, logs, deadlines, now, actions]);
  const save = async e => {
    e.preventDefault(); if (!selection || !note.trim() || (action === 'request_reason' && !due)) return;
    setSaving(true); setError('');
    try { await addDoc(collection(db, 'asmDutyActions'), { asmUid: uid, coordinatorUid: selection.person.id, coordinatorName: selection.person.fullName || selection.person.name || '', date: today, dutyId: selection.duty.id, dutyTitle: selection.duty.title, action, note: note.trim(), dueAt: due || null, recordedAt: serverTimestamp() }); setSelection(null); setNote(''); setDue(''); }
    catch { setError('Could not save the action.'); } finally { setSaving(false); }
  };
  return <div className="space-y-4"><header className="ops-panel"><h1 className="text-xl font-bold">Coordinator follow-up</h1><p className="mt-1 text-xs text-slate-500">{today} · Coordinators assigned to you. Record what you did for each missed duty.</p></header>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {status === 'loading' ? <div className="ops-panel">Loading coordinators...</div> : status === 'error' ? <div className="ops-panel" role="alert">Unable to load coordinators.</div> : rows.length === 0 ? <div className="ops-panel">No active coordinators with you set as their reporting manager were found.</div> : rows.map(({ person, missed, duties }) => <section className="ops-panel" key={person.id}><div className="flex justify-between gap-2"><h2 className="ops-title">{person.fullName || person.name}</h2><span className="text-xs">{missed.filter(d => !d.handled).length} awaiting action</span></div><p className="mt-2 text-xs">Check-in: {duties.check_in?.status === 'completed' ? 'Recorded' : deadlines.check_in <= now ? 'Missing' : 'Pending'}</p>{missed.length ? <div className="mt-3 divide-y">{missed.map(d => <div key={d.id} className="flex items-center justify-between gap-3 py-2 text-xs"><span>{d.title} · {d.handled ? 'Action recorded' : 'Missed'}</span><button onClick={() => { setSelection({ person, duty: d }); setAction('call_or_message'); setNote(''); setDue(''); }} className="rounded border px-3 py-1.5 font-semibold">Record action</button></div>)}</div> : <p className="mt-3 text-xs text-slate-500">No missed duties after their deadlines.</p>}</section>)}
    {selection && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form onSubmit={save} className="w-full max-w-lg space-y-3 rounded-xl bg-white p-5"><h2 className="font-bold">{selection.person.fullName || selection.person.name}: {selection.duty.title}</h2><label className="block text-xs font-semibold">Action taken<select className="task-form-input" value={action} onChange={e => setAction(e.target.value)}><option value="call_or_message">Called or messaged</option><option value="request_reason">Requested a written reason</option><option value="task">Assigned a task</option><option value="reassign">Reassigned dealers for the day</option><option value="escalate">Escalated to SSM</option></select></label><label className="block text-xs font-semibold">Details<textarea required className="task-form-input" value={note} onChange={e => setNote(e.target.value)} /></label>{['request_reason', 'task'].includes(action) && <label className="block text-xs font-semibold">Deadline<input type="datetime-local" required className="task-form-input" value={due} onChange={e => setDue(e.target.value)} /></label>}<p className="text-xs text-slate-500">This records an action you have already taken.</p><div className="flex justify-end gap-2"><button type="button" onClick={() => setSelection(null)} className="rounded border px-3 py-2 text-xs">Cancel</button><button disabled={saving} className="rounded bg-blue-700 px-3 py-2 text-xs font-bold text-white">{saving ? 'Saving...' : 'Save action'}</button></div></form></div>}
  </div>;
}
