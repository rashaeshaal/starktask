import React, { useState } from 'react';
import {
  LayoutDashboard, FileSpreadsheet, FileCheck2, ClipboardCheck, Users,
  Store, Settings2, Landmark, TrendingUp, CheckSquare, PlusCircle, ListTodo,
  AlertTriangle, Repeat, Bell, Calendar, BarChart3, User, LogOut, Truck,
  Boxes, BadgeCheck, Megaphone,
  ChevronLeft, ChevronRight, Menu, X
} from 'lucide-react';
import { getTodayDateString } from '../dateUtils';
import { isSuperAdminUser } from '../components/SuperAdminView';
import { DIRECTOR_DEPARTMENTS } from './departmentData';

export const DIRECTOR_OPS_NAV = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'doo_dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'doo_departments', label: 'All Departments', icon: Settings2 },
      { id: 'doo_super_admin', label: 'Super Admin', icon: Settings2, superAdminOnly: true }
    ]
  },
  {
    label: 'REPORTING',
    items: [
      { id: 'doo_daily_report', label: 'Daily Operations', icon: FileSpreadsheet },
      { id: 'doo_role_report', label: 'My Daily Report', icon: FileCheck2 }
    ]
  },
  {
    label: 'MANAGEMENT',
    items: [
      { id: 'doo_tasks', label: 'Schedule', icon: CheckSquare },
      { id: 'doo_approvals', label: 'Approvals Inbox', icon: ClipboardCheck },
      { id: 'doo_assign_task', label: 'Assign Task', icon: PlusCircle },
      { id: 'doo_team_todo', label: 'Team To-Do', icon: ListTodo },
      { id: 'doo_issues_decisions', label: 'Issues & Decisions', icon: AlertTriangle, badgeKey: 'openIssues' },
      { id: 'doo_followups', label: 'Follow-ups', icon: Repeat }
    ]
  },
  {
    label: 'ANALYTICS',
    items: [{ id: 'doo_analytics', label: 'Reports & Analytics', icon: BarChart3 }]
  },
  {
    label: 'ACCOUNT',
    items: [
      { id: 'doo_signout', label: 'Sign Out', icon: LogOut, isDanger: true }
    ]
  }
];

const PAGE_META = {
  doo_monthly_sales_details: { title: 'Monthly Sales Target', subtitle: 'Monthly bookings and target progress' },
  doo_super_admin: { title: 'Super Admin', subtitle: 'Role page visibility' },
  doo_dashboard: { title: 'Director of Operations', subtitle: 'Operations Control | Performance | Execution' },
  doo_daily_report: { title: 'Daily Operations', subtitle: 'CSO, Operations Manager and CFO → General Manager → Managing Director' },
  doo_role_report: { title: 'My Daily Report', subtitle: 'Daily reporting checklist' },
  doo_dept_reports: { title: 'Department Reports', subtitle: 'CSO, Operations Head & CFO daily submissions' },
  doo_submission_status: { title: 'Report Submission Status', subtitle: 'Reporting control centre & missing submissions' },
  doo_sales_overview: { title: 'Sales & Dealers Overview', subtitle: 'CSO Sales Performance & Dealer Summary' },
  doo_ops_overview: { title: 'Operations Overview', subtitle: 'Operations Head Summary (Warehouse, Transport, Service, HR)' },
  doo_finance_overview: { title: 'Finance Overview', subtitle: 'CFO Financial Performance Summary' },
  doo_dept_oversight: { title: 'Department Performance', subtitle: 'CSO, Operations Head & CFO organizational oversight' },
  doo_departments: { title: 'Departments', subtitle: 'Department tasks, people and reports' },
  doo_tasks: { title: 'Schedule', subtitle: '1-month schedule plan and status' },
  doo_assign_task: { title: 'Assign Task', subtitle: 'Pick the person, set priority and due time' },
  doo_approvals: { title: 'Approvals Inbox', subtitle: 'Everything waiting for your decision' },
  doo_todo: { title: 'My To-Do', subtitle: 'Personal action list for Director of Operations' },
  doo_team_todo: { title: 'Team To-Do', subtitle: 'Assigned task progress' },
  doo_issues_decisions: { title: 'Issues & Decisions', subtitle: 'Major operational issues, escalations & decisions' },
  doo_followups: { title: 'Follow-ups', subtitle: 'Outstanding reports, overdue tasks & pending actions' },
  doo_reminders: { title: 'Reminders', subtitle: 'Scheduled deadlines, approvals & meeting reminders' },
  doo_calendar: { title: 'Management Calendar', subtitle: 'Tasks, reports, deadlines & reviews' },
  doo_analytics: { title: 'Reports & Analytics', subtitle: 'Sales, Operations & Financial reporting analytics' },
  doo_profile: { title: 'My Profile', subtitle: 'Director of Operations · Level 2' }
};

