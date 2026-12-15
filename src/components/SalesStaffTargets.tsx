import { useEffect, useState, type FormEvent } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { isConfiguredSalesReport } from '../salesReportingChain';

type Person = { id?: string; uid?: string; authUid?: string; employeeId?: string; fullName?: string; name?: string; role?: string; department?: string; departmentId?: string; reportingManagerId?: string; reportsTo?: string; status?: string; employmentStatus?: string };
type Manager = Person & { downline?: string[] };
const EMPTY_PEOPLE: (Person & { targetId: string })[] = [];

export function SalesStaffTargets({ currentUser, employees = [] }: { currentUser: Manager; employees: Person[] }) {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const today = getTodayDateString();
  const [personId, setPersonId] = useState('');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [savedTargets, setSavedTargets] = useState<Record<string, number>>({});
  const managerDownlineKey = (currentUser.downline || []).map(String).join('|');
  const managerKey = `${currentUser.id || currentUser.uid || currentUser.employeeId || ''}:${managerDownlineKey}`;
  const [peopleData, setPeopleData] = useState<{ key: string; status: string; people: (Person & { targetId: string })[] }>({ key: '', status: 'loading', people: [] });
  const people = peopleData.key === managerKey ? peopleData.people : EMPTY_PEOPLE;
  const peopleState = peopleData.key === managerKey ? peopleData.status : 'loading';
  const targetDocKey = `${personId}:${month}`;
  const [targetData, setTargetData] = useState<{ key: string; status: string }>({ key: '', status: 'idle' });
  const load = !personId
    ? 'idle'
    : !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
      ? 'error'
      : targetData.key === targetDocKey ? targetData.status : 'loading';
  const todayDocKey = `${personId}:${today}`;
  const [todaySalesData, setTodaySalesData] = useState<{ key: string; status: string; doors?: number }>({ key: '', status: 'idle' });
  const todaySales: { status: string; doors?: number } = todaySalesData.key === todayDocKey
    ? todaySalesData
    : { status: personId ? 'loading' : 'idle' };
  useEffect(() => {
    return onSnapshot(query(collection(db, 'users'), where('department', '==', 'sales')), snapshot => {
      const users = snapshot.docs.map(item => ({ ...item.data(), id: item.id, targetId: item.id } as Person & { targetId: string }));
      const allPeople = [currentUser, ...users];
      const scopedUsers = users
        .filter(person => (currentUser.downline || []).map(String).includes(person.targetId))
        .filter(person => isConfiguredSalesReport(currentUser, person, allPeople))
        .filter(person => !['inactive', 'disabled', 'resigned'].includes(String(person.status || person.employmentStatus || '').toLowerCase()))
        .sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || '')));
      const myId = String(currentUser.id || currentUser.uid || currentUser.employeeId || '');
      const finalPeople = scopedUsers.length > 0
        ? scopedUsers
        : (employees || [])
            .filter(p => String(p.department || p.departmentId || '').toLowerCase() === 'sales')
            .filter(p => String(p.id || p.uid || p.employeeId || '') !== myId)
            .filter(p => !['inactive', 'disabled', 'resigned'].includes(String(p.status || p.employmentStatus || '').toLowerCase()))
            .map(p => ({ ...p, targetId: String(p.uid || p.id || p.employeeId) }))
            .sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || '')));
      setPeopleData({ key: managerKey, status: 'ready', people: finalPeople });
    }, () => setPeopleData({ key: managerKey, status: 'error', people: [] }));
  }, [currentUser, managerKey]);
  useEffect(() => {
    if (!personId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return undefined;
    return onSnapshot(doc(db, 'users', personId, 'salesTargets', month), snapshot => {
      setDraft(snapshot.exists() ? String(snapshot.data().targetDoors) : '');
      setTargetData({ key: targetDocKey, status: 'ready' });
    }, () => setTargetData({ key: targetDocKey, status: 'error' }));
  }, [personId, month, targetDocKey]);
  useEffect(() => {
    if (!personId || !people.some(person => person.targetId === personId)) return undefined;
    return onSnapshot(doc(db, 'users', personId, 'dailySales', today), snapshot => {
      setTodaySalesData(snapshot.exists()
        ? { key: todayDocKey, status: 'ready', doors: Number(snapshot.data().doors) }
        : { key: todayDocKey, status: 'empty' });
    }, () => setTodaySalesData({ key: todayDocKey, status: 'error' }));
  }, [personId, people, today, todayDocKey]);
  async function save(event: FormEvent) {
    event.preventDefault(); const amount = Number(draft);
    if (!auth.currentUser || !people.some(person => person.targetId === personId) || !Number.isSafeInteger(amount) || amount <= 0) { setMessage('Select a team member and enter a positive whole number.'); return; }
    setSaving(true); setMessage('');
    try { await setDoc(doc(db, 'users', personId, 'salesTargets', month), { userId: personId, month, targetDoors: amount, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() }); setMessage('Target saved.'); }
    catch { setMessage('Could not save the target. Check access and connection.'); }
    finally { setSaving(false); }
  }
  useEffect(() => {
    if (!people.length || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      setSavedTargets({});
      return undefined;
    }
    const unsubs = people.map(p =>
      onSnapshot(
        doc(db, 'users', p.targetId, 'salesTargets', month),
        snap => {
          setSavedTargets(prev => {
            const next = { ...prev };
            if (snap.exists() && snap.data().targetDoors != null) {
              next[p.targetId] = Number(snap.data().targetDoors);
            } else {
              delete next[p.targetId];
            }
            return next;
          });
        },
        () => {}
      )
    );
    return () => unsubs.forEach(u => u());
  }, [people, month]);

  async function removeTarget(targetPersonId: string) {
    try {
      await deleteDoc(doc(db, 'users', targetPersonId, 'salesTargets', month));
      setMessage('Target deleted.');
      if (personId === targetPersonId) setDraft('');
    } catch {
      setMessage('Could not delete target.');
    }
  }

  return <div className="space-y-4">
  <section className="ops-panel">
    <h2 className="ops-title">Set staff monthly target</h2>
    <p className="mt-1 text-xs text-slate-500">Assign a monthly door target to a sales employee in your reporting chain.</p>
    {peopleState === 'loading' ? <p className="mt-4 text-sm text-slate-500">Loading your sales team…</p>
      : peopleState === 'error' ? <p role="alert" className="mt-4 text-sm text-red-700">Unable to load sales employees. Check your access and connection.</p>
        : !people.length ? <p className="mt-4 text-sm text-slate-500">No active sales employees found in your configured reporting chain.</p>
          : <form onSubmit={save} className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-xs font-semibold">Month<input className="task-form-input" type="month" required value={month} onChange={event => { setMonth(event.target.value); setMessage(''); }}/></label>
            <label className="text-xs font-semibold">Sales employee<select className="task-form-input" required value={personId} onChange={event => { setPersonId(event.target.value); setMessage(''); }}><option value="">Select employee</option>{people.map(person => <option key={person.targetId} value={person.targetId}>{person.fullName || person.name || person.targetId}{person.role ? ` · ${person.role}` : ''}</option>)}</select></label>
            <label className="text-xs font-semibold">Monthly target (doors)<input className="task-form-input" type="number" min="1" step="1" required disabled={load !== 'ready'} value={draft} onChange={event => setDraft(event.target.value)}/></label>
            <button className="rounded-lg bg-blue-700 px-4 py-3 text-xs font-bold text-white disabled:opacity-50" disabled={saving || load !== 'ready'}>{saving ? 'Saving…' : 'Save target'}</button>
          </form>}
    {load === 'loading' && <p className="mt-3 text-xs text-slate-500">Loading target…</p>}
    {load === 'error' && <p role="alert" className="mt-3 text-xs text-red-700">Unable to load this target. Check access and connection.</p>}
    {personId && <p className="mt-3 text-xs text-slate-600">Today&apos;s sales: {todaySales.status === 'loading' ? 'Loading…' : todaySales.status === 'error' ? 'Unavailable' : todaySales.status === 'empty' ? 'Not updated' : todaySales.status === 'idle' ? '—' : `${todaySales.doors} doors`}</p>}
    {message && <p role="status" className="mt-3 text-xs">{message}</p>}
  </section>
  <section className="ops-panel">
    <h3 className="ops-title">Saved Targets ({month})</h3>
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
          <tr>
            <th className="px-3 py-2 font-semibold">Employee</th>
            <th className="px-3 py-2 font-semibold">Role</th>
            <th className="px-3 py-2 font-semibold">Monthly Target (Doors)</th>
            <th className="px-3 py-2 font-semibold text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {Object.keys(savedTargets).length === 0 ? (
            <tr>
              <td colSpan={4} className="px-3 py-6 text-center text-slate-500">No targets saved for {month} yet.</td>
            </tr>
          ) : (
            people
              .filter(p => savedTargets[p.targetId] !== undefined)
              .map(p => (
                <tr key={p.targetId} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{p.fullName || p.name || p.targetId}</td>
                  <td className="px-3 py-2.5 text-slate-600">{p.role || 'Sales'}</td>
                  <td className="px-3 py-2.5 font-bold text-blue-700">{savedTargets[p.targetId]} doors</td>
                  <td className="px-3 py-2.5 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPersonId(p.targetId);
                        setDraft(String(savedTargets[p.targetId]));
                        setMessage('');
                      }}
                      className="px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTarget(p.targetId)}
                      className="px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
          )}
        </tbody>
      </table>
    </div>
  </section>
  </div>;
}

