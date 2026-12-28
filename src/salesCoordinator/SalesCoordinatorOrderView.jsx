import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Package,
  Plus,
  Send,
  Trash2
} from 'lucide-react';
import { db } from '../firebase';
import { subscribeToDealers, subscribeToDoorCatalog } from '../firestoreService';
import { getTodayDateString } from '../dateUtils';

const FALLBACK_MODELS = [
  {
    id: 'm_royal',
    name: 'Stark Royal Steel',
    category: 'Main Door',
    sizes: ['84x36', '84x42', '96x42'],
    frames: ['Single Rebate', 'Double Rebate'],
    hinges: ['3D Heavy Duty', 'Concealed SS'],
    handles: ['Bar Handle', 'Fridge Handle', 'Smart Lock'],
    accessories: ['Peephole', 'Safety Chain', 'Door Stopper'],
    stock: 24,
    photoUrl: ''
  },
  {
    id: 'm_classic',
    name: 'Stark Classic Shield',
    category: 'Bedroom Door',
    sizes: ['81x32', '84x36'],
    frames: ['Single Rebate'],
    hinges: ['SS Butt Hinge'],
    handles: ['Bar Handle', 'Smart Lock'],
    accessories: ['Door Stopper', 'Tower Bolt'],
    stock: 15,
    photoUrl: ''
  }
];

function createEmptyLine(models) {
  const first = models[0] || FALLBACK_MODELS[0];
  return {
    category: first.category || 'Main Door',
    modelId: first.id,
    size: first.sizes?.[0] || '',
    frame: first.frames?.[0] || '',
    hinges: first.hinges?.[0] || '',
    openingSide: '',
    handle: first.handles?.[0] || '',
    accessories: [],
    quantity: 1
  };
}

