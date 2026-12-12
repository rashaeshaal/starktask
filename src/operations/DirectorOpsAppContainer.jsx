import React, { useState, useMemo, useEffect } from 'react';
import { addDoc, updateDoc, doc, collection, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import DirectorOpsShell from './DirectorOpsShell';
import {
  DOODailyOperationsReportView,
  DOODepartmentReportsView,
  DOOSubmissionStatusView,
  DOODepartmentOversightView,
  DOOAnalyticsView,
  DOOReportHistoryView
} from './DirectorOpsViews';
import EscalationsView from '../EscalationsView';
import { GMProfileSettingsView, GMCalendarView } from '../gm/GMGovernanceViews';
import GMTaskOversightView from '../gm/GMTaskOversightView';
import TodoView from '../TodoView';
import TodoReminderView from '../TodoReminderView';
import TeamTodoView from './TeamTodoView';
import ApprovalsInbox from './ApprovalsInbox';
import SupervisorApprovalModal from '../SupervisorApprovalModal';
import { canApproveTask } from '../permissions';
import { updateFirestoreTask } from '../firestoreService';
import LiveOperationsDashboard from './LiveOperationsDashboard';
import DailyDepartmentReport from '../components/DailyDepartmentReport';

export default function DirectorOpsAppContainer({
  currentUser,
  tasks = [],
  employees = [],
  departments = [],
  onSignOut,
  onOpenAssignModal,
  showToast
}) {
  const [activePage, setActivePage] = useState('doo_dashboard');
  const [selectedDate, setSelectedDate] = useState(getTodayDateString());
  const [deptTab, setDeptTab] = useState('cso');
  const [departmentReports, setDepartmentReports] = useState([]);
  const [departmentReportsStatus, setDepartmentReportsStatus] = useState('loading');
  const [overallReports, setOverallReports] = useState([]);
  const [approvalTask, setApprovalTask] = useState(null);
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
    return { pendingReports, openIssues };
  }, [departmentReports, tasks]);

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
          ? 'Overall Operations Report submitted to Managing Director'
          : 'Draft saved',
        'success'
      );
    } catch {
      showToast?.('Failed to save Overall Operations Report', 'error');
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
      activePage={activePage}
      onNavigate={setActivePage}
      onSignOut={onSignOut}
      onOpenAssignModal={onOpenAssignModal}
      selectedDate={selectedDate}
      onDateChange={setSelectedDate}
      badges={badges}
    >
      {activePage === 'doo_dashboard' && (
        <LiveOperationsDashboard
          selectedDate={selectedDate}
          departmentReports={departmentReports}
          departmentReportsStatus={departmentReportsStatus}
          tasks={tasks}
          currentUser={currentUser}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'doo_daily_report' && (
        <DOODailyOperationsReportView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
          onSaveOverallReport={handleSaveOverallReport}
        />
      )}
      {activePage === 'doo_role_report' && <DailyDepartmentReport currentUser={currentUser} employees={employees} />}

      {activePage === 'doo_dept_reports' && (
        <DOODepartmentReportsView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
          initialTab={deptTab}
          onReviewReport={handleReviewReport}
        />
      )}

      {activePage === 'doo_submission_status' && (
        <DOOSubmissionStatusView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
        />
      )}

      {activePage === 'doo_report_history' && (
        <DOOReportHistoryView
          departmentReports={departmentReports}
          overallReports={overallReports}
        />
      )}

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
          tasks={tasks}
          departments={departments}
          employees={employees}
          onOpenAssignModal={onOpenAssignModal}
        />
      )}

      {activePage === 'doo_todo' && <TodoView currentUser={currentUser} />}
      {activePage === 'doo_approvals' && <ApprovalsInbox tasks={pendingApprovals} onReview={setApprovalTask} />}
      {approvalTask && <SupervisorApprovalModal isOpen onClose={() => setApprovalTask(null)} task={approvalTask} currentUser={currentUser} allEmployees={employees} onApprovalDecided={async task => { await updateFirestoreTask(task.id, task, currentUser); showToast?.('Decision saved', 'success'); }} />}
      {activePage === 'doo_team_todo' && <TeamTodoView tasks={tasks} employees={employees} selectedDate={selectedDate} />}

      {activePage === 'doo_issues_decisions' && (
        <EscalationsView tasks={tasks} employees={employees} currentUser={currentUser} />
      )}

      {activePage === 'doo_followups' && (
        <DOOSubmissionStatusView
          selectedDate={selectedDate}
          departmentReports={departmentReports}
        />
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
