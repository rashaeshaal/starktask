import { useEffect, useState, type FormEvent } from 'react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { isConfiguredSalesReport } from '../salesReportingChain';
import { normalizeRole } from '../orgTree';
import { ENTERPRISE_EMPLOYEE_DIRECTORY, getEmployeeProfileByEmail } from '../employeeDirectory';

type Person = { id?: string; uid?: string; authUid?: string; employeeId?: string; fullName?: string; name?: string; role?: string; email?: string; department?: string; departmentId?: string; reportingManagerId?: string; reportsTo?: string; reportingManagerName?: string; status?: string; employmentStatus?: string };
type Manager = Person & { downline?: string[] };
const EMPTY_PEOPLE: (Person & { targetId: string })[] = [];

export function SalesStaffTargets({ currentUser, employees = [] }: { currentUser: Manager; employees: Person[] }) {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const today = getTodayDateString();
  const isAsm = ['asm', 'ssm', 'asst sales manager', 'assistant sales manager', 'area sales manager'].includes(String(currentUser.role || '').trim().toLowerCase());
  const ownTarget = useSalesMonthlyTarget(month, isAsm);
  const [directoryEmployees, setDirectoryEmployees] = useState<Person[]>([]);
  useEffect(() => {
    if (!isAsm) return undefined;
    return onSnapshot(query(collection(db, 'employees'), where('department', '==', 'sales')), snap => {
      setDirectoryEmployees(snap.docs.map(item => ({ ...item.data(), id: item.id } as Person)));
    });
  }, [isAsm]);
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
    return onSnapshot(isAsm ? collection(db, 'users') : query(collection(db, 'users'), where('department', '==', 'sales')), snapshot => {
      const liveUsers = snapshot.docs.map(item => ({ ...item.data(), id: item.id, targetId: item.id } as Person & { targetId: string }));
      const roster = ENTERPRISE_EMPLOYEE_DIRECTORY.map(person => ({ ...person, ...directoryEmployees.find(e => e.id === person.id || (e.email && e.email.toLowerCase() === person.email?.toLowerCase())) }));
      const users = isAsm ? [
        ...liveUsers.map(user => ({ ...getEmployeeProfileByEmail(user.email), ...user, ...directoryEmployees.find(e => e.email && e.email.toLowerCase() === user.email?.toLowerCase()), id: user.id, targetId: user.targetId })),
        ...roster.filter(person => !liveUsers.some(user => user.email && user.email.toLowerCase() === person.email?.toLowerCase())).map(person => ({ ...person, targetId: person.id }))
      ] : liveUsers;
      const allPeople = [currentUser, ...users, ...employees];
      const managerDirectory = getEmployeeProfileByEmail(currentUser.email || auth.currentUser?.email);
      const managerIds = new Set([currentUser.id, currentUser.uid, currentUser.authUid, currentUser.employeeId, managerDirectory?.id, managerDirectory?.employeeId].filter(Boolean).map(String));
      const matchesAssignedManager = (person: Person) => {
        const ref = String(person.reportingManagerId || person.reportsTo || '').trim();
        if (!ref) return false;
        if (managerIds.has(ref)) return true;
        const manager = [...directoryEmployees, ...employees, ...ENTERPRISE_EMPLOYEE_DIRECTORY].find(e => [e.id, e.employeeId, e.uid, e.authUid].some(id => id && String(id) === ref));
        return Boolean(manager?.email && manager.email.toLowerCase() === String(currentUser.email || auth.currentUser?.email || '').toLowerCase());
      };
      const matchesAsmRole = (person: Person) => {
        const ref = String(person.reportingManagerId || person.reportsTo || '').trim();
        const label = String(person.reportingManagerName || '').trim();
        const managerRole = normalizeRole(currentUser.role || '').toLowerCase();
        const isRole = (value: string) => value && normalizeRole(value).toLowerCase() === managerRole;
        return Boolean((!ref || isRole(ref)) && (isRole(ref) || isRole(label)));
      };
      const scopedUsers = users
        .filter(person => isAsm || (currentUser.downline || []).map(String).includes(person.targetId))
        .filter(person => isConfiguredSalesReport(currentUser, person, allPeople) || (isAsm && (matchesAssignedManager(person) || matchesAsmRole(person))))
        .filter(person => !['inactive', 'disabled', 'resigned'].includes(String(person.status || person.employmentStatus || '').toLowerCase()))
        .sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || '')));
      const myId = String(currentUser.id || currentUser.uid || currentUser.employeeId || '');
      const uniqueCoordinators = scopedUsers.filter(p => String(p.role || '').toLowerCase().includes('sales coordinator')).filter((person, index, list) => {
        const email = String(person.email || '').trim().toLowerCase();
        const employeeId = String(person.employeeId || '').trim().toLowerCase().replace(/^emp_/, '');
        return !list.slice(0, index).some(other =>
          (email && String(other.email || '').trim().toLowerCase() === email) ||
          (employeeId && String(other.employeeId || '').trim().toLowerCase().replace(/^emp_/, '') === employeeId)
        );
      });
      const finalPeople = isAsm ? uniqueCoordinators : scopedUsers.length > 0
        ? scopedUsers
        : (employees || [])
            .filter(p => String(p.department || p.departmentId || '').toLowerCase() === 'sales')
            .filter(p => String(p.id || p.uid || p.employeeId || '') !== myId)
            .filter(p => !['inactive', 'disabled', 'resigned'].includes(String(p.status || p.employmentStatus || '').toLowerCase()))
            .map(p => ({ ...p, targetId: String(p.uid || p.id || p.employeeId) }))
            .sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || '')));
      setPeopleData({ key: managerKey, status: 'ready', people: finalPeople });
    }, () => setPeopleData({ key: managerKey, status: 'error', people: [] }));
  }, [currentUser, managerKey, employees, isAsm, directoryEmployees]);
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
    if (isAsm) {
      if (ownTarget.status !== 'ready') { setMessage('A monthly target must be assigned to you before you can allocate it.'); return; }
      const allocated = Object.entries(savedTargets).reduce((sum, [id, value]) => sum + (id === personId ? 0 : value), 0);
      if (allocated + amount > Number(ownTarget.target)) { setMessage('Coordinator targets cannot exceed your monthly target.'); return; }
    }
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
    <p className="mt-1 text-xs text-slate-500">{isAsm ? "Allocate your monthly target to sales coordinators in your reporting chain." : "Assign a monthly door target to a sales employee in your reporting chain."}</p>
    {isAsm && <p className="mt-2 text-xs font-semibold">Your target: {ownTarget.status === 'ready' ? `${ownTarget.target} doors` : ownTarget.status === 'loading' ? 'Loading...' : 'Not assigned'} | Allocated: {Object.values(savedTargets).reduce((sum, value) => sum + value, 0)} doors</p>}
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

