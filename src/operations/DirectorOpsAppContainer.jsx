import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, updateDoc, doc, collection, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import SuperAdminView, { isSuperAdminUser } from '../components/SuperAdminView';
import DirectorOpsShell from './DirectorOpsShell';
import {
  DOODailyOperationsReportView,
  DOODepartmentReportsView,
  DOOSubmissionStatusView,
  DOODepartmentOversightView,
  DOOAnalyticsView
} from './DirectorOpsViews';
import EscalationsView from '../EscalationsView';
import { GMProfileSettingsView, GMCalendarView } from '../gm/GMGovernanceViews';
import GMTaskOversightView from '../gm/GMTaskOversightView';
import TodoView from '../TodoView';
import TodoReminderView from '../TodoReminderView';
import TeamTodoView from './TeamTodoView';
import DailySalesStaffProgressView from './DailySalesStaffProgressView';
import ApprovalsInbox from './ApprovalsInbox';
import SupervisorApprovalModal from '../SupervisorApprovalModal';
import { canApproveTask } from '../permissions';
import { deleteFirestoreTask, updateFirestoreTask } from '../firestoreService';
import LiveOperationsDashboard from './LiveOperationsDashboard';
import DailyDepartmentReport from '../components/DailyDepartmentReport';
import TaskAssignmentModal from '../TaskAssignmentModal';
import TaskCreateModal from '../TaskCreateModal';
import DepartmentWorkspace from './DepartmentWorkspace';
import HierarchyOperationsView from './HierarchyOperationsView';
import { useHierarchyReports } from './useHierarchyReports';