export default function SalesCoordinatorOrderView({ currentUser }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const userRegion = String(currentUser?.region || currentUser?.state || '').trim().toLowerCase();

  const [dealers, setDealers] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);

  const [dealerId, setDealerId] = useState('');
  const [lines, setLines] = useState([createEmptyLine(FALLBACK_MODELS)]);
  const [deliverTo, setDeliverTo] = useState('showroom');
  const [consigneeName, setConsigneeName] = useState('');
  const [consigneeAddress, setConsigneeAddress] = useState('');
  const [consigneePin, setConsigneePin] = useState('');
  const [consigneePhone, setConsigneePhone] = useState('');
  const [notes, setNotes] = useState('');
  const [showSummary, setShowSummary] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsub = subscribeToDealers((list) => {
      const all = list || [];
      const scoped = userRegion
        ? all.filter((d) =>
            String(d.region || d.state || d.district || '').toLowerCase().includes(userRegion) ||
            String(d.coordinatorId || '') === uid
          )
        : all;
      setDealers(scoped.length > 0 ? scoped : all);
    }, currentUser);
    return () => unsub?.();
  }, [currentUser, userRegion, uid]);

  useEffect(() => {
    const unsub = subscribeToDoorCatalog((items) => {
      if (items && items.length > 0) {
        setCatalog(items);
      }
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'dealerBookings'), where('createdByUid', '==', uid));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(b.bookingDate || '').localeCompare(String(a.bookingDate || '')));
      setRecentOrders(list.slice(0, 10));
    });
    return () => unsub();
  }, [uid]);

  const models = useMemo(() => (catalog.length > 0 ? catalog : FALLBACK_MODELS), [catalog]);
  const categories = useMemo(() => Array.from(new Set(models.map((m) => m.category || 'Main Door'))), [models]);
  const selectedDealer = useMemo(() => dealers.find((d) => String(d.id) === String(dealerId)), [dealers, dealerId]);

  const updateLine = (idx, patch) => {
    setLines((prev) => prev.map((line, i) => (i === idx ? { ...line, ...patch } : line)));
  };

  const validateOrder = () => {
    if (!dealerId) return 'Please select a dealer.';
    for (let i = 0; i < lines.length; i += 1) {
      const l = lines[i];
      if (!l.modelId || !l.size || !l.frame || !l.hinges || !l.handle) {
        return `Door #${i + 1}: Please complete all required product selections.`;
      }
      if (!l.openingSide) {
        return `Door #${i + 1}: Opening side (Left or Right) is compulsory.`;
      }
      if (!l.quantity || Number(l.quantity) < 1) {
        return `Door #${i + 1}: Quantity must be at least 1.`;
      }
    }
    if (deliverTo === 'consignee') {
      if (!consigneeName.trim() || !consigneeAddress.trim()) {
        return 'Consignee name and address are required.';
      }
      if (!/^\d{6}$/.test(consigneePin.trim())) {
        return 'Consignee PIN code must be exactly 6 digits.';
      }
      if (!/^\d{10}$/.test(consigneePhone.trim())) {
        return 'Consignee mobile number must be exactly 10 digits.';
      }
    }
    return '';
  };

  const handlePreview = (e) => {
    e.preventDefault();
    const err = validateOrder();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg('');
    setShowSummary(true);
  };

  const handleSubmitOrder = async () => {
    const err = validateOrder();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const totalQuantity = lines.reduce((s, l) => s + Number(l.quantity || 0), 0);
      const orderNumber = `ORD-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      await addDoc(collection(db, 'dealerBookings'), {
        bookingNumber: orderNumber,
        bookingDate: today,
        createdByUid: uid,
        coordinatorName: currentUser?.fullName || currentUser?.name || 'Sales Coordinator',
        dealerId: String(selectedDealer.id),
        dealerName: selectedDealer.dealerName || selectedDealer.name || 'Dealer',
        showroomAddress: selectedDealer.address || selectedDealer.showroomAddress || '',
        deliverTo,
        consignee: deliverTo === 'consignee'
          ? {
              name: consigneeName.trim(),
              address: consigneeAddress.trim(),
              pinCode: consigneePin.trim(),
              phone: consigneePhone.trim()
            }
          : null,
        lines: lines.map((l) => {
          const m = models.find((x) => x.id === l.modelId);
          return {
            ...l,
            modelName: m?.name || l.modelId,
            quantity: Number(l.quantity)
          };
        }),
        totalQuantity,
        notes: notes.trim() || null,
        status: 'Pending Approval',
        teamHandover: {
          transport: { status: 'pending', acceptedAt: null },
          accounts: { status: 'pending', acceptedAt: null },
          warehouse: { status: 'pending', acceptedAt: null }
        },
        createdAt: serverTimestamp()
      });

      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', `${uid}_${today}`),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            enter_orders: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `Order ${orderNumber} handed to Transport, Accounts & Warehouse`
            }
          }
        },
        { merge: true }
      );

      setShowSummary(false);
      setLines([createEmptyLine(models)]);
      setNotes('');
    } catch (e) {
      setErrorMsg(e.message || 'Failed to submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Order Entry & 3-Team Handover</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            One submission sends the order simultaneously to Transport, Accounts, and Warehouse.
          </p>
        </div>
        <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
          {today}
        </span>
      </header>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <AlertTriangle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handlePreview} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Dealer *</label>
            <select
              value={dealerId}
              onChange={(e) => setDealerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Select dealer...</option>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.dealerName || d.name} ({d.district || d.region || 'Region'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Deliver To *</label>
            <div className="flex gap-2">
              {[
                ['showroom', 'Dealer Showroom'],
                ['consignee', 'Consignee']
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDeliverTo(id)}
                  className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                    deliverTo === id ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {deliverTo === 'showroom' && selectedDealer && (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <strong>Showroom Address:</strong> {selectedDealer.address || selectedDealer.showroomAddress || 'On file'}
          </div>
        )}

        {deliverTo === 'consignee' && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <input
              type="text"
              value={consigneeName}
              onChange={(e) => setConsigneeName(e.target.value)}
              placeholder="Consignee Name *"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={consigneePhone}
              onChange={(e) => setConsigneePhone(e.target.value)}
              placeholder="10-digit Mobile *"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={consigneeAddress}
              onChange={(e) => setConsigneeAddress(e.target.value)}
              placeholder="Consignee Address *"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={consigneePin}
              onChange={(e) => setConsigneePin(e.target.value)}
              placeholder="6-digit PIN Code *"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>
        )}

        {/* Door Lines */}
        <div className="space-y-3">
          {lines.map((line, idx) => {
            const catModels = models.filter((m) => (m.category || 'Main Door') === line.category);
            const activeModel = models.find((m) => m.id === line.modelId) || catModels[0] || models[0];
            const stock = Number(activeModel?.stock ?? 10);
            const lowStock = Number(line.quantity) > stock;

            return (
              <div key={idx} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Door #{idx + 1}</span>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category *</label>
                    <select
                      value={line.category}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        const firstModel = models.find((m) => (m.category || 'Main Door') === nextCat) || models[0];
                        updateLine(idx, {
                          category: nextCat,
                          modelId: firstModel.id,
                          size: firstModel.sizes?.[0] || '',
                          frame: firstModel.frames?.[0] || '',
                          hinges: firstModel.hinges?.[0] || '',
                          handle: firstModel.handles?.[0] || ''
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Model *</label>
                    <select
                      value={line.modelId}
                      onChange={(e) => {
                        const m = models.find((x) => x.id === e.target.value) || activeModel;
                        updateLine(idx, {
                          modelId: m.id,
                          size: m.sizes?.[0] || '',
                          frame: m.frames?.[0] || '',
                          hinges: m.hinges?.[0] || '',
                          handle: m.handles?.[0] || ''
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      {catModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Size *</label>
                    <select
                      value={line.size}
                      onChange={(e) => updateLine(idx, { size: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      {(activeModel?.sizes || []).map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Opening Side *</label>
                    <div className="flex gap-1.5">
                      {['Left', 'Right'].map((side) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() => updateLine(idx, { openingSide: side })}
                          className={`flex-1 rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
                            line.openingSide === side ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {side}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Frame *</label>
                    <select
                      value={line.frame}
                      onChange={(e) => updateLine(idx, { frame: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      {(activeModel?.frames || []).map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Hinges *</label>
                    <select
                      value={line.hinges}
                      onChange={(e) => updateLine(idx, { hinges: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      {(activeModel?.hinges || []).map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Handle / Lock *</label>
                    <select
                      value={line.handle}
                      onChange={(e) => updateLine(idx, { handle: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      {(activeModel?.handles || []).map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Quantity * <span className="text-slate-400">(Stock: {stock})</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                      className={`w-full rounded-lg border px-2 py-1.5 text-xs ${
                        lowStock ? 'border-amber-400 bg-amber-50' : 'border-slate-300'
                      }`}
                    />
                  </div>
                </div>
                {lowStock && (
                  <p className="text-[11px] font-semibold text-amber-700">
                    Warning: Requested quantity ({line.quantity}) exceeds available stock ({stock}).
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setLines((prev) => [...prev, createEmptyLine(models)])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Plus size={14} /> Add Another Door
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
          >
            <Eye size={14} /> Review Summary & Submit
          </button>
        </div>
      </form>

      {/* Live 3-Team Handover Status */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <Package size={16} className="text-[#1D63D8]" />
          <h2 className="text-sm font-bold text-slate-900">Recent Orders — 3-Team Handover Status</h2>
        </div>
        {recentOrders.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {recentOrders.map((ord) => {
              const th = ord.teamHandover || {};
              return (
                <div key={ord.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">
                      {ord.bookingNumber || ord.id.slice(0, 8)} · {ord.dealerName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ord.totalQuantity || 0} Doors · {ord.bookingDate}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['transport', 'accounts', 'warehouse'].map((team) => {
                      const st = th[team]?.status || 'pending';
                      const ok = st === 'accepted' || st === 'cleared' || st === 'ready';
                      return (
                        <span
                          key={team}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize ${
                            ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {ok && <CheckCircle2 size={10} />}
                          {team}: {st}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No orders submitted yet.</p>
        )}
      </section>

      {/* Summary Modal */}
      {showSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">Confirm Order Summary</h3>
            <p className="text-xs text-slate-500">
              Read this summary back to <strong>{selectedDealer?.dealerName || selectedDealer?.name}</strong> before submitting.
            </p>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 p-3 text-xs">
              {lines.map((l, i) => {
                const m = models.find((x) => x.id === l.modelId);
                return (
                  <div key={i} className="py-2">
                    <div className="font-bold text-slate-900">
                      Door #{i + 1}: {m?.name} ({l.size}) — {l.openingSide} Opening
                    </div>
                    <div className="text-slate-600">
                      Frame: {l.frame} · Hinges: {l.hinges} · Handle: {l.handle} · Qty: {l.quantity}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSummary(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitOrder}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
              >
                <Send size={13} /> {submitting ? 'Submitting...' : 'Submit to All 3 Teams'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