export function MySalesTarget() {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const today = getTodayDateString();
  const uid = auth.currentUser?.uid;
  const targetKey = `${uid || ''}:${month}`;
  const [targetData, setTargetData] = useState<{ key: string; status: string; target?: number }>({ key: '', status: 'loading' });
  const dailyKey = `${uid || ''}:${today}`;
  const [dailyData, setDailyData] = useState<{ key: string; status: string; doors?: number; targetDoors?: number }>({ key: '', status: 'loading' });
  const [dailyDraft, setDailyDraft] = useState('');
  const [dailyTargetDraft, setDailyTargetDraft] = useState('');
  const [savingDaily, setSavingDaily] = useState(false);
  const [dailyMessage, setDailyMessage] = useState('');
  useEffect(() => {
    if (!uid || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return undefined;
    return onSnapshot(doc(db, 'users', uid, 'salesTargets', month), snapshot => {
      setTargetData(snapshot.exists()
        ? { key: targetKey, status: 'ready', target: Number(snapshot.data().targetDoors) }
        : { key: targetKey, status: 'empty' });
    }, () => setTargetData({ key: targetKey, status: 'error' }));
  }, [uid, month, targetKey]);
  useEffect(() => {
    if (!uid) return undefined;
    return onSnapshot(doc(db, 'users', uid, 'dailySales', today), snapshot => {
      const doors = snapshot.exists() && snapshot.data().doors != null ? Number(snapshot.data().doors) : undefined;
      const targetDoors = snapshot.exists() && snapshot.data().targetDoors != null ? Number(snapshot.data().targetDoors) : undefined;
      setDailyData({ key: dailyKey, status: snapshot.exists() ? 'ready' : 'empty', doors, targetDoors });
      setDailyDraft(doors === undefined ? '' : String(doors));
      setDailyTargetDraft(targetDoors === undefined ? '' : String(targetDoors));
    }, () => setDailyData({ key: dailyKey, status: 'error' }));
  }, [uid, today, dailyKey]);
  const targetState = targetData.key === targetKey ? targetData.status : 'loading';
  const dailyState = dailyData.key === dailyKey ? dailyData.status : 'loading';

  async function saveDailySales(event: FormEvent) {
    event.preventDefault();
    const doors = dailyDraft === '' ? 0 : Number(dailyDraft);
    const targetDoors = dailyTargetDraft === '' ? 0 : Number(dailyTargetDraft);
    if (!uid || !Number.isSafeInteger(doors) || doors < 0 || !Number.isSafeInteger(targetDoors) || targetDoors < 0) {
      setDailyMessage('Enter whole numbers for today’s target and doors done.');
      return;
    }
    setSavingDaily(true);
    setDailyMessage('');
    try {
      await setDoc(doc(db, 'users', uid, 'dailySales', today), {
        userId: uid,
        reportDate: today,
        targetDoors,
        doors,
        updatedBy: uid,
        updatedAt: serverTimestamp()
      }, { merge: true });
      setDailyMessage('Today’s plan & sales count saved.');
    } catch {
      setDailyMessage('Could not save today’s sales count. Check your access and connection.');
    } finally {
      setSavingDaily(false);
    }
  }

  return <section className="ops-panel">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="ops-title">My sales</h2>
        <p className="mt-2 text-sm">{targetState === 'loading' ? 'Loading target…' : targetState === 'error' ? 'Target unavailable.' : targetState === 'empty' ? 'No target assigned for this month.' : `Monthly target: ${targetData.target} doors`}</p>
      </div>
      <label className="text-xs font-semibold">Target month<input type="month" className="task-form-input" value={month} onChange={event => setMonth(event.target.value)}/></label>
    </div>
    <form onSubmit={saveDailySales} className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
      <div className="mr-auto">
        <h3 className="text-sm font-bold text-slate-800">Today&apos;s plan &amp; sales · {today}</h3>
        <p className="mt-1 text-xs text-slate-500">{dailyState === 'loading' ? 'Loading your update…' : dailyState === 'error' ? 'Your daily sales update is unavailable.' : dailyState === 'empty' ? 'Set your morning target and update evening doors done.' : `Target: ${dailyData.targetDoors ?? 0} doors · Done: ${dailyData.doors ?? 0} doors`}</p>
      </div>
      <label className="text-xs font-semibold">Morning target ({targetState === 'ready' ? `of ${targetData.target} monthly` : 'doors'})<input className="task-form-input" type="number" min="0" step="1" max={targetState === 'ready' ? targetData.target : undefined} disabled={dailyState === 'loading' || dailyState === 'error'} value={dailyTargetDraft} onChange={event => setDailyTargetDraft(event.target.value)}/></label>
      <label className="text-xs font-semibold">Evening done (doors)<input className="task-form-input" type="number" min="0" step="1" disabled={dailyState === 'loading' || dailyState === 'error'} value={dailyDraft} onChange={event => setDailyDraft(event.target.value)}/></label>
      <button type="submit" className="rounded-lg bg-blue-700 px-4 py-3 text-xs font-bold text-white disabled:opacity-50" disabled={savingDaily || dailyState === 'loading' || dailyState === 'error'}>{savingDaily ? 'Saving…' : 'Save today'}</button>
    </form>
    {dailyMessage && <p role="status" className="mt-3 text-xs text-slate-600">{dailyMessage}</p>}
  </section>;
}
