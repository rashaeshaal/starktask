import React, { useState, useMemo, useEffect } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import GMShell from './GMShell';
import GMExecutiveDashboard from './GMExecutiveDashboard';
import { GMDepartmentsView, GMDepartmentHeadsView, GMOrgStructureView } from './GMDepartmentsView';
import GMTaskOversightView from './GMTaskOversightView';
import GMDecisionsView from './GMDecisionsView';
import { GMEmployeeWorkReportsView, GMCorporateReportsView, GMReportReviewsView } from './GMReportingViews';
import {
  GMScorecardsView,
  GMCalendarView,
  GMAuditHistoryView,
  GMNotificationsView,
  GMProfileSettingsView
} from './GMGovernanceViews';
import EscalationsView from '../EscalationsView';
import OrganizationManagementView from '../OrganizationManagementView';
import DailyDepartmentReport from '../components/DailyDepartmentReport';

export default function GMAppContainer({
  currentUser,
  tasks = [],
  employees = [],
  departments = [],
  designations = [],
  notifications = [],
  reports = [],
  onSignOut,
  onOpenAssignModal,
  onReviewReport,
  onSubmitCorporateReport
}) {
  const [activePage, setActivePage] = useState('gm_dashboard');
  const [period, setPeriod] = useState('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptKey, setSelectedDeptKey] = useState(null);
  const [selectedEmployeeForReport, setSelectedEmployeeForReport] = useState(null);
  const [decisions, setDecisions] = useState([]);
  const [liveReports, setLiveReports] = useState(reports);

  useEffect(() => {
    const unsubDecisions = onSnapshot(
      collection(db, 'managementDecisions'),
      (snap) => {
        setDecisions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    const unsubReports = onSnapshot(
      collection(db, 'departmentReports'),
      (snap) => {
        if (!snap.empty) {
          setLiveReports(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        }
      },
      () => {}
    );
    return () => {
      unsubDecisions();
      unsubReports();
    };
  }, []);

  const handleCreateDecision = async (payload) => {
    try {
      await addDoc(collection(db, 'managementDecisions'), {
        ...payload,
        createdAt: serverTimestamp()
      });
    } catch {
      setDecisions((prev) => [{ id: `local_${Date.now()}`, ...payload }, ...prev]);
    }
  };

  const handleUpdateDecisionStatus = async (decisionId, nextStatus) => {
    try {
      await updateDoc(doc(db, 'managementDecisions', decisionId), {
        status: nextStatus,
        updatedAt: serverTimestamp()
      });
    } catch {
      setDecisions((prev) => prev.map((d) => (d.id === decisionId ? { ...d, status: nextStatus } : d)));
    }
  };

  const badges = useMemo(() => {
    const escalations = tasks.filter(
      (t) => t.isEscalated || String(t.status || '').toLowerCase() === 'blocked'
    ).length;
    const pendingReviews = reports.filter((r) =>
      ['submitted', 'under_review'].includes(String(r.status || '').toLowerCase())
    ).length;
    return {
      escalations,
      pendingReviews,
      notifications: notifications.length
    };
  }, [tasks, reports, notifications]);

  const handleOpenDepartment = (deptKey) => {
    setSelectedDeptKey(deptKey);
    setActivePage('gm_departments');
  };

  const handleSelectEmployeeReport = (emp) => {
    setSelectedEmployeeForReport(emp);
    setActivePage('gm_employee_reports');
  };

  return (
    <GMShell
      currentUser={currentUser}
      activePage={activePage}
      onNavigate={setActivePage}
      onSignOut={onSignOut}
      onOpenAssignModal={onOpenAssignModal}
      period={period}
      onPeriodChange={setPeriod}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      badges={badges}
    >
      {activePage === 'gm_dashboard' && (
        <GMExecutiveDashboard
          currentUser={currentUser}
          tasks={tasks}
          employees={employees}
          reports={reports}
          period={period}
          onPeriodChange={setPeriod}
          onNavigate={setActivePage}
          onOpenDepartment={handleOpenDepartment}
          onOpenAssignModal={onOpenAssignModal}
        />
      )}

      {activePage === 'gm_departments' && (
        <GMDepartmentsView
          departments={departments}
          employees={employees}
          tasks={tasks}
          reports={reports}
          initialDeptKey={selectedDeptKey}
          onSelectEmployeeReport={handleSelectEmployeeReport}
        />
      )}

      {activePage === 'gm_dept_heads' && (
        <GMDepartmentHeadsView employees={employees} tasks={tasks} reports={reports} />
      )}

      {activePage === 'gm_org_structure' && <GMOrgStructureView />}

      {activePage === 'gm_employees' && (
        <OrganizationManagementView
          employees={employees}
          departments={departments}
          designations={designations}
          currentUser={currentUser}
        />
      )}

      {activePage === 'gm_task_oversight' && (
        <GMTaskOversightView
          tasks={tasks}
          departments={departments}
          employees={employees}
          onOpenAssignModal={onOpenAssignModal}
        />
      )}

      {activePage === 'gm_cross_dept' && (
        <GMTaskOversightView
          tasks={tasks}
          departments={departments}
          employees={employees}
          crossDeptOnly
          onOpenAssignModal={onOpenAssignModal}
        />
      )}

      {activePage === 'gm_decisions' && (
        <GMDecisionsView
          decisions={decisions}
          departments={departments}
          employees={employees}
          currentUser={currentUser}
          onCreateDecision={handleCreateDecision}
          onUpdateDecisionStatus={handleUpdateDecisionStatus}
        />
      )}

      {activePage === 'gm_escalations' && (
        <EscalationsView tasks={tasks} employees={employees} currentUser={currentUser} />
      )}
      {activePage === 'gm_my_report' && <DailyDepartmentReport currentUser={currentUser} employees={employees} tasks={tasks} />}

      {(activePage === 'gm_corporate_reports' ||
        activePage === 'gm_daily_reports' ||
        activePage === 'gm_weekly_reports' ||
        activePage === 'gm_monthly_reports') && (
        <GMCorporateReportsView
          tasks={tasks}
          reports={liveReports}
          onSubmitToMD={onSubmitCorporateReport}
        />
      )}

      {activePage === 'gm_dept_reports' && (
        <GMDepartmentsView
          departments={departments}
          employees={employees}
          tasks={tasks}
          reports={reports}
          onSelectEmployeeReport={handleSelectEmployeeReport}
        />
      )}

      {activePage === 'gm_employee_reports' && (
        <GMEmployeeWorkReportsView
          employees={employees}
          tasks={tasks}
          reports={reports}
          initialEmployee={selectedEmployeeForReport}
        />
      )}

      {['gm_report_reviews', 'gm_report_history'].includes(activePage) && (
        <GMReportReviewsView reports={reports} onReviewAction={onReviewReport} />
      )}

      {(activePage === 'gm_scorecards' || activePage === 'gm_targets') && (
        <GMScorecardsView departments={departments} tasks={tasks} />
      )}

      {activePage === 'gm_calendar' && <GMCalendarView tasks={tasks} />}

      {activePage === 'gm_audit' && <GMAuditHistoryView tasks={tasks} />}

      {activePage === 'gm_notifications' && <GMNotificationsView notifications={notifications} />}

      {activePage === 'gm_profile' && <GMProfileSettingsView currentUser={currentUser} mode="profile" />}

      {activePage === 'gm_settings' && <GMProfileSettingsView currentUser={currentUser} mode="settings" />}
    </GMShell>
  );
}
