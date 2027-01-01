import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Building2, Phone, Calendar, Clock, Lock, Unlock, CheckCircle2, ListChecks, 
  AlertCircle, AlertTriangle, Layers, Filter, PlusCircle, User, Users,
  ShieldAlert, RefreshCw, Eye, Edit3, CheckCheck, ChevronRight,
  TrendingUp, BarChart3, Inbox, Briefcase, FileText, Bell, Database,
  Menu, X, LogOut, CheckSquare, Search, Command, Bookmark, Megaphone,
  Package, LayoutDashboard
} from 'lucide-react';

import { useAuth } from './AuthContext';
import LoginScreen from './LoginScreen';
import { TASK_STATUSES, TASK_PRIORITIES, canViewTask, canApproveTask, isTaskLockedForUser } from './rbac';
import { getTodayDateString } from './dateUtils';
import { hasPermission, ENTERPRISE_EMPLOYEE_DIRECTORY } from './employeeDirectory';
import { MASTER_DEPARTMENTS, MASTER_DESIGNATIONS } from './orgStructure';
import { 
  initializeCompanyStructure,
  subscribeToDepartments,
  subscribeToDesignations,
  subscribeToEmployees,
  subscribeToTeams,
  subscribeToTeamMembers,
  subscribeToTasks, 
  createFirestoreTask, 
  updateFirestoreTask, 
  subscribeToNotifications,
  subscribeToDealers,
  subscribeToDealerBookings,
  subscribeToOrderWorkflowTasks
} from './firestoreService';
import {
  getScope,
  canAccess,
  SCOPES,
  PAGES,
  normalizeRoleName,
  isAccountsUser,
  isQualityControlUser,
  isTransportUser
} from './permissions';
import { canAccessSales } from './salesPermissions';
import { db } from './firebase';
import { employeeVisibilityKey, hasExplicitPageGrant } from './pageVisibility';
import { 
  collection, query, where, onSnapshot, addDoc, updateDoc, 
  doc, serverTimestamp, Timestamp 
} from 'firebase/firestore';

import Sidebar from './Sidebar';
import TaskAssignmentModal from './TaskAssignmentModal';
import TaskExecutionModal from './TaskExecutionModal';
import SupervisorApprovalModal from './SupervisorApprovalModal';
import CompanyDashboardView from './CompanyDashboardView';
import OrganizationManagementView from './OrganizationManagementView';
import CatalogAndDealersView from './CatalogAndDealersView';
import EditRequestsView from './EditRequestsView';
import AppUpdateModal from './components/AppUpdateModal';
import TeamManagementView from './TeamManagementView';
import TaskPulseTeamView from './TaskPulseTeamView';
import MyTasksPage from './components/tasks/MyTasksPage';
import AddEmployeeModal from './AddEmployeeModal';
import SopTemplatesView from './SopTemplatesView';
import EscalationsView from './EscalationsView';
import TodoReminders from './TodoReminders';
import { useToast } from './ToastContext';
import TeamPerformanceView from './TeamPerformanceView';
import ReportsView from './ReportsView';
import ServiceTicketsView from './service/ServiceTicketsView';
import DealersDirectoryView from './DealersDirectoryView';
import DealerBookingsView from './DealerBookingsView';
import DispatchRoutes from './DispatchRoutes';
import OrderWorkflowView from './OrderWorkflowView';
import { MySalesTarget, SalesStaffTargets } from './components/SalesStaffTargets';
import DoorReturnsPage from './components/DoorReturnsPage';
import LeadsPage from './components/LeadsPage';
import LeadFollowUpReminder from './components/LeadFollowUpReminder';
import GMAppContainer from './gm/GMAppContainer';
import GMTaskOversightView from './gm/GMTaskOversightView';
import TaskCreateModal from './TaskCreateModal';
import DirectorOpsAppContainer from './operations/DirectorOpsAppContainer';
import TeamTodoView from './operations/TeamTodoView';
import RoleDashboard, { getRoleDashboard } from './operations/RoleDashboard';
import QCDashboard from './operations/QCDashboard';
import ApprovalsInbox from './operations/ApprovalsInbox';
import { SalesAreaDesign, SalesExecutiveMobile } from './components/SalesDesignViews';
import { SalesDirectoryOverview, SalesOrdersOverview } from './components/SalesOperationsViews';
import DailyDepartmentReport from './components/DailyDepartmentReport';
import DailyDealerSalesReport from './components/DailyDealerSalesReport';
import SalesCoordinatorDutiesView from './salesCoordinator/SalesCoordinatorDutiesView';
import SalesCoordinatorCallsView from './salesCoordinator/SalesCoordinatorCallsView';
import SalesCoordinatorOrderView from './salesCoordinator/SalesCoordinatorOrderView';
import SalesCoordinatorTargetsView from './salesCoordinator/SalesCoordinatorTargetsView';
import AsmWeeklyCalls from './asm/AsmWeeklyCalls';
import AsmCoordinatorFollowup from './asm/AsmCoordinatorFollowup';
import AsmSettings from './asm/AsmSettings';
import SalesCoordinatorEveningReportView from './salesCoordinator/SalesCoordinatorEveningReportView';
import SalesCoordinatorMediaLibraryView from './salesCoordinator/SalesCoordinatorMediaLibraryView';
import AsmFollowUpView from './asm/AsmFollowUpView';
import AsmWeeklyCallsView from './asm/AsmWeeklyCallsView';
import AsmNewDealersView from './asm/AsmNewDealersView';
import AsmNoticesAndReportsView from './asm/AsmNoticesAndReportsView';
import SsmShowroomView from './ssm/SsmShowroomView';
import SsmDealerVisitsView from './ssm/SsmDealerVisitsView';
import SsmMaterialsAndNeedsView from './ssm/SsmMaterialsAndNeedsView';
import SsmReportsAndExpensesView from './ssm/SsmReportsAndExpensesView';
import StaffMessagesView from './components/StaffMessagesView';
import StaffSelfServiceView from './components/StaffSelfServiceView';
import SuperAdminView, { isSuperAdminUser } from './components/SuperAdminView';

