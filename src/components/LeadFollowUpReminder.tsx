import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';

type DueLead = { id: string; name: string; status: string; nextFollowUp?: string | null; needsReview?: boolean };
export default function LeadFollowUpReminder({ onOpen }: { onOpen: () => void }) {
  const [leads, setLeads] = useState<DueLead[]>([]); const [state, setState] = useState('loading'); const [today, setToday] = useState(getTodayDateString());
  const uid = auth.currentUser?.uid;
  useEffect(() => { const timer = window.setInterval(() => setToday(getTodayDateString()), 60_000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { if (!uid) { setState('error'); return; } return onSnapshot(collection(db, 'users', uid, 'leads'), snapshot => { setLeads(snapshot.docs.map(item => ({ ...item.data(), id:item.id } as DueLead))); setState('ready'); }, () => setState('error')); }, [uid]);
  const due = leads.filter(lead => lead.status === 'pending' && Boolean(lead.nextFollowUp) && lead.nextFollowUp! <= today);
  const review = leads.filter(lead => lead.status === 'pending' && lead.needsReview);
  if (state === 'loading') return <section className="ops-panel text-xs text-slate-500">Loading lead reminders…</section>;
  if (state === 'error') return <section role="alert" className="ops-panel text-xs text-red-700">Lead reminders unavailable. Check access and connection.</section>;
  return <section className="ops-panel"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="ops-title">Lead follow-up reminders</h2><p className="mt-1 text-xs text-slate-500">{due.length} due or overdue · {review.length} need review</p></div><button type="button" onClick={onOpen} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white">Open Lead Follow-ups</button></div>{due.length > 0 ? <ul className="mt-3 space-y-1 text-xs">{due.slice(0, 5).map(lead => <li key={lead.id} className="rounded-lg bg-amber-50 px-3 py-2"><strong>{lead.name}</strong> · Follow-up due {lead.nextFollowUp}</li>)}</ul> : <p className="mt-3 text-xs text-slate-500">No follow-ups are due today.</p>}</section>;
}
