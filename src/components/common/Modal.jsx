import React, { useEffect, useRef } from 'react';
import { X, Loader2 } from 'lucide-react';

const WIDTH_CLASSES = {
  sm: 'sm:max-w-[400px]',
  md: 'sm:max-w-[480px]',
  lg: 'sm:max-w-[720px]',
};

export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
  primaryLabel = 'Save',
  primaryType = 'submit',
  onPrimary,
  primaryVariant = 'primary',
  cancelLabel = 'Cancel',
  isSubmitting = false,
  isDirty = false,
  formId,
  hideFooter = false,
}) {
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);

  const handleRequestClose = () => {
    if (isSubmitting) return;
    if (isDirty && !window.confirm('Discard unsaved changes?')) return;
    onClose?.();
  };

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = panel.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length) focusable[0].focus();
    }, 10);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleRequestClose();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen, isDirty, isSubmitting]);

  if (!isOpen) return null;

  const primaryCls =
    primaryVariant === 'danger'
      ? 'bg-[#B4123C] hover:bg-[#930E30] text-white'
      : 'bg-[#1D63D8] hover:bg-[#1651B5] text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1B36]/55 backdrop-blur-[2px] sm:p-4 font-['Manrope',sans-serif]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleRequestClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`flex h-full w-full flex-col bg-white text-[#10172A] shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-2xl ${WIDTH_CLASSES[size] || WIDTH_CLASSES.md}`}
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#D5DAE3] px-6 py-4">
          <div className="min-w-0">
            <h2 id="modal-title" className="text-base font-bold text-[#10172A]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#556070]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#556070] hover:bg-slate-100 hover:text-[#10172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]/40 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrolling Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {children}
        </div>

        {/* Fixed Footer */}
        {!hideFooter && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#D5DAE3] bg-[#F6F7F9] px-6 py-3.5 sm:rounded-b-2xl">
            {footer ? (
              footer
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleRequestClose}
                  disabled={isSubmitting}
                  className="h-11 rounded-[10px] border border-[#D5DAE3] bg-white px-4 text-xs font-semibold text-[#10172A] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]/40 disabled:opacity-50 cursor-pointer"
                >
                  {cancelLabel}
                </button>
                <button
                  type={primaryType}
                  form={formId}
                  onClick={onPrimary}
                  disabled={isSubmitting}
                  className={`inline-flex h-11 items-center justify-center gap-2 rounded-[10px] px-5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#1D63D8]/40 disabled:opacity-60 cursor-pointer ${primaryCls}`}
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {primaryLabel}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