export function useSalesMonthlyTarget(month: string, enabled = true) {
  const uid = auth.currentUser?.uid;
  const targetKey = `${uid || ''}:${month}`;
  const [targetData, setTargetData] = useState<{ key: string; status: string; target?: number }>({ key: '', status: 'loading' });
  useEffect(() => {
    if (!enabled || !uid || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return undefined;
    let unsubAsm: (() => void) | undefined;
    let unsubEmailDoc: (() => void) | undefined;
    const unsubUser = onSnapshot(doc(db, 'users', uid, 'salesTargets', month), snapshot => {
      if (snapshot.exists()) {
        setTargetData({ key: targetKey, status: 'ready', target: Number(snapshot.data().targetDoors) });
      } else {
        unsubAsm = onSnapshot(doc(db, 'salesAsmTargets', `${uid}_${month}`), async asmSnap => {
          if (asmSnap.exists()) {
            setTargetData({ key: targetKey, status: 'ready', target: Number(asmSnap.data().monthlyTarget) });
            return;
          }
          const email = auth.currentUser?.email;
          try {
          if (email) {
            const q = query(collection(db, 'users'), where('email', '==', email));
            const userSnaps = await getDocs(q);
            const matchedDoc = userSnaps.docs.find((d) => d.id !== uid);
            const alternateId = matchedDoc?.id || getEmployeeProfileByEmail(email)?.id;
            if (alternateId && alternateId !== uid) {
              unsubEmailDoc = onSnapshot(doc(db, 'users', alternateId, 'salesTargets', month), (mSnap) => {
                setTargetData(mSnap.exists()
                  ? { key: targetKey, status: 'ready', target: Number(mSnap.data().targetDoors) }
                  : { key: targetKey, status: 'empty' });
              }, () => setTargetData({ key: targetKey, status: 'error' }));
              return;
            }
          }
          setTargetData({ key: targetKey, status: 'empty' });
          } catch { setTargetData({ key: targetKey, status: 'error' }); }
        }, () => setTargetData({ key: targetKey, status: 'error' }));
      }
    }, () => setTargetData({ key: targetKey, status: 'error' }));
    return () => {
      unsubUser();
      unsubAsm?.();
      unsubEmailDoc?.();
    };
  }, [uid, month, targetKey, enabled]);
  return targetData.key === targetKey ? targetData : { key: targetKey, status: 'loading' };
}

export function MySalesTarget() {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const today = getTodayDateString();
  const uid = auth.currentUser?.uid;
  const targetData = useSalesMonthlyTarget(month);
  const dailyKey = `${uid || ''}:${today}`;
  const [dailyData, setDailyData] = useState<{ key: string; status: string; doors?: number; targetDoors?: number }>({ key: '', status: 'loading' });
  const [dailyDraft, setDailyDraft] = useState('');
  const [dailyTargetDraft, setDailyTargetDraft] = useState('');
  const [savingDaily, setSavingDaily] = useState(false);
  const [dailyMessage, setDailyMessage] = useState('');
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
  const targetState = targetData.status;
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
  </section>;
}
