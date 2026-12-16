import React, { useState, useEffect } from 'react';
import Modal from './Modal';

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm action',
  description,
  recordName,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  requireReason = false,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter a reason...',
  isSubmitting = false,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError('');
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    if (requireReason && !reason.trim()) {
      setError(`${reasonLabel} is required.`);
      return;
    }
    setError('');
    await onConfirm?.(reason.trim());
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      primaryLabel={confirmLabel}
      primaryType="button"
      onPrimary={handleConfirm}
      primaryVariant={variant}
      cancelLabel={cancelLabel}
      isSubmitting={isSubmitting}
      isDirty={requireReason && reason.trim().length > 0}
    >
      <div className="space-y-4 text-xs text-[#556070]">
        {description && <p className="leading-5 text-[#10172A]">{description}</p>}
        {recordName && (
          <div className="rounded-[10px] border border-[#D5DAE3] bg-[#F6F7F9] px-3.5 py-2.5 font-semibold text-[#10172A]">
            {recordName}
          </div>
        )}
        {requireReason && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#10172A]">
              {reasonLabel} <span className="text-[#B4123C]">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder={reasonPlaceholder}
              className="w-full rounded-[10px] border border-[#D5DAE3] bg-white px-3 py-2.5 text-xs text-[#10172A] focus:border-[#1D63D8] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]/20"
            />
            {error && <p className="mt-1 text-[11px] font-medium text-[#B4123C]">{error}</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
