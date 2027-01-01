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