export default function App() {
  const { currentUser, userProfile, loading: authLoading, logout } = useAuth();
  const todayStr = getTodayDateString();


  // Master Data from Live Firestore
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [bookingsLoadState, setBookingsLoadState] = useState('loading');
  const [teams, setTeams] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [scheduleLoadState, setScheduleLoadState] = useState('loading');
  const [departmentOrderTasks, setDepartmentOrderTasks] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Live Dealers & Bookings
  const [dealers, setDealers] = useState([]);
  const [dealerBookings, setDealerBookings] = useState([]);

  // Logged-in user's private to-dos
  const [userTodos, setUserTodos] = useState([]);

  // Active view tab
  const [activeTab, setActiveTab] = useState('dashboard');
  const [taskDirTab, setTaskDirTab] = useState('tasks');
  const [salesDetailView, setSalesDetailView] = useState('');
  const [employeeSubFilter, setEmployeeSubFilter] = useState('all');

  // Modal Dialogs
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isCreateScheduleOpen, setIsCreateScheduleOpen] = useState(false);
  const [assignModalPreset, setAssignModalPreset] = useState(null);
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [selectedTaskForExec, setSelectedTaskForExec] = useState(null);
  const [selectedTaskForApproval, setSelectedTaskForApproval] = useState(null);

  // Responsive Navigation State
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { showToast } = useToast();
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);

  // Quick Search (Ctrl+K)
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Announcements Banner state
  const [announcements, setAnnouncements] = useState([]);

  // Active user: authenticated user profile
  const activeEmployee = useMemo(() => {
    const profile = userProfile || {
      id: currentUser?.uid, uid: currentUser?.uid,
      fullName: currentUser?.displayName || currentUser?.email,
      role: 'Employee', department: 'operations'
    };
    const email = String(currentUser?.email || profile.email || '').trim().toLowerCase();
    const matchingEmployees = employees.filter(e => email && String(e.email || '').trim().toLowerCase() === email);
    return { ...profile, authUid: currentUser?.uid || profile.authUid, email: currentUser?.email || profile.email,
      dealerEmployeeIds: matchingEmployees.flatMap(e => [e.id, e.uid, e.authUid, e.employeeId]).filter(Boolean) };
  }, [userProfile, currentUser, employees]);
  const [pageVisibility, setPageVisibility] = useState({});
  useEffect(() => {
    if (!currentUser?.uid) return undefined;
    return onSnapshot(doc(db, 'orgSettings', 'pageVisibility'), snap => setPageVisibility(snap.data() || {}), () => setPageVisibility({}));
  }, [currentUser?.uid]);
  const roleVisibility = pageVisibility.roles?.[activeEmployee?.role] || {};
  const visibilityKey = employeeVisibilityKey({ ...activeEmployee, email: currentUser?.email || activeEmployee?.email });
  const personVisibility = pageVisibility.users?.[visibilityKey] || {};
  const savedGrants = pageVisibility.grants?.[visibilityKey] || {};
  const personGrants = { ...savedGrants, ...(personVisibility.dealers === true && savedGrants.dealers !== false ? { dealers: true } : {}) };
  const canViewGrantedDealers = hasExplicitPageGrant(personGrants, 'dealers') && personVisibility.dealers !== false;
  const hiddenPages = useMemo(() => Object.fromEntries(Object.entries({ ...roleVisibility, ...personVisibility, ...personGrants }).filter(([, visible]) => visible === false)), [roleVisibility, personVisibility, personGrants]);
  const workflowTasks = useMemo(() => {
    const byId = new Map();
    [...tasks, ...departmentOrderTasks].forEach(task => byId.set(task.id, task));
    return Array.from(byId.values());
  }, [tasks, departmentOrderTasks]);

  const userScope = getScope(activeEmployee);
  const isSales = canAccessSales(activeEmployee);
  const currentUid = currentUser?.uid || activeEmployee?.uid || activeEmployee?.id;

  const canOpenReturns = isQualityControlUser(activeEmployee) || ['sales', 'warehouse'].includes(String(activeEmployee?.department || activeEmployee?.departmentId || '').trim().toLowerCase()) || ['cso', 'chief sales officer'].includes(String(activeEmployee?.role || '').trim().toLowerCase());
  const canOpenLeads = String(activeEmployee?.role || '').trim().toLowerCase() === 'leads coordinator';
  const isSalesEmployee = String(activeEmployee?.department || activeEmployee?.departmentId || '').trim().toLowerCase() === 'sales' &&
    !['cso', 'chief sales officer'].includes(String(activeEmployee?.role || '').trim().toLowerCase());
  const isSalesCoordinatorTab = ['daily_duties', 'dealer_calls', 'sc_new_order', 'sc_targets', 'sc_evening_report', 'sc_door_photos'].includes;
  const canOpenSalesCoordinator = String(activeEmployee?.role || '').trim().toLowerCase().includes('sales coordinator') || ['admin', 'gm', 'general manager', 'md', 'managing director', 'cso', 'chief sales officer', 'asm', 'ssm'].some((r) => String(activeEmployee?.role || '').toLowerCase().includes(r));
  const isAsmUser = ['asm', 'asst sales manager', 'assistant sales manager', 'area sales manager'].includes(String(activeEmployee?.role || '').trim().toLowerCase());
  const canManageAsmSettings = ['cso', 'chief sales officer', 'general manager', 'gm', 'managing director', 'md', 'admin'].includes(String(activeEmployee?.role || '').trim().toLowerCase());
  const salesRole = String(activeEmployee?.role || '').trim().toLowerCase();
  const canOpenAsmViews = isAsmUser || ['ssm', 'state sales manager', 'cso', 'chief sales officer', 'admin'].includes(salesRole);
  const canOpenSsmViews = ['ssm', 'state sales manager', 'cso', 'chief sales officer', 'admin'].includes(salesRole);
  const canOpenTab = tab => tab === 'super_admin' ? isSuperAdminUser({ email: currentUser?.email }) : hiddenPages[tab] === false ? false : (tab === 'all_tasks' || tab === 'service_tickets') ? true : personVisibility[tab] === true ? true : hasExplicitPageGrant(personGrants, tab) ? true : ['staff_messages', 'staff_self_service'].includes(tab) ? true : tab === 'asm_settings' ? canManageAsmSettings : tab === 'asm_coordinators' ? isAsmUser : ['asm_followup', 'asm_weekly_calls', 'asm_new_dealers', 'asm_notices_reports'].includes(tab) ? canOpenAsmViews : ['ssm_showrooms', 'ssm_visits', 'ssm_materials_needs', 'ssm_reports_expenses'].includes(tab) ? canOpenSsmViews : ['daily_duties', 'dealer_calls', 'sc_new_order', 'sc_targets', 'sc_evening_report', 'sc_door_photos'].includes(tab) ? canOpenSalesCoordinator : (tab === 'order_routing' || tab === 'catalog_dealers') ? canAccess(activeEmployee, PAGES.ORGANIZATION) : tab === 'edit_requests' ? true : tab === 'route_reports' ? (isQualityControlUser(activeEmployee) || isTransportUser(activeEmployee) || isAccountsUser(activeEmployee)) : tab === 'my_sales' ? isSalesEmployee : tab === 'lead_followups' ? canOpenLeads : tab === 'door_returns' ? canOpenReturns : tab === 'team_todo' ? canAccess(activeEmployee, 'team_todo') : tab === 'sales_staff_targets'
    ? ['cso', 'chief sales officer', 'asm', 'ssm', 'asst sales manager', 'assistant sales manager', 'area sales manager'].includes(String(activeEmployee?.role || '').trim().toLowerCase())
    : canAccess(activeEmployee, tab);

  // Route Guard Helper with Toast Notification
  const navigateToTabSafe = (targetTab, subFilter = null) => {
    if (!canOpenTab(targetTab) && targetTab !== 'daily_report') {
      showToast("Access Restricted: You don't have permission to view that page.", "warning");
      setActiveTab('dashboard');
      return;
    }
    setActiveTab(targetTab);
    if (subFilter) setEmployeeSubFilter(subFilter);
  };

  // Route Guard check whenever activeTab or activeEmployee changes
  useEffect(() => {
    if (activeTab !== 'dashboard' && activeTab !== 'daily_report' && !canOpenTab(activeTab)) {
      showToast("Access Restricted: You don't have permission to view that page.", "warning");
      setActiveTab('dashboard');
    }
  }, [activeTab, activeEmployee, pageVisibility]);

  // 1. Master Data Listeners
  useEffect(() => {
    setEmployees([]); setTeams([]); setTeamMembers([]); setDealers([]); setDealerBookings([]); setTasks([]); setDepartmentOrderTasks([]); setNotifications([]);
    if (!currentUser?.uid || !userProfile) return undefined;
    const unsubDepts = subscribeToDepartments(setDepartments);
    const unsubDes = subscribeToDesignations(setDesignations);
    const unsubEmps = subscribeToEmployees((liveEmps) => {
      if (liveEmps) {
        const validIds = new Set(ENTERPRISE_EMPLOYEE_DIRECTORY.map((e) => String(e.employeeId || '').trim()));
        const validNames = new Set(ENTERPRISE_EMPLOYEE_DIRECTORY.map((e) => String(e.fullName || '').trim().toLowerCase()));
        const filtered = liveEmps.filter(
          (e) =>
            validIds.has(String(e.employeeId || '').trim()) ||
            validNames.has(String(e.fullName || e.name || '').trim().toLowerCase())
        );
        const isHrManager = ['hr manager', 'hr & admin manager'].includes(String(userProfile.role || '').trim().toLowerCase());
        setEmployees(isHrManager ? liveEmps : filtered);
      }
    }, userProfile);
    const unsubTeams = subscribeToTeams(setTeams, userProfile);
    const unsubMembers = subscribeToTeamMembers(setTeamMembers, userProfile);

    return () => {
      unsubDepts && unsubDepts();
      unsubDes && unsubDes();
      unsubEmps && unsubEmps();
      unsubTeams && unsubTeams();
      unsubMembers && unsubMembers();
    };
  }, [currentUser?.uid, userProfile?.role, userProfile?.department, userProfile?.departmentId, canViewGrantedDealers]);

  useEffect(() => {
    if (!currentUser?.uid || !userProfile) { setDealers([]); return undefined; }
    return subscribeToDealers(setDealers, activeEmployee);
  }, [currentUser?.uid, activeEmployee]);

  useEffect(() => {
    if (!currentUser?.uid || !userProfile) { setDealerBookings([]); return undefined; }
    setBookingsLoadState('loading');
    return subscribeToDealerBookings(list => { setDealerBookings(list); setBookingsLoadState('ready'); }, activeEmployee, () => setBookingsLoadState('error'));
  }, [currentUser?.uid, activeEmployee]);

  // 2. Real-time Tasks & Notifications Stream filtered strictly by RBAC scope
  useEffect(() => {
    if (!currentUser?.uid || !userProfile) return;

    // Use current activeEmployee identifier as stable trigger to prevent re-attaching listeners
    setScheduleLoadState('loading');
    let listenerFailed = false;
    const unsubTasks = subscribeToTasks(userProfile, list => { setTasks(list); if (!listenerFailed) setScheduleLoadState('ready'); }, employees, () => { listenerFailed = true; setScheduleLoadState('error'); });
    const unsubOrderTasks = subscribeToOrderWorkflowTasks(setDepartmentOrderTasks, userProfile);
    const unsubNotifs = subscribeToNotifications(
      [currentUser.uid, activeEmployee?.id, activeEmployee?.employeeId].filter(Boolean),
      setNotifications
    );

    return () => {
      unsubOrderTasks && unsubOrderTasks();
      unsubTasks && unsubTasks();
      unsubNotifs && unsubNotifs();
    };
  }, [currentUser?.uid, userProfile?.role, userProfile?.department, employees]);

  // 3. Private User To-Dos Listener
  useEffect(() => {
    if (!currentUid) return;

    const q = query(collection(db, 'todos'), where('uid', '==', currentUid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          ...data,
          dueAtDate: data.dueAt?.toDate ? data.dueAt.toDate() : (data.dueAt ? new Date(data.dueAt) : null),
          remindAtDate: data.remindAt?.toDate ? data.remindAt.toDate() : (data.remindAt ? new Date(data.remindAt) : null)
        });
      });
      setUserTodos(list);
    }, (err) => {
      console.warn('To-dos listener error:', err);
    });

    return () => unsubscribe();
  }, [currentUid]);

  // 4. Announcements Stream
  useEffect(() => {
    const q = query(collection(db, 'announcements'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = [];
      snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
      setAnnouncements(list);
    }, (err) => {
      console.warn('Announcements listener error:', err);
    });

    return () => unsubscribe();
  }, []);

  // 5. Global Keyboard Shortcut: Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsQuickSearchOpen(prev => !prev);
      }
      if (e.key === 'Escape') {
        setIsQuickSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Review Queue (Tasks completed / submitted waiting for sign-off)
  // Enforces direct reporting manager approverId match and self-approval block
  const pendingApprovals = useMemo(() => {
    if (!activeEmployee) return [];
    return tasks.filter(t => {
      // 1. Task must be finished by the assignee (Pending Review, Pending Sign-Off, or Completed waiting for sign-off)
      const s = (t.status || '').toLowerCase();
      const isSubmitted = s === 'pending review' || s === 'pending sign-off' || s === 'completed' || s === 'done';
      if (!isSubmitted) return false;

      // 2. Direct reporting manager or task assigner check with strict self-approval exclusion
      const myIds = [activeEmployee.id, activeEmployee.uid, activeEmployee.employeeId].filter(Boolean);
      const isAssigner = t.createdById && myIds.includes(t.createdById) && !myIds.includes(t.assignedToId);
      return isAssigner || canApproveTask(activeEmployee, t, employees);
    });
  }, [tasks, activeEmployee, employees]);

  // Active escalations count (for today, excluding completed/cancelled/schedules)
  const escalationsCount = tasks.filter(t => {
    if (t.isSchedule) return false;
    const s = String(t.status || '').toLowerCase();
    if (['completed', 'done', 'cancelled', 'canceled', 'closed', 'approved'].includes(s)) return false;
    const dStr = String(t.deadlineDate || t.dueDate || t.taskDate || t.date || '').slice(0, 10);
    if (dStr && dStr !== todayStr) return false;
    return (
      t.status === 'Blocked' ||
      t.status === 'Operational Blocker' ||
      t.paymentStatus === 'Payment Hold'
    );
  }).length;

  // Task Counts for Badges
  const assignedByMeCount = useMemo(() => {
    if (!currentUid) return 0;
    const empId = activeEmployee?.employeeId;
    return tasks.filter(t => {
      const byId = String(t.assignedById || t.createdById || '');
      return byId === currentUid || (empId && byId === String(empId));
    }).length;
  }, [tasks, currentUid, activeEmployee]);

  const taskCounts = {
    total: tasks.length,
    today: tasks.filter(t => (t.taskDate || t.deadlineDate || '').startsWith(todayStr)).length,
    inProgress: tasks.filter(t => t.status === TASK_STATUSES.IN_PROGRESS).length,
    overdue: tasks.filter(t => t.deadlineDate && t.deadlineDate < todayStr && t.status !== TASK_STATUSES.COMPLETED).length,
    blocked: tasks.filter(t => t.status === TASK_STATUSES.BLOCKED || t.status === 'Blocked').length,
    completed: tasks.filter(t => t.status === TASK_STATUSES.COMPLETED || t.status === 'Completed').length,
    assignedByMeCount
  };

  // Due reminders count
  const dueRemindersCount = useMemo(() => {
    const now = new Date().getTime();
    return userTodos.filter(t => !t.done && t.remindAtDate && t.remindAtDate.getTime() <= now).length;
  }, [userTodos]);

  // Operational Alerts Engine
  const systemAlerts = useMemo(() => {
    const alerts = [];
    if (taskCounts.overdue > 0) {
      alerts.push({
        id: 'alt_overdue',
        type: 'critical',
        title: `${taskCounts.overdue} Tasks Overdue`,
        desc: 'Overdue execution deadlines require immediate supervisor clearance.',
        actionTab: 'my_tasks'
      });
    }
    if (pendingApprovals.length > 0 && canAccess(activeEmployee, PAGES.APPROVALS)) {
      alerts.push({
        id: 'alt_approvals',
        type: 'warning',
        title: `${pendingApprovals.length} Sign-Offs Pending Review`,
        desc: 'Task executions waiting for supervisor decision.',
        actionTab: 'approvals'
      });
    }
    return alerts;
  }, [taskCounts, pendingApprovals, activeEmployee]);

  // Quick Search Results
  const quickSearchResults = useMemo(() => {
    if (!searchQuery.trim()) return { dealers: [], tasks: [], employees: [] };
    const q = searchQuery.toLowerCase();

    return {
      dealers: dealers.filter(d => (d.name || d.firmName || '').toLowerCase().includes(q)).slice(0, 4),
      tasks: tasks.filter(t => (t.title || '').toLowerCase().includes(q)).slice(0, 4),
      employees: employees.filter(e => (e.fullName || e.name || '').toLowerCase().includes(q)).slice(0, 4)
    };
  }, [searchQuery, dealers, tasks, employees]);

  // Handlers
  const handleTaskCreated = async (newTaskData) => {
    try {
      await createFirestoreTask(newTaskData, activeEmployee);
      showToast('Task created and assigned successfully!', 'success');
      // Smooth navigation on submit:
      // If task is assigned to currentUser or self-work, navigate to My Schedule;
      // otherwise, navigate to Tasks Directory or My Schedule based on permissions.
      const assignedId = String(newTaskData.assignedToId || newTaskData.assignedTo || '');
      const myId = String(activeEmployee?.id || activeEmployee?.uid || activeEmployee?.employeeId || '');
      if (assignedId === myId || newTaskData.isSelfLogged) {
        navigateToTabSafe('my_tasks');
      } else if (canAccess(activeEmployee, PAGES.ALL_TASKS)) {
        navigateToTabSafe('all_tasks');
      } else {
        navigateToTabSafe('my_tasks');
      }
    } catch (err) {
      console.error('Failed to create task in Firestore:', err);
      showToast('Error creating task: ' + err.message, 'error');
      throw err;
    }
  };

  const handleTaskUpdated = async (updatedTask) => {
    try {
      await updateFirestoreTask(updatedTask.id, updatedTask, activeEmployee);
      showToast('Task updated successfully!', 'success');
    } catch (err) {
      console.error('Failed to update task in Firestore:', err);
      showToast('Error updating task: ' + err.message, 'error');
    }
  };

  // Quick Add To-Do from Dashboard
  const handleDashboardQuickAddTodo = async (title) => {
    if (!title || !currentUid) return;
    try {
      const todayDateObj = new Date();
      todayDateObj.setHours(18, 0, 0, 0);

      await addDoc(collection(db, 'todos'), {
        title,
        notes: '',
        dueAt: Timestamp.fromDate(todayDateObj),
        remindAt: null,
        priority: 'Medium',
        done: false,
        repeat: 'None',
        uid: currentUid,
        linkedTaskId: null,
        reminded: false,
        createdAt: serverTimestamp()
      });
      showToast('Note added to your Notebook!', 'success');
    } catch (err) {
      console.error('Failed to quick add to-do:', err);
      showToast('Failed to add note: ' + err.message, 'error');
    }
  };

  const handleToggleTodoDone = async (todoId, doneState) => {
    try {
      await updateDoc(doc(db, 'todos', todoId), {
        done: doneState,
        completedAt: doneState ? serverTimestamp() : null
      });
    } catch (err) {
      console.error('Failed to toggle to-do done state:', err);
    }
  };

  const handleFollowUpTask = async (task) => {
    try {
      const todayDateObj = new Date();
      todayDateObj.setHours(todayDateObj.getHours() + 2);

      await addDoc(collection(db, 'todos'), {
        title: `Follow-up: ${task.title}`,
        notes: `Assigned to: ${task.assignedToName || 'Team'}. Status: ${task.status}`,
        dueAt: Timestamp.fromDate(todayDateObj),
        remindAt: Timestamp.fromDate(todayDateObj),
        priority: task.priority || 'Medium',
        done: false,
        repeat: 'None',
        uid: currentUid,
        linkedTaskId: task.id,
        reminded: false,
        createdAt: serverTimestamp()
      });

      showToast(`Follow-up saved to your Notebook for "${task.title}"`, 'success');
    } catch (err) {
      console.error('Failed to add follow-up to to-dos:', err);
      showToast('Failed to add follow-up: ' + err.message, 'error');
    }
  };

  // Loading Screen
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F3F6FA] flex flex-col items-center justify-center p-6 space-y-4">
        <img src="/stark-logo.png" alt="STARK Steel Doors" className="w-48 max-w-full rounded-xl" />
        <div className="text-center">
          <p className="text-xs text-slate-400">Loading SalesDoor Enterprise Platform...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated
  if (!currentUser) {
    return <LoginScreen />;
  }

  const userEmail = String(currentUser?.email || userProfile?.email || '').trim().toLowerCase();
  const isInDirectory = employees.some((e) => {
    const active = String(e.status || 'active').trim().toLowerCase() === 'active';
    if (!active) return false;
    return (
      (e.uid && e.uid === currentUser.uid) ||
      e.id === currentUser.uid ||
      (userEmail && String(e.email || '').trim().toLowerCase() === userEmail)
    );
  });

  if (employees.length > 0 && !isInDirectory && !userProfile?.hrApproved && !userProfile?.role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF9] p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Clock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[#0F172A]">Waiting for HR Approval</h1>
          <p className="text-xs text-slate-500 leading-5">
            Your account (<strong>{userEmail || currentUser.uid}</strong>) is not in the active Employee Directory yet. Please wait for HR to approve your access.
          </p>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full rounded-xl bg-[#05331F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#07472b] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (
    normalizeRoleName(activeEmployee?.role) === 'General Manager' ||
    normalizeRoleName(activeEmployee?.role) === 'Director Operations' ||
    normalizeRoleName(activeEmployee?.role) === 'Director of Operations (DOO)'
  ) {
    return (
      <>
        <DirectorOpsAppContainer
          notifications={notifications}
          currentUser={{ ...activeEmployee, email: currentUser?.email }}
          hiddenPages={hiddenPages}
          tasks={tasks}
          scheduleLoadState={scheduleLoadState}
          employees={employees}
          departments={departments}
          dealers={dealers}
          dealerBookings={dealerBookings}
          doorEvents={[]}
          onSignOut={logout}
          onOpenAssignModal={() => setIsAssignModalOpen(true)}
          onCreateTask={async task => {
            await createFirestoreTask(task, activeEmployee);
            showToast('Task created successfully', 'success');
          }}
          showToast={showToast}
        />
        {isAssignModalOpen && (
          <TaskAssignmentModal
            isOpen={isAssignModalOpen}
            onClose={() => {
              setIsAssignModalOpen(false);
              setAssignModalPreset(null);
            }}
            employees={employees}
            departments={departments}
            currentUser={activeEmployee}
            teams={teams}
            teamMembers={teamMembers}
            preset={assignModalPreset}
            onTaskCreated={async task => {
              await createFirestoreTask(task, activeEmployee);
            }}
          />
        )}
      </>
    );
  }

  if (false) {
    return (
      <>
        <GMAppContainer
          currentUser={activeEmployee}
          tasks={tasks}
          employees={employees}
          departments={departments}
          designations={designations}
          notifications={notifications}
          reports={[]}
          onSignOut={logout}
          onOpenAssignModal={() => setIsAssignModalOpen(true)}
          onReviewReport={(report, status) => {
            showToast(`Report marked as ${status}`, 'success');
          }}
          onSubmitCorporateReport={() => {
            showToast('Consolidated report submitted to Managing Director', 'success');
          }}
        />
        {isAssignModalOpen && (
          <TaskAssignmentModal
            isOpen={isAssignModalOpen}
            onClose={() => {
              setIsAssignModalOpen(false);
              setAssignModalPreset(null);
            }}
            employees={employees}
            departments={departments}
            currentUser={activeEmployee}
            teams={teams}
            teamMembers={teamMembers}
            initialPreset={assignModalPreset}
            onTaskCreated={async (task) => {
              await createFirestoreTask(task, activeEmployee);
            }}
          />
        )}
      </>
    );
  }

  if (
    normalizeRoleName(activeEmployee?.role) === 'Director Operations' ||
    normalizeRoleName(activeEmployee?.role) === 'Director of Operations (DOO)'
  ) {
    return (
      <>
        <DirectorOpsAppContainer
          notifications={notifications}
          currentUser={activeEmployee}
          tasks={tasks}
          scheduleLoadState={scheduleLoadState}
          employees={employees}
          departments={departments}
          teams={teams}
          teamMembers={teamMembers}
          dealers={dealers}
          dealerBookings={dealerBookings}
          doorEvents={[]}
          onSignOut={logout}
          onCreateTask={async task => { await createFirestoreTask(task, activeEmployee); }}
          showToast={showToast}
        />
        {isAssignModalOpen && (
          <TaskAssignmentModal
            isOpen={isAssignModalOpen}
            onClose={() => {
              setIsAssignModalOpen(false);
              setAssignModalPreset(null);
            }}
            employees={employees}
            departments={departments}
            currentUser={activeEmployee}
            teams={teams}
            teamMembers={teamMembers}
            initialPreset={assignModalPreset}
            tasks={tasks}
            onTaskCreated={async (task) => {
              await createFirestoreTask(task, activeEmployee);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F4FA] text-[#1F2340] font-sans flex flex-row">

      {/* 1. Left Navigation Sidebar (In-flow fixed width column on desktop, NO double margin) */}
      <AppUpdateModal />
      <Sidebar
        pageVisibility={personVisibility}
        currentUser={{ ...activeEmployee, email: currentUser?.email }}
        hiddenPages={hiddenPages}
        personVisibility={personGrants}
        activeTab={activeTab}
        onTabChange={(tab, sub) => {
          navigateToTabSafe(tab, sub);
          setIsMobileMoreOpen(false);
        }}
        employeeSubFilter={employeeSubFilter}
        onSubFilterChange={setEmployeeSubFilter}
        taskCounts={taskCounts}
        pendingApprovalsCount={pendingApprovals.filter(t => t.approvalStatus !== 'approved' && t.approvalStatus !== 'rejected').length}
        escalationsCount={escalationsCount}
        dueRemindersCount={dueRemindersCount}
        onOpenAssignModal={() => setIsAssignModalOpen(true)}
        systemAlerts={systemAlerts}
        onNavigateToTab={navigateToTabSafe}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
      />

      {/* 2. Main Content Wrapper: flex-1 min-w-0, full height */}
      <div className="flex-1 min-w-0 flex flex-col">
        
        {/* Global Announcement Banner */}
        {announcements.length > 0 && (
          <div className="bg-[#14283F] text-white px-4 sm:px-6 lg:px-8 py-2 text-xs flex items-center justify-between border-b border-[#1D3854] w-full">
            <div className="w-full flex items-center justify-between">
              <div className="flex items-center gap-2 truncate">
                <Megaphone className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-semibold">{announcements[0].title || 'Company Notice'}:</span>
                <span className="text-emerald-100/90 truncate">{announcements[0].message}</span>
              </div>
              <span className="text-[10px] text-emerald-300 font-medium shrink-0 ml-2">
                {announcements[0].department === 'all' ? 'All Personnel' : announcements[0].department}
              </span>
            </div>
          </div>
        )}

        {/* Main Body */}
        <main className="workspace-content w-full flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8">
          <div className="w-full space-y-6">
            
            {activeTab === 'dashboard' && isSalesEmployee && !String(activeEmployee?.role || '').toLowerCase().includes('sales coordinator') && <MySalesTarget />}
            {activeTab === 'my_sales' && canOpenTab(activeTab) && <div className="space-y-4"><div><h1 className="text-xl font-bold">My Sales</h1><p className="mt-1 text-xs text-slate-500">Your monthly target and today&apos;s sales update.</p></div><MySalesTarget /></div>}

            {/* VIEW 1: Performance Dashboard (Tailored strictly by scope) */}
            {activeTab === 'dashboard' && ['expansion manager', 'expansion head', 'marketing manager', 'marketing head'].includes(String(activeEmployee?.role || activeEmployee?.designation || '').toLowerCase()) && (
              <SalesAreaDesign type={String(activeEmployee?.role || activeEmployee?.designation || '').toLowerCase().includes('marketing') ? 'marketing' : 'expansion'} tasks={tasks} />
            )}
            {activeTab === 'dashboard' && String(activeEmployee?.role || activeEmployee?.designation || '').toLowerCase() === 'qc dispatch supervisor' ? (
              <QCDashboard
                currentUser={activeEmployee}
                tasks={tasks}
                notifications={notifications}
                onNavigate={navigateToTabSafe}
                onOpenTaskDetails={setSelectedTaskForExec}
                onMarkNotificationRead={(id) => updateDoc(doc(db, 'notifications', id), { read: true }).catch(() => {})}
              />
            ) : activeTab === 'dashboard' && getRoleDashboard(activeEmployee?.role || activeEmployee?.designation) && (
              <RoleDashboard config={getRoleDashboard(activeEmployee?.role || activeEmployee?.designation)} currentUser={activeEmployee} tasks={tasks} bookings={dealerBookings} bookingsLoadState={bookingsLoadState} onNavigate={navigateToTabSafe} />
            )}
            {activeTab === 'dashboard' && !getRoleDashboard(activeEmployee?.role || activeEmployee?.designation) && !['expansion manager', 'expansion head', 'marketing manager', 'marketing head'].includes(String(activeEmployee?.role || activeEmployee?.designation || '').toLowerCase()) && (
              <>
              {['sales executive', 'sales executives', 'field sales executive'].includes(String(activeEmployee?.role || activeEmployee?.designation || '').toLowerCase()) && <div className="sm:hidden"><SalesExecutiveMobile currentUser={activeEmployee} tasks={tasks} onNavigate={navigateToTabSafe} onOpenTask={setSelectedTaskForExec} onAdd={() => navigateToTabSafe('my_tasks')} /></div>}
              <div className={['sales executive', 'sales executives', 'field sales executive'].includes(String(activeEmployee?.role || activeEmployee?.designation || '').toLowerCase()) ? 'hidden sm:block' : ''}>
              <CompanyDashboardView 
                tasks={tasks} 
                departments={departments}
                employees={employees}
                teams={teams}
                currentUser={activeEmployee}
                todos={userTodos}
                bookings={dealerBookings}
                onNavigateToTab={navigateToTabSafe}
                onOpenTaskDetails={(task) => setSelectedTaskForExec(task)}
                onOpenAssignModal={null}
                onQuickAddTodo={handleDashboardQuickAddTodo}
                onToggleTodoDone={handleToggleTodoDone}
              />
              </div>
              </>
            )}

            {activeTab === 'dashboard' && canOpenLeads && <LeadFollowUpReminder onOpen={() => navigateToTabSafe('lead_followups')} />}
            {activeTab === 'lead_followups' && canOpenLeads && <LeadsPage />}
            {activeTab === 'door_returns' && canOpenReturns && <DoorReturnsPage bookings={dealerBookings} currentUser={activeEmployee} />}
            {activeTab === 'sales_staff_targets' && canOpenTab(activeTab) && <div className="space-y-4"><div><h1 className="text-xl font-bold">Sales Staff Targets</h1><p className="mt-1 text-xs text-slate-500">Set monthly door targets for your sales team.</p></div><SalesStaffTargets currentUser={activeEmployee} employees={employees} /></div>}

            {/* VIEW 1.5: Team Performance View (Company, Dept & Downline scopes) */}
            {activeTab === 'team_performance' && canAccess(activeEmployee, PAGES.TEAM_PERFORMANCE) && (
              <TeamPerformanceView
                employees={employees}
                tasks={tasks}
                departments={departments}
                teams={teams}
                currentUser={activeEmployee}
                onOpenAssignModal={(preset) => {
                  setAssignModalPreset(preset || null);
                  setIsAssignModalOpen(true);
                }}
                onNavigateToTab={navigateToTabSafe}
                onOpenTaskDetails={(task) => setSelectedTaskForExec(task)}
              />
            )}

            {/* VIEW 2: Dealer Bookings (Daily Order Management) */}
            {activeTab === 'bookings' && canAccess(activeEmployee, PAGES.BOOKINGS) && (
              isAccountsUser(activeEmployee) || isQualityControlUser(activeEmployee) || isTransportUser(activeEmployee) ? (
                <OrderWorkflowView
                  currentUser={activeEmployee}
                  bookings={dealerBookings}
                  bookingsLoadState={bookingsLoadState}
                  tasks={workflowTasks}
                  stage={isAccountsUser(activeEmployee) ? 'accounts' : isQualityControlUser(activeEmployee) ? 'qc' : 'transportation'}
                  onOpenTaskDetails={(task) => setSelectedTaskForExec(task)}
                />
              ) : (
                <DealerBookingsView
                  currentUser={activeEmployee}
                  bookings={dealerBookings}
                  dealers={dealers}
                  employees={employees}
                  tasks={workflowTasks}
                  onOpenAssignOrderModal={(preset) => {
                    setAssignModalPreset(preset);
                    setIsAssignModalOpen(true);
                  }}
                  onOpenTaskDetails={(task) => setSelectedTaskForExec(task)}
                />
              )
            )}

            {/* VIEW 2.5: Dedicated Dealers Directory View */}
            {activeTab === 'dealers' && canOpenTab('dealers') && (
              salesDetailView !== 'dealers' ? <SalesDirectoryOverview currentUser={{ ...activeEmployee, canViewGrantedDealers }} dealers={dealers} bookings={dealerBookings} employees={employees} onManage={() => setSalesDetailView('dealers')} /> : <div><button onClick={() => setSalesDetailView('')} className="mb-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">← Dealer overview</button>
              <DealersDirectoryView
                currentUser={{ ...activeEmployee, canViewGrantedDealers }}
                dealers={dealers}
                bookings={dealerBookings}
                employees={employees}
                onOpenAssignOrderModal={(prefill) => {
                  setAssignModalPreset(prefill);
                  setIsAssignModalOpen(true);
                }}
                onNavigateToTab={navigateToTabSafe}
              /></div>
            )}

            {activeTab === 'edit_requests' && (
              <EditRequestsView bookings={dealerBookings} currentUser={activeEmployee} />
            )}
            {activeTab === 'catalog_dealers' && canAccess(activeEmployee, PAGES.ORGANIZATION) && (
              <CatalogAndDealersView currentUser={activeEmployee} dealers={dealers} />
            )}
            {activeTab === 'order_routing' && canAccess(activeEmployee, PAGES.ORGANIZATION) && (
              <OrganizationManagementView
                key="order_routing"
                departments={departments}
                designations={designations}
                employees={employees}
                currentUser={activeEmployee}
                initialTab="order_routing"
              />
            )}
            {activeTab === 'organization' && canOpenTab('organization') && (
              <OrganizationManagementView
                key="order_routing"
                departments={departments}
                designations={designations}
                employees={employees}
                teams={teams}
                teamMembers={teamMembers}
                currentUser={activeEmployee}
                onOpenAddEmployee={() => setIsAddEmployeeModalOpen(true)}
                onEmployeeAdded={(newEmp) => setEmployees(prev => [...prev, newEmp])}
                onEmployeeUpdated={(updatedEmp) => {
                  setEmployees(prev => prev.map(e => e.id === updatedEmp.id ? updatedEmp : e));
                }}
                onEmployeeDeleted={(delId) => {
                  setEmployees(prev => prev.filter(e => e.id !== delId));
                }}
                onDesignationUpdated={(updatedDes) => {
                  setDesignations(prev => prev.map(d => d.id === updatedDes.id ? updatedDes : d));
                }}
              />
            )}

            {/* VIEW 3.5: Team Management Module */}
            {activeTab === 'teams' && canAccess(activeEmployee, PAGES.TEAMS) && (
              <TeamManagementView
                teams={teams}
                teamMembers={teamMembers}
                employees={employees}
                departments={departments}
                currentUser={activeEmployee}
                onOpenAssignModal={(preset) => {
                  setAssignModalPreset(preset || null);
                  setIsAssignModalOpen(true);
                }}
                onTeamCreated={(newTeam) => {
                  setTeams(prev => {
                    const updated = [...prev, newTeam];
                    try { localStorage.setItem('salesdoor_teams_cache', JSON.stringify(updated)); } catch {}
                    return updated;
                  });
                }}
                onTeamUpdated={(upTeam) => {
                  setTeams(prev => {
                    const updated = prev.map(t => t.id === upTeam.id ? upTeam : t);
                    try { localStorage.setItem('salesdoor_teams_cache', JSON.stringify(updated)); } catch {}
                    return updated;
                  });
                }}
                onTeamMembersUpdated={(updatedMembers) => {
                  setTeamMembers(updatedMembers);
                  try { localStorage.setItem('salesdoor_team_members_cache', JSON.stringify(updatedMembers)); } catch {}
                }}
              />
            )}

            {/* VIEW 4: Approvals & Exception Queue */}
            {activeTab === 'approvals' && canOpenTab('approvals') && (
              <ApprovalsInbox
                tasks={pendingApprovals}
                currentUser={activeEmployee}
                onApprovalDecided={handleTaskUpdated}
                showToast={showToast}
              />
            )}

            {/* VIEW 5: Escalations & Operational Bottlenecks (Company & Dept scope only) */}
            {activeTab === 'escalations' && canAccess(activeEmployee, PAGES.ESCALATIONS) && (
              <EscalationsView
                tasks={tasks}
                currentUser={activeEmployee}
                onNudgeTask={async (taskId) => {
                  try {
                    await updateFirestoreTask(taskId, {
                      lastNudgedAt: new Date().toISOString(),
                      lastNudgedBy: activeEmployee.fullName || activeEmployee.name
                    }, activeEmployee);
                    showToast('Nudge reminder sent to assignee successfully.', 'success');
                  } catch (e) {
                    showToast('Nudge failed: ' + e.message, 'error');
                  }
                }}
                onReassignTask={(task) => {
                  setAssignModalPreset({
                    title: `Reassigned: ${task.title}`,
                    description: task.description,
                    priority: TASK_PRIORITIES.HIGH,
                    department: task.departmentId || task.department
                  });
                  setIsAssignModalOpen(true);
                }}
              />
            )}

            {/* VIEW 7: Operational Reports (Company & Dept scopes) */}
            {activeTab === 'route_reports' && (
              <DispatchRoutes
                stage={isQualityControlUser(activeEmployee) ? 'qc' : isAccountsUser(activeEmployee) ? 'accounts' : 'transportation'}
                currentUser={activeEmployee}
              />
            )}
            {activeTab === 'daily_report' && (String(activeEmployee?.role || '').trim().toLowerCase() === 'operations head' ? <DailyDealerSalesReport currentUser={activeEmployee} /> : <DailyDepartmentReport currentUser={activeEmployee} employees={employees} tasks={tasks} />)}
            {activeTab === 'asm_settings' && canManageAsmSettings && <AsmSettings currentUser={activeEmployee} />}
            {activeTab === 'asm_coordinators' && isAsmUser && <AsmCoordinatorFollowup currentUser={activeEmployee} />}
            {activeTab === 'asm_weekly_calls' && isAsmUser && <AsmWeeklyCalls currentUser={activeEmployee} />}
            {activeTab === 'daily_duties' && <SalesCoordinatorDutiesView currentUser={activeEmployee} />}
            {activeTab === 'dealer_calls' && <SalesCoordinatorCallsView currentUser={activeEmployee} dealers={dealers} />}
            {activeTab === 'sc_targets' && <SalesCoordinatorTargetsView currentUser={activeEmployee} dealers={dealers} employees={employees} />}
            {activeTab === 'sc_evening_report' && <SalesCoordinatorEveningReportView currentUser={activeEmployee} dealers={dealers} />}
            {activeTab === 'sc_door_photos' && <SalesCoordinatorMediaLibraryView currentUser={activeEmployee} />}
            {activeTab === 'asm_followup' && <AsmFollowUpView currentUser={activeEmployee} employees={employees} bookings={dealerBookings} />}
            {activeTab === 'asm_weekly_calls' && !isAsmUser && <AsmWeeklyCallsView currentUser={activeEmployee} dealers={dealers} />}
            {activeTab === 'asm_new_dealers' && <AsmNewDealersView currentUser={activeEmployee} dealers={dealers} employees={employees} />}
            {activeTab === 'asm_notices_reports' && <AsmNoticesAndReportsView currentUser={activeEmployee} bookings={dealerBookings} />}
            {activeTab === 'ssm_showrooms' && <SsmShowroomView currentUser={activeEmployee} />}
            {activeTab === 'ssm_visits' && <SsmDealerVisitsView currentUser={activeEmployee} dealers={dealers} />}
            {activeTab === 'ssm_materials_needs' && <SsmMaterialsAndNeedsView currentUser={activeEmployee} dealers={dealers} />}
            {activeTab === 'ssm_reports_expenses' && <SsmReportsAndExpensesView currentUser={activeEmployee} />}
            {activeTab === 'staff_messages' && <StaffMessagesView currentUser={activeEmployee} employees={employees} />}
            {activeTab === 'service_tickets' && <ServiceTicketsView currentUser={activeEmployee} employees={employees} dealers={dealers} />}
            {activeTab === 'staff_self_service' && <StaffSelfServiceView currentUser={activeEmployee} />}
            {activeTab === 'super_admin' && isSuperAdminUser({ email: currentUser?.email }) && (
              <SuperAdminView currentUser={activeEmployee} employees={employees} dealers={dealers} bookings={dealerBookings} onNavigate={navigateToTabSafe} />
            )}
            {activeTab === 'reports' && canOpenTab('reports') && (
              <DailyDealerSalesReport currentUser={activeEmployee} />
            )}

            {/* VIEW 8: All Tasks & Pulse View (with Tasks, Sign-Offs, Blockers tabs) */}
            {activeTab === 'all_tasks' && canOpenTab('all_tasks') && (
              <div className="space-y-4">
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                  {[
                    { id: 'tasks', label: 'Tasks' },
                    { id: 'signoffs', label: `Sign-Offs${pendingApprovals.filter(t => t.approvalStatus !== 'approved' && t.approvalStatus !== 'rejected').length ? ` (${pendingApprovals.filter(t => t.approvalStatus !== 'approved' && t.approvalStatus !== 'rejected').length})` : ''}` },
                    { id: 'blockers', label: `Blockers${escalationsCount ? ` (${escalationsCount})` : ''}` }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTaskDirTab(tab.id)}
                      className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        taskDirTab === tab.id ? 'bg-[#14283F] text-white' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {taskDirTab === 'tasks' && (
                  <TaskPulseTeamView
                tasks={(() => {
                  const r = String(activeEmployee?.role || '').toLowerCase();
                  if (['md', 'managing director', 'gm', 'general manager', 'genaral manager', 'director', 'admin'].some(k => r.includes(k))) {
                    return tasks;
                  }
                  const myIds = new Set([activeEmployee?.id, activeEmployee?.uid, activeEmployee?.employeeId].filter(Boolean).map(String));
                  return tasks.filter(t => {
                    const ids = [t.assignedToId, t.assignedTo, t.assigneeId, t.createdById, ...(Array.isArray(t.assigneeIds) ? t.assigneeIds : [])].filter(Boolean).map(String);
                    return ids.some(id => myIds.has(id));
                  });
                })()}
                employees={employees}
                teams={teams}
                teamMembers={teamMembers}
                departments={departments}
                currentUser={activeEmployee}
                initialViewMode="all_tasks"
                onTaskCreated={handleTaskCreated}
                onTaskUpdated={handleTaskUpdated}
                onOpenTaskDetails={(task) => setSelectedTaskForExec(task)}
                onOpenAssignModal={null}
                onFollowUpTask={handleFollowUpTask}
              />
                )}

                {taskDirTab === 'signoffs' && (
                  <ApprovalsInbox
                    tasks={pendingApprovals}
                    currentUser={activeEmployee}
                    onApprovalDecided={handleTaskUpdated}
                    showToast={showToast}
                  />
                )}

                {taskDirTab === 'blockers' && (
                  <EscalationsView
                    tasks={tasks}
                    currentUser={activeEmployee}
                    onNavigateToTab={navigateToTabSafe}
                  />
                )}
              </div>
            )}

            {activeTab === 'team_todo' && (
              <TeamTodoView tasks={tasks} employees={employees} selectedDate={todayStr} currentUser={activeEmployee} />
            )}

            {activeTab === 'my_tasks' && canAccess(activeEmployee, PAGES.MY_TASKS) && (
              <>
              <GMTaskOversightView
                myScheduleOnly
                tasks={tasks}
                currentUser={activeEmployee}
                departments={departments}
                employees={employees}
                onOpenAssignModal={null}
                onOpenCreateModal={() => setIsCreateScheduleOpen(true)}
                onSelectTask={(task) => setSelectedTaskForExec(task)}
              />
              <TaskCreateModal
                isOpen={isCreateScheduleOpen}
                onClose={() => setIsCreateScheduleOpen(false)}
                currentUser={activeEmployee}
                onSave={async (data) => {
                  const myId = activeEmployee?.id || activeEmployee?.uid || '';
                  const payload = {
                    ...data,
                    assigneeId: myId,
                    assignedToId: myId,
                    assignedTo: myId,
                    assigneeIds: myId ? [myId] : [],
                    assigneeName: activeEmployee?.fullName || activeEmployee?.name || '',
                    department: activeEmployee?.department || activeEmployee?.departmentId || '',
                    departmentId: activeEmployee?.departmentId || activeEmployee?.department || '',
                    assignedById: myId,
                    createdById: myId,
                    status: 'Pending',
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                  };
                  const docRef = await addDoc(collection(db, 'tasks'), payload);
                  setTasks(prev => prev.some(t => t.id === docRef.id) ? prev : [{ id: docRef.id, ...payload }, ...prev]);
                  setIsCreateScheduleOpen(false);
                }}
              />
              </>
            )}

            {/* VIEW 8B: Tasks Assigned By Me */}
            {activeTab === 'assigned_tasks' && (
              <TaskPulseTeamView
                tasks={(() => {
                  const r = String(activeEmployee?.role || '').toLowerCase();
                  if (['md', 'managing director', 'gm', 'general manager', 'genaral manager', 'director', 'admin'].some(k => r.includes(k))) {
                    return tasks;
                  }
                  const myIds = new Set([activeEmployee?.id, activeEmployee?.uid, activeEmployee?.employeeId].filter(Boolean).map(String));
                  return tasks.filter(t => {
                    const ids = [t.assignedToId, t.assignedTo, t.assigneeId, t.createdById, ...(Array.isArray(t.assigneeIds) ? t.assigneeIds : [])].filter(Boolean).map(String);
                    return ids.some(id => myIds.has(id));
                  });
                })()}
                employees={employees}
                teams={teams}
                teamMembers={teamMembers}
                departments={departments}
                currentUser={activeEmployee}
                initialViewMode="assigned_by_me"
                onTaskCreated={handleTaskCreated}
                onTaskUpdated={handleTaskUpdated}
                onOpenTaskDetails={(task) => setSelectedTaskForExec(task)}
                onOpenAssignModal={null}
                onFollowUpTask={handleFollowUpTask}
              />
            )}

          </div>
        </main>

        {/* MOBILE BOTTOM NAVIGATION BAR FOR PWA */}
        <nav className="lg:hidden print:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-2 flex items-center justify-around shadow-lg safe-pb">
          {String(activeEmployee?.role || activeEmployee?.designation || '').toLowerCase() === 'qc dispatch supervisor' ? (
            <>
              {[
                ['dashboard', 'Dashboard', LayoutDashboard],
                ['my_tasks', 'My Schedule', Calendar],
                ['qc_orders', 'Orders', Package],
                ['daily_report', 'Daily Report', FileText],
              ].map(([tab, label, Icon]) => (
                <button
                  key={tab}
                  onClick={() => { navigateToTabSafe(tab); setIsMobileMoreOpen(false); }}
                  className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] transition ${
                    activeTab === tab ? 'text-[#1D63D8] font-bold' : 'text-slate-500'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </button>
              ))}
              <button
                onClick={() => setIsMobileMoreOpen(true)}
                className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] text-slate-500"
              >
                <Menu className="w-5 h-5" />
                <span>More</span>
              </button>
            </>
          ) : (
          <>
          <button
            onClick={() => {
              navigateToTabSafe('my_tasks');
              setIsMobileMoreOpen(false);
            }}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl transition ${
              activeTab === 'my_tasks' ? 'text-[#14283F] font-bold' : 'text-slate-400'
            }`}
          >
            <Inbox className="w-5 h-5" />
            <span className="text-[10px]">Schedule</span>
          </button>

          {isSales ? (
            <button
              onClick={() => {
                navigateToTabSafe('bookings');
                setIsMobileMoreOpen(false);
              }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl transition ${
                activeTab === 'bookings' ? 'text-[#14283F] font-bold' : 'text-slate-400'
              }`}
            >
              <Package className="w-5 h-5" />
              <span className="text-[10px]">Bookings</span>
            </button>
          ) : (
            canAccess(activeEmployee, PAGES.TEAM_PERFORMANCE) && (
              <button
                onClick={() => {
                  navigateToTabSafe('team_performance');
                  setIsMobileMoreOpen(false);
                }}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl transition ${
                  activeTab === 'team_performance' ? 'text-[#14283F] font-bold' : 'text-slate-400'
                }`}
              >
                <Users className="w-5 h-5" />
                <span className="text-[10px]">Team</span>
              </button>
            )
          )}

          {canOpenTab('reports') && (
            <button
              onClick={() => {
                navigateToTabSafe('reports');
                setIsMobileMoreOpen(false);
              }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl transition ${
                activeTab === 'reports' ? 'text-[#14283F] font-bold' : 'text-slate-400'
              }`}
            >
              <BarChart3 className="w-5 h-5" />
              <span className="text-[10px]">Reports</span>
            </button>
          )}

          <button
            onClick={() => setIsMobileMoreOpen(prev => !prev)}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl transition relative ${
              isMobileMoreOpen ? 'text-[#14283F] font-bold' : 'text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px]">More</span>
            {dueRemindersCount > 0 && (
              <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
            )}
          </button>
          </>
          )}
        </nav>

        {/* Mobile More Sheet */}
        {isMobileMoreOpen && (
          <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex flex-col justify-end">
            <div className="bg-white rounded-t-3xl p-5 shadow-2xl space-y-4 animate-in slide-in-from-bottom duration-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-sm font-bold text-slate-900">All Modules & Shortcuts</span>
                <button 
                  onClick={() => setIsMobileMoreOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 3-column icon grid */}
              <div className="grid grid-cols-3 gap-3">
                <button
                  onClick={() => { navigateToTabSafe('dashboard'); setIsMobileMoreOpen(false); }}
                  className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#14283F] flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-700">Dashboard</span>
                </button>

                {canOpenTab('my_tasks') && (
                  <button
                    onClick={() => { navigateToTabSafe('my_tasks'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                      <Calendar className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">My Schedule</span>
                  </button>
                )}

                {canOpenTab('all_tasks') && (
                  <button
                    onClick={() => { navigateToTabSafe('all_tasks'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                      <ListChecks className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Task Directory</span>
                  </button>
                )}

                <button
                  onClick={() => { navigateToTabSafe('staff_messages'); setIsMobileMoreOpen(false); }}
                  className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-700">Staff Messages</span>
                </button>

                {canOpenTab('approvals') && (
                  <button
                    onClick={() => { navigateToTabSafe('approvals'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Sign-Offs</span>
                  </button>
                )}

                {canOpenTab('escalations') && (
                  <button
                    onClick={() => { navigateToTabSafe('escalations'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Blockers</span>
                  </button>
                )}

                {canOpenTab('dealers') && (
                  <button
                    onClick={() => { navigateToTabSafe('dealers'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                      <Briefcase className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Dealers</span>
                  </button>
                )}

                {canOpenTab('my_tasks') && (
                  <button
                    onClick={() => { navigateToTabSafe('my_tasks'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                      <Calendar className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">My Schedule</span>
                  </button>
                )}

                {canOpenTab('all_tasks') && (
                  <button
                    onClick={() => { navigateToTabSafe('all_tasks'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                      <ListChecks className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Task Directory</span>
                  </button>
                )}

                <button
                  onClick={() => { navigateToTabSafe('staff_messages'); setIsMobileMoreOpen(false); }}
                  className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-700">Staff Messages</span>
                </button>

                {canOpenTab('approvals') && (
                  <button
                    onClick={() => { navigateToTabSafe('approvals'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Sign-Offs</span>
                  </button>
                )}

                {canOpenTab('escalations') && (
                  <button
                    onClick={() => { navigateToTabSafe('escalations'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Blockers</span>
                  </button>
                )}

                {canOpenTab('dealers') && (
                  <button
                    onClick={() => { navigateToTabSafe('dealers'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                      <Briefcase className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Dealers</span>
                  </button>
                )}

                {isSales && (
                  <>
                    <button
                      onClick={() => { navigateToTabSafe('bookings'); setIsMobileMoreOpen(false); }}
                      className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                    >
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center">
                        <Package className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-semibold text-slate-700">Bookings</span>
                    </button>

                    <button
                      onClick={() => { navigateToTabSafe('dealers'); setIsMobileMoreOpen(false); }}
                      className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                    >
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                        <Briefcase className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-semibold text-slate-700">Dealers</span>
                    </button>
                  </>
                )}

                {canAccess(activeEmployee, PAGES.APPROVALS) && (
                  <button
                    onClick={() => { navigateToTabSafe('approvals'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center relative"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                      <CheckSquare className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Approvals</span>
                    {pendingApprovals.length > 0 && (
                      <span className="absolute top-2 right-4 w-2 h-2 rounded-full bg-amber-500" />
                    )}
                  </button>
                )}

                {canAccess(activeEmployee, PAGES.ESCALATIONS) && (
                  <button
                    onClick={() => { navigateToTabSafe('escalations'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center relative"
                  >
                    <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Escalations</span>
                    {escalationsCount > 0 && (
                      <span className="absolute top-2 right-4 w-2 h-2 rounded-full bg-rose-500" />
                    )}
                  </button>
                )}

                {canAccess(activeEmployee, PAGES.ORGANIZATION) && (
                  <button
                    onClick={() => { navigateToTabSafe('organization'); setIsMobileMoreOpen(false); }}
                    className="p-3 rounded-2xl bg-slate-50 flex flex-col items-center gap-1.5 text-center"
                  >
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">Employees</span>
                  </button>
                )}
              </div>

              <div className="pt-2">
                <button
                  onClick={() => logout()}
                  className="w-full py-2.5 rounded-xl bg-slate-100 text-rose-600 font-semibold text-xs flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Search Dialog (Ctrl+K) */}
      {isQuickSearchOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-4 pt-16">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in duration-150">
            <div className="p-3.5 border-b border-slate-100 flex items-center gap-3">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search tasks, dealers or personnel across the company..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs outline-none bg-transparent"
              />
              <button 
                onClick={() => setIsQuickSearchOpen(false)}
                className="text-[10px] text-slate-400 font-mono bg-slate-100 px-1.5 py-0.5 rounded"
              >
                ESC
              </button>
            </div>

            <div className="p-3 max-h-80 overflow-y-auto space-y-3 text-xs">
              {searchQuery.trim() === '' ? (
                <p className="text-slate-400 py-6 text-center text-xs">Type a keyword to search...</p>
              ) : (
                <>
                  {quickSearchResults.dealers.length > 0 && (
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Dealers</p>
                      <div className="space-y-1">
                        {quickSearchResults.dealers.map(d => (
                          <div 
                            key={d.id}
                            onClick={() => {
                              navigateToTabSafe('dealers');
                              setIsQuickSearchOpen(false);
                            }}
                            className="p-2 rounded-xl hover:bg-slate-50 cursor-pointer flex items-center justify-between"
                          >
                            <span className="font-semibold text-slate-800 truncate">{d.name}</span>
                            <span className="text-[10px] text-slate-400">{d.region}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {quickSearchResults.tasks.length > 0 && (
                    <div className="pt-2 border-t border-slate-100">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Tasks</p>
                      <div className="space-y-1">
                        {quickSearchResults.tasks.map(t => (
                          <div 
                            key={t.id}
                            onClick={() => {
                              setSelectedTaskForExec(t);
                              setIsQuickSearchOpen(false);
                            }}
                            className="p-2 rounded-xl hover:bg-slate-50 cursor-pointer flex items-center justify-between"
                          >
                            <span className="font-semibold text-slate-800 truncate">{t.title}</span>
                            <span className="text-[10px] text-slate-400">{t.assignedToName || 'Assigned'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {quickSearchResults.employees.length > 0 && (
                    <div className="pt-2 border-t border-slate-100">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Employees</p>
                      <div className="space-y-1">
                        {quickSearchResults.employees.map(e => (
                          <div 
                            key={e.id}
                            onClick={() => {
                              navigateToTabSafe('team_performance');
                              setIsQuickSearchOpen(false);
                            }}
                            className="p-2 rounded-xl hover:bg-slate-50 cursor-pointer flex items-center justify-between"
                          >
                            <span className="font-semibold text-slate-800 truncate">{e.fullName || e.name}</span>
                            <span className="text-[10px] text-slate-400">{e.designation}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Task Assignment Modal */}
      <TaskAssignmentModal
        isOpen={isAssignModalOpen}
        onClose={() => {
          setIsAssignModalOpen(false);
          setAssignModalPreset(null);
        }}
        initialPreset={assignModalPreset}
        currentUser={activeEmployee}
        departments={departments}
        employees={employees}
        teams={teams}
        teamMembers={teamMembers}
        onTaskCreated={handleTaskCreated}
      />

      {/* Task Execution Modal */}
      {selectedTaskForExec && (
        <TaskExecutionModal
          isOpen={true}
          onClose={() => setSelectedTaskForExec(null)}
          task={selectedTaskForExec}
          currentUser={activeEmployee}
          allEmployees={employees}
          allTasks={workflowTasks}
          bookings={dealerBookings}
          onTaskUpdated={handleTaskUpdated}
        />
      )}

      {/* Supervisor Approval Modal */}
      {selectedTaskForApproval && (
        <SupervisorApprovalModal
          isOpen={true}
          onClose={() => setSelectedTaskForApproval(null)}
          task={selectedTaskForApproval}
          currentUser={activeEmployee}
          allEmployees={employees}
          onApprovalDecided={handleTaskUpdated}
        />
      )}

      {/* Add Employee Modal */}
      <AddEmployeeModal
        isOpen={isAddEmployeeModalOpen}
        onClose={() => setIsAddEmployeeModalOpen(false)}
        currentUser={activeEmployee}
        departments={departments}
        designations={designations}
        employees={employees}
        onEmployeeAdded={(newEmp) => setEmployees(prev => [...prev, newEmp])}
      />

    </div>
  );
}
