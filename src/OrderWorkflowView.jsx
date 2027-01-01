import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, GripVertical, Map, Search, Settings, ShieldAlert, X } from 'lucide-react';
import DispatchRoutes, { prepareRoute } from './DispatchRoutes';
import BookingEditRequestSection from './components/BookingEditRequestSection';
import RouteOrderDetailsView from './operations/RouteOrderDetailsView';
import { isPaymentVerified } from './paymentStatus';

const sortRouteOrders = (orders) => [...orders].sort((a, b) => (Number.isFinite(a.routeOrder) ? a.routeOrder : Number.MAX_SAFE_INTEGER) - (Number.isFinite(b.routeOrder) ? b.routeOrder : Number.MAX_SAFE_INTEGER));

function RouteMapDialog({ route, bookings, onClose }) {
  const dialogRef = useRef(null);
  const [stops, setStops] = useState(() => [...new Set(bookings.map((booking) => String(booking.sitePincode || '').trim()).filter((pin) => /^\d{6}$/.test(pin)))]);
  const dragPin = useRef(null);
  const moveStop = (from, to) => {
    if (from < 0 || to < 0 || from >= stops.length || to >= stops.length || from === to) return;
    setStops((current) => {
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };
  const missing = bookings.filter((booking) => !/^\d{6}$/.test(String(booking.sitePincode || '').trim())).length;
  const mapped = stops.slice(0, 10);
  const places = mapped.map((pin) => `${pin}, India`);
  const mapUrl = places.length === 1
    ? `https://maps.google.com/maps?q=${encodeURIComponent(places[0])}&output=embed`
    : places.length > 1
      ? `https://maps.google.com/maps?saddr=${encodeURIComponent(places[0])}&daddr=${encodeURIComponent(places.slice(1).join(' to:'))}&output=embed`
      : '';
  const directionsUrl = places.length === 1
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(places[0])}`
    : `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(places[0] || '')}&destination=${encodeURIComponent(places[places.length - 1] || '')}${places.length > 2 ? `&waypoints=${encodeURIComponent(places.slice(1, -1).join('|'))}` : ''}&travelmode=driving`;
  useEffect(() => { dialogRef.current?.showModal(); }, []);
  return <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); onClose(); }} aria-labelledby="route-map-title" className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/55">
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5"><div><h2 id="route-map-title" className="text-lg font-bold text-slate-900">{route} route map</h2><p className="mt-1 text-xs text-slate-500">{mapped.length} PIN {mapped.length === 1 ? 'stop' : 'stops'} shown in order. Locations are approximate to the PIN area.</p></div><button type="button" onClick={onClose} aria-label="Close map" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
    <div className="max-h-[75vh] overflow-y-auto p-5">{mapUrl ? <><iframe key={mapUrl} title={`${route} route map`} src={mapUrl} className="h-72 w-full rounded-xl border border-slate-200 sm:h-96" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /><p className="mt-4 text-xs text-slate-500">Drag stops to reorder, or use the arrow buttons. The map reloads for the new order.</p><div className="mt-2 flex flex-wrap gap-2">{mapped.map((pin, index) => <div key={pin} draggable onDragStart={(event) => { dragPin.current = pin; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', pin); }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); moveStop(stops.indexOf(dragPin.current), index); dragPin.current = null; }} onDragEnd={() => { dragPin.current = null; }} className="flex cursor-grab items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-xs font-semibold text-blue-900 active:cursor-grabbing"><GripVertical className="h-4 w-4 text-blue-400" aria-hidden="true" /><span>{index + 1}. {pin}</span><button type="button" disabled={index === 0} onClick={() => moveStop(index, index - 1)} aria-label={`Move ${pin} earlier`} className="rounded p-1 hover:bg-blue-100 disabled:opacity-30"><ArrowLeft className="h-3 w-3" /></button><button type="button" disabled={index === mapped.length - 1} onClick={() => moveStop(index, index + 1)} aria-label={`Move ${pin} later`} className="rounded p-1 hover:bg-blue-100 disabled:opacity-30"><ArrowRight className="h-3 w-3" /></button></div>)}</div><a href={directionsUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block rounded-lg bg-[#0877C9] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0663A8]">Open in Google Maps</a></> : <p className="rounded-xl bg-slate-50 p-6 text-sm text-slate-600">No valid PIN codes are saved for orders on this route yet.</p>}{missing > 0 && <p className="mt-3 text-xs text-amber-700">{missing} {missing === 1 ? 'order has' : 'orders have'} no valid PIN and cannot be mapped.</p>}{stops.length > mapped.length && <p className="mt-2 text-xs text-amber-700">Only the first {mapped.length} unique PIN codes are shown.</p>}</div>
  </dialog>;
}

function PaymentReviewDialog({ booking, task, onClose }) {
  const dialogRef = useRef(null);
  const [step, setStep] = useState('review');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { dialogRef.current?.showModal(); }, []);

  const save = async (decline) => {
    setSaving(true);
    setError('');
    const now = new Date().toISOString();
    const batch = writeBatch(db);
    batch.update(doc(db, 'dealerBookings', booking.id), decline ? {
      status: 'Payment Hold', paymentStatus: 'Payment Hold', accountsClearance: 'Payment Hold',
      accountsCleared: false, holdReason: reason.trim(), heldAt: now
    } : {
      status: 'Accounts Cleared', paymentStatus: 'Cleared', accountsClearance: 'Cleared',
      accountsCleared: true, holdReason: null, paymentVerifiedAt: now
    });
    if (task?.id) batch.update(doc(db, 'tasks', task.id), decline ? {
      status: 'Blocked', paymentStatus: 'Payment Hold', accountsClearance: 'Payment Hold',
      holdReason: reason.trim(), heldAt: now, lastUpdated: now
    } : {
      status: 'Completed', paymentStatus: 'Cleared', accountsClearance: 'Cleared',
      progressPercentage: 100, holdReason: null, clearedAt: now, lastUpdated: now
    });
    try { await batch.commit(); onClose(); }
    catch (err) { console.error('Failed to update payment:', err); setError('Could not save the payment decision. Please try again.'); setSaving(false); }
  };

  return (
    <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }} aria-labelledby="payment-review-title" className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/55">
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-4"><div className={`rounded-xl p-3 ${step === 'review' ? 'bg-blue-50 text-blue-600' : 'bg-rose-50 text-rose-600'}`}>{step === 'review' ? <CheckCircle2 className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}</div><div><h2 id="payment-review-title" className="text-lg font-bold">{step === 'review' ? 'Review payment' : step === 'reason' ? 'Decline payment' : 'Confirm decline'}</h2><p className="mt-1 text-sm leading-5 text-slate-500">{step === 'review' ? 'Review this order and choose a payment decision.' : step === 'reason' ? 'Explain why this payment cannot be verified.' : 'Are you sure you want to decline this payment? The order will be placed on hold.'}</p></div></div>
          <button type="button" disabled={saving} onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Order</p><p className="mt-1 text-sm font-semibold">{booking.dealerName || 'Dealer order'}</p><p className="mt-0.5 text-xs text-slate-500">#{String(booking.bookingCode || booking.id).slice(-8)} · {Number(booking.totalQuantity || 0)} doors</p><p className="mt-1 text-xs text-slate-500">{(booking.lines || []).map((line) => `${line.quantity || 1} × ${line.model || 'Door'}`).join(', ')}</p></div>
        {step === 'reason' && <div><label htmlFor="payment-decline-reason" className="mt-6 block text-sm font-semibold text-slate-700">Reason for declining <span className="text-rose-600">*</span></label><textarea id="payment-decline-reason" autoFocus value={reason} onChange={(event) => { setReason(event.target.value); setError(''); }} rows={4} maxLength={1000} placeholder="Enter the reason for declining payment..." aria-invalid={!!error} className="mt-2 block w-full resize-y rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100" /></div>}
        {step === 'confirm' && <div className="mt-5 rounded-xl bg-rose-50 px-4 py-3"><p className="text-xs font-semibold text-rose-700">Reason</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-rose-900">{reason.trim()}</p></div>}
        {error && <p role="alert" className="mt-3 text-xs text-rose-700">{error}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:px-7">
        <button type="button" disabled={saving} onClick={() => { if (step === 'review') onClose(); else { setStep(step === 'confirm' ? 'reason' : 'review'); setError(''); } }} className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">{step === 'review' ? 'Cancel' : 'Back'}</button>
        {step === 'review' && <><button type="button" disabled={saving} onClick={() => setStep('reason')} className="rounded-lg border border-rose-200 bg-rose-50 px-5 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100">Decline</button><button type="button" disabled={saving} onClick={() => save(false)} className="rounded-lg bg-[#0877C9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0663A8] disabled:opacity-50">{saving ? 'Saving...' : 'Verify payment'}</button></>}
        {step === 'reason' && <button type="button" onClick={() => { if (!reason.trim()) setError('Please enter a reason for declining payment.'); else { setError(''); setStep('confirm'); } }} className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700">Continue</button>}
        {step === 'confirm' && <button type="button" disabled={saving} onClick={() => save(true)} className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{saving ? 'Saving...' : 'Yes, decline payment'}</button>}
      </div>
    </dialog>
  );
}

function DeclineOrderDialog({ booking, onClose }) {
  const dialogRef = useRef(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { dialogRef.current?.showModal(); }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (!reason.trim()) { setError('Please enter a reason for declining this order.'); return; }
    setSaving(true);
    setError('');
    try {
      await updateDoc(doc(db, 'dealerBookings', booking.id), {
        qcStage: 'declined', qcStatus: 'Declined', status: 'QC Declined',
        qcDeclineReason: reason.trim(), qcDeclinedAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('Failed to decline order:', err);
      setError('Could not decline this order. Please try again.');
      setSaving(false);
      return;
    }
    const salesRecipientId = booking.assignedToId || booking.bookedBy;
    if (salesRecipientId) {
      try {
        await addDoc(collection(db, 'notifications'), {
          recipientId: salesRecipientId, title: `QC Declined: ${booking.dealerName || 'Order'}`,
          message: `Order ${booking.id.slice(-6).toUpperCase()} declined by QC. Reason: ${reason.trim()}`,
          type: 'qc_declined', read: false, createdAt: serverTimestamp()
        });
      } catch (err) {
        console.error('Failed to notify Sales:', err);
        onClose('Order declined, but Sales could not be notified. Please inform them directly.');
        return;
      }
    }
    onClose();
  };

  return (
    <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      aria-labelledby="decline-title" aria-describedby="decline-description"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/55">
      <form onSubmit={submit}>
        <div className="p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-rose-50 p-3 text-rose-600"><ShieldAlert className="h-5 w-5" /></div>
              <div><h2 id="decline-title" className="text-lg font-bold">Decline order</h2><p id="decline-description" className="mt-1 text-sm leading-5 text-slate-500">Tell Sales why this order cannot proceed through QC.</p></div>
            </div>
            <button type="button" onClick={() => onClose()} disabled={saving} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"><X className="h-5 w-5" /></button>
          </div>
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Order</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{booking.dealerName || 'Dealer order'}</p>
            <p className="mt-0.5 text-xs text-slate-500">#{String(booking.bookingCode || booking.id).slice(-8)}</p>
          </div>
          <label htmlFor="decline-reason" className="mt-6 block text-sm font-semibold text-slate-700">Reason for declining <span className="text-rose-600">*</span></label>
          <textarea id="decline-reason" autoFocus value={reason} onChange={(event) => { setReason(event.target.value); setError(''); }} rows={4} maxLength={1000} placeholder="Describe the issue so Sales can take the next step..." aria-invalid={!!error} aria-describedby={error ? 'decline-error' : undefined} className="mt-2 block w-full resize-y rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
          {error && <p id="decline-error" role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end sm:px-7">
          <button type="button" onClick={() => onClose()} disabled={saving} className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{saving ? 'Declining...' : 'Decline order'}</button>
        </div>
      </form>
    </dialog>
  );
}

const getPaymentState = (booking) => {
  const paymentStatus = String(booking.paymentStatus || '').toLowerCase();
  const clearance = String(booking.accountsClearance || '').toLowerCase();
  const bookingStatus = String(booking.status || '').toLowerCase();
  if (paymentStatus.includes('hold') || clearance.includes('hold') || bookingStatus === 'payment hold') return 'hold';
  if (
    ['cleared', 'verified'].includes(paymentStatus) || clearance === 'cleared' || booking.accountsCleared === true ||
    ['accounts cleared', 'loading', 'dispatched', 'delivered', 'completed'].includes(bookingStatus)
  ) return 'cleared';
  return 'pending';
};

const getStageTask = (booking, tasks, stage) => tasks.find((task) => {
  const isLinked = task.sourceBookingId === booking.id ||
    task.bookingId === booking.id ||
    booking.linkedTaskIds?.includes(task.id);
  if (!isLinked) return false;
  const department = String(task.department || task.departmentId || '').toLowerCase();
  if (stage === 'qc') return department === 'qc' || task.taskType === 'Quality Inspection';
  if (stage === 'transportation') return department === 'transportation' || task.taskType === 'Dispatch Route';
  return task.taskType === 'Payment verification';
});

const formatDate = (value) => String(value || '').slice(0, 10) || '—';

const isTaskComplete = (task) => task?.status === 'Completed' || task?.approvalStatus === 'approved';

const getTaskState = (task) => {
  const status = String(task?.status || '').toLowerCase();
  if (['completed', 'done', 'approved'].includes(status) || task?.approvalStatus === 'approved') return 'completed';
  if (['in progress', 'in_progress', 'accepted', 'pending review', 'waiting for sign-off'].includes(status)) return 'in_progress';
  return 'pending';
};

const getWorkflowState = (booking, task, stage, tasks) => {
  const paymentState = getPaymentState(booking);
  if (stage === 'accounts') return paymentState;
  if (paymentState === 'hold') return 'hold';
  if (stage === 'qc') {
    if (booking.qcStage === 'completed' || booking.qcCompleted) return 'completed';
    if (['accepted', 'picked', 'qc_done', 'packed'].includes(booking.qcStage)) return 'in_progress';
  }
  if (stage === 'qc') return getTaskState(task);
  if (paymentState !== 'cleared') return 'waiting_accounts';
  const bookingStatus = String(booking.status || '').toLowerCase();
  if (booking.dispatchCompleted || ['dispatched', 'delivered', 'completed'].includes(bookingStatus)) return 'completed';
  if (booking.routeDispatchId) return 'in_progress';
  const qcTask = getStageTask(booking, tasks, 'qc');
  if (!booking.qcCompleted && booking.qcStage !== 'completed' && !isTaskComplete(qcTask)) return 'waiting_qc';
  return getTaskState(task);
};

export default function OrderWorkflowView({
  bookings = [],
  bookingsLoadState = 'ready',
  tasks = [],
  currentUser,
  onOpenTaskDetails,
  stage = 'accounts'
}) {
  const [statusFilter, setStatusFilter] = useState(stage === 'transportation' ? 'all' : 'pending');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  const [paymentError, setPaymentError] = useState('');
  const [declineBooking, setDeclineBooking] = useState(null);
  const [paymentReview, setPaymentReview] = useState(null);
  const [mapRoute, setMapRoute] = useState(null);
  const [qcBusyId, setQcBusyId] = useState('');
  const [routeActionBusy, setRouteActionBusy] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedRouteDetails, setSelectedRouteDetails] = useState(null);
  const isAccounts = stage === 'accounts';
  const isQc = stage === 'qc';
  const [routes, setRoutes] = useState([]);
  const [isRouteModalOpen, setIsRouteModalOpen] = useState(false);
  const [newRouteName, setNewRouteName] = useState('');
  const [transportView, setTransportView] = useState('list');
  const [summaryRoute, setSummaryRoute] = useState('');
  const [selectedOrders, setSelectedOrders] = useState([]);
  const [routesLoading, setRoutesLoading] = useState(true);
  const [routeBusy, setRouteBusy] = useState(false);

  useEffect(() => {
    if (isAccounts || isQc) return undefined;
    return onSnapshot(doc(db, 'organizationSettings', 'transportRoutes'), (snap) => {
      const list = snap.exists() && Array.isArray(snap.data()?.routes) ? snap.data().routes : ['palakad', 'malappuram', 'tvm', 'ernakulam'];
      const fromBookings = bookings.map(b => b.routeName).filter(Boolean);
      setRoutes(Array.from(new Set([...list, ...fromBookings])));
      setRoutesLoading(false);
    }, () => { setRoutesLoading(false); setPaymentError('Could not load routes. Please refresh and try again.'); });
  }, [isAccounts, isQc, bookings]);

  const handleAddRoute = async (e) => {
    e.preventDefault();
    const name = newRouteName.trim();
    if (!name || routes.includes(name)) return;
    setRouteBusy(true); setPaymentError('');
    try {
      await setDoc(doc(db, 'organizationSettings', 'transportRoutes'), { routes: [...routes, name] }, { merge: true });
      setNewRouteName(''); setSummaryRoute(name);
    } catch (error) { setPaymentError('Could not add the route. Please try again.'); }
    finally { setRouteBusy(false); }
  };

  const handleDeleteRoute = async (routeName) => {
    if (!window.confirm(`Remove ${routeName}? Its unprepared orders will move to Unassigned.`)) return;
    setRouteBusy(true); setPaymentError('');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'organizationSettings', 'transportRoutes'), { routes: routes.filter((r) => r !== routeName) }, { merge: true });
      bookings.filter((b) => b.routeName === routeName && !b.routeDispatchId).forEach((b) => batch.update(doc(db, 'dealerBookings', b.id), { routeName: '', routeOrder: 0 }));
      await batch.commit();
      if (summaryRoute === routeName) setSummaryRoute('');
    } catch (error) { setPaymentError('Could not remove the route. Please try again.'); }
    finally { setRouteBusy(false); }
  };

  const moveSelectedOrders = async (ids, routeName, beforeId = null) => {
    const moving = bookings.filter((b) => ids.includes(b.id) && !b.routeDispatchId);
    if (!moving.length) return;
    const target = sortRouteOrders(bookings.filter((b) => !b.routeDispatchId && (b.routeName || '') === routeName && !ids.includes(b.id)));
    const index = beforeId ? target.findIndex((b) => b.id === beforeId) : -1;
    target.splice(index < 0 ? target.length : index, 0, ...sortRouteOrders(moving));
    setRouteBusy(true); setPaymentError('');
    try {
      const batch = writeBatch(db);
      target.forEach((b, i) => batch.update(doc(db, 'dealerBookings', b.id), { routeName, routeOrder: i }));
      await batch.commit(); setSelectedOrders([]);
    } catch (error) { setPaymentError('Could not move the orders. Please try again.'); }
    finally { setRouteBusy(false); }
  };
  const handleAssignRoute = async (bookingId, routeName, beforeId = null) => {
    const booking = bookings.find((item) => item.id === bookingId);
    if (!booking || bookingId === beforeId) return;
    if (booking.routeDispatchId) { setPaymentError('This order is already part of a prepared route.'); return; }
    if (beforeId && bookings.find((item) => item.id === beforeId)?.routeDispatchId) { setPaymentError('Prepared route orders cannot be rearranged.'); return; }
    const targetOrders = sortRouteOrders(bookings.filter((item) => !item.routeDispatchId && (item.routeName || '') === routeName && item.id !== bookingId));
    const position = beforeId ? targetOrders.findIndex((item) => item.id === beforeId) : -1;
    targetOrders.splice(position < 0 ? targetOrders.length : position, 0, booking);
    const batch = writeBatch(db);
    targetOrders.forEach((item, index) => batch.update(doc(db, 'dealerBookings', item.id), { routeName, routeOrder: index }));
    try { await batch.commit(); }
    catch (error) { console.error('Failed to reorder route:', error); setPaymentError('Could not save the route order. Please try again.'); }
  };
  const isTransport = stage === 'transportation';
  const pageTitle = isAccounts ? 'Accounts Orders' : isQc ? 'QC Orders' : 'Transport Orders';

  useEffect(() => {
    setStatusFilter(stage === 'transportation' ? 'all' : 'pending');
  }, [stage]);

  const dateBookings = useMemo(() => bookings.filter((booking) => {
    if (!dateFilter) return true;
    const bDate = booking.bookingDate || booking.bookedAt || booking.createdAt;
    const key = bDate?.toDate ? bDate.toDate().toISOString().slice(0, 10) : String(bDate || '').slice(0, 10);
    return key === dateFilter;
  }), [bookings, dateFilter]);

  const counts = useMemo(() => dateBookings.reduce((result, booking) => {
    const task = getStageTask(booking, tasks, stage);
    const state = getWorkflowState(booking, task, stage, tasks);
    result[state] = (result[state] || 0) + 1;
    return result;
  }, {}), [dateBookings, tasks, stage]);

  const filteredBookings = useMemo(() => dateBookings
    .filter((booking) => {
      const state = getWorkflowState(booking, getStageTask(booking, tasks, stage), stage, tasks);
      if (!['all', 'by_route'].includes(statusFilter) && state !== statusFilter) return false;
      if (!search.trim()) return true;
      const query = search.trim().toLowerCase();
      const bookingCode = String(booking.bookingCode || booking.id || '').toLowerCase();
      return bookingCode.includes(query) ||
        String(booking.dealerName || '').toLowerCase().includes(query) ||
        String(booking.customerName || '').toLowerCase().includes(query) ||
        String(booking.sitePincode || '').toLowerCase().includes(query) ||
        (booking.lines || []).some((line) => String(line.model || '').toLowerCase().includes(query));
    })
    .sort((a, b) => String(b.bookedAt || b.bookingDate || '').localeCompare(String(a.bookedAt || a.bookingDate || ''))),
  [dateBookings, search, statusFilter, stage, tasks]);

  if (isTransport) {
    const boardOrders = dateBookings.filter((b) => !b.routeDispatchId && (!search.trim() || [b.dealerName, b.sitePincode].some((v) => String(v || '').toLowerCase().includes(search.trim().toLowerCase()))));
    const chosenRoute = routes.includes(summaryRoute) ? summaryRoute : routes[0];
    const routeOrders = sortRouteOrders(dateBookings.filter((b) => !b.routeDispatchId && b.routeName === chosenRoute));
    const unverified = routeOrders.filter((b) => !isPaymentVerified(b)).length;
    const stops = [...new Set(routeOrders.map((b) => String(b.sitePincode || '').trim()).filter(Boolean))];
    const labels = { waiting_accounts: 'Waiting for Accounts', waiting_qc: 'Waiting for QC', pending: 'Ready', in_progress: 'In progress', hold: 'On hold', completed: 'Completed' };
    const pill = (state) => state === 'hold' ? 'bg-rose-50 text-rose-700' : state === 'completed' ? 'bg-emerald-50 text-emerald-700' : state === 'pending' || state === 'in_progress' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700';
    const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';
    const drop = (event, route, beforeId) => { event.preventDefault(); event.stopPropagation(); const id = event.dataTransfer.getData('text/plain'); if (id) moveSelectedOrders(selectedOrders.includes(id) ? selectedOrders : [id], route, beforeId); };
    return <div className="space-y-4 bg-slate-50 text-slate-900">
      {mapRoute && <RouteMapDialog route={mapRoute} bookings={sortRouteOrders(dateBookings.filter((b) => b.routeName === mapRoute && !b.routeDispatchId))} onClose={() => setMapRoute(null)} />}
      <header className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-2xl font-bold">Transport Orders</h1><input type="date" aria-label="Filter orders by date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className={`rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm ${focus}`} /></header>
      <nav aria-label="Transport sections" className="flex gap-6 border-b border-slate-200">{[['orders', 'Orders'], ['route_reports', 'Dispatch']].map(([key, label]) => <button key={key} type="button" onClick={() => { setStatusFilter(key === 'orders' ? 'all' : key); setSelectedRouteDetails(null); }} className={`border-b-2 px-1 pb-3 text-sm font-semibold ${focus} ${((statusFilter === 'route_reports') === (key === 'route_reports')) ? 'border-[#0877C9] text-[#0877C9]' : 'border-transparent text-slate-500'}`}>{label}</button>)}</nav>
      {paymentError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{paymentError}</p>}
      {selectedRouteDetails ? <RouteOrderDetailsView routeName={selectedRouteDetails} orders={sortRouteOrders(dateBookings.filter((b) => !b.routeDispatchId && b.routeName === selectedRouteDetails))} onBack={() => setSelectedRouteDetails(null)} onOpenMap={() => setMapRoute(selectedRouteDetails)} /> : statusFilter === 'route_reports' ? <DispatchRoutes stage={stage} currentUser={currentUser} dateFilter={dateFilter} /> : <>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3"><div className="inline-flex rounded-lg border border-slate-200 p-1">{[['list', 'List'], ['route', 'By route']].map(([value, label]) => <button key={value} type="button" aria-pressed={transportView === value} onClick={() => setTransportView(value)} className={`rounded-md px-4 py-2 text-sm font-semibold ${focus} ${transportView === value ? 'bg-[#14283F] text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{label}</button>)}</div><label className="relative min-w-48 flex-1"><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input aria-label="Search by dealer or PIN" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dealer or PIN" className={`w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm ${focus}`} /></label><form onSubmit={handleAddRoute} className="flex min-w-0 gap-2"><input aria-label="New route name" value={newRouteName} onChange={(e) => setNewRouteName(e.target.value)} placeholder="New route name" className={`min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm ${focus}`} /><button disabled={routeBusy || !newRouteName.trim() || routes.includes(newRouteName.trim())} className={`whitespace-nowrap rounded-lg bg-[#0877C9] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${focus}`}>Add route</button></form></div>
        {selectedOrders.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm"><strong>{selectedOrders.length} selected</strong><label className="flex items-center gap-2">Move to <select aria-label="Move selected orders to route" defaultValue="" onChange={(e) => { if (e.target.value) moveSelectedOrders(selectedOrders, e.target.value); e.target.value = ''; }} disabled={routeBusy} className={`rounded border border-slate-300 bg-white p-2 ${focus}`}><option value="">Select route</option>{routes.map((r) => <option key={r} value={r}>{r}</option>)}</select></label><button type="button" disabled={routeBusy} onClick={() => moveSelectedOrders(selectedOrders, '')} className={`rounded border border-slate-300 bg-white px-3 py-2 ${focus}`}>Unassigned</button><button type="button" onClick={() => setSelectedOrders([])} className={`rounded px-2 py-2 text-blue-700 ${focus}`}>Clear</button></div>}
        {bookingsLoadState === 'error' ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700">Could not load orders. Please refresh and try again.</p> : routesLoading || bookingsLoadState === 'loading' ? <p role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading orders and routes?</p> : transportView === 'list' ? <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex gap-1 overflow-x-auto border-b border-slate-200 p-2">{[['all', 'All'], ...Object.entries(labels)].map(([value, label]) => <button type="button" key={value} onClick={() => setStatusFilter(value)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${focus} ${statusFilter === value ? 'bg-blue-50 text-[#0877C9]' : 'text-slate-600 hover:bg-slate-50'}`}>{label} <span className="ml-1">{value === 'all' ? dateBookings.length : counts[value] || 0}</span></button>)}</div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{['Order details', 'Customer', 'Dealer', 'Route', 'Booked', 'Due', 'Doors', 'Status'].map((name) => <th key={name} className="px-4 py-3 font-semibold">{name}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filteredBookings.map((booking) => { const task = getStageTask(booking, tasks, stage); const state = getWorkflowState(booking, task, stage, tasks); const open = selectedOrderId === booking.id; return <React.Fragment key={booking.id}><tr onClick={() => setSelectedOrderId(open ? '' : booking.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedOrderId(open ? '' : booking.id); } }} tabIndex={0} aria-expanded={open} className={`cursor-pointer hover:bg-slate-50 ${focus}`}><td className="px-4 py-3 font-semibold">{(booking.lines || []).length ? booking.lines.map((line, index) => <div key={index}>{[`${line.quantity || 1} ? ${line.model || 'Door'}`, line.hand, line.size || line.sizeVariant, line.category].filter(Boolean).join(' ? ')}</div>) : 'Order details unavailable'}</td><td className="px-4 py-3">{booking.customerName || '?'}</td><td className="px-4 py-3">{booking.dealerName || '?'}</td><td className="px-4 py-3">{booking.routeName || 'Unassigned'}</td><td className="px-4 py-3">{formatDate(booking.bookingDate || booking.bookedAt)}</td><td className="px-4 py-3">{formatDate(booking.requiredBy)}</td><td className="px-4 py-3">{Number(booking.totalQuantity || 0)}</td><td className="px-4 py-3"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${pill(state)}`}>{labels[state] || state}</span></td></tr>{open && <tr><td colSpan={8} className="bg-slate-50 px-4 py-4"><div className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-slate-600"><span>Phone: <strong>{booking.sitePhone || '?'}</strong></span><span>PIN: <strong>{booking.sitePincode || '?'}</strong></span>{task && !['waiting_accounts', 'waiting_qc', 'hold'].includes(state) && <button type="button" onClick={() => onOpenTaskDetails?.(task)} className={`font-semibold text-[#0877C9] ${focus}`}>Open dispatch task</button>}</div></td></tr>}</React.Fragment>; })}</tbody></table>{!filteredBookings.length && <p className="p-8 text-center text-sm text-slate-500">{search ? 'No orders match your search.' : dateBookings.length ? 'No orders match this status.' : 'No orders for this date.'}</p>}</div></section> : <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]"><div className="flex gap-3 overflow-x-auto pb-3">{['Unassigned', ...routes].map((route) => { const items = sortRouteOrders(boardOrders.filter((b) => route === 'Unassigned' ? !b.routeName : b.routeName === route)); const routeValue = route === 'Unassigned' ? '' : route; return <section key={route} onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, routeValue)} className="w-72 shrink-0 rounded-xl border border-slate-200 bg-white"><div className="border-b border-slate-200 p-3"><div className="flex items-center justify-between gap-2">{routeValue ? <button type="button" onClick={() => setSummaryRoute(route)} className={`truncate text-left font-semibold text-[#0877C9] ${focus}`}>{route}</button> : <h2 className="font-semibold">Unassigned</h2>}{routeValue && <button type="button" disabled={routeBusy} onClick={() => handleDeleteRoute(route)} aria-label={`Remove route ${route}`} className={`rounded p-1 text-slate-500 hover:bg-slate-100 ${focus}`}><X className="h-4 w-4" /></button>}</div><p className="mt-1 text-xs text-slate-500">{items.length} orders ? {items.reduce((sum, b) => sum + Number(b.totalQuantity || 0), 0)} doors</p></div><div className="max-h-[60vh] min-h-32 space-y-2 overflow-y-auto p-2">{items.map((b) => { const state = getWorkflowState(b, getStageTask(b, tasks, stage), stage, tasks); return <div key={b.id} draggable={!routeBusy} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.id); }} onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }} onDrop={(e) => drop(e, routeValue, b.id)} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs"><GripVertical aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 cursor-grab text-slate-400" /><input type="checkbox" aria-label={`Select ${b.dealerName || 'order'} ${b.bookingCode || b.id}`} checked={selectedOrders.includes(b.id)} onChange={(e) => setSelectedOrders((current) => e.target.checked ? [...current, b.id] : current.filter((id) => id !== b.id))} className={`mt-1 ${focus}`} /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{b.dealerName || 'Dealer order'}</p><p className="mt-1 text-slate-500">PIN {b.sitePincode || '?'} ? {Number(b.totalQuantity || 0)} doors</p><span className={`mt-2 inline-block rounded-full px-2 py-1 font-semibold ${pill(state)}`}>{labels[state] || state}</span></div></div>; })}{!items.length && <p className="py-8 text-center text-xs text-slate-400">{search ? 'No matching orders' : 'No orders here'}</p>}</div></section>; })}</div><aside className="rounded-xl bg-[#14283F] p-5 text-white xl:sticky xl:top-4"><h2 className="text-sm font-semibold text-blue-200">Route summary</h2>{chosenRoute ? <><h3 className="mt-2 text-lg font-bold">{chosenRoute}</h3><p className="mt-2 text-sm text-slate-300">{routeOrders.reduce((sum, b) => sum + Number(b.totalQuantity || 0), 0)} doors ? {stops.length} PIN stops</p><h4 className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-400">Stops by PIN</h4><ol className="mt-3 space-y-3">{stops.map((pin, index) => <li key={pin} className="flex gap-3 text-sm"><span className="text-blue-300">{index + 1}.</span><span>{pin} <span className="text-slate-400">? {routeOrders.filter((b) => String(b.sitePincode || '').trim() === pin).length} orders</span></span></li>)}</ol>{!stops.length && <p className="mt-3 text-sm text-slate-400">No PIN stops yet.</p>}<p className="mt-5 border-t border-white/15 pt-4 text-sm">{unverified} awaiting Accounts</p><div className="mt-4 grid gap-2"><button type="button" onClick={() => setMapRoute(chosenRoute)} className={`rounded-lg border border-white/30 px-3 py-2 text-sm font-semibold hover:bg-white/10 ${focus}`}>Preview map</button><button type="button" disabled={!routeOrders.length || unverified > 0 || !!routeActionBusy} onClick={async () => { setPaymentError(''); setRouteActionBusy(chosenRoute); try { await prepareRoute(chosenRoute, routeOrders); setStatusFilter('route_reports'); } catch (error) { setPaymentError(error.message || 'Could not prepare the route.'); } finally { setRouteActionBusy(''); } }} className={`rounded-lg bg-[#0877C9] px-3 py-2 text-sm font-semibold text-white disabled:opacity-40 ${focus}`}>{routeActionBusy ? 'Preparing...' : 'Mark route done'}</button>{unverified > 0 && <p className="text-xs text-slate-300">Accounts must verify these orders before completing this route.</p>}</div></> : <p className="mt-4 text-sm text-slate-300">Add a route to see its summary.</p>}</aside></div>}
      </>}
    </div>;
  }

  return (
    <div className="space-y-5">
      {declineBooking && <DeclineOrderDialog booking={declineBooking} onClose={(message) => { setDeclineBooking(null); if (message) setPaymentError(typeof message === 'string' ? message : message?.message || ''); }} />}
      {paymentReview && <PaymentReviewDialog {...paymentReview} onClose={() => setPaymentReview(null)} />}
      {mapRoute && <RouteMapDialog route={mapRoute} bookings={sortRouteOrders(bookings.filter((booking) => booking.routeName === mapRoute))} onClose={() => setMapRoute(null)} />}
      {isTransport ? (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">Transport Orders</h1>
            <p className="mt-1 text-xs text-[#64748B]">Transport receives each order at booking time; dispatch unlocks after payment clearance and QC sign-off.</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter orders by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#10B981] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setIsRouteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5 text-[#64748B]" />
              Route settings
            </button>
          </div>
        </header>
      ) : (
        <header>
          <h1 className="text-xl font-bold text-slate-900">{pageTitle}</h1>
          <p className="mt-1 text-xs text-slate-500">
            {isAccounts
              ? 'Dealer orders routed from Sales for payment verification.'
              : 'New dealer orders appear here as soon as Sales books them, in parallel with Accounts verification.'}
          </p>
        </header>
      )}

      {paymentError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{typeof paymentError === 'string' ? paymentError : paymentError?.message || ''}</p>}

      {isTransport ? (
        <div className="flex items-center gap-6 border-b border-[#E2E8F0]">
          {[
            ['all', 'Orders', dateBookings.length],
            ['by_route', 'Plan routes', dateBookings.filter((b) => !b.routeDispatchId).length],
          ].map(([tabKey, label, count]) => {
            const active =
              tabKey === 'route_reports'
                ? statusFilter === 'route_reports'
                : tabKey === 'by_route'
                  ? statusFilter === 'by_route'
                  : statusFilter !== 'route_reports' && statusFilter !== 'by_route';
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => setStatusFilter(tabKey)}
                className={`border-b-2 pb-2.5 text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'border-[#05331F] text-[#05331F]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {label}
                {count !== null && (
                  <span className={`ml-1.5 rounded-full px-2 py-0.5 text-[11px] tabular-nums ${active ? 'bg-[#05331F]/10 text-[#05331F]' : 'bg-slate-100 text-[#64748B]'}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (isQc || isAccounts) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => setStatusFilter(stage === 'transportation' ? 'all' : 'pending')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${statusFilter !== 'route_reports' ? 'bg-[#14283F] text-white' : 'bg-white text-slate-700'}`}>Orders</button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter orders by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#0877C9] focus:outline-none"
            />
          </div>
        </div>
      )}

      {selectedRouteDetails ? (
        <RouteOrderDetailsView
          routeName={selectedRouteDetails}
          orders={sortRouteOrders(bookings.filter((b) => !b.routeDispatchId && b.routeName === selectedRouteDetails))}
          onBack={() => setSelectedRouteDetails(null)}
          onOpenMap={() => setMapRoute(selectedRouteDetails)}
        />
      ) : statusFilter === 'route_reports' ? <DispatchRoutes stage={stage} currentUser={currentUser} /> : <>

      {!isTransport && (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button type="button" onClick={() => setStatusFilter('all')} className={`rounded-xl border p-4 text-left transition hover:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer ${statusFilter === 'all' ? 'border-blue-400 bg-blue-50/30' : 'border-slate-200 bg-white'}`}>
          <p className="text-xs font-medium text-slate-500">Orders received</p>
          <strong className="mt-1 block text-xl text-slate-900">{dateBookings.length}</strong>
        </button>
        <button type="button" onClick={() => setStatusFilter(isTransport ? 'waiting_accounts' : 'pending')} className={`rounded-xl border p-4 text-left transition hover:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-500/30 cursor-pointer ${statusFilter === (isTransport ? 'waiting_accounts' : 'pending') ? 'border-amber-400 bg-amber-50/30' : 'border-amber-200 bg-white'}`}>
          <p className="text-xs font-medium text-slate-500">{isAccounts ? 'Awaiting verification' : isQc ? 'Queued for inspection' : 'Waiting for Accounts'}</p>
          <strong className="mt-1 block text-xl text-amber-700">{isTransport ? counts.waiting_accounts || 0 : counts.pending || 0}</strong>
        </button>
        <button type="button" onClick={() => setStatusFilter(isTransport ? 'waiting_qc' : 'hold')} className={`rounded-xl border p-4 text-left transition hover:border-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-500/30 cursor-pointer ${statusFilter === (isTransport ? 'waiting_qc' : 'hold') ? 'border-rose-400 bg-rose-50/30' : 'border-rose-200 bg-white'}`}>
          <p className="text-xs font-medium text-slate-500">{isTransport ? 'Waiting for QC' : isQc ? 'Payment hold' : 'On hold'}</p>
          <strong className="mt-1 block text-xl text-rose-700">{isTransport ? counts.waiting_qc || 0 : counts.hold || 0}</strong>
        </button>
        <button type="button" onClick={() => setStatusFilter('in_progress')} className={`rounded-xl border p-4 text-left transition hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer ${statusFilter === 'in_progress' ? 'border-emerald-400 bg-emerald-50/30' : 'border-emerald-200 bg-white'}`}>
          <p className="text-xs font-medium text-slate-500">{isAccounts ? 'Cleared' : isQc ? 'In progress / completed' : 'Ready / active / completed'}</p>
          <strong className="mt-1 block text-xl text-emerald-700">
            {isAccounts
              ? counts.cleared || 0
              : isQc
                ? (counts.in_progress || 0) + (counts.completed || 0)
                : (counts.pending || 0) + (counts.in_progress || 0) + (counts.completed || 0)}
          </strong>
        </button>
      </div>
      )}

      {statusFilter !== 'by_route' && isQc ? (() => {
        const activeOrder = filteredBookings.find((b) => b.id === selectedOrderId) || filteredBookings[0] || null;
        const qcSteps = [
          { key: 'accepted', step: '1. Pick', next: 'picked', label: 'Pick', patch: { qcStage: 'picked', qcStatus: 'In Progress', status: 'Picked' } },
          { key: 'picked', step: '2. QC', next: 'qc_done', label: 'QC', patch: { qcStage: 'qc_done', qcStatus: 'In Progress', status: 'QC Passed' } },
          { key: 'qc_done', step: '3. Packed', next: 'packed', label: 'Packed', patch: { qcStage: 'packed', qcStatus: 'In Progress', status: 'Packed' } },
          { key: 'packed', step: '4. Accessories', next: 'completed', label: 'Accessories Done', patch: { qcStage: 'completed', qcStatus: 'Completed', qcCompleted: true, status: 'Ready for Dispatch' } },
        ];
        const stageOrder = ['', 'accepted', 'picked', 'qc_done', 'packed', 'completed'];

        return (
          <>
            {/* Full-width filter tab bar between metric cards and orders section */}
            <div className="flex flex-nowrap items-center gap-2 w-full overflow-x-auto no-scrollbar mt-4 mb-4">
              {[
                { key: 'pending', label: 'Queued', count: counts.pending || 0 },
                { key: 'in_progress', label: 'In progress', count: counts.in_progress || 0 },
                { key: 'hold', label: 'Hold', count: counts.hold || 0 },
                { key: 'completed', label: 'Done', count: counts.completed || 0 },
                { key: 'all', label: 'All', count: dateBookings.length }
              ].map(({ key, label, count }) => {
                const isActive = statusFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-5 py-2.5 text-sm font-semibold whitespace-nowrap rounded-xl border transition cursor-pointer ${
                      isActive
                        ? 'bg-[#0b1f4b] text-white border-[#0b1f4b] shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="w-full grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-6 items-start">
              {/* Left: Search + Order list */}
              <div className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5">
              <label className="relative block">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search dealer, order, model"
                  className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs focus:border-[#0877C9] focus:outline-none"
                />
              </label>

              {!filteredBookings.length ? (
                <p className="py-8 text-center text-xs text-slate-500">No orders in this filter.</p>
              ) : (
                <div className="max-h-[65vh] space-y-1.5 overflow-y-auto pr-0.5">
                  {filteredBookings.map((booking) => {
                    const task = getStageTask(booking, tasks, stage);
                    const state = getWorkflowState(booking, task, stage, tasks);
                    const isSelected = activeOrder?.id === booking.id;
                    const dotCls = state === 'completed' ? 'text-emerald-600' : state === 'hold' || booking.qcStage === 'declined' ? 'text-rose-600' : state === 'in_progress' ? 'text-blue-600' : 'text-amber-600';
                    const label = booking.qcStage === 'declined' ? 'Declined' : ({ pending: 'Queued for QC', in_progress: 'QC in progress', completed: 'QC completed', hold: 'Payment hold' }[state]);
                    return (
                      <button
                        key={booking.id}
                        type="button"
                        onClick={() => setSelectedOrderId(booking.id)}
                        className={`w-full rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
                          isSelected ? 'border-blue-200 bg-blue-50/70' : 'border-slate-100 bg-slate-50/50 hover:bg-slate-100/70'
                        }`}
                      >
                        <p className="truncate text-xs font-bold text-slate-900">{booking.dealerName || 'Dealer order'}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {String(booking.bookingCode || booking.id || '').slice(-8)} · {Number(booking.totalQuantity || 0)} doors · Due {formatDate(booking.requiredBy)}
                        </p>
                        <p className={`mt-1 text-[11px] font-semibold ${dotCls}`}>• {label}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Selected order detail */}
            {activeOrder ? (() => {
              const task = getStageTask(activeOrder, tasks, stage);
              const state = getWorkflowState(activeOrder, task, stage, tasks);
              const qStage = activeOrder.qcStage || '';
              const currentIdx = stageOrder.indexOf(qStage);
              const nextStep = qcSteps.find((s) => s.key === qStage);
              const isBusy = qcBusyId === activeOrder.id;

              return (
                <article className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{activeOrder.dealerName || 'Dealer order'}</h2>
                      <p className="mt-0.5 text-xs text-slate-500">Order {String(activeOrder.bookingCode || activeOrder.id || '').slice(-8)}</p>
                    </div>
                    <BookingEditRequestSection booking={activeOrder} currentUser={currentUser} />

                    <div className="flex items-center gap-2">
                      {state === 'hold' ? (
                        <span className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">Payment Hold</span>
                      ) : qStage === 'declined' ? (
                        <span className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">Declined</span>
                      ) : qStage === 'completed' || activeOrder.qcCompleted ? (
                        <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">Ready for Dispatch</span>
                      ) : qStage === '' ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => { setDeclineReason(''); setDeclineTarget(activeOrder); }}
                            className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setQcBusyId(activeOrder.id);
                              try {
                                await updateDoc(doc(db, 'dealerBookings', activeOrder.id), { qcStage: 'accepted', qcStatus: 'In Progress', status: 'QC Accepted' });
                              } finally { setQcBusyId(''); }
                            }}
                            className="rounded-xl bg-[#2878E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e64c8] disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? 'Accepting...' : 'Accept order'}
                          </button>
                        </>
                      ) : nextStep ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setQcBusyId(activeOrder.id);
                            try {
                              await updateDoc(doc(db, 'dealerBookings', activeOrder.id), nextStep.patch);
                            } finally { setQcBusyId(''); }
                          }}
                          className="rounded-xl bg-[#2878E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e64c8] disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? 'Updating...' : nextStep.label}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* 4-step progress bar */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {qcSteps.map((s, idx) => {
                      const done = currentIdx >= idx + 2;
                      const active = currentIdx === idx + 1;
                      const barCls = done ? 'bg-emerald-500' : active ? 'bg-[#2878E5]' : 'bg-slate-200';
                      return (
                        <div key={s.key}>
                          <div className={`h-1.5 w-full rounded-full ${barCls}`} />
                          <p className={`mt-1.5 text-[11px] font-medium ${done || active ? 'text-slate-800' : 'text-slate-400'}`}>{s.step}</p>
                        </div>
                      );
                    })}
                  </div>

                  {state === 'hold' && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                      This order is on Payment Hold by Accounts. QC actions are disabled until cleared.
                    </div>
                  )}

                  {qStage === 'declined' && activeOrder.qcDeclineReason && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                      Decline reason: {activeOrder.qcDeclineReason}
                    </div>
                  )}

                  {/* Booked / Due / Doors */}
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-slate-400">Booked</p>
                      <p className="mt-1 font-semibold text-slate-900">{formatDate(activeOrder.bookingDate || activeOrder.bookedAt)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Due</p>
                      <p className="mt-1 font-semibold text-slate-900">{formatDate(activeOrder.requiredBy)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Doors</p>
                      <p className="mt-1 font-semibold text-slate-900">{Number(activeOrder.totalQuantity || 0)}</p>
                    </div>
                  </div>

                  {/* Line items */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs">
                    <p className="text-[11px] font-medium text-slate-400">Line items</p>
                    <div className="mt-2 space-y-2">
                      {(activeOrder.lines || []).length ? (activeOrder.lines || []).map((line, i) => (
                        <div key={i} className="flex items-start gap-3">
                          <span className="font-bold text-slate-900">{line.quantity || 1} ×</span>
                          <div>
                            <p className="font-bold text-slate-900">{line.model || 'Door'}</p>
                            <p className="text-slate-500">{[line.hand, line.size, line.category].filter(Boolean).join(' · ')}</p>
                          </div>
                        </div>
                      )) : <p className="text-slate-500">Order details unavailable</p>}
                    </div>
                  </div>

                  {/* Customer / Region / PIN */}
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-slate-400">Customer</p>
                      <p className="mt-1 font-semibold text-slate-900">{activeOrder.customerName || '—'}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Region</p>
                      <p className="mt-1 font-semibold text-slate-900">{activeOrder.region || '—'}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">PIN</p>
                      <p className="mt-1 font-semibold text-slate-900">{activeOrder.sitePincode || '—'}</p>
                    </div>
                  </div>
                </article>
              );
            })() : (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                Select an order to view details.
              </div>
            )}
          </div>
          </>
        );
      })() : (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto">
            {(isAccounts
              ? [['pending', 'Pending'], ['hold', 'On hold'], ['cleared', 'Cleared'], ['all', 'All orders']]
              : isQc
                ? [['pending', 'Queued'], ['in_progress', 'In progress'], ['hold', 'Payment hold'], ['completed', 'Completed'], ['all', 'All orders']]
                : [['waiting_accounts', 'Waiting for Accounts'], ['waiting_qc', 'Waiting for QC'], ['pending', 'Ready'], ['in_progress', 'In progress'], ['hold', 'On hold'], ['completed', 'Completed'], ['by_route', 'By Route'], ['all', 'All orders']]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setStatusFilter(value)}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer ${
                  statusFilter === value ? 'bg-[#14283F] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label} <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] ${statusFilter === value ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>{value === 'all' ? bookings.length : counts[value] || 0}</span>
              </button>
            ))}
          </div>
          <label className="relative block sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search dealer, order, model"
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs"
            />
          </label>
        </div>

        {statusFilter !== 'by_route' && <div className="divide-y divide-slate-100">
          {filteredBookings.length ? filteredBookings.map((booking) => {
            const task = getStageTask(booking, tasks, stage);
            const state = getWorkflowState(booking, task, stage, tasks);
            const icon = ['cleared', 'completed'].includes(state)
              ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              : state === 'hold'
                ? <ShieldAlert className="h-4 w-4 text-rose-600" />
                : <Clock3 className="h-4 w-4 text-amber-600" />;
            const stateLabel = isAccounts
              ? ({ pending: 'Pending verification', hold: 'On hold', cleared: 'Cleared' }[state])
              : isQc
                ? ({ pending: 'Queued for QC', in_progress: 'QC in progress', completed: 'QC completed', hold: 'Payment hold' }[state])
                : ({
                  waiting_accounts: 'Waiting for Accounts',
                  waiting_qc: 'Waiting for QC',
                  pending: 'Ready for dispatch',
                  in_progress: 'Dispatch in progress',
                  completed: 'Dispatch completed',
                  hold: 'Payment hold'
                }[state]);

            return (
              <article key={booking.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-slate-900">{booking.dealerName || 'Dealer order'}</h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700">
                      {icon}{stateLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Order {String(booking.bookingCode || booking.id || '').slice(-8)} · Booked {formatDate(booking.bookingDate || booking.bookedAt)}
                    {' · '}{Number(booking.totalQuantity || 0)} doors · Due {formatDate(booking.requiredBy)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {(booking.lines || []).map((line) => [
                      `${line.quantity || 1} × ${line.model || 'Door'}`,
                      line.hand,
                      line.size,
                      line.category
                    ].filter(Boolean).join(' · ')).join(' | ') || 'Order details unavailable'}
                  </p>
                  {(booking.customerName || booking.siteAddressDetail || booking.deliveryAddress || booking.sitePhone || booking.sitePincode) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      {booking.customerName && <span className="font-semibold text-slate-800">Customer: {booking.customerName}</span>}
                      {(booking.siteAddressDetail || booking.deliveryAddress) && <span>{booking.siteAddressDetail || booking.deliveryAddress}</span>}
                      {booking.sitePhone && <span>Ph: {booking.sitePhone}</span>}
                      {booking.sitePincode && (
                        <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-bold text-amber-900">
                          PIN: {booking.sitePincode}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {isAccounts && state !== 'cleared' ? (
                  <button type="button" onClick={() => setPaymentReview({ booking, task })} className="shrink-0 rounded-lg bg-[#0877C9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0663A8]">Verify payment</button>
                ) : !isQc && task ? (
                  !isAccounts && !isQc && ['waiting_accounts', 'waiting_qc', 'hold'].includes(state) ? null : (
                  <button
                    type="button"
                    onClick={() => onOpenTaskDetails?.(task)}
                    className="shrink-0 rounded-lg bg-[#14283F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D3854]"
                  >
                    {isAccounts
                      ? state === 'cleared' ? 'View verification' : 'Verify payment'
                      : isQc
                        ? state === 'completed' ? 'View QC task' : 'Open QC task'
                        : 'Open dispatch task'}
                  </button>
                  )
                ) : isQc ? (() => {
                  const stage = booking.qcStage || '';
                  const steps = [
                    { key: '', next: 'accepted', label: 'Accept', patch: { qcStage: 'accepted', qcStatus: 'In Progress', status: 'QC Accepted' }, cls: 'bg-[#2878E5] hover:bg-[#1e64c8]' },
                    { key: 'accepted', next: 'picked', label: 'Pick', patch: { qcStage: 'picked', qcStatus: 'In Progress', status: 'Picked' }, cls: 'bg-[#805AD5] hover:bg-[#6b46c1]' },
                    { key: 'picked', next: 'qc_done', label: 'QC', patch: { qcStage: 'qc_done', qcStatus: 'In Progress', status: 'QC Passed' }, cls: 'bg-[#0D9488] hover:bg-[#0f766e]' },
                    { key: 'qc_done', next: 'packed', label: 'Packed', patch: { qcStage: 'packed', qcStatus: 'In Progress', status: 'Packed' }, cls: 'bg-[#EA8A27] hover:bg-[#d97706]' },
                    { key: 'packed', next: 'completed', label: 'Handle Accessories Done', patch: { qcStage: 'completed', qcStatus: 'Completed', qcCompleted: true, status: 'Ready for Dispatch' }, cls: 'bg-[#16A36A] hover:bg-[#15803d]' },
                  ];
                  const currentStep = steps.find(s => s.key === stage);
                  if (!currentStep) {
                    return <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">Completed</span>;
                  }
                  return (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'dealerBookings', booking.id), currentStep.patch);
                        }}
                        className={`rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer ${currentStep.cls}`}
                      >
                        {currentStep.label}
                      </button>
                      {stage === '' && (
                        <button
                          type="button"
                          onClick={() => setDeclineBooking(booking)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          Decline
                        </button>
                      )}
                    </div>
                  );
                })() : (
                  <span className="shrink-0 text-[11px] font-medium text-amber-700">
                    {isAccounts ? 'Cleared' : 'Transport task not linked'}
                  </span>
                )}
              </article>
            );
          }) : (
            <p className="p-8 text-center text-xs text-slate-500">
              {bookings.length ? 'No orders match these filters.' : 'No booked orders are available yet.'}
            </p>
          )}
        </div>}
      </section>
      )}

      {!isAccounts && !isQc && statusFilter === 'by_route' && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {['Unassigned', ...routes].map((routeCol) => {
            const colOrders = sortRouteOrders(bookings.filter((b) => !b.routeDispatchId && (routeCol === 'Unassigned' ? !b.routeName : b.routeName === routeCol)));
            const unverifiedCount = colOrders.filter((booking) => !isPaymentVerified(booking)).length;
            return (
              <div
                key={routeCol}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const id = e.dataTransfer.getData('text/plain');
                  if (id) handleAssignRoute(id, routeCol === 'Unassigned' ? '' : routeCol);
                }}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  {routeCol !== 'Unassigned' ? (
                    <button
                      type="button"
                      onClick={() => setSelectedRouteDetails(routeCol)}
                      className="text-left text-sm font-bold text-[#05331F] hover:underline cursor-pointer"
                    >
                      {routeCol}
                    </button>
                  ) : (
                    <h3 className="text-sm font-bold text-slate-900">{routeCol}</h3>
                  )}
                  <div className="flex items-center gap-2">{routeCol !== 'Unassigned' && <button type="button" onClick={() => setMapRoute(routeCol)} aria-label={`View ${routeCol} route map`} title="View route map" className="rounded-lg bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"><Map className="h-4 w-4" /></button>}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{colOrders.length}</span></div>
                </div>
                <div className="space-y-2 min-h-24">
                  {colOrders.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-slate-400">Drag orders here</p>
                  ) : colOrders.map((b) => (
                    <div
                      key={b.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', b.id)}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const id = e.dataTransfer.getData('text/plain'); if (id) handleAssignRoute(id, routeCol === 'Unassigned' ? '' : routeCol, b.id); }}
                      className={`cursor-grab rounded-xl border p-3 text-xs ${isPaymentVerified(b) ? 'border-slate-200 bg-slate-50 hover:border-blue-300' : 'border-rose-300 bg-rose-50 hover:border-rose-400'}`}
                    >
                      <div className="flex items-center gap-2 font-bold text-slate-900"><GripVertical className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />{b.dealerName}</div>
                      {!isPaymentVerified(b) && <p className="mt-2 font-semibold text-rose-700">Payment not verified by Accounts</p>}
                      <p className="mt-1 text-[11px] text-slate-600">{(b.lines || []).map((line) => `${line.quantity || 1} × ${line.model || 'Door'}`).join(', ') || 'Product details unavailable'}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span>{Number(b.totalQuantity || 0)} doors</span>
                        {b.sitePincode ? (
                          <span className="rounded-md border border-blue-200 bg-blue-100 px-2 py-1 font-bold tracking-wide text-blue-900">PIN {b.sitePincode}</span>
                        ) : (
                          <span className="rounded-md bg-slate-200 px-2 py-1 font-medium text-slate-600">No PIN</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {routeCol !== 'Unassigned' && colOrders.length > 0 && <div><button type="button" disabled={routeActionBusy === routeCol || unverifiedCount > 0} onClick={async () => { setPaymentError(''); setRouteActionBusy(routeCol); try { await prepareRoute(routeCol, colOrders); setStatusFilter('route_reports'); } catch (error) { console.error(error); setPaymentError(error.message || 'Could not prepare the route.'); } finally { setRouteActionBusy(''); } }} className="w-full rounded-lg bg-[#16A36A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#15803d] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500">{routeActionBusy === routeCol ? 'Preparing...' : 'Route done'}</button>{unverifiedCount > 0 && <p className="mt-2 text-xs text-rose-700">Accounts must verify {unverifiedCount} {unverifiedCount === 1 ? 'order' : 'orders'} before this route can be completed.</p>}</div>}
              </div>
            );
          })}
        </section>
      )}

      {isRouteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Route Setting</h3>
              <button type="button" onClick={() => setIsRouteModalOpen(false)} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleAddRoute} className="flex gap-2">
              <input
                type="text"
                placeholder="Add route place (e.g. Palakkad)"
                value={newRouteName}
                onChange={(e) => setNewRouteName(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button type="submit" className="rounded-xl bg-[#071D35] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Add</button>
            </form>
            <div className="flex flex-wrap gap-2">
              {routes.map((r) => (
                <span key={r} className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {r}
                  <button
                    type="button"
                    onClick={() => handleDeleteRoute(r)}
                    aria-label={`Delete ${r}`}
                    className="rounded-full p-0.5 text-blue-500 hover:bg-blue-200 hover:text-blue-900 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      </>}
    </div>
  );
}
