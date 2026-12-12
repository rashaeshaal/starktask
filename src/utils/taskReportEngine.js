/**
 * Task-Driven Reporting Engine for STARK STEEL DOORS
 * Computes employee, team, and department work reports directly from Firestore tasks.
 */

export function getEmployeeIdAliases(emp) {
  if (!emp) return new Set();
  return new Set(
    [
      emp.id,
      emp.uid,
      emp.employeeId,
      emp.employeeId ? `emp_${emp.employeeId}` : null,
      emp.email ? String(emp.email).toLowerCase() : null
    ]
      .filter(Boolean)
      .map(String)
  );
}

export function isTaskAssignedToEmployee(task, aliases, empNameLower = '') {
  if (!task) return false;
  const aId = String(task.assignedToId || task.assignedTo || '');
  const aIds = Array.isArray(task.assigneeIds) ? task.assigneeIds.map(String) : [];
  const dId = String(task.assignedDriverId || task.driverId || '');
  const aName = String(task.assignedToName || '').toLowerCase();

  return (
    aliases.has(aId) ||
    aIds.some((id) => aliases.has(id)) ||
    (dId && aliases.has(dId)) ||
    (empNameLower && aName.includes(empNameLower))
  );
}

export function isTaskCompleted(task) {
  const s = String(task?.status || '').toLowerCase();
  return s === 'completed' || s === 'done' || s === 'approved' || task?.progressPercentage === 100;
}

export function calculateEmployeeTaskReport(tasks = [], employee, startDate, endDate, todayStr) {
  const aliases = getEmployeeIdAliases(employee);
  const empNameLower = String(employee?.fullName || employee?.name || '').toLowerCase();

  const myTasks = (tasks || []).filter((t) => isTaskAssignedToEmployee(t, aliases, empNameLower));

  // Tasks relevant to [startDate, endDate]:
  // 1) Assigned/created/due within [startDate, endDate], OR
  // 2) Completed within [startDate, endDate], OR
  // 3) Carried forward: assigned before startDate and still not completed
  const periodTasks = [];
  const seenIds = new Set();

  myTasks.forEach((t) => {
    if (!t.id || seenIds.has(t.id)) return;
    const assignedDate = (t.taskDate || t.date || t.createdAt || '').slice(0, 10);
    const dueDate = (t.deadlineDate || '').slice(0, 10);
    const completedDate = (t.completedAt || '').slice(0, 10);
    const done = isTaskCompleted(t);

    const inPeriodByAssign = assignedDate && assignedDate >= startDate && assignedDate <= endDate;
    const inPeriodByDue = dueDate && dueDate >= startDate && dueDate <= endDate;
    const inPeriodByComplete = completedDate && completedDate >= startDate && completedDate <= endDate;
    const carriedForward = assignedDate && assignedDate < startDate && !done;

    if (inPeriodByAssign || inPeriodByDue || inPeriodByComplete || carriedForward || (!assignedDate && !dueDate)) {
      seenIds.add(t.id);
      periodTasks.push({
        ...t,
        _isCarriedForward: Boolean(carriedForward),
        _assignedDate: assignedDate,
        _dueDate: dueDate,
        _completedDate: completedDate
      });
    }
  });

  let completed = 0;
  let inProgress = 0;
  let pendingReview = 0;
  let pending = 0;
  let overdue = 0;
  let blocked = 0;
  let onTimeCompleted = 0;
  let lateCompleted = 0;
  let carriedForward = 0;

  periodTasks.forEach((t) => {
    if (t._isCarriedForward) carriedForward++;
    const s = String(t.status || '').toLowerCase();
    const done = isTaskCompleted(t);

    if (done) {
      completed++;
      if (t._dueDate && t._completedDate) {
        if (t._completedDate <= t._dueDate) onTimeCompleted++;
        else lateCompleted++;
      } else {
        onTimeCompleted++;
      }
    } else {
      if (s === 'in progress' || s === 'paused') inProgress++;
      else if (s === 'pending review' || s === 'review' || s === 'waiting for sign-off') pendingReview++;
      else if (s === 'blocked') blocked++;
      else pending++;

      if (t._dueDate && t._dueDate < todayStr) {
        overdue++;
      }
    }
  });

  const assigned = periodTasks.length;
  const completionRate = assigned > 0 ? Math.round((completed / assigned) * 100) : 0;
  const onTimeRate = completed > 0 ? Math.round((onTimeCompleted / completed) * 100) : 0;

  // Real activity timeline from task.auditLogs
  const activities = [];
  periodTasks.forEach((t) => {
    if (Array.isArray(t.auditLogs)) {
      t.auditLogs.forEach((log) => {
        activities.push({
          id: log.id || `${t.id}_${log.timestamp}`,
          taskId: t.id,
          taskTitle: t.title || 'Untitled Task',
          action: log.action || 'UPDATED',
          details: log.details || '',
          performedByName: log.performedByName || '',
          timestamp: log.timestamp || t.lastUpdated || t.createdAt || ''
        });
      });
    }
  });
  activities.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));

  return {
    tasks: periodTasks,
    activities: activities.slice(0, 25),
    metrics: {
      assigned,
      completed,
      inProgress,
      pendingReview,
      pending,
      overdue,
      blocked,
      onTimeCompleted,
      lateCompleted,
      carriedForward,
      completionRate,
      onTimeRate
    }
  };
}
