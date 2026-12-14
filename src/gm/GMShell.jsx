import React, { useState } from 'react';
import {
  LayoutDashboard, Building2, UserCheck, Network, Users,
  ClipboardList, PlusCircle, GitMerge, AlertTriangle, Scale,
  FileBarChart2, FileSpreadsheet, UserCog, CheckSquare, History,
  Award, TrendingUp, Calendar, Activity, Bell, User, Settings, LogOut,
  ChevronLeft, ChevronRight, Menu, X, Search, ChevronDown, ShieldCheck
} from 'lucide-react';

export const GM_NAV_SECTIONS = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'gm_dashboard', label: 'Executive Dashboard', icon: LayoutDashboard }
    ]
  },
  {
    label: 'ORGANIZATION',
    items: [
      { id: 'gm_departments', label: 'Departments', icon: Building2 },
      { id: 'gm_dept_heads', label: 'Department Heads', icon: UserCheck },
      { id: 'gm_org_structure', label: 'Organization Structure', icon: Network },
      { id: 'gm_employees', label: 'Employees', icon: Users }
    ]
  },
  {
    label: 'MANAGEMENT',
    items: [
      { id: 'gm_task_oversight', label: 'Company Task Oversight', icon: ClipboardList },
      { id: 'gm_strategic_assign', label: 'Strategic Assignments', icon: PlusCircle },
      { id: 'gm_decisions', label: 'Management Decisions', icon: Scale },
      { id: 'gm_escalations', label: 'Escalations', icon: AlertTriangle, badgeKey: 'escalations' }
    ]
  },
  {
    label: 'REPORTING',
    items: [
      { id: 'gm_my_report', label: 'My Department Report', icon: FileSpreadsheet },
      { id: 'gm_corporate_reports', label: 'Corporate Reports', icon: FileBarChart2 },
      { id: 'gm_employee_reports', label: 'Employee Work Reports', icon: UserCog },
      { id: 'gm_report_reviews', label: 'Report Reviews', icon: CheckSquare, badgeKey: 'pendingReviews' }
    ]
  },
  {
    label: 'PERFORMANCE',
    items: [
      { id: 'gm_targets', label: 'Targets & Performance', icon: TrendingUp },
      { id: 'gm_calendar', label: 'Management Calendar', icon: Calendar }
    ]
  },
  {
    label: 'GOVERNANCE',
    items: [
      { id: 'gm_audit', label: 'Activity & Audit History', icon: Activity },
      { id: 'gm_notifications', label: 'Notifications', icon: Bell, badgeKey: 'notifications' }
    ]
  },
  {
    label: 'ACCOUNT',
    items: [
      { id: 'gm_profile', label: 'My Profile', icon: User },
      { id: 'gm_settings', label: 'Settings', icon: Settings },
      { id: 'gm_signout', label: 'Sign Out', icon: LogOut, isDanger: true }
    ]
  }
];

const PAGE_TITLES = {
  gm_dashboard: { title: 'Executive Dashboard', breadcrumb: 'Overview / Executive Dashboard' },
  gm_departments: { title: 'Departments', breadcrumb: 'Organization / Departments' },
  gm_dept_heads: { title: 'Department Heads', breadcrumb: 'Organization / Department Heads' },
  gm_org_structure: { title: 'Organization Structure', breadcrumb: 'Organization / Organization Structure' },
  gm_employees: { title: 'Employees', breadcrumb: 'Organization / Employees' },
  gm_task_oversight: { title: 'Company Task Oversight', breadcrumb: 'Work Management / Company Task Oversight' },
  gm_strategic_assign: { title: 'Strategic Assignments', breadcrumb: 'Management / Strategic Assignments' },
  gm_decisions: { title: 'Management Decisions', breadcrumb: 'Management / Management Decisions' },
  gm_cross_dept: { title: 'Cross-Department Tasks', breadcrumb: 'Management / Cross-Department Tasks' },
  gm_escalations: { title: 'Escalations', breadcrumb: 'Management / Escalations' },
  gm_daily_reports: { title: 'Daily Reports', breadcrumb: 'Reporting / Daily Reports' },
  gm_my_report: { title: 'My Department Report', breadcrumb: 'Reporting / My Department Report' },
  gm_weekly_reports: { title: 'Weekly Reports', breadcrumb: 'Reporting / Weekly Reports' },
  gm_monthly_reports: { title: 'Monthly Reports', breadcrumb: 'Reporting / Monthly Reports' },
  gm_corporate_reports: { title: 'Corporate Reports', breadcrumb: 'Reporting / Corporate Reports' },
  gm_dept_reports: { title: 'Department Reports', breadcrumb: 'Reporting / Department Reports' },
  gm_employee_reports: { title: 'Employee Work Reports', breadcrumb: 'Reporting / Employee Work Reports' },
  gm_report_reviews: { title: 'Report Reviews', breadcrumb: 'Reporting / Report Reviews' },
  gm_scorecards: { title: 'Department Scorecards', breadcrumb: 'Performance / Department Scorecards' },
  gm_targets: { title: 'Targets & Performance', breadcrumb: 'Performance / Targets & Performance' },
  gm_calendar: { title: 'Management Calendar', breadcrumb: 'Performance / Management Calendar' },
  gm_audit: { title: 'Activity & Audit History', breadcrumb: 'Governance / Activity & Audit History' },
  gm_notifications: { title: 'Notifications', breadcrumb: 'Governance / Notifications' },
  gm_profile: { title: 'My Profile', breadcrumb: 'Account / My Profile' },
  gm_settings: { title: 'Settings', breadcrumb: 'Account / Settings' }
};

