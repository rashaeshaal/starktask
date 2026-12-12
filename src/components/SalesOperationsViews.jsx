import React, { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { filterBookingsByScope, filterDealersByScope } from '../salesPermissions';

const Panel = ({ title, children }) => <section className="ops-panel"><h3 className="ops-title">{title}</h3><div className="mt-3">{children}</div></section>;
const Stats = ({ items }) => <div className="flex flex-wrap gap-3">{items.map(([label,value]) => <div key={label} className="min-w-28 rounded-xl border border-slate-200 bg-white px-4 py-3"><span className="block text-xs text-slate-500">{label}</span><strong className="text-xl text-[#142444]">{value}</strong></div>)}</div>;
const Placeholder = ({ children }) => <p className="py-5 text-xs text-slate-500">{children}</p>;
const quantity = b => Number(b.totalQuantity) || (b.lines || []).reduce((n,l) => n + (Number(l.quantity) || 0),0);

export function SalesDirectoryOverview({ currentUser, dealers = [], bookings = [], employees = [], onManage }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const scoped = useMemo(() => filterDealersByScope(dealers, currentUser, employees), [dealers,currentUser,employees]);
  const scopedBookings = useMemo(() => filterBookingsByScope(bookings, currentUser, employees), [bookings,currentUser,employees]);
  const visible = scoped.filter(d => `${d.name || d.firmName || ''} ${d.region || ''}`.toLowerCase().includes(search.toLowerCase()) && (status === 'all' || String(d.status || '').toLowerCase() === status));
  return <div className="space-y-4 text-[#142444]"><div><h1 className="text-xl font-bold">Dealers</h1><p className="mt-1 text-xs text-slate-500">Dealer directory for your access scope</p></div><Stats items={[["Total dealers",scoped.length],['Active',scoped.filter(d => String(d.status || '').toLowerCase() === 'active').length],['New this month','—'],['Outstanding','Not connected']]}/><div className="flex flex-wrap items-center gap-2"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search dealer" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"/><select value={status} onChange={e => setStatus(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select><button onClick={onManage} className="ml-auto rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white">Manage dealers</button></div><Panel title="Dealer list"><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500"><tr>{['Dealer','Region','Manager','Bookings','Status'].map(h => <th key={h} className="py-3 pr-4">{h}</th>)}</tr></thead><tbody>{visible.map(d => <tr key={d.id} className="border-b border-slate-100"><td className="py-3 pr-4 font-semibold">{d.name || d.firmName || 'Unnamed dealer'}</td><td>{d.region || d.state || '—'}</td><td>{d.assignedStaff || d.assignedTo || '—'}</td><td>{scopedBookings.filter(b => b.dealerId && String(b.dealerId) === String(d.id)).length}</td><td>{d.status || '—'}</td></tr>)}</tbody></table>{!visible.length && <Placeholder>No dealers match these filters.</Placeholder>}</div></Panel><Panel title="New dealer activation"><Placeholder>Activation stage data is not connected.</Placeholder></Panel></div>;
}

export function SalesOrdersOverview({ currentUser, bookings = [], employees = [], onManage }) {
  const today = getTodayDateString();
  const scoped = useMemo(() => filterBookingsByScope(bookings, currentUser, employees), [bookings,currentUser,employees]);
  const bookedToday = scoped.filter(b => String(b.bookingDate || b.bookedAt || '').slice(0,10) === today);
  const pending = scoped.filter(b => !['dispatched','completed','delivered','cancelled','canceled'].includes(String(b.status || '').toLowerCase()));
  return <div className="space-y-4 text-[#142444]"><div className="flex items-center justify-between gap-3"><div><h1 className="text-xl font-bold">Orders – Today</h1><p className="mt-1 text-xs text-slate-500">Bookings in your access scope</p></div><button onClick={onManage} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white">Manage orders</button></div><Stats items={[["Orders today",bookedToday.length],['Doors ordered',bookedToday.reduce((n,b) => n+quantity(b),0)],['Pending orders',pending.length],['Credit blocked','Not connected']]}/><Panel title="Order status"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{['Pending','Confirmed','Dispatched','Completed'].map(status => <div key={status} className="rounded-lg bg-[#e8f3fb] p-4"><span className="block text-xs text-slate-500">{status}</span><strong className="text-xl">{scoped.filter(b => String(b.status || '').toLowerCase() === status.toLowerCase()).length}</strong></div>)}</div><p className="mt-2 text-[11px] text-slate-500">Counts reflect the current recorded booking status.</p></Panel><Panel title="Pending orders"><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500"><tr>{['Order','Dealer','Doors','Required by','Status'].map(h => <th key={h} className="py-3 pr-4">{h}</th>)}</tr></thead><tbody>{pending.slice(0,20).map(b => <tr key={b.id} className="border-b border-slate-100"><td className="py-3 pr-4 font-semibold">{b.bookingNumber || b.orderNumber || b.id}</td><td>{b.dealerName || '—'}</td><td>{quantity(b)}</td><td>{b.requiredBy || '—'}</td><td>{b.status || '—'}</td></tr>)}</tbody></table>{!pending.length && <Placeholder>No pending orders.</Placeholder>}</div></Panel></div>;
}

export function SalesCollectionsOverview() {
  return <div className="space-y-4 text-[#142444]"><div><h1 className="text-xl font-bold">Collections &amp; Outstanding</h1><p className="mt-1 text-xs text-slate-500">Sales · dues, ageing and follow-ups</p></div><Stats items={[["Collected today",'—'],['Outstanding','—'],['Overdue 30+ days','—'],['MTD vs target','—']]}/><div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><Panel title="Outstanding by age"><Placeholder>Outstanding balances and ageing are not connected.</Placeholder></Panel><Panel title="Collection target"><Placeholder>Collection targets are not connected.</Placeholder></Panel></div><Panel title="Dealers to follow up"><Placeholder>Dealer balance data is not available.</Placeholder></Panel></div>;
}

export function SalesTargetsOverview({ employees = [], mode = 'company', currentUser }) {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const [target, setTarget] = useState(null);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('loading');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) { setStatus('invalid'); return undefined; }
    setStatus('loading'); setTarget(null); setDraft('');
    return onSnapshot(doc(db, 'salesTargets', month), snap => { const value = snap.exists() ? Number(snap.data().targetDoors) : null; setTarget(value > 0 ? value : null); setDraft(value > 0 ? String(value) : ''); setStatus('ready'); }, () => setStatus('error'));
  }, [month]);
  const canSet = ['chief sales officer','cso','managing director','executive director','general manager','director operations','director of operations (doo)'].includes(String(currentUser?.role || '').toLowerCase());
  const save = async event => {
    event.preventDefault();
    const amount = Number(draft);
    if (!auth.currentUser || !Number.isSafeInteger(amount) || amount <= 0) { setStatus('invalid'); return; }
    setSaving(true);
    try { await setDoc(doc(db, 'salesTargets', month), { month, targetDoors: amount, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() }); setStatus('saved'); }
    catch { setStatus('error'); }
    finally { setSaving(false); }
  };
  const targets = employees.filter(e => (e.department || e.departmentId || '').toLowerCase() === 'sales' && Number(e.salesMonthlyTarget) > 0);
  return <div className="space-y-4 text-[#142444]"><div><h1 className="text-xl font-bold">{mode === 'team' ? 'Team Targets' : 'Target Setting'}</h1><p className="mt-1 text-xs text-slate-500">Company monthly target and recorded team targets</p></div><Stats items={[["Company target",status === 'loading' ? 'Loading…' : status === 'error' ? 'Unavailable' : target ?? 'Not set'],['Team targets',targets.length],['Team target total',targets.reduce((n,e) => n+Number(e.salesMonthlyTarget),0)],['Achievement','See dashboard']]}/>{mode === 'company' && <Panel title="Company monthly sales target"><form onSubmit={save} className="flex flex-wrap items-end gap-3"><label className="text-xs font-semibold">Month<input type="month" required value={month} onChange={e => setMonth(e.target.value)} className="task-form-input"/></label><label className="text-xs font-semibold">Target (doors)<input type="number" min="1" step="1" required disabled={!canSet || status === 'loading' || status === 'error'} value={draft} onChange={e => setDraft(e.target.value)} className="task-form-input"/></label>{canSet && <button disabled={saving || status === 'loading' || status === 'error'} className="rounded-lg bg-blue-700 px-4 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save target'}</button>}</form><p className="mt-3 text-xs text-slate-500">A company target is separate from team allocations. Only authorized leadership can change it.</p>{status === 'invalid' && <p role="alert" className="mt-2 text-xs text-red-700">Enter a valid month and a positive whole number.</p>}{status === 'error' && <p role="alert" className="mt-2 text-xs text-red-700">Unable to load or save the target. Check access and connection.</p>}{status === 'saved' && <p role="status" className="mt-2 text-xs text-green-700">Target saved.</p>}</Panel>}<div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><Panel title={mode === 'team' ? 'Targets and achievement' : 'Recorded team targets'}>{targets.length ? <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500"><tr><th className="py-3">Team member</th><th>Monthly target</th><th>Achievement</th></tr></thead><tbody>{targets.map(e => <tr key={e.id || e.uid || e.employeeId} className="border-b border-slate-100"><td className="py-3 font-semibold">{e.fullName || e.name || 'Team member'}</td><td>{e.salesMonthlyTarget} doors</td><td>Not connected</td></tr>)}</tbody></table></div> : <Placeholder>No monthly sales targets found in the available employee records.</Placeholder>}</Panel><Panel title="Target cascade"><Placeholder>Team allocation and individual achievement are not yet connected to the company target.</Placeholder></Panel></div></div>;
}
