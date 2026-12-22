import React, { useEffect, useRef } from 'react';
import { X, CheckCircle2, AlertCircle } from 'lucide-react';
import { ENTERPRISE_EMPLOYEE_DIRECTORY } from '../employeeDirectory';

const SALES_TEAM_MEMBERS = ENTERPRISE_EMPLOYEE_DIRECTORY.filter(
  e => String(e.department || e.departmentId || '').toLowerCase() === 'sales'
);

export function ModalShell({ open, onClose, title, subtitle, children, footer, maxWidth = 'max-w-lg' }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const firstInput = dialogRef.current?.querySelector('input, select, textarea, button');
    firstInput?.focus();
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`bg-white ${maxWidth} w-full max-h-[90vh] rounded-[12px] border border-[#E2E8F0] flex flex-col overflow-hidden`}
      >
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-[16px] font-bold text-[#0F172A]">{title}</h3>
            {subtitle && <p className="text-[12px] text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-[8px] text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 text-[14px] text-[#0F172A]">
          {children}
        </div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F4F7FB] flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function AddDoorModal({
  open,
  onClose,
  onSubmit,
  modelCode,
  setModelCode,
  category,
  setCategory,
  defaultSize,
  setDefaultSize,
  allCategories,
  saving
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Add door model"
      subtitle="Add a new door model to the catalog"
      maxWidth="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="add-door-form"
            disabled={saving}
            className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            {saving ? 'Saving...' : 'Save door model'}
          </button>
        </>
      }
    >
      <form id="add-door-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">
            Model code *
          </label>
          <input
            type="text"
            required
            value={modelCode}
            onChange={(e) => setModelCode(e.target.value)}
            placeholder="e.g. SRK 505"
            className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">
            Category
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            {allCategories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">
            Default size variant
          </label>
          <input
            type="text"
            value={defaultSize}
            onChange={(e) => setDefaultSize(e.target.value)}
            className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          />
        </div>
      </form>
    </ModalShell>
  );
}

export function ViewDealerModal({ dealer, onClose }) {
  const val = (v) => (v && String(v).trim() ? v : <span className="text-[#64748B] font-normal">Not added</span>);
  return (
    <ModalShell
      open={Boolean(dealer)}
      onClose={onClose}
      title="Dealer details"
      subtitle={dealer?.['Customer Name'] || dealer?.name || ''}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
        >
          Close
        </button>
      }
    >
      {dealer && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><span className="text-[12px] text-[#64748B] block">Customer name</span><span className="font-semibold">{val(dealer['Customer Name'] || dealer.name)}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">Phone</span><span className="font-semibold">{val(dealer['Phone'] || dealer.phone)}</span></div>
          <div className="sm:col-span-2"><span className="text-[12px] text-[#64748B] block">Address</span><span className="font-semibold">{val(dealer['Address'] || dealer.address)}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">Shop name</span><span className="font-semibold">{val(dealer['Shop Name'] || dealer.name)}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">Customer type</span><span className="font-semibold">{val(dealer['Customer Type'] || dealer.region)}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">Type</span><span className="font-semibold">{val(dealer['Type'] || 'Dealer')}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">Sales person</span><span className="font-semibold">{val(dealer['Sales Person'] || dealer.assignedStaff || dealer.assignedTo)}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">Status</span><span className="font-semibold">{val(dealer['Status'] || dealer.status || 'Active')}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">State</span><span className="font-semibold">{val(dealer['State'] || dealer.state || dealer.region)}</span></div>
          <div><span className="text-[12px] text-[#64748B] block">District</span><span className="font-semibold">{val(dealer['District'] || dealer.district)}</span></div>
        </div>
      )}
    </ModalShell>
  );
}

