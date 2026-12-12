import React, { useState, useMemo, useEffect } from 'react';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { updateFirestoreTask } from '../firestoreService';
import { getTodayDateString } from '../dateUtils';
import EmployeeShell from './EmployeeShell';
import {
  EmployeeDashboardView,
  EmployeeMyTasksView,
  EmployeeTodaysWorkView,
  EmployeeWorkBoardView,
  EmployeeDailyWorkLogView,
  EmployeeMyReportsView,
  EmployeeBlockersView,
  EmployeeNotificationsView,
  EmployeeProfileView
} from './EmployeeWorkspaceViews';

export default function EmployeeAppContainer({
  currentUser,
  tasks = [],
  notifications = [],
  onSignOut,
  showToast
}) {
  const [activePage, setActivePage] = useState('emp_dashboard');
  const [logs, setLogs] = useState([]);
  const [blockers, setBlockers] = useState([]);
  const todayStr = getTodayDateString();

  const empId = currentUser?.id || currentUser?.employeeId || currentUser?.uid;

  const myTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.assigneeId === empId ||
          t.assignedTo === empId ||
          (currentUser?.uid && (t.assigneeId === currentUser.uid || t.assignedTo === currentUser.uid))
      ),
    [tasks, empId, currentUser]
  );

  useEffect(() => {
    if (!empId) return;
    const unsubLogs = onSnapshot(
      query(collection(db, 'dailyWorkLogs'), where('employeeId', '==', empId)),
      (snap) => setLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const unsubBlockers = onSnapshot(
      query(collection(db, 'blockers'), where('employeeId', '==', empId)),
      (snap) => setBlockers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    return () => {
      unsubLogs();
      unsubBlockers();
    };
  }, [empId]);

  const todayLog = useMemo(() => logs.find((l) => l.workDate === todayStr), [logs, todayStr]);

  const handleUpdateTaskStatus = async (taskId, nextStatus) => {
    try {
      await updateFirestoreTask(taskId, { status: nextStatus, updatedAt: new Date().toISOString() });
      showToast?.(`Task updated to ${nextStatus.replace(/_/g, ' ')}`, 'success');
    } catch {
      showToast?.('Failed to update task status', 'error');
    }
  };

  const handleSaveLog = async (payload) => {
    try {
      await addDoc(collection(db, 'dailyWorkLogs'), {
        ...payload,
        employeeId: empId,
        employeeName: currentUser?.name || currentUser?.employeeName || 'Employee',
        createdAt: serverTimestamp()
      });
      showToast?.(`Daily work log ${payload.status === 'submitted' ? 'submitted' : 'saved as draft'}`, 'success');
    } catch {
      showToast?.('Failed to save daily work log', 'error');
    }
  };

  const handleRaiseBlocker = async (payload) => {
    try {
      await addDoc(collection(db, 'blockers'), {
        ...payload,
        employeeId: empId,
        employeeName: currentUser?.name || currentUser?.employeeName || 'Employee',
        department: currentUser?.department || currentUser?.departmentId || '',
        createdAt: serverTimestamp()
      });
      showToast?.('Blocker submitted to reporting manager', 'success');
    } catch {
      showToast?.('Failed to submit blocker', 'error');
    }
  };

  return (
    <EmployeeShell
      currentUser={currentUser}
      activePage={activePage}
      onNavigate={setActivePage}
      onSignOut={onSignOut}
      badges={{
        blockers: blockers.filter((b) => b.status === 'open').length,
        notifications: notifications.length
      }}
    >
      {activePage === 'emp_dashboard' && (
        <EmployeeDashboardView
          currentUser={currentUser}
          myTasks={myTasks}
          todayLog={todayLog}
          onNavigate={setActivePage}
        />
      )}
      {activePage === 'emp_tasks' && (
        <EmployeeMyTasksView myTasks={myTasks} onUpdateTaskStatus={handleUpdateTaskStatus} />
      )}
      {activePage === 'emp_today' && (
        <EmployeeTodaysWorkView myTasks={myTasks} onUpdateTaskStatus={handleUpdateTaskStatus} />
      )}
      {activePage === 'emp_board' && (
        <EmployeeWorkBoardView myTasks={myTasks} onUpdateTaskStatus={handleUpdateTaskStatus} />
      )}
      {activePage === 'emp_daily_log' && (
        <EmployeeDailyWorkLogView todayLog={todayLog} onSaveLog={handleSaveLog} />
      )}
      {activePage === 'emp_reports' && <EmployeeMyReportsView logs={logs} />}
      {activePage === 'emp_blockers' && (
        <EmployeeBlockersView blockers={blockers} onRaiseBlocker={handleRaiseBlocker} />
      )}
      {activePage === 'emp_notifications' && (
        <EmployeeNotificationsView notifications={notifications} />
      )}
      {activePage === 'emp_profile' && <EmployeeProfileView currentUser={currentUser} />}
    </EmployeeShell>
  );
}
