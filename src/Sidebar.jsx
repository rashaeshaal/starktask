import React from 'react';
import { 
  LayoutDashboard, BarChart3, ClipboardCheck, ListChecks, FileCheck, 
  ShieldAlert, CalendarCheck, Users, ContactRound, ChartColumn,
  ChevronLeft, ChevronRight, X, LogOut, Package, Briefcase, Plus
} from 'lucide-react';
import { useAuth } from './AuthContext';
import {
  getScope,
  canAccess,
  SCOPES,
  PAGES,
  normalizeRoleName,
  isAccountsUser,
  isWarehouseUser,
  isQualityControlUser,
  isTransportUser
} from './permissions';
import { isSuperAdminUser } from './components/SuperAdminView';
import { canAccessSales } from './salesPermissions';
import { GRANTABLE_PAGES, hasExplicitPageGrant } from './pageVisibility';

/**
 * Premium Deep Forest Green Sidebar for STARK STEEL Task Management System
 * - Background: #14283F
 * - Hover: #0A422B
 * - Active navigation background: #1D3854
 * - Active indicator: #34D399
 * - Primary text: #FFFFFF
 * - Secondary text: #C1D5C9
 * - Icons: #D0E2D7
 * - Dividers: #35614B
 */
export default function Sidebar({ 
  currentUser, 
  hiddenPages = {},
  personVisibility = {},
  activeTab, 
  onTabChange, 
  employeeSubFilter, 
  onSubFilterChange, 
  taskCounts = {}, 
  pendingApprovalsCount = 0,
  pendingOrdersCount = 0,
  escalationsCount = 0,
  dueRemindersCount = 0,
  systemAlerts = [],
  onNavigateToTab,
  onOpenAssignModal,
  isMobileOpen,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
  pageVisibility = {}
}) {
  const { logout } = useAuth();
  
  const scope = getScope(currentUser);
  const showSalesModule = canAccessSales(currentUser);
  const isCso = ['cso', 'chief sales officer'].includes(String(currentUser?.role || '').trim().toLowerCase());
  const canSeeMySales = String(currentUser?.department || currentUser?.departmentId || '').trim().toLowerCase() === 'sales' && !isCso;
  const canSeeReturns = isCso || isQualityControlUser(currentUser) || ['sales', 'warehouse'].includes(String(currentUser?.department || currentUser?.departmentId || '').trim().toLowerCase());

  const isGM = normalizeRoleName(currentUser?.role || '') === 'General Manager';

  // Permissions check by central layer (with Super Admin per-user override)
  const hasPage = (page) => pageVisibility[page] === true || (pageVisibility[page] !== false && canAccess(currentUser, page));
  const canSeeDashboard = hasPage(PAGES.DASHBOARD);
  const canSeeTeamPerf = hasPage(PAGES.TEAM_PERFORMANCE);
  const canSeeAllTasks = pageVisibility[PAGES.ALL_TASKS] !== false;
  const canSeeMyTasks = hasPage(PAGES.MY_TASKS);
  const canSeeApprovals = hasPage(PAGES.APPROVALS);
  const canSeeEscalations = hasPage(PAGES.ESCALATIONS);
  const canSeeTeams = hasPage(PAGES.TEAMS);
  const canSeeEmployees = hasPage(PAGES.ORGANIZATION);
  const canSeeDealers = hasPage(PAGES.DEALERS);
  const isHrRole = String(currentUser?.role || '').toLowerCase().includes('hr') || String(currentUser?.department || '').toLowerCase() === 'hr';
  const canSeeBookings = !isHrRole && canAccess(currentUser, PAGES.BOOKINGS);
  const canSeeReports = canAccess(currentUser, PAGES.REPORTS);
  const accountsUser = isAccountsUser(currentUser);
  const warehouseUser = isWarehouseUser(currentUser);
  const qualityControlUser = isQualityControlUser(currentUser);
  const transportUser = isTransportUser(currentUser);

  const getInitials = (name) => {
    if (!name) return 'SS';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  const handleNavClick = (tab, subFilter = null) => {
    onTabChange(tab);
    if (subFilter && onSubFilterChange) {
      onSubFilterChange(subFilter);
    }
    if (onCloseMobile) onCloseMobile();
  };

  // Nav Item Styling with Deep Forest Green Theme:
  // Default: transparent bg, #C1D5C9 text, #D0E2D7 icons
  // Hover: #0A422B bg, #FFFFFF text
  // Active: #1D3854 bg, #FFFFFF text, #34D399 left indicator & icon accent
  const navItemClass = (isActive) => `
    w-full h-10 flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} rounded-[10px] text-[14px] leading-[20px] transition-colors cursor-pointer group relative focus:outline-none focus:ring-2 focus:ring-white/40
    ${isActive
      ? 'bg-[#1D4ED8] text-white font-medium'
      : 'text-[#CBD5E1] font-normal hover:text-white hover:bg-white/10'
    }
  `;

  const activePill = () => null;

  const sectionTitle = (title) =>
    isCollapsed ? (
      <div className="my-2 border-t border-white/10" />
    ) : (
      <p className="px-3 mb-1.5 text-[12px] font-semibold text-slate-400">
        {title}
      </p>
    );

  return (
    <>
      <style>{Object.keys(hiddenPages).filter(key => hiddenPages[key] === false && /^[a-z0-9_]+$/.test(key)).map(key => `[data-page="${key}"] { display: none !important; }`).join("\n")}</style>
      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div 
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Main Sidebar Aside (Dark Forest Green #14283F) */}
      <aside className={`
        fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0B1B36] text-white flex flex-col justify-between shrink-0 font-['Manrope',sans-serif]
        transition-all duration-200 ease-in-out border-r border-white/10 shadow-lg
        ${isCollapsed ? 'w-[76px]' : 'w-[256px]'}
        ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        
        {/* 1. BRANDING SECTION (72px) */}
        <div className={`shrink-0 h-[72px] px-3 flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} border-b border-white/10`}>
          <div className="flex items-center gap-3 overflow-hidden">
            {isCollapsed ? <img src="/stark-icon-192.png" alt="STARK Steel Doors" className="h-9 w-9 rounded-[10px] bg-white object-contain" /> : <img src="/stark-logo.png" alt="STARK Steel Doors" className="h-10 w-auto max-w-full rounded-lg bg-white object-contain" />}
          </div>

          {/* Desktop Collapse Toggle */}
          {!isCollapsed && (
            <button
              onClick={onToggleCollapse}
              className="hidden lg:flex p-1.5 rounded-[10px] text-slate-300 hover:text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white/40 transition cursor-pointer"
              title="Collapse sidebar"
            >
              <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </button>
          )}
          {isCollapsed && (
            <button
              onClick={onToggleCollapse}
              className="hidden lg:flex absolute -right-3 top-6 w-6 h-6 items-center justify-center rounded-full bg-[#0B1B36] border border-white/20 text-slate-300 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40 transition cursor-pointer"
              title="Expand sidebar"
            >
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.8} />
            </button>
          )}

          {/* Mobile Drawer Close */}
          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-[10px] text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>
        </div>

        {/* 2. NAVIGATION GROUPS (Independently Scrollable) */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          
          {/* GROUP 1: OVERVIEW */}
          {canSeeDashboard && (
            <div>
              {!isCollapsed && (
                <p className="px-3 text-[10px] font-semibold text-[#C1D5C9]/70 uppercase tracking-wider mb-1.5">
                  Overview
                </p>
              )}
              <div className="space-y-0.5">
                {canSeeDashboard && (
                  <button
                    data-page="dashboard" onClick={() => handleNavClick('dashboard')}
                    title={isCollapsed ? 'Dashboard' : ''}
                    className={navItemClass(activeTab === 'dashboard')}
                  >
                    {activePill(activeTab === 'dashboard')}
                    <LayoutDashboard className={`w-4 h-4 shrink-0 ${activeTab === 'dashboard' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>Dashboard</span>}
                  </button>
                )}

              </div>
            </div>
          )}

          {/* GROUP 2: WORKSPACE */}
          <div>
            {!isCollapsed && (
              <p className="px-3 text-[10px] font-semibold text-[#C1D5C9]/70 uppercase tracking-wider mb-1.5">
                Workspace
              </p>
            )}
            <div className="space-y-0.5">
              {canSeeMyTasks && (
                <button
                  data-page="my_tasks" onClick={() => handleNavClick('my_tasks')}
                  title={isCollapsed ? 'My Schedule' : ''}
                  className={navItemClass(activeTab === 'my_tasks')}
                >
                  {activePill(activeTab === 'my_tasks')}
                  <ClipboardCheck className={`w-4 h-4 shrink-0 ${activeTab === 'my_tasks' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && (
                    <div className="flex-1 flex items-center justify-between text-left">
                      <span>My Schedule</span>
                      {taskCounts?.myTasks > 0 && (
                        <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 rounded-full bg-[#0A422B] text-[#C1D5C9] border border-[#35614B]">
                          {taskCounts.myTasks}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              )}
              {canAccess(currentUser, 'team_todo') && (
                <button
                  data-page="team_todo" onClick={() => handleNavClick('team_todo')}
                  title={isCollapsed ? 'Team To-Do' : ''}
                  className={navItemClass(activeTab === 'team_todo')}
                >
                  {activePill(activeTab === 'team_todo')}
                  <ClipboardCheck className={`w-4 h-4 shrink-0 ${activeTab === 'team_todo' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>Team To-Do</span>}
                </button>
              )}

              {canSeeAllTasks && (
                <button
                  data-page="all_tasks" onClick={() => handleNavClick('all_tasks')}
                  title={isCollapsed ? 'Task Directory' : ''}
                  className={navItemClass(activeTab === 'all_tasks')}
                >
                  {activePill(activeTab === 'all_tasks')}
                  <ListChecks className={`w-4 h-4 shrink-0 ${activeTab === 'all_tasks' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>Task Directory</span>}
                </button>
              )}

              {canSeeApprovals && (
                <button
                  data-page="approvals" onClick={() => handleNavClick('approvals')}
                  title={isCollapsed ? 'Sign-Offs' : ''}
                  className={navItemClass(activeTab === 'approvals')}
                >
                  {activePill(activeTab === 'approvals')}
                  <FileCheck className={`w-4 h-4 shrink-0 ${activeTab === 'approvals' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && (
                    <div className="flex-1 flex items-center justify-between text-left">
                      <span>Sign-Offs</span>
                      {pendingApprovalsCount > 0 && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                          {pendingApprovalsCount}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              )}

                <button
                  data-page="edit_requests" onClick={() => handleNavClick('edit_requests')}
                  title={isCollapsed ? 'Edit Requests' : ''}
                  className={navItemClass(activeTab === 'edit_requests')}
                >
                  {activePill(activeTab === 'edit_requests')}
                  <FileCheck className={`w-4 h-4 shrink-0 ${activeTab === 'edit_requests' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>Edit Requests</span>}
                </button>

              {canSeeEscalations && (
                <button
                  data-page="escalations" onClick={() => handleNavClick('escalations')}
                  title={isCollapsed ? 'Blockers' : ''}
                  className={navItemClass(activeTab === 'escalations')}
                >
                  {activePill(activeTab === 'escalations')}
                  <ShieldAlert className={`w-4 h-4 shrink-0 ${activeTab === 'escalations' ? 'text-rose-400' : 'text-[#D0E2D7] group-hover:text-rose-300'}`} />
                  {!isCollapsed && (
                    <div className="flex-1 flex items-center justify-between text-left">
                      <span>Blockers</span>
                      {escalationsCount > 0 && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          {escalationsCount}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              )}

            </div>
          </div>

          {/* GROUP 3: SALES NETWORK / FINANCE ORDERS (Where authorized) */}
          {(canSeeMySales || canSeeReturns || canSeeBookings || canSeeDealers) && (
            <div>
              {!isCollapsed && (
                <p className="px-3 text-[10px] font-semibold text-[#C1D5C9]/70 uppercase tracking-wider mb-1.5">
                  {accountsUser ? 'Finance' : qualityControlUser ? 'Quality Control' : transportUser ? 'Transport' : warehouseUser ? 'Warehouse' : 'Sales Network'}
                </p>
              )}
              <div className="space-y-0.5">
                {canSeeMySales && <button data-page="my_sales" onClick={() => handleNavClick('my_sales')} title={isCollapsed ? 'My Sales' : ''} className={navItemClass(activeTab === 'my_sales')}>
                  {activePill(activeTab === 'my_sales')}
                  <ChartColumn className={`w-4 h-4 shrink-0 ${activeTab === 'my_sales' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>My Sales</span>}
                </button>}
                {canSeeReturns && <button data-page="door_returns" onClick={() => handleNavClick('door_returns')} title={isCollapsed ? 'Door Returns' : ''} className={navItemClass(activeTab === 'door_returns')}>
                  {activePill(activeTab === 'door_returns')}<Package className="w-4 h-4 shrink-0" />{!isCollapsed && <span>Door Returns</span>}
                </button>}
                {['cso', 'chief sales officer', 'general manager', 'gm', 'managing director', 'md', 'admin'].includes(String(currentUser?.role || '').trim().toLowerCase()) && <button data-page="asm_settings" onClick={() => handleNavClick('asm_settings')} title={isCollapsed ? 'ASM Settings' : ''} className={navItemClass(activeTab === 'asm_settings')}>
                  {activePill(activeTab === 'asm_settings')}<ClipboardCheck className="w-4 h-4 shrink-0" />{!isCollapsed && <span>ASM Settings</span>}
                </button>}
                {(isCso || ['asm', 'ssm', 'asst sales manager', 'assistant sales manager', 'area sales manager'].includes(String(currentUser?.role || '').trim().toLowerCase())) && <button data-page="sales_staff_targets" onClick={() => handleNavClick('sales_staff_targets')} title={isCollapsed ? 'Sales Staff Targets' : ''} className={navItemClass(activeTab === 'sales_staff_targets')}>
                  {activePill(activeTab === 'sales_staff_targets')}
                  <ChartColumn className={`w-4 h-4 shrink-0 ${activeTab === 'sales_staff_targets' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>Sales Staff Targets</span>}
                </button>}
                {['asm', 'asst sales manager', 'assistant sales manager', 'area sales manager'].includes(String(currentUser?.role || '').trim().toLowerCase()) && <button data-page="asm_coordinators" onClick={() => handleNavClick('asm_coordinators')} title={isCollapsed ? 'Coordinator Follow-up' : ''} className={navItemClass(activeTab === 'asm_coordinators')}>
                  {activePill(activeTab === 'asm_coordinators')}<Users className="w-4 h-4 shrink-0" />{!isCollapsed && <span>Coordinator Follow-up</span>}
                </button>}
                {['asm', 'asst sales manager', 'assistant sales manager', 'area sales manager'].includes(String(currentUser?.role || '').trim().toLowerCase()) && <button data-page="asm_weekly_calls" onClick={() => handleNavClick('asm_weekly_calls')} title={isCollapsed ? 'Weekly Dealer Calls' : ''} className={navItemClass(activeTab === 'asm_weekly_calls')}>
                  {activePill(activeTab === 'asm_weekly_calls')}<Users className="w-4 h-4 shrink-0" />{!isCollapsed && <span>Weekly Dealer Calls</span>}
                </button>}
                {canSeeDealers && (
                  <button
                    data-page="dealers" onClick={() => handleNavClick('dealers')}
                    title={isCollapsed ? 'Dealers' : ''}
                    className={navItemClass(activeTab === 'dealers')}
                  >
                    {activePill(activeTab === 'dealers')}
                    <Briefcase className={`w-4 h-4 shrink-0 ${activeTab === 'dealers' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>Dealers</span>}
                  </button>
                )}

                {canSeeBookings && (
                  <button
                    data-page="bookings" onClick={() => handleNavClick('bookings')}
                    title={isCollapsed ? (accountsUser || qualityControlUser || transportUser ? 'Orders' : 'Door Orders') : ''}
                    className={navItemClass(activeTab === 'bookings')}
                  >
                    {activePill(activeTab === 'bookings')}
                    <Package className={`w-4 h-4 shrink-0 ${activeTab === 'bookings' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>{accountsUser || qualityControlUser || transportUser ? 'Orders' : 'Door Bookings'}</span>}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* GROUP 4: ORGANIZATION */}
          {canSeeEmployees && (
            <div>
              {!isCollapsed && (
                <p className="px-3 text-[10px] font-semibold text-[#C1D5C9]/70 uppercase tracking-wider mb-1.5">
                  Organization
                </p>
              )}
              <div className="space-y-0.5">
                {canSeeEmployees && (
                  <>
                  <button
                    data-page="organization" onClick={() => handleNavClick('organization')}
                    title={isCollapsed ? 'Employees' : ''}
                    className={navItemClass(activeTab === 'organization')}
                  >
                    {activePill(activeTab === 'organization')}
                    <ContactRound className={`w-4 h-4 shrink-0 ${activeTab === 'organization' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>Employees</span>}
                  </button>
                  <button
                    data-page="order_routing" onClick={() => handleNavClick('order_routing')}
                    title={isCollapsed ? 'Order Chain Routing' : ''}
                    className={navItemClass(activeTab === 'order_routing')}
                  >
                    {activePill(activeTab === 'order_routing')}
                    <Briefcase className={`w-4 h-4 shrink-0 ${activeTab === 'order_routing' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>Order Chain Routing</span>}
                  </button>
                  <button
                    data-page="catalog_dealers" onClick={() => handleNavClick('catalog_dealers')}
                    title={isCollapsed ? 'Doors & Dealers' : ''}
                    className={navItemClass(activeTab === 'catalog_dealers')}
                  >
                    {activePill(activeTab === 'catalog_dealers')}
                    <Briefcase className={`w-4 h-4 shrink-0 ${activeTab === 'catalog_dealers' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>Doors & Dealers</span>}
                  </button>
                  </>
                )}
              </div>
            </div>
          )}

          {String(currentUser?.role || '').trim().toLowerCase() === 'leads coordinator' && <div className="space-y-0.5"><button data-page="lead_followups" onClick={() => handleNavClick('lead_followups')} title={isCollapsed ? 'Lead Follow-ups' : ''} className={navItemClass(activeTab === 'lead_followups')}>{activePill(activeTab === 'lead_followups')}<Users className="w-4 h-4 shrink-0" />{!isCollapsed && <span>Lead Follow-ups</span>}</button></div>}
          {String(currentUser?.role || '').trim().toLowerCase().includes('sales coordinator') && (
            <div className="space-y-0.5">
              <button
                data-page="dealer_calls" onClick={() => handleNavClick('dealer_calls')}
                title={isCollapsed ? 'Dealer Calls' : ''}
                className={navItemClass(activeTab === 'dealer_calls')}
              >
                {activePill(activeTab === 'dealer_calls')}
                <Users className={`w-4 h-4 shrink-0 ${activeTab === 'dealer_calls' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Dealer Calls</span>}
              </button>
              <button
                data-page="sc_targets" onClick={() => handleNavClick('sc_targets')}
                title={isCollapsed ? 'Dealer Targets' : ''}
                className={navItemClass(activeTab === 'sc_targets')}
              >
                {activePill(activeTab === 'sc_targets')}
                <ChartColumn className={`w-4 h-4 shrink-0 ${activeTab === 'sc_targets' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Dealer Targets</span>}
              </button>
              <button
                data-page="sc_evening_report" onClick={() => handleNavClick('sc_evening_report')}
                title={isCollapsed ? 'Evening Report' : ''}
                className={navItemClass(activeTab === 'sc_evening_report')}
              >
                {activePill(activeTab === 'sc_evening_report')}
                <FileCheck className={`w-4 h-4 shrink-0 ${activeTab === 'sc_evening_report' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Evening Report</span>}
              </button>
            </div>
          )}
          {['asm', 'asst sales manager', 'area sales manager', 'ssm', 'cso', 'chief sales officer', 'admin'].some((r) => String(currentUser?.role || '').trim().toLowerCase().includes(r)) && (
            <div className="space-y-0.5">
              <button
                data-page="asm_followup" onClick={() => handleNavClick('asm_followup')}
                title={isCollapsed ? 'ASM Follow-up' : ''}
                className={navItemClass(activeTab === 'asm_followup')}
              >
                {activePill(activeTab === 'asm_followup')}
                <Users className={`w-4 h-4 shrink-0 ${activeTab === 'asm_followup' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>ASM Follow-up</span>}
              </button>
              <button
                data-page="asm_weekly_calls" onClick={() => handleNavClick('asm_weekly_calls')}
                title={isCollapsed ? 'Weekly Calls' : ''}
                className={navItemClass(activeTab === 'asm_weekly_calls')}
              >
                {activePill(activeTab === 'asm_weekly_calls')}
                <ClipboardCheck className={`w-4 h-4 shrink-0 ${activeTab === 'asm_weekly_calls' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Weekly Calls</span>}
              </button>
              <button
                data-page="asm_new_dealers" onClick={() => handleNavClick('asm_new_dealers')}
                title={isCollapsed ? 'New Dealers' : ''}
                className={navItemClass(activeTab === 'asm_new_dealers')}
              >
                {activePill(activeTab === 'asm_new_dealers')}
                <Briefcase className={`w-4 h-4 shrink-0 ${activeTab === 'asm_new_dealers' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>New Dealers</span>}
              </button>
              <button
                data-page="asm_notices_reports" onClick={() => handleNavClick('asm_notices_reports')}
                title={isCollapsed ? 'Notices & SSM' : ''}
                className={navItemClass(activeTab === 'asm_notices_reports')}
              >
                {activePill(activeTab === 'asm_notices_reports')}
                <FileCheck className={`w-4 h-4 shrink-0 ${activeTab === 'asm_notices_reports' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Notices & SSM</span>}
              </button>
            </div>
          )}
          {['ssm', 'state sales manager', 'cso', 'chief sales officer', 'admin'].some((r) => String(currentUser?.role || '').trim().toLowerCase().includes(r)) && (
            <div className="space-y-0.5">
              <button
                data-page="ssm_showrooms" onClick={() => handleNavClick('ssm_showrooms')}
                title={isCollapsed ? 'SSM Showrooms' : ''}
                className={navItemClass(activeTab === 'ssm_showrooms')}
              >
                {activePill(activeTab === 'ssm_showrooms')}
                <Briefcase className={`w-4 h-4 shrink-0 ${activeTab === 'ssm_showrooms' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>SSM Showrooms</span>}
              </button>
              <button
                data-page="ssm_visits" onClick={() => handleNavClick('ssm_visits')}
                title={isCollapsed ? 'Dealer Visits' : ''}
                className={navItemClass(activeTab === 'ssm_visits')}
              >
                {activePill(activeTab === 'ssm_visits')}
                <ClipboardCheck className={`w-4 h-4 shrink-0 ${activeTab === 'ssm_visits' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Dealer Visits</span>}
              </button>
              <button
                data-page="ssm_materials_needs" onClick={() => handleNavClick('ssm_materials_needs')}
                title={isCollapsed ? 'Materials & Needs' : ''}
                className={navItemClass(activeTab === 'ssm_materials_needs')}
              >
                {activePill(activeTab === 'ssm_materials_needs')}
                <Package className={`w-4 h-4 shrink-0 ${activeTab === 'ssm_materials_needs' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Materials & Needs</span>}
              </button>
              <button
                data-page="ssm_reports_expenses" onClick={() => handleNavClick('ssm_reports_expenses')}
                title={isCollapsed ? 'SSM Reports' : ''}
                className={navItemClass(activeTab === 'ssm_reports_expenses')}
              >
                {activePill(activeTab === 'ssm_reports_expenses')}
                <FileCheck className={`w-4 h-4 shrink-0 ${activeTab === 'ssm_reports_expenses' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>SSM Reports</span>}
              </button>
            </div>
          )}
          {isSuperAdminUser(currentUser) && (
            <div className="space-y-0.5">
              <button data-page="super_admin" onClick={() => handleNavClick('super_admin')} title={isCollapsed ? 'Super Admin' : ''} className={navItemClass(activeTab === 'super_admin')}>
                {activePill(activeTab === 'super_admin')}
                <ShieldAlert className={`w-4 h-4 shrink-0 ${activeTab === 'super_admin' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>Super Admin</span>}
              </button>
            </div>
          )}
          <div className="space-y-0.5">
            <button data-page="staff_messages" onClick={() => handleNavClick('staff_messages')} title={isCollapsed ? 'Staff Messages' : ''} className={navItemClass(activeTab === 'staff_messages')}>
              {activePill(activeTab === 'staff_messages')}
              <Users className={`w-4 h-4 shrink-0 ${activeTab === 'staff_messages' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
              {!isCollapsed && <span>Staff Messages</span>}
            </button>
            <button data-page="service_tickets" onClick={() => handleNavClick('service_tickets')} title={isCollapsed ? 'Service Tickets' : ''} className={navItemClass(activeTab === 'service_tickets')}>
              {activePill(activeTab === 'service_tickets')}
              <ClipboardCheck className={`w-4 h-4 shrink-0 ${activeTab === 'service_tickets' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
              {!isCollapsed && <span>Service Tickets</span>}
            </button>
            {canAccess(currentUser, 'staff_self_service') && (
              <button data-page="staff_self_service" onClick={() => handleNavClick('staff_self_service')} title={isCollapsed ? 'My Portal' : ''} className={navItemClass(activeTab === 'staff_self_service')}>
                {activePill(activeTab === 'staff_self_service')}
                <ContactRound className={`w-4 h-4 shrink-0 ${activeTab === 'staff_self_service' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                {!isCollapsed && <span>My Portal</span>}
              </button>
            )}
          </div>
          {(qualityControlUser || transportUser || accountsUser) && (
            <div className="space-y-0.5">
              <button
                data-page="route_reports" onClick={() => handleNavClick('route_reports')}
                title={isCollapsed ? 'Route Reports' : ''}
                className={navItemClass(activeTab === 'route_reports')}
              >
                {activePill(activeTab === 'route_reports')}
                <Package className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Route Reports</span>}
              </button>
            </div>
          )}
          {Object.entries(GRANTABLE_PAGES).some(([id]) => hasExplicitPageGrant(personVisibility, id) && hiddenPages[id] !== false && !(id === 'dealers' && canSeeDealers)) && (
            <div className="space-y-0.5">
              {!isCollapsed && <p className="px-3 mb-1 text-[10px] font-semibold uppercase text-slate-400">Additional pages</p>}
              {Object.entries(GRANTABLE_PAGES).filter(([id]) => hasExplicitPageGrant(personVisibility, id) && hiddenPages[id] !== false && !(id === 'dealers' && canSeeDealers)).map(([id, label]) => (
                <button key={id} data-page={id} onClick={() => handleNavClick(id)} title={isCollapsed ? label : ''} className={navItemClass(activeTab === id)}>
                  <FileCheck className="w-4 h-4 shrink-0" />{!isCollapsed && <span>{label}</span>}
                </button>
              ))}
            </div>
          )}
          {/* GROUP 5: ANALYTICS */}
          {canSeeReports && (
            <div>
              {!isCollapsed && (
                <p className="px-3 text-[10px] font-semibold text-[#C1D5C9]/70 uppercase tracking-wider mb-1.5">
                  Analytics
                </p>
              )}
              <div className="space-y-0.5">
                <button
                  data-page="reports" onClick={() => handleNavClick('reports')}
                  title={isCollapsed ? 'Reports' : ''}
                  className={navItemClass(activeTab === 'reports')}
                >
                  {activePill(activeTab === 'reports')}
                  <ChartColumn className={`w-4 h-4 shrink-0 ${activeTab === 'reports' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>Reports</span>}
                </button>
              </div>
            </div>
          )}

        </div>

        {/* 3. ANCHORED EMPLOYEE PROFILE SECTION */}
        <div className="p-3 border-t border-white/10 shrink-0 bg-[#08152B]">
          <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between gap-2'}`}>
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-9 h-9 rounded-full bg-[#1D63D8]/25 text-white font-bold text-xs flex items-center justify-center shrink-0 border border-white/15">
                {getInitials(currentUser?.fullName || currentUser?.name)}
              </div>
              {!isCollapsed && (
                <div className="truncate">
                  <p className="text-[14px] font-semibold text-white truncate leading-tight">
                    {currentUser?.fullName || currentUser?.name || 'Staff User'}
                  </p>
                  <p className="text-[12px] font-medium text-slate-400 truncate">
                    {currentUser?.role || 'Staff'}
                  </p>
                </div>
              )}
            </div>

            {!isCollapsed && (
              <button
                onClick={logout}
                title="Sign Out"
                className="p-2 rounded-[10px] text-slate-400 hover:text-rose-400 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white/40 transition cursor-pointer"
              >
                <LogOut className="w-[18px] h-[18px]" strokeWidth={1.8} />
              </button>
            )}
          </div>
        </div>

      </aside>
    </>
  );
}
