import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingsForSalesManager } from './salesReportScope.js';

test('includes manager and all reporting levels using linked account IDs', () => {
  const manager = { id: 'emp_112', employeeId: '112', fullName: 'SHAMNA', email: 'shamna@example.com' };
  const employees = [manager, { id: 'emp_1', fullName: 'One', email: 'one@example.com', reportingManagerId: '112' }, { id: 'emp_2', fullName: 'Two', email: 'two@example.com', reportingManagerId: 'emp_1' }, { id: 'emp_3', fullName: 'Other', reportingManagerId: 'other' }];
  const accounts = [{ id: 'auth-manager', email: 'shamna@example.com' }, { id: 'auth-one', email: 'one@example.com' }, { id: 'auth-two', email: 'two@example.com' }];
  const bookings = [{ id: 'a', assignedToId: 'auth-manager' }, { id: 'b', assignedToId: 'auth-one' }, { id: 'c', createdById: 'auth-two' }, { id: 'd', assignedToId: 'emp_3' }];
  assert.deepEqual(bookingsForSalesManager(bookings, employees, accounts, manager).map(booking => booking.id), ['a', 'b', 'c']);
});
