import React, { useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Clock, FileEdit } from 'lucide-react';
import { respondToBookingEditRequest } from './firestoreService';

export default function EditRequestsView({ bookings = [], currentUser }) {
  const [filter, setFilter] = useState('pending');
  const [busyId, setBusyId] = useState(null);

  const userDept = (currentUser?.department || currentUser?.departmentId || '').toLowerCase();
  const userRole = (currentUser?.role || '').toLowerCase();
  const userName = currentUser?.fullName || currentUser?.name || 'Staff';

  const isAccounts = userDept === 'accounts' || userRole.includes('account');
  const isQc = userDept === 'qc' || userRole.includes('qc') || userRole.includes('quality');

  const requests = useMemo(() => {
    return bookings
      .filter(b => b.editRequest && b.editRequest.status !== 'completed')
      .filter(b => {
        if (filter === 'all') return true;
        return b.editRequest.status === filter;
      });
  }, [bookings, filter]);

  const handleRespond = async (bookingId, dept, decision) => {
    setBusyId(bookingId);
    try {
      await respondToBookingEditRequest(bookingId, dept, decision, userName);
    } finally {
      setBusyId(null);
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
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Order Edit Requests</h1>
        <p className="text-xs text-slate-500">
          Sales requests to edit booked orders. Both Accounts and QC must accept before Sales can edit.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'pending', label: 'Pending' },
          { key: 'approved', label: 'Approved' },
          { key: 'rejected', label: 'Rejected' },
          { key: 'all', label: 'All' }
        ].map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
              filter === t.key
                ? 'bg-[#0b1f4b] text-white border-[#0b1f4b]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <FileEdit className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-900">No edit requests</p>
          <p className="text-xs text-slate-500">No order edit requests match this filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map(b => {
            const req = b.editRequest;
            const isBusy = busyId === b.id;
            return (
              <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{b.dealerName}</h3>
                    <p className="text-[11px] text-slate-500">
                      Booking ID: {b.id?.slice(0, 8)} · Requested by {req.requestedBy}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {req.requestedAt ? new Date(req.requestedAt).toLocaleDateString() : ''}
                  </span>
                </div>

                <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  Reason: {req.reason}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl">
                    <span className="text-xs font-semibold text-slate-700">Accounts</span>
                    {renderBadge(req.accountsApproval)}
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl">
                    <span className="text-xs font-semibold text-slate-700">QC</span>
                    {renderBadge(req.qcApproval)}
                  </div>
                </div>

                {req.status === 'pending' && isAccounts && req.accountsApproval === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRespond(b.id, 'accounts', 'approved')}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Accept (Accounts)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRespond(b.id, 'accounts', 'rejected')}
                      className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}

                {req.status === 'pending' && isQc && req.qcApproval === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRespond(b.id, 'qc', 'approved')}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Accept (QC)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRespond(b.id, 'qc', 'rejected')}
                      className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
