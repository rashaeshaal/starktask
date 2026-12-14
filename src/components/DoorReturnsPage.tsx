import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

type Booking = { id: string; dealerName?: string; bookingDate?: string };
type ReturnItem = { id: string; bookingId: string; dealer: string; model: string; quantity: number; reason: string; recordedByName: string; returnAddress?: string; pincode?: string; createdAt?: { toDate?: () => Date } };

export default function DoorReturnsPage({ bookings }: { bookings: Booking[] }) {
  const [items, setItems] = useState<ReturnItem[]>([]);
  const [state, setState] = useState('loading');
  const [search, setSearch] = useState('');
  const [refresh, setRefresh] = useState(0);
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
  const visible = items.filter(item => `${item.dealer} ${item.bookingId} ${item.model} ${item.reason} ${item.returnAddress || ''} ${item.pincode || ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-bold text-[#142444]">Door Returns</h1><p className="mt-1 text-xs text-slate-500">Returned doors from bookings available to your account.</p></div><button type="button" onClick={() => setRefresh(value => value + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold">Refresh</button></div><section className="ops-panel"><label className="text-xs font-semibold">Search returns<input className="task-form-input max-w-sm" placeholder="Dealer, booking, model or reason" value={search} onChange={event => setSearch(event.target.value)} /></label>{state === 'loading' ? <p className="py-6 text-sm text-slate-500">Loading returns…</p> : state === 'error' ? <p role="alert" className="py-6 text-sm text-red-700">Could not load all returns. Check your access and connection, then refresh.</p> : !visible.length ? <p className="py-6 text-sm text-slate-500">{items.length ? 'No returns match your search.' : 'No door returns found for your available bookings.'}</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-slate-200 text-slate-500"><tr>{['Date','Dealer','Address','PIN code','Booking','Door model','Quantity','Reason','Recorded by'].map(label => <th key={label} className="px-2 py-3">{label}</th>)}</tr></thead><tbody>{visible.map(item => <tr key={`${item.bookingId}:${item.id}`} className="border-b border-slate-100"><td className="px-2 py-3">{item.createdAt?.toDate?.().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) || '—'}</td><td className="px-2 py-3 font-semibold">{item.dealer}</td><td className="px-2 py-3">{item.returnAddress || 'Not recorded'}</td><td className="px-2 py-3">{item.pincode || 'Not recorded'}</td><td className="px-2 py-3">{item.bookingId}</td><td className="px-2 py-3">{item.model}</td><td className="px-2 py-3">{item.quantity}</td><td className="px-2 py-3">{item.reason}</td><td className="px-2 py-3">{item.recordedByName}</td></tr>)}</tbody></table></div>}</section></div>;
}
