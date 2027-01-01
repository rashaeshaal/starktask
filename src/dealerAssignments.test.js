import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTERPRISE_EMPLOYEE_DIRECTORY } from './employeeDirectory.js';
import { dealerAssignmentIdentity, isDealerAssignedToUser, resolveDealerAssignee } from './dealerAssignments.js';

test('sales staff can match their login, employee, and unique legacy assignments', () => {
  const staff = ENTERPRISE_EMPLOYEE_DIRECTORY.filter(e => String(e.department).toLowerCase() === 'sales');
  assert.ok(staff.length > 1);
  for (const employee of staff) {
    const user = { email: employee.email, authUid: `login-${employee.id}`, dealerEmployeeIds: [`record-${employee.id}`] };
    for (const id of dealerAssignmentIdentity(user).ids) assert.equal(isDealerAssignedToUser({ assignedToId: id }, user), true);
    if (dealerAssignmentIdentity(user).name) assert.equal(isDealerAssignedToUser({ assignedStaff: employee.fullName }, user), true);
    assert.equal(isDealerAssignedToUser({ assignedToId: 'another-user', assignedStaff: employee.fullName }, user), false);
  }
});

test('reassignment resolves a canonical employee ID and rejects unknown people', () => {
  const employee = ENTERPRISE_EMPLOYEE_DIRECTORY.find(e => e.email === 'ajay.vijayan@starkdoors.com');
  assert.equal(resolveDealerAssignee(employee.fullName, [{ ...employee, id: 'firestore-record' }]).id, employee.id);
  assert.equal(resolveDealerAssignee('Nobody In Directory'), null);
});
