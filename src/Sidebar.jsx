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
import { canAccessSales } from './salesPermissions';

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
  onToggleCollapse
}) {
  const { logout } = useAuth();
  
  const scope = getScope(currentUser);
  const showSalesModule = canAccessSales(currentUser);
  const isCso = ['cso', 'chief sales officer'].includes(String(currentUser?.role || '').trim().toLowerCase());
  const canSeeMySales = String(currentUser?.department || currentUser?.departmentId || '').trim().toLowerCase() === 'sales' && !isCso;
  const canSeeReturns = isCso || isQualityControlUser(currentUser) || ['sales', 'warehouse'].includes(String(currentUser?.department || currentUser?.departmentId || '').trim().toLowerCase());

  const isGM = normalizeRoleName(currentUser?.role || '') === 'General Manager';

  // Permissions check by central layer
  const canSeeDashboard = canAccess(currentUser, PAGES.DASHBOARD);
  const canSeeTeamPerf = canAccess(currentUser, PAGES.TEAM_PERFORMANCE);
  const canSeeAllTasks = canAccess(currentUser, PAGES.ALL_TASKS);
  const canSeeMyTasks = canAccess(currentUser, PAGES.MY_TASKS);
  const canSeeApprovals = canAccess(currentUser, PAGES.APPROVALS);
  const canSeeEscalations = canAccess(currentUser, PAGES.ESCALATIONS);
  const canSeeTodos = canAccess(currentUser, PAGES.TODOS);
  const canSeeTeams = canAccess(currentUser, PAGES.TEAMS);
  const canSeeEmployees = canAccess(currentUser, PAGES.ORGANIZATION);
  const canSeeDealers = canAccess(currentUser, PAGES.DEALERS);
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
    w-full h-10 flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} rounded-[10px] text-[14px] font-semibold transition-colors cursor-pointer group relative focus:outline-none focus:ring-2 focus:ring-white/40
    ${isActive
      ? 'bg-[#1D63D8] text-white'
      : 'text-slate-300 hover:text-white hover:bg-white/10'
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
            <div className="w-9 h-9 rounded-[10px] bg-[#1D63D8] flex items-center justify-center font-extrabold text-white shrink-0 text-[15px]">
              SS
            </div>
            {!isCollapsed && (
              <div className="truncate">
                <div className="text-[15px] font-extrabold text-white tracking-tight leading-tight truncate">
                  Stark Steel
                </div>
                <div className="text-[12px] font-medium text-slate-400 truncate">
                  Task Management
                </div>
              </div>
            )}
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
                    onClick={() => handleNavClick('dashboard')}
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
                  onClick={() => handleNavClick('my_tasks')}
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
                  onClick={() => handleNavClick('team_todo')}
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
                  onClick={() => handleNavClick('all_tasks')}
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
                  onClick={() => handleNavClick('approvals')}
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
                  onClick={() => handleNavClick('edit_requests')}
                  title={isCollapsed ? 'Edit Requests' : ''}
                  className={navItemClass(activeTab === 'edit_requests')}
                >
                  {activePill(activeTab === 'edit_requests')}
                  <FileCheck className={`w-4 h-4 shrink-0 ${activeTab === 'edit_requests' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>Edit Requests</span>}
                </button>

              {canSeeEscalations && (
                <button
                  onClick={() => handleNavClick('escalations')}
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
          {(canSeeMySales || canSeeReturns || canSeeBookings || (showSalesModule && canSeeDealers)) && (
            <div>
              {!isCollapsed && (
                <p className="px-3 text-[10px] font-semibold text-[#C1D5C9]/70 uppercase tracking-wider mb-1.5">
                  {accountsUser ? 'Finance' : qualityControlUser ? 'Quality Control' : transportUser ? 'Transport' : warehouseUser ? 'Warehouse' : 'Sales Network'}
                </p>
              )}
              <div className="space-y-0.5">
                {canSeeMySales && <button onClick={() => handleNavClick('my_sales')} title={isCollapsed ? 'My Sales' : ''} className={navItemClass(activeTab === 'my_sales')}>
                  {activePill(activeTab === 'my_sales')}
                  <ChartColumn className={`w-4 h-4 shrink-0 ${activeTab === 'my_sales' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>My Sales</span>}
                </button>}
                {canSeeReturns && <button onClick={() => handleNavClick('door_returns')} title={isCollapsed ? 'Door Returns' : ''} className={navItemClass(activeTab === 'door_returns')}>
                  {activePill(activeTab === 'door_returns')}<Package className="w-4 h-4 shrink-0" />{!isCollapsed && <span>Door Returns</span>}
                </button>}
                {isCso && <button onClick={() => handleNavClick('sales_staff_targets')} title={isCollapsed ? 'Sales Staff Targets' : ''} className={navItemClass(activeTab === 'sales_staff_targets')}>
                  {activePill(activeTab === 'sales_staff_targets')}
                  <ChartColumn className={`w-4 h-4 shrink-0 ${activeTab === 'sales_staff_targets' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                  {!isCollapsed && <span>Sales Staff Targets</span>}
                </button>}
                {canSeeDealers && (
                  <button
                    onClick={() => handleNavClick('dealers')}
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
                    onClick={() => handleNavClick('bookings')}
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
                    onClick={() => handleNavClick('organization')}
                    title={isCollapsed ? 'Employees' : ''}
                    className={navItemClass(activeTab === 'organization')}
                  >
                    {activePill(activeTab === 'organization')}
                    <ContactRound className={`w-4 h-4 shrink-0 ${activeTab === 'organization' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>Employees</span>}
                  </button>
                  <button
                    onClick={() => handleNavClick('order_routing')}
                    title={isCollapsed ? 'Order Chain Routing' : ''}
                    className={navItemClass(activeTab === 'order_routing')}
                  >
                    {activePill(activeTab === 'order_routing')}
                    <Briefcase className={`w-4 h-4 shrink-0 ${activeTab === 'order_routing' ? 'text-white' : 'text-[#D0E2D7] group-hover:text-white'}`} />
                    {!isCollapsed && <span>Order Chain Routing</span>}
                  </button>
                  <button
                    onClick={() => handleNavClick('catalog_dealers')}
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

          {String(currentUser?.role || '').trim().toLowerCase() === 'leads coordinator' && <div className="space-y-0.5"><button onClick={() => handleNavClick('lead_followups')} title={isCollapsed ? 'Lead Follow-ups' : ''} className={navItemClass(activeTab === 'lead_followups')}>{activePill(activeTab === 'lead_followups')}<Users className="w-4 h-4 shrink-0" />{!isCollapsed && <span>Lead Follow-ups</span>}</button></div>}
          <div className="space-y-0.5"><button onClick={() => handleNavClick('daily_report')} title={isCollapsed ? 'Daily Report' : ''} className={navItemClass(activeTab === 'daily_report')}>{activePill(activeTab === 'daily_report')}<FileCheck className="w-4 h-4 shrink-0" />{!isCollapsed && <span>Daily Report</span>}</button></div>
          {(qualityControlUser || transportUser || accountsUser) && (
            <div className="space-y-0.5">
              <button
                onClick={() => handleNavClick('route_reports')}
                title={isCollapsed ? 'Route Reports' : ''}
                className={navItemClass(activeTab === 'route_reports')}
              >
                {activePill(activeTab === 'route_reports')}
                <Package className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Route Reports</span>}
              </button>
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
                  onClick={() => handleNavClick('reports')}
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