const MOBILE_FOOTER_ITEMS = [
  { id: 'doo_dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'doo_daily_report', label: 'Daily Operations', icon: FileSpreadsheet },
  { id: 'doo_tasks', label: 'Schedule', icon: CheckSquare },
  { id: 'doo_department_sales', label: 'Sales', icon: Store }
];
const MOBILE_FOOTER_ITEM_IDS = new Set(MOBILE_FOOTER_ITEMS.map(item => item.id));

export default function DirectorOpsShell({
  currentUser,
  hiddenPages = {},
  activePage,
  onNavigate,
  onSignOut,
  onOpenAssignModal,
  selectedDate,
  onDateChange,
  badges = {},
  children
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  const department = DIRECTOR_DEPARTMENTS.find(item => activePage === `doo_department_${item.id}`);
  const meta = department ? { title: department.name, subtitle: 'Department tasks, people and reports' } : PAGE_META[activePage] || PAGE_META.doo_dashboard;
  const userName = currentUser?.fullName || currentUser?.name || currentUser?.employeeName || 'Director of Operations';
  const initials = userName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'DO';

  const handleNav = (item) => {
    if (item.id === 'doo_signout') {
      onSignOut?.();
      return;
    }
    onNavigate(item.id);
    setMobileOpen(false);
  };

  const renderSidebar = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#071D35] text-white select-none">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">

          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-2xl font-extrabold tracking-wider leading-none">STARK</div>
              <div className="text-[9px] font-bold tracking-[.35em] text-slate-300 mt-1">STEEL DOORS</div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button aria-label="Close menu" onClick={() => setMobileOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button onClick={() => setCollapsed(!collapsed)} className="p-1 rounded-lg hover:bg-white/10">
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {DIRECTOR_OPS_NAV.map((sec) => (
          <div key={sec.label}>
            {(!collapsed || isMobile) && (
              <div className="px-2.5 mb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                {sec.label}
              </div>
            )}
            <div className="space-y-0.5">
              {sec.items.filter(item => (!item.superAdminOnly || isSuperAdminUser(currentUser)) && (['doo_dashboard', 'doo_super_admin', 'doo_signout'].includes(item.id) || hiddenPages[item.id] !== false)).map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                const badgeCount = item.badgeKey ? badges[item.badgeKey] || 0 : 0;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item)}
                    className={`w-full min-h-11 flex items-center justify-between px-2.5 py-2 rounded-lg text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[#0877C9] text-white'
                        : item.isDanger
                          ? 'text-rose-200 hover:bg-rose-500/20 hover:text-white'
                          : 'text-slate-200 hover:bg-[#102A4B] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </div>
                    {(!collapsed || isMobile) && badgeCount > 0 && (
                      <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-400 text-[#071D35]">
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

      <div className="p-3 border-t border-white/10 bg-[#09233F] flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-[#0877C9] flex items-center justify-center text-xs font-bold shrink-0">
          {initials}
        </div>
        {(!collapsed || isMobile) && (
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{userName}</div>
            <div className="text-[10px] text-slate-300 truncate">{currentUser?.role || 'Director Operations'}</div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f0f3f8] text-[#172033]">
      <aside className={`hidden md:block shrink-0 ${collapsed ? 'w-[68px]' : 'w-[232px]'} sticky top-0 h-screen z-30`}>
        {renderSidebar(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-68 max-w-[85vw] h-full z-10">{renderSidebar(true)}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-[#E4E7EC] px-4 sm:px-6 py-2.5">
          <div className="flex items-center justify-between gap-3 max-w-[1600px] mx-auto">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" aria-label="Open menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className="md:hidden grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[#14283F] hover:bg-slate-100"><Menu className="h-5 w-5" /></button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl leading-tight font-bold text-[#172033] truncate">{meta.title}</h1>
                <div className="hidden md:block text-[11px] text-[#64748B] truncate">{meta.subtitle}</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {isSuperAdminUser(currentUser) && (
                <button
                  type="button"
                  onClick={() => onNavigate(activePage === 'doo_super_admin' ? 'doo_dashboard' : 'doo_super_admin')}
                  className="min-h-11 rounded-lg bg-[#0877C9] px-3 text-xs font-semibold text-white hover:bg-[#0663a8]"
                >
                  {activePage === 'doo_super_admin' ? 'Director Dashboard' : 'Super Admin'}
                </button>
              )}
              <div className="hidden md:flex items-center gap-1.5 min-h-11 px-2.5 py-1 rounded-lg border border-[#E4E7EC] bg-[#F3F6FA]">
                <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                <input
                  type="date"
                  value={selectedDate || getTodayDateString()}
                  onChange={(e) => onDateChange?.(e.target.value)}
                  className="text-xs bg-transparent text-[#172033] focus:outline-none"
                />
              </div>
              <button
                onClick={() => onNavigate('doo_reminders')}
                className="relative grid h-11 w-11 place-items-center rounded-lg border border-[#E4E7EC] hover:bg-[#F3F6FA]"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4 text-[#64748B]" />
                {(badges.openIssues || 0) > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#DC4444] text-white text-[10px] font-bold flex items-center justify-center">
                    {badges.openIssues}
                  </span>
                )}
              </button>
              <div className="flex items-center gap-2"><span aria-label={userName} className="grid h-11 w-11 place-items-center rounded-full bg-[#0c2548] text-xs font-bold text-white">{initials}</span><span className="hidden lg:inline text-xs font-medium text-[#172033]">{userName}</span></div>
            </div>
          </div>
          <div className="md:hidden mt-2 flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F3F6FA] px-3"><Calendar className="h-4 w-4 text-[#64748B]" /><input aria-label="Header date" type="date" value={selectedDate || getTodayDateString()} onChange={e => onDateChange?.(e.target.value)} className="min-h-11 min-w-0 w-full bg-transparent text-sm text-[#172033]" /></div>
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-5 pb-24 md:pb-5 max-w-[1600px] w-full mx-auto">{children}</main>

        {/* Mobile Bottom Navigation Footer */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E4E7EC] px-2 py-1.5 flex items-center justify-around safe-pb">
          {MOBILE_FOOTER_ITEMS.filter(tab => hiddenPages[tab.id === 'doo_department_sales' ? 'doo_departments' : tab.id] !== false).map((tab) => {
            const Icon = tab.icon;
            const active = activePage === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onNavigate(tab.id)}
                className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold ${
                  active ? 'text-[#0877C9]' : 'text-[#64748B]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMoreSheetOpen(true)}
            className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold text-[#64748B]"
          >
            <Menu className="w-4 h-4" />
            <span>More</span>
          </button>
        </nav>

        {/* Mobile More Bottom Sheet */}
        {moreSheetOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/40" onClick={() => setMoreSheetOpen(false)}>
            <div
              className="w-full bg-white rounded-t-2xl p-4 pb-6 max-h-[75vh] overflow-y-auto space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-2">
                <span className="text-sm font-bold text-[#172033]">Menu</span>
                <button onClick={() => setMoreSheetOpen(false)} className="p-1 rounded-lg hover:bg-[#F3F6FA]">
                  <X className="w-4 h-4 text-[#64748B]" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {DIRECTOR_OPS_NAV.flatMap((s) => s.items)
                  .filter((item) => !MOBILE_FOOTER_ITEM_IDS.has(item.id) && (!item.superAdminOnly || isSuperAdminUser(currentUser)) && (['doo_dashboard', 'doo_super_admin', 'doo_signout'].includes(item.id) || hiddenPages[item.id] !== false))
                  .map((item, idx) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    const palette = [
                      { bg: 'bg-blue-50/90 border-blue-100', iconBg: 'bg-[#2878E5] text-white' },
                      { bg: 'bg-cyan-50/90 border-cyan-100', iconBg: 'bg-[#0891B2] text-white' },
                      { bg: 'bg-teal-50/90 border-teal-100', iconBg: 'bg-[#0D9488] text-white' },
                      { bg: 'bg-emerald-50/90 border-emerald-100', iconBg: 'bg-[#16A36A] text-white' },
                      { bg: 'bg-orange-50/90 border-orange-100', iconBg: 'bg-[#EA8A27] text-white' },
                      { bg: 'bg-purple-50/90 border-purple-100', iconBg: 'bg-[#805AD5] text-white' },
                      { bg: 'bg-pink-50/90 border-pink-100', iconBg: 'bg-[#DB5A91] text-white' },
                      { bg: 'bg-indigo-50/90 border-indigo-100', iconBg: 'bg-[#5865D9] text-white' }
                    ];
                    const tone = palette[idx % palette.length];
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          handleNav(item);
                          setMoreSheetOpen(false);
                        }}
                        className={`flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border text-center text-[11px] font-semibold shadow-2xs active:scale-95 transition-all ${
                          active
                            ? 'bg-[#0877C9] text-white border-[#0877C9]'
                            : item.isDanger
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : `${tone.bg} text-[#172033]`
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-xs ${
                            active ? 'bg-white/20 text-white' : item.isDanger ? 'bg-rose-600 text-white' : tone.iconBg
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="line-clamp-2 leading-tight">{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
