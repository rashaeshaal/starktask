import React, { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

const EMPTY = { newDealerDays: '', newDealerCallIntervalDays: '', workingDaysPerWeek: '', asmReportDeadline: '', reviewDeadline: '', dealerApprover: '', creditApprover: '', noticePublisher: '', visitRequired: false };
export default function AsmSettings({ currentUser }) {
  const [draft, setDraft] = useState(EMPTY);
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');
  useEffect(() => onSnapshot(doc(db, 'orgSettings', 'asmWorkflow'), snap => { setDraft({ ...EMPTY, ...(snap.exists() ? snap.data() : {}) }); setStatus('ready'); }, () => setStatus('error')), []);
  const set = (field, value) => setDraft(prev => ({ ...prev, [field]: value }));
  const submit = async e => {
    e.preventDefault(); setStatus('saving'); setMessage('');
    try { await setDoc(doc(db, 'orgSettings', 'asmWorkflow'), { ...draft, updatedBy: currentUser?.authUid || currentUser?.uid || currentUser?.id || '', updatedAt: serverTimestamp() }, { merge: true }); setMessage('Settings saved.'); setStatus('ready'); }
    catch { setMessage('Settings could not be saved.'); setStatus('ready'); }
  };
  return <div className="space-y-4"><header className="ops-panel"><h1 className="text-xl font-bold">ASM workflow settings</h1><p className="mt-1 text-xs text-slate-500">Set the rules for the ASM workflows. Leave a field empty until a decision is made.</p></header>{status === 'loading' ? <div className="ops-panel">Loading settings...</div> : status === 'error' ? <div className="ops-panel" role="alert">Unable to load settings.</div> : <form onSubmit={submit} className="ops-panel space-y-4"><div className="grid gap-4 md:grid-cols-2">
    {[['newDealerDays', 'Days a dealer is considered new'], ['newDealerCallIntervalDays', 'Days between new-dealer follow-up calls'], ['workingDaysPerWeek', 'Working days per week']].map(([key, label]) => <label key={key} className="text-xs font-semibold">{label}<input type="number" min="1" max={key === 'workingDaysPerWeek' ? 7 : 3650} step="1" className="task-form-input" value={draft[key]} onChange={e => set(key, e.target.value)} /></label>)}
    {[['asmReportDeadline', 'Daily state report deadline'], ['reviewDeadline', 'Coordinator report review deadline']].map(([key, label]) => <label key={key} className="text-xs font-semibold">{label}<input type="time" className="task-form-input" value={draft[key]} onChange={e => set(key, e.target.value)} /></label>)}
    {[['dealerApprover', 'New dealer approver role'], ['creditApprover', 'Credit and payment terms approver role'], ['noticePublisher', 'Company notice publisher role']].map(([key, label]) => <label key={key} className="text-xs font-semibold">{label}<input className="task-form-input" value={draft[key]} onChange={e => set(key, e.target.value)} /></label>)}
    <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={Boolean(draft.visitRequired)} onChange={e => set('visitRequired', e.target.checked)} /> SSM visit required before dealer approval</label></div><p className="text-xs text-slate-500">These saved settings will be used as the remaining workflows are connected.</p>{message && <p role="status" className="text-xs">{message}</p>}<button disabled={status === 'saving'} className="rounded bg-blue-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{status === 'saving' ? 'Saving...' : 'Save settings'}</button></form>}</div>;
}