export function EditDealerModal({ dealer, setDealer, onClose, onSubmit }) {
  return (
    <ModalShell
      open={Boolean(dealer)}
      onClose={onClose}
      title="Edit dealer"
      subtitle={dealer?.['Customer Name'] || dealer?.name || ''}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-dealer-form"
            className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            Save changes
          </button>
        </>
      }
    >
      {dealer && (
        <form id="edit-dealer-form" onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Customer name</label>
            <input type="text" value={dealer['Customer Name']} onChange={e => setDealer({ ...dealer, 'Customer Name': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Phone</label>
            <input type="text" value={dealer['Phone']} onChange={e => setDealer({ ...dealer, 'Phone': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Address</label>
            <input type="text" value={dealer['Address']} onChange={e => setDealer({ ...dealer, 'Address': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Shop name</label>
            <input type="text" value={dealer['Shop Name']} onChange={e => setDealer({ ...dealer, 'Shop Name': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">State</label>
            <input type="text" value={dealer['State']} onChange={e => setDealer({ ...dealer, 'State': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">District</label>
            <input type="text" value={dealer['District']} onChange={e => setDealer({ ...dealer, 'District': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Sales person</label>
            <select
              value={dealer['Sales Person'] || ''}
              onChange={e => setDealer({ ...dealer, 'Sales Person': e.target.value, assignedStaff: e.target.value })}
              className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
            >
              <option value="">Select sales person</option>
              {SALES_TEAM_MEMBERS.map(emp => {
                const name = emp.fullName || emp.name;
                return (
                  <option key={emp.id || name} value={name}>
                    {name} ({emp.role || emp.designation})
                  </option>
                );
              })}
            </select>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

export function AddDealerModal({ open, onClose, newDealer, setNewDealer, onSubmit }) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Add dealer"
      subtitle="Add a new dealer to the directory"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="add-dealer-form"
            className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            Save dealer
          </button>
        </>
      }
    >
      <form id="add-dealer-form" onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Customer name *</label>
          <input type="text" required value={newDealer['Customer Name']} onChange={e => setNewDealer({ ...newDealer, 'Customer Name': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Phone</label>
          <input type="text" value={newDealer['Phone']} onChange={e => setNewDealer({ ...newDealer, 'Phone': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Address</label>
          <input type="text" value={newDealer['Address']} onChange={e => setNewDealer({ ...newDealer, 'Address': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Shop name</label>
          <input type="text" value={newDealer['Shop Name']} onChange={e => setNewDealer({ ...newDealer, 'Shop Name': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Customer type</label>
          <input type="text" value={newDealer['Customer Type']} onChange={e => setNewDealer({ ...newDealer, 'Customer Type': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Type</label>
          <input type="text" value={newDealer['Type']} onChange={e => setNewDealer({ ...newDealer, 'Type': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">State</label>
          <input type="text" value={newDealer['State']} onChange={e => setNewDealer({ ...newDealer, 'State': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">District</label>
          <input type="text" value={newDealer['District']} onChange={e => setNewDealer({ ...newDealer, 'District': e.target.value })} className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]" />
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Sales person</label>
          <select
            value={newDealer['Sales Person'] || ''}
            onChange={e => setNewDealer({ ...newDealer, 'Sales Person': e.target.value, assignedStaff: e.target.value })}
            className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            <option value="">Select sales person</option>
            {SALES_TEAM_MEMBERS.map(emp => {
              const name = emp.fullName || emp.name;
              return (
                <option key={emp.id || name} value={name}>
                  {name} ({emp.role || emp.designation})
                </option>
              );
            })}
          </select>
        </div>
      </form>
    </ModalShell>
  );
}

export function DealerActionReasonModal({ target, reason, setReason, busy, onClose, onSubmit }) {
  const actionLabel = target?.action ? target.action.charAt(0).toUpperCase() + target.action.slice(1) : '';
  return (
    <ModalShell
      open={Boolean(target)}
      onClose={onClose}
      title={`${actionLabel} dealer`}
      subtitle={`${target?.dealer?.['Customer Name'] || target?.dealer?.name || ''} · Sent to Director Operations`}
      maxWidth="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="dealer-action-form"
            disabled={busy || !reason.trim()}
            className={`px-4 py-2 rounded-[8px] text-white text-[13px] font-semibold disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8] ${
              target?.action === 'delete' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#152440] hover:bg-[#1D3854]'
            }`}
          >
            {busy ? 'Submitting...' : `Confirm ${target?.action || ''}`}
          </button>
        </>
      }
    >
      <form id="dealer-action-form" onSubmit={onSubmit} className="space-y-3">
        <div>
          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">
            Reason for {target?.action} *
          </label>
          <textarea
            rows={3}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Enter reason (will be sent to Director Operations)..."
            className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          />
        </div>
      </form>
    </ModalShell>
  );
}

export function ImportResultModal({ message, onClose }) {
  const isSuccess = message.startsWith('Imported');
  return (
    <ModalShell
      open={Boolean(message)}
      onClose={onClose}
      title={isSuccess ? 'Import successful' : 'Import failed'}
      maxWidth="max-w-sm"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
        >
          OK
        </button>
      }
    >
      <div className="flex items-start gap-3">
        {isSuccess ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
        )}
        <p className="text-[14px] text-[#0F172A]">{message}</p>
      </div>
    </ModalShell>
  );
}
