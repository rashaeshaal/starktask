import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';

type Person = { id?: string; uid?: string; authUid?: string; fullName?: string; name?: string; role?: string; department?: string; departmentId?: string };
type Manager = Person & { downline?: string[] };

export function SalesStaffTargets({ currentUser }: { currentUser: Manager; employees: Person[] }) {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const [personId, setPersonId] = useState('');
  const [draft, setDraft] = useState('');
  const [load, setLoad] = useState('idle');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [people, setPeople] = useState<(Person & { targetId: string })[]>([]);
  const [peopleState, setPeopleState] = useState('loading');
  useEffect(() => {
    setPeopleState('loading');
    return onSnapshot(query(collection(db, 'users'), where('department', '==', 'sales')), snapshot => {
      const users = snapshot.docs.map(item => ({ ...item.data(), targetId: item.id } as Person & { targetId: string }))
        .filter(person => person.targetId !== auth.currentUser?.uid && !['inactive', 'disabled', 'resigned'].includes(String((person as Person & { status?: string; employmentStatus?: string }).status || (person as Person & { employmentStatus?: string }).employmentStatus || '').toLowerCase()))
        .sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || '')));
      setPeople(users); setPeopleState('ready');
    }, () => { setPeople([]); setPeopleState('error'); });
  }, [currentUser.id]);
  useEffect(() => { setPersonId(''); setDraft(''); setMessage(''); }, [month]);
  useEffect(() => {
    setDraft(''); setMessage('');
    if (!personId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { setLoad('idle'); return; }
    setLoad('loading');
    return onSnapshot(doc(db, 'users', personId, 'salesTargets', month), snap => { setDraft(snap.exists() ? String(snap.data().targetDoors) : ''); setLoad('ready'); }, () => setLoad('error'));
  }, [personId, month]);
  async function save(event: FormEvent) {
    event.preventDefault(); const amount = Number(draft);
    if (!auth.currentUser || !people.some(person => person.targetId === personId) || !Number.isSafeInteger(amount) || amount <= 0) { setMessage('Select a team member and enter a positive whole number.'); return; }
    setSaving(true); setMessage('');
    try { await setDoc(doc(db, 'users', personId, 'salesTargets', month), { userId: personId, month, targetDoors: amount, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() }); setMessage('Target saved.'); }
    catch { setMessage('Could not save the target. Check access and connection.'); }
    finally { setSaving(false); }
  }
  return <section className="ops-panel"><h2 className="ops-title">Set staff monthly target</h2><p className="mt-1 text-xs text-slate-500">Assign a door target to a sales employee.</p>{peopleState === 'loading' ? <p className="mt-4 text-sm text-slate-500">Loading sales employees?</p> : peopleState === 'error' ? <p role="alert" className="mt-4 text-sm text-red-700">Unable to load sales employees. Check your access and connection.</p> : !people.length ? <p className="mt-4 text-sm text-slate-500">No active sales user accounts found.</p> : <form onSubmit={save} className="mt-4 flex flex-wrap items-end gap-3"><label className="text-xs font-semibold">Month<input className="task-form-input" type="month" required value={month} onChange={event => setMonth(event.target.value)}/></label><label className="text-xs font-semibold">Sales employee<select className="task-form-input" required value={personId} onChange={event => setPersonId(event.target.value)}><option value="">Select employee</option>{people.map(person => <option key={person.targetId} value={person.targetId}>{person.fullName || person.name || person.targetId}{person.role ? ` · ${person.role}` : ''}</option>)}</select></label><label className="text-xs font-semibold">Target (doors)<input className="task-form-input" type="number" min="1" step="1" required disabled={load !== 'ready'} value={draft} onChange={event => setDraft(event.target.value)}/></label><button className="rounded-lg bg-blue-700 px-4 py-3 text-xs font-bold text-white disabled:opacity-50" disabled={saving || load !== 'ready'}>{saving ? 'Saving…' : 'Save target'}</button></form>}{load === 'loading' && <p className="mt-3 text-xs text-slate-500">Loading target…</p>}{load === 'error' && <p role="alert" className="mt-3 text-xs text-red-700">Unable to load this target. Check access and connection.</p>}{message && <p role="status" className="mt-3 text-xs">{message}</p>}</section>;
}

export function MySalesTarget() {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const [state, setState] = useState<{ status: string; target?: number }>({ status: 'loading' });
  const uid = auth.currentUser?.uid;
  useEffect(() => {
    if (!uid || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { setState({ status: 'error' }); return; }
    setState({ status: 'loading' });
    return onSnapshot(doc(db, 'users', uid, 'salesTargets', month), snap => setState(snap.exists() ? { status: 'ready', target: snap.data().targetDoors } : { status: 'empty' }), () => setState({ status: 'error' }));
  }, [uid, month]);
  return <section className="ops-panel"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="ops-title">My monthly sales target</h2><p className="mt-2 text-sm">{state.status === 'loading' ? 'Loading target…' : state.status === 'error' ? 'Target unavailable.' : state.status === 'empty' ? 'No target assigned for this month.' : `${state.target} doors`}</p></div><label className="text-xs font-semibold">Month<input type="month" className="task-form-input" value={month} onChange={event => setMonth(event.target.value)}/></label></div></section>;
}
