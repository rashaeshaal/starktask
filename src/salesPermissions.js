import { canViewAll, isGlobalManager } from './permissions';
import { ORG_TREE, normalizeRole } from './orgTree';
import { isConfiguredSalesReport } from './salesReportingChain';

/**
 * Checks if a user belongs to the Sales Department or possesses universal access
 */
export function canAccessSales(user) {
  if (!user) return false;
  if (user.canViewGrantedDealers) return true;
  if (canViewAll(user) || isGlobalManager(user)) return true;

  const dept = (user.department || user.departmentId || '').toLowerCase();
  const role = normalizeRole(user.role || '');

  return (
    dept === 'sales' ||
    dept === 'finance' ||
    dept === 'accounts' ||
    dept === 'warehouse' ||
    dept === 'operations' ||
    dept === 'transportation' ||
    dept === 'transport' ||
    role === 'CSO' ||
    role === 'SSM' ||
    role === 'ASM' ||
    role === 'Sales Coordinator' ||
    role === 'Accounts Manager' ||
    role === 'Accountant' ||
    role === 'Junior Accountant' ||
    role === 'Warehouse In-charge' ||
    role === 'Warehouse Supervisor' ||
    role === 'Transport Manager' ||
    role === 'Transport Coordinator' ||
    role === 'Driver' ||
    role === 'Delivery Partner'
  );
}

/**
 * Returns the scope level for a Sales user:
 * - 'ALL': Executive Director, Director Operations, General Manager, HR Manager, CSO, Finance/Accounts, Warehouse & Transport In-charge
 * - 'ZONE': State Sales Manager (SSM)
 * - 'TERRITORY': Assistant Sales Manager (ASM)
 * - 'OWN': Sales Coordinator
 */
export function getSalesScope(user) {
  if (!user) return 'OWN';
  if (canViewAll(user) || isGlobalManager(user)) return 'ALL';

  const dept = (user.department || user.departmentId || '').toLowerCase();
  const role = normalizeRole(user.role || '');
  if (dept === 'finance' || dept === 'accounts' || role === 'Accounts Manager' || role === 'Accountant' || role === 'Junior Accountant') return 'ALL';
  if (dept === 'warehouse' || dept === 'operations' || dept === 'transportation' || dept === 'transport' || role === 'Warehouse In-charge' || role === 'Warehouse Supervisor' || role === 'Transport Manager' || role === 'Transport Coordinator' || role === 'Driver' || role === 'Delivery Partner') return 'ALL';
  if (role === 'CSO') return 'ALL';
  if (role === 'SSM') return 'ZONE';
  if (role === 'ASM') return 'TERRITORY';
  return 'OWN';
}

/**
 * Determines whether a user can assign tasks to a given assignee based on the Sales downline:
 * - CSO (Chief Sales Officer): Universal authority to assign tasks to ANYONE in the company or sales team.
 * - SSM (State Sales Manager): Can assign to personnel under them (their downline ASMs and Coordinators).
 * - ASM (Asst Sales Manager): Can assign to personnel under them (their downline Sales Coordinators).
 */
export function canSalesAssignTo(assigner, assignee, allEmployees = []) {
  if (!assigner || !assignee) return false;
  const assignerRole = normalizeRole(assigner.role || '');
  const assigneeRole = normalizeRole(assignee.role || '');

  // Sales leadership follows the configured employee reporting chain, not every
  // employee with a matching job title. Different product and state teams can
  // have the same roles but different managers.
  if (['CSO', 'Product Head', 'SSM', 'ASM'].includes(assignerRole)) {
    return isConfiguredSalesReport(assigner, assignee, allEmployees);
  }
  if (canViewAll(assigner) || isGlobalManager(assigner)) return true;

  const assignerId = String(assigner.id || assigner.uid || assigner.employeeId || '');
  const assigneeId = String(assignee.id || assignee.uid || assignee.employeeId || '');
  if (assignerId === assigneeId) return false;

  // Direct reportsTo check
  const assigneeMgr = String(assignee.reportsTo || assignee.reportingManagerId || '');
  if (assigneeMgr && assigneeMgr === assignerId) {
    return true;
  }

  // Downline array check
  if (Array.isArray(assigner.downline) && assigner.downline.map(String).includes(assigneeId)) {
    return true;
  }

  // 2. SSM can assign to ASMs and Coordinators under their downline
  if (assignerRole === 'SSM') {
    return ['ASM', 'Sales Coordinator'].includes(assigneeRole);
  }

  // 3. ASM can assign to Sales Coordinators under their downline
  if (assignerRole === 'ASM') {
    return assigneeRole === 'Sales Coordinator';
  }

  if (assignerRole === 'Sales Coordinator') {
    return !!assigner.canAssign;
  }

  return false;
}

/** Records are scoped by account ID. Names and regions are not authorization. */
function canReadAllSalesRecords(user) {
  const role = String(user?.role || '').trim().toLowerCase();
  return ['managing director', 'md', 'executive director', 'general manager', 'gm', 'director operations', 'director of operations', 'director of operations (doo)', 'chief sales officer', 'cso'].includes(role);
}

export function filterDealersByScope(dealers = [], user) {
  if (!user) return [];
  if (user.canViewGrantedDealers || canReadAllSalesRecords(user)) return dealers;
  const uid = String(user.authUid || user.uid || user.id || '');
  return uid ? dealers.filter(dealer => String(dealer.assignedToId || '') === uid) : [];
}

export function filterBookingsByScope(bookings = [], user) {
  if (!user) return [];
  if (canReadAllSalesRecords(user)) return bookings;
  const uid = String(user.authUid || user.uid || user.id || '');
  return uid ? bookings.filter(booking => String(booking.assignedToId || '') === uid || String(booking.assignedDriverId || '') === uid) : [];
}
