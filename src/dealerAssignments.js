import { ENTERPRISE_EMPLOYEE_DIRECTORY, getEmployeeProfileByEmail } from './employeeDirectory.js';

// Directory IDs and exact names support assignments made before account IDs were stored.
export function dealerAssignmentIdentity(user) {
  const profile = getEmployeeProfileByEmail(user?.email);
  const ids = [...new Set([user?.authUid, user?.uid, profile?.id, profile?.employeeId, ...(user?.dealerEmployeeIds || [])].filter(Boolean).map(String))];
  const name = profile?.fullName || '';
  const uniqueName = name && ENTERPRISE_EMPLOYEE_DIRECTORY.filter(e => String(e.fullName || '').trim().toLowerCase() === name.trim().toLowerCase()).length === 1 ? name : '';
  return { ids, name: uniqueName };
}

export function isDealerAssignedToUser(dealer, user) {
  const { ids, name } = dealerAssignmentIdentity(user);
  const assignedId = String(dealer.assignedToId || '');
  if (assignedId) return ids.includes(assignedId);
  const assignedName = String(dealer.assignedStaff || dealer['Sales Person'] || dealer.assignedTo || '').trim();
  return Boolean(name && assignedName.toLowerCase() === name.trim().toLowerCase());
}

export function resolveDealerAssignee(name, employees = [], user = null) {
  const normalized = String(name || '').trim().toLowerCase();
  if (!normalized) return null;
  const matches = employees.filter(e => String(e.fullName || e.name || '').trim().toLowerCase() === normalized);
  if (matches.length === 1) {
    const employee = matches[0];
    const profile = getEmployeeProfileByEmail(employee.email);
    const id = employee.authUid || employee.uid || profile?.id || employee.id;
    return id ? { id: String(id), name: employee.fullName || employee.name } : null;
  }
  const directoryMatches = ENTERPRISE_EMPLOYEE_DIRECTORY.filter(e => String(e.fullName || '').trim().toLowerCase() === normalized);
  if (directoryMatches.length === 1) return { id: String(directoryMatches[0].id), name: directoryMatches[0].fullName };
  if (user && String(user.fullName || user.name || '').trim().toLowerCase() === normalized && user.authUid) return { id: String(user.authUid), name: user.fullName || user.name };
  return null;
}
