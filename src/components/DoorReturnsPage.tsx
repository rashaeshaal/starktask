import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, getDocs, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { isQualityControlUser } from '../permissions';

type Booking = { id: string; dealerName?: string };
type ReturnItem = { id: string; bookingId: string; dealer: string; model: string; quantity: number; reason: string; recordedByName: string; salesOwnerId?: string; status?: string; inspectionResult?: string; inspectionNotes?: string; inspectedByName?: string; returnAddress?: string; pincode?: string; createdAt?: { toDate?: () => Date } };

export default function DoorReturnsPage({ bookings, currentUser }: { bookings: Booking[]; currentUser: any }) {
  const [items, setItems] = useState<ReturnItem[]>([]);
  const [state, setState] = useState('loading');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<ReturnItem | null>(null);
  const [result, setResult] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canInspect = isQualityControlUser(currentUser);
  useEffect(() => {
    let active = true;
    setState('loading');
    Promise.all(bookings.map(async booking => {
      const snapshot = await getDocs(collection(db, 'dealerBookings', booking.id, 'doorReturns'));
      return snapshot.docs.map(item => ({ ...item.data(), id: item.id, bookingId: booking.id, dealer: booking.dealerName || 'Unknown dealer' } as ReturnItem));
    })).then(groups => {
      if (!active) return;
      setItems(groups.flat().sort((a, b) => (b.createdAt?.toDate?.().getTime() || 0) - (a.createdAt?.toDate?.().getTime() || 0)));
      setState('ready');
    }).catch(() => { if (active) { setItems([]); setState('error'); } });
    return () => { active = false; };
  }, [bookings, refresh]);
  const visible = items.filter(item => (filter === 'all' || (item.status || 'awaiting_qc') === filter) && `${item.dealer} ${item.bookingId} ${item.model} ${item.reason} ${item.returnAddress || ''} ${item.pincode || ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  async function inspect(event: FormEvent) {
    event.preventDefault();
    if (!selected || !auth.currentUser || !result || !notes.trim()) return;
    setBusy(true); setError('');
    try {
      const returnRef = doc(db, 'dealerBookings', selected.bookingId, 'doorReturns', selected.id);
      const notificationRef = doc(collection(db, 'notifications'));
      await runTransaction(db, async tx => {
        const snapshot = await tx.get(returnRef);
        if (!snapshot.exists()) throw new Error('This return no longer exists.');
        const data = snapshot.data();
        if ((data.status || 'awaiting_qc') !== 'awaiting_qc') throw new Error('This return has already been inspected. Refresh the page.');
        if (!data.salesOwnerId) throw new Error('No sales owner is recorded for this return.');
        tx.update(returnRef, { status: 'sent_to_sales', inspectionResult: result, inspectionNotes: notes.trim(), inspectedBy: auth.currentUser!.uid, inspectedByName: currentUser?.fullName || currentUser?.name || auth.currentUser!.email || 'QC', inspectedAt: serverTimestamp() });
        tx.set(notificationRef, { recipientId: data.salesOwnerId, title: 'Door return inspected', message: `QC inspected ${data.quantity} ${data.model} door(s) for ${data.dealerName}: ${result}. ${notes.trim()}`, type: 'warning', linkTab: 'door_returns', linkId: selected.bookingId, read: false, createdAt: serverTimestamp(), timestamp: new Date().toISOString() });
      });
      setSelected(null); setResult(''); setNotes(''); setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the inspection. Check your access and connection.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-bold text-[#142444]">Door Returns</h1><p className="mt-1 text-xs text-slate-500">Track returned doors and QC inspection results.</p></div><button type="button" onClick={() => setRefresh(value => value + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold">Refresh</button></div><section className="ops-panel"><div className="flex flex-wrap items-end gap-3"><label className="min-w-56 flex-1 text-xs font-semibold">Search returns<input className="task-form-input max-w-sm" placeholder="Dealer, booking, model or reason" value={search} onChange={event => setSearch(event.target.value)} /></label><label className="text-xs font-semibold">Status<select className="task-form-input" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All returns</option><option value="awaiting_qc">Awaiting QC</option><option value="sent_to_sales">Sent to Sales</option></select></label></div>{state === 'loading' ? <p className="py-6 text-sm text-slate-500">Loading returns...</p> : state === 'error' ? <p role="alert" className="py-6 text-sm text-red-700">Could not load all returns. Check your access and connection, then refresh.</p> : !visible.length ? <p className="py-6 text-sm text-slate-500">{items.length ? 'No returns match your filters.' : 'No door returns found for your available bookings.'}</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-slate-200 text-slate-500"><tr>{['Date','Dealer','Address / PIN','Door model','Quantity','Reason','Status','QC result',''].map((label, index) => <th key={index} className="px-2 py-3">{label}</th>)}</tr></thead><tbody>{visible.map(item => <tr key={`${item.bookingId}:${item.id}`} className="border-b border-slate-100"><td className="px-2 py-3">{item.createdAt?.toDate?.().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) || '-'}</td><td className="px-2 py-3 font-semibold">{item.dealer}</td><td className="px-2 py-3">{item.returnAddress || 'Not recorded'} / {item.pincode || '-'}</td><td className="px-2 py-3">{item.model}</td><td className="px-2 py-3">{item.quantity}</td><td className="px-2 py-3">{item.reason}</td><td className="px-2 py-3">{item.status === 'sent_to_sales' ? 'Sent to Sales' : 'Awaiting QC'}</td><td className="px-2 py-3">{item.inspectionResult ? <><strong>{item.inspectionResult}</strong><p>{item.inspectionNotes}</p><p className="text-slate-500">{item.inspectedByName}</p></> : '-'}</td><td className="px-2 py-3">{canInspect && item.status !== 'sent_to_sales' && <button type="button" onClick={() => { setSelected(item); setResult(''); setNotes(''); setError(''); }} className="rounded-lg bg-[#0877C9] px-3 py-2 font-semibold text-white">Inspect</button>}</td></tr>)}</tbody></table></div>}</section>{selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={inspect} className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl"><h2 className="text-lg font-bold">Inspect returned doors</h2><p className="text-sm text-slate-600">{selected.dealer} - {selected.quantity} x {selected.model}</p><p className="text-sm text-slate-600">Return reason: {selected.reason}</p><label className="block text-sm font-semibold">Inspection result<select required value={result} onChange={e => setResult(e.target.value)} className="task-form-input"><option value="">Select result</option><option>Accepted</option><option>Rejected</option><option>Needs follow-up</option></select></label><label className="block text-sm font-semibold">Inspection notes<textarea required maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} className="task-form-input" rows={4} /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setSelected(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button><button disabled={busy} className="rounded-lg bg-[#0877C9] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Sending...' : 'Send to Sales'}</button></div></form></div>}</div>;
}