export default function GMShell({
  currentUser,
  activePage,
  onNavigate,
  onSignOut,
  onOpenAssignModal,
  period,
  onPeriodChange,
  searchQuery,
  onSearchChange,
  badges = {},
  children
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const pageMeta = PAGE_TITLES[activePage] || PAGE_TITLES.gm_dashboard;
  const userName = currentUser?.name || currentUser?.employeeName || 'General Manager';
  const userInitials = userName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('') || 'GM';

  const handleNavClick = (item) => {
    if (item.id === 'gm_signout') {
      onSignOut?.();
      return;
    }
    if (item.id === 'gm_strategic_assign') {
      onOpenAssignModal?.();
      setMobileOpen(false);
      return;
    }
    onNavigate(item.id);
    setMobileOpen(false);
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#14283F] text-white select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#087F8C] border border-white/15 flex items-center justify-center font-bold text-sm tracking-wide shrink-0">
            SS
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wider text-white truncate">STARK STEEL DOORS</div>
              <div className="text-[11px] text-emerald-200/80 truncate">Executive Command</div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-100"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-100"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {GM_NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            {(!collapsed || isMobile) && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold tracking-wider text-emerald-200/60 uppercase">
                {section.label}
              </div>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                const badgeCount = item.badgeKey ? badges[item.badgeKey] || 0 : 0;

                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#087F8C] text-white shadow-sm'
                        : item.isDanger
                          ? 'text-rose-200 hover:bg-rose-500/15 hover:text-white'
                          : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-emerald-200/75'}`} />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </div>
                    {(!collapsed || isMobile) && badgeCount > 0 && (
                      <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-amber-400 text-[#14283F]">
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

      {/* User Footer */}
      <div className="p-3 border-t border-white/10 bg-[#0F1F33]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#087F8C] border border-white/20 flex items-center justify-center text-xs font-bold shrink-0">
            {userInitials}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{userName}</div>
              <div className="text-[11px] text-emerald-200/75 truncate">
                {currentUser?.role || 'General Manager'} · Level 4
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F3F6FA] text-[#172B40]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        } sticky top-0 h-screen z-30`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3 max-w-[1600px] mx-auto">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-[#E2E8F0] text-[#172B40] hover:bg-[#F3F6FA]"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#64748B] truncate">{pageMeta.breadcrumb}</div>
                <h1 className="text-base sm:text-lg font-bold text-[#172B40] truncate">{pageMeta.title}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              {/* Search */}
              <div className="relative hidden md:block">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery || ''}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  placeholder="Search tasks, employees, reports..."
                  className="pl-9 pr-3 py-1.5 text-sm bg-[#F3F6FA] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#14283F]/20 w-56 lg:w-64"
                />
              </div>

              {/* Period Selector */}
              <select
                value={period}
                onChange={(e) => onPeriodChange?.(e.target.value)}
                aria-label="Reporting period"
                className="px-3 py-1.5 text-xs sm:text-sm font-medium bg-white border border-[#E2E8F0] rounded-xl text-[#172B40] focus:outline-none focus:ring-2 focus:ring-[#14283F]/20"
              >
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>

              {/* Quick Action */}
              <button
                onClick={() => onOpenAssignModal?.()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#14283F] hover:bg-[#087F8C] text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                <span className="hidden sm:inline">Assign Strategic Task</span>
              </button>

              {/* Notifications */}
              <button
                onClick={() => onNavigate('gm_notifications')}
                className="relative p-2 rounded-xl border border-[#E2E8F0] hover:bg-[#F3F6FA] text-[#172B40]"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {(badges.notifications || 0) > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {badges.notifications}
                  </span>
                )}
              </button>

              {/* Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                  className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-xl border border-[#E2E8F0] hover:bg-[#F3F6FA]"
                >
                  <div className="w-7 h-7 rounded-full bg-[#14283F] text-white text-xs font-bold flex items-center justify-center">
                    {userInitials}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
                </button>
                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-white border border-[#E2E8F0] rounded-2xl shadow-lg py-1.5 z-40">
                    <div className="px-3 py-2 border-b border-[#E2E8F0]">
                      <div className="text-xs font-semibold text-[#172B40] truncate">{userName}</div>
                      <div className="text-[11px] text-[#64748B] flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-[#087F8C]" /> Level 4 · General Manager
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('gm_profile');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-[#172B40] hover:bg-[#F3F6FA]"
                    >
                      My Profile
                    </button>
                    <button
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('gm_settings');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-[#172B40] hover:bg-[#F3F6FA]"
                    >
                      Settings
                    </button>
                    <button
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onSignOut?.();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-6 max-w-[1600px] w-full mx-auto">{children}</main>

        {/* Mobile Bottom Navigation Footer */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] px-2 py-1.5 flex items-center justify-around safe-pb">
          {[
            { id: 'gm_dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'gm_departments', label: 'Depts', icon: Building2 },
            { id: 'gm_task_oversight', label: 'Tasks', icon: ClipboardList },
            { id: 'gm_corporate_reports', label: 'Reports', icon: FileBarChart2 }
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
