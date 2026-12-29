import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSalesEmployeeBreakdown } from './salesEmployeeBreakdown.js';

test('matches bookings by authenticated or employee ID without double counting', () => {
  const people = [{ id: 'uid-a', employeeId: '101', fullName: 'A', role: 'Sales' }, { id: 'uid-b', fullName: 'B', role: 'Sales' }];
  const bookings = [
    { assignedToId: 'emp_101', totalQuantity: 3 },
    { createdByUid: 'uid-b', lines: [{ quantity: 2 }] },
    { assignedToId: 'uid-a', createdByUid: 'uid-a', totalQuantity: 1 },
    { assignedToId: 'unknown', totalQuantity: 4 }
  ];
  const result = buildSalesEmployeeBreakdown(people, bookings);
  assert.deepEqual(result.rows.map(person => person.bookedDoors), [4, 2]);
  assert.equal(result.unassignedDoors, 4);
});

test('does not guess when names or identifiers are ambiguous', () => {
  const people = [{ id: 'a', fullName: 'Alex', role: 'Sales' }, { id: 'b', fullName: 'Alex', role: 'Sales' }];
  const result = buildSalesEmployeeBreakdown(people, [
    { assignedTo: 'Alex', totalQuantity: 2 },
    { assignedToId: 'a', createdByUid: 'b', totalQuantity: 3 }
  ]);
  assert.deepEqual(result.rows.map(person => person.bookedDoors), [0, 0]);
  assert.equal(result.unassignedDoors, 5);
});

test('combines duplicate accounts for a known employee without losing bookings or target', () => {
  const directory = [{ employeeId: '153', fullName: 'BINSHA E S', email: 'binsha@company.example', role: 'Sales Coordinator', department: 'sales' }];
  const people = [
    { id: 'a', employeeId: '153', fullName: 'BINSHA E S', role: 'Sales Coordinator', status: 'ready', target: 450 },
    { id: 'b', fullName: 'BINSHA E S', role: 'Sales Coordinator', status: 'ready', target: null }
  ];
  const result = buildSalesEmployeeBreakdown(people, [{ assignedToId: 'a', totalQuantity: 42 }, { createdByUid: 'b', totalQuantity: 35 }], directory);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].target, 450);
  assert.equal(result.rows[0].bookedDoors, 77);
});

test('shows conflicting targets without adding or choosing one', () => {
  const directory = [{ employeeId: '1', fullName: 'A', role: 'Sales', department: 'sales' }];
  const people = [{ id: 'a', fullName: 'A', role: 'Sales', status: 'ready', target: 100 }, { id: 'b', fullName: 'A', role: 'Sales', status: 'ready', target: 200 }];
  const result = buildSalesEmployeeBreakdown(people, [], directory);
  assert.equal(result.rows[0].status, 'conflict');
  assert.equal(result.rows[0].target, null);
});

test('counts a team target once against the manager who assigned it', () => {
  const directory = [
    { employeeId: '112', fullName: 'SHAMNA', role: 'Asst Sales Manager', department: 'sales' },
    { employeeId: '153', fullName: 'BINSHA E S', role: 'Sales Coordinator', department: 'sales' }
  ];
  const people = [
    { id: 'shamna-uid', employeeId: '112', fullName: 'SHAMNA', role: 'Asst Sales Manager', status: 'ready', target: 800 },
    { id: 'binsha-1', employeeId: '153', fullName: 'BINSHA E S', role: 'Sales Coordinator', status: 'ready', target: 450, assignedBy: 'shamna-uid' },
    { id: 'binsha-2', fullName: 'BINSHA E S', role: 'Sales Coordinator', status: 'ready', target: 450, assignedBy: 'shamna-uid' }
  ];
  const result = buildSalesEmployeeBreakdown(people, [], directory);
  const shamna = result.rows.find(row => row.fullName === 'SHAMNA');
  assert.equal(shamna.allocatedTarget, 450);
  assert.equal(shamna.target - shamna.allocatedTarget, 350);
});
