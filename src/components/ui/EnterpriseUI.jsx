import React from 'react';

export const THEME_TOKENS = {
  primaryNavy: '#14283F',
  secondaryNavy: '#1D3854',
  accentTeal: '#087F8C',
  accentLight: '#E4F3F3',
  pageBg: '#F3F6FA',
  cardBg: '#FFFFFF',
  primaryText: '#172B40',
  secondaryText: '#64748B',
  border: '#E2E8F0',
  mutedBg: '#EDF2F7',
  success: '#16845B',
  warning: '#D99A27',
  danger: '#D94B4B',
  info: '#3478C7',
  neutral: '#718096'
};

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-[#172B40]">{title}</h1>
        {subtitle && <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, hint, onClick, tone = 'teal' }) {
  const toneClasses = {
    teal: 'bg-[#E4F3F3] text-[#087F8C]',
    navy: 'bg-[#EDF2F7] text-[#14283F]',
    success: 'bg-emerald-50 text-[#16845B]',
    warning: 'bg-amber-50 text-[#D99A27]',
    danger: 'bg-rose-50 text-[#D94B4B]',
    info: 'bg-sky-50 text-[#3478C7]'
  }[tone] || 'bg-[#E4F3F3] text-[#087F8C]';

  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={`text-left bg-white border border-[#E2E8F0] rounded-2xl p-4 transition-all ${
        onClick ? 'hover:border-[#087F8C]/50 hover:shadow-sm cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        {Icon && (
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${toneClasses}`}>
            <Icon className="w-4 h-4" />
          </span>
        )}
      </div>
      <div className="mt-3">
        <div className="text-2xl font-bold text-[#172B40]">{value}</div>
        <div className="text-xs font-medium text-[#64748B] mt-0.5">{label}</div>
        {hint && <div className="text-[11px] text-[#64748B] mt-1">{hint}</div>}
      </div>
    </Comp>
  );
}

export function StatusBadge({ status }) {
  const s = String(status || 'todo').toLowerCase();
  let cls = 'bg-[#EDF2F7] text-[#64748B]';
  if (['done', 'completed', 'approved', 'healthy', 'active'].includes(s)) {
    cls = 'bg-emerald-50 text-[#16845B]';
  } else if (['in_progress', 'in progress', 'doing', 'submitted', 'under_review'].includes(s)) {
    cls = 'bg-[#E4F3F3] text-[#087F8C]';
  } else if (['warning', 'pending', 'review', 'awaiting_review'].includes(s)) {
    cls = 'bg-amber-50 text-[#D99A27]';
  } else if (['blocked', 'overdue', 'returned', 'rejected', 'critical'].includes(s)) {
    cls = 'bg-rose-50 text-[#D94B4B]';
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${cls}`}>
      {String(status || 'todo').replace(/_/g, ' ')}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const p = String(priority || 'Medium').toLowerCase();
  let cls = 'bg-amber-50 text-amber-700 border-amber-200';
  if (p === 'urgent' || p === 'critical') {
    cls = 'bg-rose-50 text-[#DC2626] border-rose-200';
  } else if (p === 'high') {
    cls = 'bg-orange-50 text-[#D97706] border-orange-200';
  } else if (p === 'low') {
    cls = 'bg-emerald-50 text-[#16845B] border-emerald-200';
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${cls}`}>
      {priority || 'Medium'}
    </span>
  );
}

export function EmptyState({ icon: Icon, title = 'No records found', description, action }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
      {Icon && (
        <div className="w-10 h-10 rounded-xl bg-[#EDF2F7] text-[#64748B] flex items-center justify-center mx-auto mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <div className="text-sm font-semibold text-[#172B40]">{title}</div>
      {description && <p className="text-xs text-[#64748B] mt-1 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-xs text-[#64748B]">
      {label}
    </div>
  );
}