export default function DirectorOpsAppContainer({
  currentUser,
  hiddenPages = {},
  tasks = [],
  notifications = [],
  scheduleLoadState = 'ready',
  employees = [],
  departments = [],
  dealerBookings = [],
  dealers = [],
  teams = [],
  teamMembers = [],
  onSignOut,
  onOpenAssignModal,
  onCreateTask,
  showToast
}) {
  const [activePage, setActivePage] = useState('doo_dashboard');
  const isPageVisible = (page) => {
    const key = page.startsWith('doo_department_') ? 'doo_departments' : page;
    return ['doo_dashboard', 'doo_super_admin', 'doo_notifications'].includes(key) || hiddenPages[key] !== false;
  };
  const navigateToPage = (page) => {
    if (isPageVisible(page)) setActivePage(page);
    else showToast?.('This page is hidden for your role.', 'warning');
  };
  useEffect(() => {
    if (!isPageVisible(activePage)) setActivePage('doo_dashboard');
  }, [activePage, hiddenPages]);
  const [selectedDate, setSelectedDate] = useState(getTodayDateString());
  const hierarchyReports = useHierarchyReports(selectedDate);
  const [deptTab, setDeptTab] = useState('cso');
  const [departmentReports, setDepartmentReports] = useState([]);
  const [departmentReportsStatus, setDepartmentReportsStatus] = useState('loading');
  const [overallReports, setOverallReports] = useState([]);
  const [approvalTask, setApprovalTask] = useState(null);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [createTaskPreset, setCreateTaskPreset] = useState(null);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const pendingApprovals = useMemo(() => tasks.filter(t => ['pending review', 'pending sign-off', 'completed'].includes(String(t.status || '').toLowerCase()) && t.approvalStatus !== 'approved' && canApproveTask(currentUser, t, employees)), [tasks, currentUser, employees]);

  useEffect(() => {
    const unsubDept = onSnapshot(
      collection(db, 'departmentReports'),
      (snap) => { setDepartmentReports(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setDepartmentReportsStatus('ready'); },
      () => setDepartmentReportsStatus('error')
    );
    const unsubOverall = onSnapshot(
      collection(db, 'overallOperationsReports'),
      (snap) => setOverallReports(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    return () => {
      unsubDept();
      unsubOverall();
    };
  }, []);

  const badges = useMemo(() => {
    const pendingReports = departmentReports.filter((r) => r.status === 'submitted').length;
    const openIssues = tasks.filter((t) => String(t.status || '').toLowerCase() === 'blocked').length;
    const unreadNotifications = notifications.filter(notification => !notification.read).length;
    return { pendingReports, openIssues, unreadNotifications };
  }, [departmentReports, tasks, notifications]);

  const handleSaveOverallReport = async (payload) => {
    try {
      await addDoc(collection(db, 'overallOperationsReports'), {
        ...payload,
        submittedBy: currentUser?.id || currentUser?.uid || 'doo',
        submittedByName: currentUser?.name || currentUser?.employeeName || 'Director of Operations',
        createdAt: serverTimestamp()
      });
      showToast?.(
        payload.status === 'submitted'
          ? 'Overall Operations Report saved as submitted'
          : 'Draft saved',
        'success'
      );
    } catch (error) {
      showToast?.('Failed to save Overall Operations Report', 'error');
      throw error;
    }
  };

  const handleReviewReport = async (reportId, nextStatus, comment) => {
    try {
      await updateDoc(doc(db, 'departmentReports', reportId), {
        status: nextStatus,
        dooComment: comment || '',
        reviewedBy: currentUser?.name || currentUser?.employeeName || 'Director of Operations',
        reviewedAt: serverTimestamp()
      });
      showToast?.(`Report marked as ${nextStatus}`, 'success');
    } catch {
      showToast?.('Failed to update report review status', 'error');
    }
  };

  return (
    <DirectorOpsShell
      currentUser={currentUser}
      hiddenPages={hiddenPages}
      activePage={activePage}
      onNavigate={navigateToPage}
      onSignOut={onSignOut}
      onOpenAssignModal={onOpenAssignModal}
      selectedDate={selectedDate}
      onDateChange={setSelectedDate}
      badges={badges}
    >
      {activePage === 'doo_super_admin' && isSuperAdminUser(currentUser) && <SuperAdminView currentUser={currentUser} employees={employees} dealers={dealers} bookings={dealerBookings} />}
      {activePage === 'doo_monthly_sales_details' && (
        <LiveOperationsDashboard selectedDate={selectedDate} tasks={tasks} currentUser={currentUser} onNavigate={navigateToPage} showMonthlyDetails />
      )}
      {activePage === 'doo_dashboard' && (
        <LiveOperationsDashboard
          selectedDate={selectedDate}
          departmentReports={departmentReports}
          departmentReportsStatus={departmentReportsStatus}
          hierarchyReports={hierarchyReports}
          pendingApprovals={pendingApprovals}
          tasks={tasks}
          employees={employees}
          currentUser={currentUser}
          onNavigate={navigateToPage}
          onReviewTask={setApprovalTask}
        />
      )}

      {(activePage === 'doo_departments' || activePage.startsWith('doo_department_')) && <DepartmentWorkspace selectedDepartment={activePage.startsWith('doo_department_') ? activePage.slice('doo_department_'.length) : null} selectedDate={selectedDate} tasks={tasks} employees={employees} bookings={dealerBookings} departmentReports={departmentReports} departmentReportsStatus={departmentReportsStatus} onSelect={id => navigateToPage(id ? `doo_department_${id}` : 'doo_departments')} onNavigate={navigateToPage} />}

      {['doo_daily_report', 'doo_dept_reports', 'doo_submission_status'].includes(activePage) && (
        <HierarchyOperationsView reports={hierarchyReports} selectedDate={selectedDate} onNavigate={navigateToPage} />
      )}
      {activePage === 'doo_role_report' && <DailyDepartmentReport currentUser={currentUser} employees={employees} tasks={tasks} />}



      {activePage === 'doo_sales_overview' && (
        <DOODepartmentReportsView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
          initialTab="cso"
          onReviewReport={handleReviewReport}
        />
      )}

      {activePage === 'doo_ops_overview' && (
        <DOODepartmentReportsView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
          initialTab="operations"
          onReviewReport={handleReviewReport}
        />
      )}

      {activePage === 'doo_finance_overview' && (
        <DOODepartmentReportsView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
          initialTab="cfo"
          onReviewReport={handleReviewReport}
        />
      )}

      {activePage === 'doo_dept_oversight' && (
        <DOODepartmentOversightView
          employees={employees}
          departments={departments}
          departmentReports={departmentReports}
        />
      )}

      {activePage === 'doo_tasks' && (
        <GMTaskOversightView
          hideMetrics
          tasks={tasks}
          currentUser={currentUser}
          loadState={scheduleLoadState}
          onUpdateStatus={(task, status) => updateFirestoreTask(task.id, { status: ({ todo: 'Pending', in_progress: 'In Progress', review: 'Review', done: 'Completed' })[status] }, currentUser, { scheduleStatusUpdate: true })}
          onEditSchedule={(task) => { setEditingSchedule(task); setIsCreateTaskOpen(true); }}
          onDeleteSchedule={(task) => deleteFirestoreTask(task.id, currentUser, { personalSchedule: true })}
          departments={departments}
          employees={employees}
          onOpenCreateModal={(preset) => {
            setEditingSchedule(null);
            setCreateTaskPreset(preset || null);
            setIsCreateTaskOpen(true);
          }}
        />
      )}

      {activePage === 'doo_assign_task' && <TaskAssignmentModal embedded isOpen currentUser={currentUser} tasks={tasks} employees={employees} departments={departments} teams={teams} teamMembers={teamMembers} onTaskCreated={onCreateTask} onClose={() => setActivePage('doo_tasks')} />}
      <TaskCreateModal
        isOpen={isCreateTaskOpen}
        currentUser={currentUser}
        initialPreset={createTaskPreset}
        initialTask={editingSchedule}
        onClose={() => {
          setIsCreateTaskOpen(false);
          setCreateTaskPreset(null);
          setEditingSchedule(null);
        }}
        onSave={(task) => {
          if (editingSchedule) return updateFirestoreTask(editingSchedule.id, task, currentUser, { scheduleStatusUpdate: true });
          const id = currentUser?.id || currentUser?.uid || currentUser?.employeeId;
          const name = currentUser?.fullName || currentUser?.name || '';
          return onCreateTask({ ...task, assignedToId: id, assignedTo: id, assigneeIds: [id], assignedToName: name, assigneeName: name });
        }}
      />

      {activePage === 'doo_todo' && <TodoView currentUser={currentUser} showPageTitle={false} />}
      {activePage === 'doo_approvals' && <ApprovalsInbox tasks={pendingApprovals} onReview={setApprovalTask} />}
      {approvalTask && <SupervisorApprovalModal isOpen onClose={() => setApprovalTask(null)} task={approvalTask} currentUser={currentUser} allEmployees={employees} onApprovalDecided={async task => { await updateFirestoreTask(task.id, task, currentUser); showToast?.('Decision saved', 'success'); }} />}
      {activePage === 'doo_daily_sales_details' && (
        <DailySalesStaffProgressView selectedDate={selectedDate} onBack={() => setActivePage('doo_dashboard')} />
      )}
      {activePage === 'doo_team_todo' && <TeamTodoView tasks={tasks} employees={employees} selectedDate={selectedDate} currentUser={currentUser} />}

      {activePage === 'doo_issues_decisions' && (
        <EscalationsView tasks={tasks} employees={employees} currentUser={currentUser} />
      )}

      {activePage === 'doo_followups' && (
        <DOOSubmissionStatusView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
        />
      )}

      {activePage === 'doo_notifications' && (
        <section className="ops-panel">
          <h2 className="ops-title">Notifications</h2>
          {notifications.length === 0 ? <p className="mt-4 text-sm text-slate-500">No notifications yet.</p> : (
            <div className="mt-3 divide-y divide-slate-100">
              {notifications.map(notification => (
                <div key={notification.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{notification.title || 'Notification'} {!notification.read && <span className="ml-1 text-xs text-blue-700">New</span>}</p>
                    {notification.message && <p className="mt-1 text-xs text-slate-600">{notification.message}</p>}
                  </div>
                  {!notification.read && <button type="button" className="ops-link text-xs" onClick={async () => {
                    try { await updateDoc(doc(db, 'notifications', notification.id), { read: true }); }
                    catch { showToast?.('Could not mark notification as read.', 'error'); }
                  }}>Mark as read</button>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {activePage === 'doo_reminders' && <TodoReminderView currentUser={currentUser} />}

      {activePage === 'doo_calendar' && <GMCalendarView tasks={tasks} />}

      {activePage === 'doo_analytics' && (
        <DOOAnalyticsView
          departmentReports={departmentReports}
          overallReports={overallReports}
        />
      )}

      {activePage === 'doo_profile' && (
        <GMProfileSettingsView currentUser={currentUser} mode="profile" />
      )}
    </DirectorOpsShell>
  );
}
