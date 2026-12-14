import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';

type Booking = { dealerName?: string; assignedToId?: string; totalQuantity?: number; deliveryAddress?: string; pincode?: string; pinCode?: string };
type ReturnRecord = { id: string; model: string; quantity: number; reason: string; recordedByName: string; dealerName?: string; returnAddress?: string; pincode?: string };

export function WarehouseDoorReturn({ bookingId }: { bookingId: string }) {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [state, setState] = useState('loading');
  const [address, setAddress] = useState(''); const [pincode, setPincode] = useState('');
  const [model, setModel] = useState(''); const [quantity, setQuantity] = useState(''); const [reason, setReason] = useState('');
  const [message, setMessage] = useState(''); const [saving, setSaving] = useState(false);
  useEffect(() => onSnapshot(doc(db, 'dealerBookings', bookingId), snap => { const data = snap.exists() ? snap.data() as Booking : null; setBooking(data); setAddress(data?.deliveryAddress || ''); setPincode(String(data?.pincode || data?.pinCode || '')); setState(data ? 'ready' : 'missing'); }, () => setState('error')), [bookingId]);
  async function submit(event: FormEvent) {
    event.preventDefault(); const count = Number(quantity); const uid = auth.currentUser?.uid;
    if (!uid || !booking?.assignedToId || !booking?.dealerName?.trim() || !address.trim() || !/^[1-9][0-9]{5}$/.test(pincode.trim()) || !model.trim() || !reason.trim() || !Number.isSafeInteger(count) || count < 1 || count > Number(booking.totalQuantity)) { setMessage('Enter the address, a valid 6-digit PIN code, door model, quantity and reason. The booking must have a dealer and sales owner.'); return; }
    setSaving(true); setMessage('');
    try {
      const batch = writeBatch(db); const ref = doc(collection(db, 'dealerBookings', bookingId, 'doorReturns'));
      batch.set(ref, { bookingId, dealerName: booking.dealerName, returnAddress: address.trim(), pincode: pincode.trim(), model: model.trim(), quantity: count, reason: reason.trim(), recordedBy: uid, recordedByName: auth.currentUser?.displayName || auth.currentUser?.email || 'Warehouse', salesOwnerId: booking.assignedToId, createdAt: serverTimestamp() });
      batch.set(doc(collection(db, 'notifications')), { recipientId: booking.assignedToId, title: 'Door return recorded', message: `${count} ${model.trim()} door(s) returned by ${booking.dealerName || 'dealer'}: ${reason.trim()}`, type: 'warning', linkTab: 'bookings', linkId: bookingId, read: false, createdAt: serverTimestamp(), timestamp: new Date().toISOString() });
      await batch.commit(); setModel(''); setQuantity(''); setReason(''); setMessage('Return recorded and sent to the sales owner.');
    } catch { setMessage('Could not record the return. Check your connection and warehouse access.'); }
    finally { setSaving(false); }
  }
  return <section className="rounded-xl border border-orange-200 bg-orange-50 p-3"><h3 className="text-sm font-bold">Record returned doors</h3>{state !== 'ready' ? <p className="mt-2 text-xs">{state === 'loading' ? 'Loading booking…' : 'Booking unavailable. Check warehouse access.'}</p> : <form onSubmit={submit} className="mt-3 space-y-2"><label className="block text-xs font-semibold">Dealer<input className="task-form-input" value={booking?.dealerName || ''} readOnly aria-label="Dealer from booking" /></label><label className="block text-xs font-semibold">Return address<textarea className="task-form-input" value={address} onChange={e => setAddress(e.target.value)} maxLength={500} required /></label><label className="block text-xs font-semibold">PIN code<input className="task-form-input" value={pincode} onChange={e => setPincode(e.target.value)} inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} required /></label><label className="block text-xs font-semibold">Door model<input className="task-form-input" value={model} onChange={e => setModel(e.target.value)} maxLength={120} required /></label><label className="block text-xs font-semibold">Quantity<input className="task-form-input" type="number" min="1" max={booking?.totalQuantity} step="1" value={quantity} onChange={e => setQuantity(e.target.value)} required /></label><label className="block text-xs font-semibold">Reason<textarea className="task-form-input" value={reason} onChange={e => setReason(e.target.value)} maxLength={500} required /></label><button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Sending…' : 'Record return and notify Sales'}</button></form>}{message && <p role="status" className="mt-2 text-xs">{message}</p>}</section>;
}

export function BookingDoorReturns({ bookingId }: { bookingId: string }) {
  const [items, setItems] = useState<ReturnRecord[]>([]); const [state, setState] = useState('loading');
  useEffect(() => { setState('loading'); return onSnapshot(collection(db, 'dealerBookings', bookingId, 'doorReturns'), snap => { setItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as ReturnRecord))); setState('ready'); }, () => setState('error')); }, [bookingId]);
  return <section className="rounded-xl border border-slate-200 p-3"><h3 className="font-bold text-slate-900">Returned doors</h3>{state === 'loading' ? <p className="mt-2 text-slate-500">Loading returns…</p> : state === 'error' ? <p className="mt-2 text-red-700">Returns unavailable.</p> : items.length === 0 ? <p className="mt-2 text-slate-500">No returns recorded.</p> : <ul className="mt-2 space-y-2">{items.map(item => <li key={item.id} className="rounded-lg bg-orange-50 p-2"><strong>{item.quantity} × {item.model}</strong><p className="mt-1">Dealer: {item.dealerName || 'Not recorded'}</p><p className="mt-1">Address: {item.returnAddress || 'Not recorded'}{item.pincode ? ` ? ${item.pincode}` : ''}</p><p className="mt-1">Reason: {item.reason}</p><p className="mt-1 text-slate-500">Recorded by {item.recordedByName}</p></li>)}</ul>}</section>;
}
