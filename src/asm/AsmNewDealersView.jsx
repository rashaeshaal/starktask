import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  PhoneCall,
  Plus,
  UserPlus,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { STARK_DEALER_DIRECTORY } from '../dealerDirectory';
import { getTodayDateString } from '../dateUtils';

const STAGES = ['Added', 'Approved', 'First order', 'Repeat order', 'Regular dealer'];

export default function AsmNewDealersView({ currentUser, dealers: propDealers = [], employees = [] }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const isApprover = ['ssm', 'cso', 'chief sales officer', 'gm', 'general manager', 'md', 'managing director', 'admin'].some((r) =>
    String(currentUser?.role || '').toLowerCase().includes(r)
  );

  const [newDealers, setNewDealers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [gstReason, setGstReason] = useState('');
  const [products, setProducts] = useState('Main Door, Bedroom Door');
  const [paymentDays, setPaymentDays] = useState('30');
  const [creditLimit, setCreditLimit] = useState('500000');
  const [coordinatorId, setCoordinatorId] = useState('');
  const [otherBrands, setOtherBrands] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'newDealers'));
    const unsub = onSnapshot(q, (snap) => {
      setNewDealers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  const existingDealers = useMemo(
    () => (propDealers.length > 0 ? propDealers : STARK_DEALER_DIRECTORY),
    [propDealers]
  );

  const coordinators = useMemo(
    () => employees.filter((e) => String(e.role || '').toLowerCase().includes('sales coordinator')),
    [employees]
  );

  const duplicateWarning = useMemo(() => {
    const p = phone.replace(/\D/g, '');
    const g = gstNumber.trim().toUpperCase();
    if (p.length >= 10) {
      const matchPhone = [...existingDealers, ...newDealers].find(
        (d) => String(d.phone || d.mobile || '').replace(/\D/g, '').endsWith(p.slice(-10))
      );
      if (matchPhone) return `Warning: Phone number already belongs to ${matchPhone.dealerName || matchPhone.shopName || matchPhone.name}.`;
    }
    if (g.length >= 5) {
      const matchGst = [...existingDealers, ...newDealers].find(
        (d) => String(d.gstNumber || '').trim().toUpperCase() === g
      );
      if (matchGst) return `Warning: GST number already belongs to ${matchGst.dealerName || matchGst.shopName || matchGst.name}.`;
    }
    return '';
  }, [phone, gstNumber, existingDealers, newDealers]);

  const handleAddDealer = async (e) => {
    e.preventDefault();
    if (!shopName.trim() || !ownerName.trim() || !/^\d{10}$/.test(phone.replace(/\D/g, '').slice(-10))) return;
    if (!gstNumber.trim() && !gstReason.trim()) return;
    setSaving(true);
    try {
      const coord = coordinators.find((c) => String(c.uid || c.id || c.employeeId) === coordinatorId);
      await addDoc(collection(db, 'newDealers'), {
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        address: address.trim(),
        district: district.trim(),
        pinCode: pinCode.trim(),
        gstNumber: gstNumber.trim() || null,
        gstReason: gstReason.trim() || null,
        productsOfInterest: products.trim(),
        paymentDays: Number(paymentDays || 30),
        creditLimit: Number(creditLimit || 0),
        coordinatorId,
        coordinatorName: coord?.fullName || coord?.name || 'Unassigned',
        otherBrands: otherBrands.trim() || null,
        stage: 'Added',
        approved: false,
        callsCount: 0,
        addedByUid: uid,
        addedByName: currentUser?.fullName || currentUser?.name || 'ASM',
        addedDate: today,
        createdAt: serverTimestamp()
      });
      setShowForm(false);
      setShopName('');
      setOwnerName('');
      setPhone('');
      setWhatsapp('');
      setAddress('');
      setDistrict('');
      setPinCode('');
      setGstNumber('');
      setGstReason('');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (d) => {
    await updateDoc(doc(db, 'newDealers', d.id), {
      approved: true,
      stage: d.stage === 'Added' ? 'Approved' : d.stage,
      approvedAt: serverTimestamp(),
      approvedBy: currentUser?.fullName || currentUser?.name || 'Management'
    });
  };

  const handleLogFollowUp = async (d) => {
    await updateDoc(doc(db, 'newDealers', d.id), {
      callsCount: Number(d.callsCount || 0) + 1,
      lastCalledDate: today
    });
    await setDoc(
      doc(db, 'asmDutyLogs', `${uid}_${today}`),
      {
        uid,
        date: today,
        updatedAt: serverTimestamp(),
        duties: {
          asm_new_dealer_calls: {
            status: 'completed',
            completedAt: serverTimestamp(),
            proofSummary: `Follow-up call logged for ${d.shopName}`
          }
        }
      },
      { merge: true }
    );
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">New Dealers & 90-Day Follow-up</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Add new dealers, check for duplicates, and track onboarding stages.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
        >
          <Plus size={14} /> Add New Dealer
        </button>
      </header>

      <div className="space-y-2.5">
        {newDealers.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <UserPlus size={15} className="text-[#1D63D8]" />
                <span className="text-sm font-bold text-slate-900">{d.shopName}</span>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                  {d.stage || 'Added'}
                </span>
                {d.approved && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    <CheckCircle2 size={10} /> Approved
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Owner: {d.ownerName} · {d.phone} · {d.district} ({d.pinCode}) · Coordinator: {d.coordinatorName}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Calls: {d.callsCount || 0} · Payment: {d.paymentDays}d · Credit: ₹{Number(d.creditLimit || 0).toLocaleString()}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isApprover && !d.approved && (
                <button
                  type="button"
                  onClick={() => handleApprove(d)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Approve
                </button>
              )}
              <button
                type="button"
                onClick={() => handleLogFollowUp(d)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <PhoneCall size={13} /> Log Follow-up
              </button>
            </div>
          </div>
        ))}
        {newDealers.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">
            No new dealers added yet.
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleAddDealer} className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Add New Dealer</h3>
              <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {duplicateWarning && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{duplicateWarning}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
              <input required value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Shop Name *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Owner Name *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (10 digits) *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="WhatsApp Number" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address *" className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2" />
              <input required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="District *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input required value={pinCode} onChange={(e) => setPinCode(e.target.value)} placeholder="PIN Code (6 digits) *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} placeholder="GST Number" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input value={gstReason} onChange={(e) => setGstReason(e.target.value)} placeholder="Or reason if no GST" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input required value={products} onChange={(e) => setProducts(e.target.value)} placeholder="Products of interest *" className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2" />
              <input required type="number" value={paymentDays} onChange={(e) => setPaymentDays(e.target.value)} placeholder="Payment Days *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input required type="number" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="Credit Limit ₹ *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <select required value={coordinatorId} onChange={(e) => setCoordinatorId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2">
                <option value="">Assign Sales Coordinator *</option>
                {coordinators.map((c) => (
                  <option key={c.uid || c.id} value={c.uid || c.id}>{c.fullName || c.name}</option>
                ))}
              </select>
              <input value={otherBrands} onChange={(e) => setOtherBrands(e.target.value)} placeholder="Other brands sold (optional)" className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer">
                {saving ? 'Saving...' : 'Submit New Dealer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
