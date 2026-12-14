import React, { useState } from 'react';
import {
  LayoutDashboard, CheckSquare, CalendarCheck, Kanban, FileEdit,
  FileText, AlertTriangle, Bell, User, LogOut,
  ChevronLeft, ChevronRight, Menu, X
} from 'lucide-react';

export const EMPLOYEE_NAV_SECTIONS = [
  {
    label: 'OVERVIEW',
    items: [{ id: 'emp_dashboard', label: 'My Dashboard', icon: LayoutDashboard }]
  },
  {
    label: 'MY WORK',
    items: [
      { id: 'emp_tasks', label: 'My Schedule', icon: CheckSquare },
      { id: 'emp_today', label: "Today's Work", icon: CalendarCheck },
      { id: 'emp_board', label: 'My Work Board', icon: Kanban }
    ]
  },
  {
    label: 'REPORTING',
    items: [
      { id: 'emp_daily_log', label: 'Daily Work Log', icon: FileEdit },
      { id: 'emp_reports', label: 'My Reports', icon: FileText }
    ]
  },
  {
    label: 'SUPPORT',
    items: [
      { id: 'emp_blockers', label: 'My Blockers', icon: AlertTriangle, badgeKey: 'blockers' },
      { id: 'emp_notifications', label: 'Notifications', icon: Bell, badgeKey: 'notifications' }
    ]
  },
  {
    label: 'ACCOUNT',
    items: [
      { id: 'emp_profile', label: 'My Profile', icon: User },
      { id: 'emp_signout', label: 'Sign Out', icon: LogOut, isDanger: true }
    ]
  }
];

const PAGE_META = {
  emp_dashboard: { title: 'My Dashboard', breadcrumb: 'Overview / My Dashboard' },
  emp_tasks: { title: 'My Schedule', breadcrumb: 'My Work / My Schedule' },
  emp_today: { title: "Today's Work", breadcrumb: "My Work / Today's Work" },
  emp_board: { title: 'My Work Board', breadcrumb: 'My Work / My Work Board' },
  emp_daily_log: { title: 'Daily Work Log', breadcrumb: 'Reporting / Daily Work Log' },
  emp_reports: { title: 'My Reports', breadcrumb: 'Reporting / My Reports' },
  emp_blockers: { title: 'My Blockers', breadcrumb: 'Support / My Blockers' },
  emp_notifications: { title: 'Notifications', breadcrumb: 'Support / Notifications' },
  emp_profile: { title: 'My Profile', breadcrumb: 'Account / My Profile' }
};

export default function EmployeeShell({
  currentUser,
  activePage,
  onNavigate,
  onSignOut,
  badges = {},
  children
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const meta = PAGE_META[activePage] || PAGE_META.emp_dashboard;
  const userName = currentUser?.name || currentUser?.employeeName || 'Employee';
  const initials = userName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'EM';

  const handleNav = (item) => {
    if (item.id === 'emp_signout') {
      onSignOut?.();
      return;
    }
    onNavigate(item.id);
    setMobileOpen(false);
  };

  const renderSidebar = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#14283F] text-white select-none">
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#087F8C] flex items-center justify-center font-bold text-sm shrink-0">
            SS
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wider truncate">STARK STEEL DOORS</div>
              <div className="text-[11px] text-slate-300 truncate">Employee Workspace</div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button onClick={() => setCollapsed(!collapsed)} className="p-1.5 rounded-lg hover:bg-white/10">
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {EMPLOYEE_NAV_SECTIONS.map((sec) => (
          <div key={sec.label}>
            {(!collapsed || isMobile) && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                {sec.label}
              </div>
            )}
            <div className="space-y-0.5">
              {sec.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                const badgeCount = item.badgeKey ? badges[item.badgeKey] || 0 : 0;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[#087F8C] text-white'
                        : item.isDanger
                          ? 'text-rose-200 hover:bg-rose-500/15 hover:text-white'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </div>
                    {(!collapsed || isMobile) && badgeCount > 0 && (
                      <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-400 text-[#14283F]">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-white/10 bg-[#0F1F33] flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-[#087F8C] flex items-center justify-center text-xs font-bold shrink-0">
          {initials}
        </div>
        {(!collapsed || isMobile) && (
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{userName}</div>
            <div className="text-[11px] text-slate-300 truncate">{currentUser?.role || 'Employee'}</div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F3F6FA] text-[#172B40]">
      <aside className={`hidden lg:block shrink-0 ${collapsed ? 'w-[72px]' : 'w-[250px]'} sticky top-0 h-screen z-30`}>
        {renderSidebar(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebar(true)}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-3 max-w-[1440px] mx-auto">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-[#E2E8F0]"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#64748B] truncate">{meta.breadcrumb}</div>
                <h1 className="text-base sm:text-lg font-bold text-[#172B40] truncate">{meta.title}</h1>
              </div>
            </div>
            <button
              onClick={() => onNavigate('emp_notifications')}
              className="relative p-2 rounded-xl border border-[#E2E8F0] hover:bg-[#F3F6FA]"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {(badges.notifications || 0) > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {badges.notifications}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-6 max-w-[1440px] w-full mx-auto">{children}</main>

        {/* Mobile Bottom Navigation Footer */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] px-2 py-1.5 flex items-center justify-around safe-pb">
          {[
            { id: 'emp_dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'emp_tasks', label: 'Schedule', icon: CheckSquare },
            { id: 'emp_today', label: 'Today', icon: CalendarCheck },
            { id: 'emp_daily_log', label: 'Daily Log', icon: FileEdit }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activePage === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onNavigate(tab.id)}
                className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold ${
                  active ? 'text-[#087F8C]' : 'text-[#64748B]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold text-[#64748B]"
          >
            <Menu className="w-4 h-4" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
