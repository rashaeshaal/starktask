import { isDownlineRole, normalizeRole } from './orgTree.js';

export function isConfiguredSalesReport(assigner, assignee, employees = []) {
  const assignerRole = normalizeRole(assigner?.role || '');
  const assigneeRole = normalizeRole(assignee?.role || '');
  if (!assigner || !assignee || !isDownlineRole(assignerRole, assigneeRole)) return false;
  const ids = employee => [employee.id, employee.uid, employee.authUid, employee.employeeId].filter(Boolean).map(String);
  const managerIds = new Set(ids(assigner));
  if (!managerIds.size || ids(assignee).some(id => managerIds.has(id))) return false;
  let current = assignee;
  const visited = new Set();
  while (current) {
    const managerId = String(current.reportingManagerId || current.reportsTo || '');
    if (!managerId || visited.has(managerId)) return false;
    if (managerIds.has(managerId)) return true;
    visited.add(managerId);
    current = employees.find(employee => ids(employee).includes(managerId));
  }
  return false;
}
