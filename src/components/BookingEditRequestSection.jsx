import React, { useState } from 'react';
import { Lock, CheckCircle2, XCircle, Clock, Edit3, Send } from 'lucide-react';
import { STARK_DOOR_CATALOG, getModelVariants } from '../doorCatalog';
import {
  requestBookingEdit,
  respondToBookingEditRequest,
  applyBookingEdit
} from '../firestoreService';

export default function BookingEditRequestSection({ booking, currentUser, onEditBooking }) {
  const [reason, setReason] = useState('');
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const getInitialFields = (b) => {
    const firstLine = Array.isArray(b?.lines) && b.lines.length > 0 ? b.lines[0] : {};
    return {
      doorModel: firstLine.model || b?.doorModel || '',
      doorHand: firstLine.hand || b?.doorHand || 'LH',
      size: firstLine.size || firstLine.sizeVariant || b?.size || '',
      category: firstLine.category || b?.category || 'Standard',
      otherProductType: firstLine.otherProductType || b?.otherProductType || '',
      quantity: firstLine.quantity || b?.totalQuantity || 1,
      bookingDate: b?.bookingDate || '',
      requiredByDate: b?.requiredBy || b?.requiredByDate || '',
      customerName: b?.customerName || '',
      siteAddress: b?.deliveryAddress || b?.customerAddress || b?.siteAddress || '',
      phoneNumber: b?.phoneNumber || b?.customerPhone || '',
      pincode: b?.pincode || '',
      notes: b?.notes || ''
    };
  };

  const [editFields, setEditFields] = useState(() => getInitialFields(booking));

  if (!booking) return null;

  const isDispatchedOrDelivered =
    booking.status === 'Dispatched' || booking.status === 'Delivered';

  const userDept = (currentUser?.department || currentUser?.departmentId || '').toLowerCase();
  const userRole = (currentUser?.role || '').toLowerCase();
  const userName = currentUser?.fullName || currentUser?.name || 'Staff';
  const userId = currentUser?.id || currentUser?.uid || 'system';

  const isSales =
    userDept === 'sales' ||
    ['cso', 'ssm', 'asm', 'sales coordinator', 'sales executive', 'executive director', 'director operations'].includes(userRole);
  const isAccounts = userDept === 'accounts' || userRole.includes('account');
  const isQc = userDept === 'qc' || userRole.includes('qc') || userRole.includes('quality');

  const req = booking.editRequest;
  const reqStatus = req?.status; // 'pending' | 'approved' | 'rejected' | 'completed'

  const handleRequestEdit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please enter a reason for the edit request.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await requestBookingEdit(booking.id, {
        requestedBy: userName,
        requestedById: userId,
        reason: reason.trim()
      });
      setReason('');
      setShowRequestForm(false);
    } catch (err) {
      setError(err.message || 'Failed to submit edit request');
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (dept, decision) => {
    setBusy(true);
    setError('');
    try {
      await respondToBookingEditRequest(booking.id, dept, decision, userName);
    } catch (err) {
      setError(err.message || 'Failed to update approval');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const existingLines = Array.isArray(booking.lines) && booking.lines.length > 0
        ? [...booking.lines]
        : [{}];
      existingLines[0] = {
        ...existingLines[0],
        model: editFields.doorModel,
        hand: editFields.doorHand,
        size: editFields.size,
        category: editFields.category,
        otherProductType: editFields.otherProductType,
        quantity: Number(editFields.quantity) || 1
      };
      await applyBookingEdit(
        booking.id,
        {
          ...editFields,
          totalQuantity: Number(editFields.quantity) || 1,
          requiredBy: editFields.requiredByDate,
          deliveryAddress: editFields.siteAddress,
          customerAddress: editFields.siteAddress,
          lines: existingLines
        },
        userName
      );
      setShowEditForm(false);
    } catch (err) {
      setError(err.message || 'Failed to save booking changes');
    } finally {
      setBusy(false);
    }
  };

  const renderBadge = (state) => {
    if (state === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
          <CheckCircle2 className="w-3 h-3" /> Accepted
        </span>
      );
    }
    if (state === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
          <XCircle className="w-3 h-3" /> Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
        <Clock className="w-3 h-3" /> Pending
      </span>
    );
  };

  return (
    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-600" />
          <p className="font-bold text-slate-900 text-xs">Order Edit Approval (Accounts & QC)</p>
        </div>
        {isDispatchedOrDelivered && (
          <span className="text-[10px] font-semibold text-slate-400">Locked after dispatch</span>
        )}
      </div>

      {error && (
        <p className="text-[11px] text-rose-600 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200">
          {error}
        </p>
      )}

      {/* Active Pending / Approved / Rejected Request Status */}
      {req && reqStatus !== 'completed' && (
        <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700">
              Requested by {req.requestedBy}
            </span>
            <span className="text-slate-400">
              {req.requestedAt ? new Date(req.requestedAt).toLocaleDateString() : ''}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg">
            Reason: {req.reason}
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-700">Accounts</span>
              {renderBadge(req.accountsApproval)}
            </div>
            <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
              <span className="text-[11px] font-semibold text-slate-700">QC</span>
              {renderBadge(req.qcApproval)}
            </div>
          </div>

          {/* Accounts / QC Action Buttons */}
          {reqStatus === 'pending' && isAccounts && req.accountsApproval === 'pending' && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRespond('accounts', 'approved')}
                className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                Accept (Accounts)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRespond('accounts', 'rejected')}
                className="flex-1 py-1.5 px-3 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 disabled:opacity-50"
              >
                Reject
              </button>
            </div>
          )}

          {reqStatus === 'pending' && isQc && req.qcApproval === 'pending' && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRespond('qc', 'approved')}
                className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                Accept (QC)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRespond('qc', 'rejected')}
                className="flex-1 py-1.5 px-3 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 disabled:opacity-50"
              >
                Reject
              </button>
            </div>
          )}

          {/* Sales Edit Button once BOTH Accounts & QC accept */}
          {reqStatus === 'approved' && isSales && !isDispatchedOrDelivered && !showEditForm && (
            <button
              type="button"
              onClick={() => {
                if (onEditBooking) {
                  onEditBooking(booking);
                  return;
                }
                setEditFields(getInitialFields(booking));
                setShowEditForm(true);
              }}
              className="w-full py-2 px-3 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-indigo-700"
            >
              <Edit3 className="w-3.5 h-3.5" /> Both Accepted — Edit Order Now
            </button>
          )}
        </div>
      )}

      {/* Sales: Separate Centered Edit Modal */}
      {showEditForm && reqStatus === 'approved' && isSales && !isDispatchedOrDelivered && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="font-bold text-slate-900 text-sm">Edit Booked Order</p>
                <p className="text-[11px] text-slate-500">{booking.dealerName} · ID: {booking.id?.slice(0, 8)}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditForm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Booking Date</label>
                <input
                  type="date"
                  value={editFields.bookingDate}
                  onChange={e => setEditFields({ ...editFields, bookingDate: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Required-By Date *</label>
                <input
                  type="date"
                  value={editFields.requiredByDate}
                  onChange={e => setEditFields({ ...editFields, requiredByDate: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Door #1</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">Production Active</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">STARK Door Model</label>
                  <select
                    value={editFields.doorModel}
                    onChange={e => {
                      const newModel = e.target.value;
                      const variants = getModelVariants(newModel);
                      setEditFields({
                        ...editFields,
                        doorModel: newModel,
                        size: variants[0]?.size || editFields.size
                      });
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    {STARK_DOOR_CATALOG.map(d => (
                      <option key={d.model} value={d.model}>{d.model}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Door Hand</label>
                  <select
                    value={editFields.doorHand}
                    onChange={e => setEditFields({ ...editFields, doorHand: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="LH">LH (Left Hand)</option>
                    <option value="RH">RH (Right Hand)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Quantity (Doors)</label>
                  <input
                    type="number"
                    min={1}
                    value={editFields.quantity}
                    onChange={e => setEditFields({ ...editFields, quantity: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Size & Category Specification (Filtered for {editFields.doorModel})</label>
                <select
                  value={editFields.size}
                  onChange={e => setEditFields({ ...editFields, size: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {(getModelVariants(editFields.doorModel).length > 0
                    ? getModelVariants(editFields.doorModel)
                    : [{ size: editFields.size || '2050X880X70X5" SL' }]
                  ).map(v => (
                    <option key={v.size} value={v.size}>{v.size}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Category</label>
                  <select
                    value={editFields.category}
                    onChange={e => setEditFields({ ...editFields, category: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    {['Standard', 'Premium', 'Double Door', 'Fire Rated', 'Acoustic', 'Eco', 'Custom', 'Other Product'].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Other Product</label>
                  <select
                    value={editFields.otherProductType}
                    onChange={e => setEditFields({ ...editFields, otherProductType: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="">None</option>
                    <option value="Hawai">Hawai</option>
                    <option value="Second Hand">Second Hand</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Customer Name</label>
                <input
                  type="text"
                  value={editFields.customerName}
                  onChange={e => setEditFields({ ...editFields, customerName: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Phone Number</label>
                <input
                  type="text"
                  value={editFields.phoneNumber}
                  onChange={e => setEditFields({ ...editFields, phoneNumber: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Site / Customer Address</label>
                <input
                  type="text"
                  value={editFields.siteAddress}
                  onChange={e => setEditFields({ ...editFields, siteAddress: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Pincode</label>
                <input
                  type="text"
                  value={editFields.pincode}
                  onChange={e => setEditFields({ ...editFields, pincode: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => setShowEditForm(false)}
                className="py-2 px-4 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sales: Request Edit Button */}
      {isSales && !isDispatchedOrDelivered && (!req || reqStatus === 'completed' || reqStatus === 'rejected') && (
        <>
          {!showRequestForm ? (
            <button
              type="button"
              onClick={() => setShowRequestForm(true)}
              className="w-full py-2 px-3 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-100"
            >
              <Edit3 className="w-3.5 h-3.5" /> Request Edit (Needs Accounts & QC Approval)
            </button>
          ) : (
            <form onSubmit={handleRequestEdit} className="space-y-2">
              <textarea
                rows={2}
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder="What needs to be edited and why?"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-800 disabled:opacity-50"
                >
                  <Send className="w-3 h-3" /> {busy ? 'Sending...' : 'Send to Accounts & QC'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowRequestForm(false)}
                  className="py-1.5 px-3 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
