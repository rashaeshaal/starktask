import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Drawer({
  isOpen,
  onClose,
  title,
  subtitle,
  tabs,
  activeTab,
  onTabChange,
  children,
  footer,
  width = 'md',
  isDirty = false,
  isSubmitting = false,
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

  const widthCls = width === 'lg' ? 'max-w-[560px]' : 'max-w-[440px]';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1B36]/55 backdrop-blur-[2px] font-['Manrope',sans-serif]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleRequestClose();
      }}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className={`flex h-full w-full flex-col bg-white text-[#10172A] shadow-2xl ${widthCls}`}
      >
        {/* Fixed Header */}
        <div className="shrink-0 border-b border-[#D5DAE3] px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="drawer-title" className="text-base font-bold text-[#10172A]">
                {title}
              </h2>
              {subtitle && <p className="mt-0.5 text-xs text-[#556070]">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={handleRequestClose}
              disabled={isSubmitting}
              aria-label="Close drawer"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#556070] hover:bg-slate-100 hover:text-[#10172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]/40 disabled:opacity-50 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {Array.isArray(tabs) && tabs.length > 0 && (
            <div className="mt-3 flex gap-1 overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange?.(tab.id)}
                  className={`whitespace-nowrap rounded-[10px] px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#0B1B36] text-white'
                      : 'text-[#556070] hover:bg-slate-100 hover:text-[#10172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrolling Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {children}
        </div>

        {/* Fixed Footer */}
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#D5DAE3] bg-[#F6F7F9] px-6 py-3.5">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
