import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRECTOR_DEPARTMENTS, matchesDepartment, taskSummary } from './departmentData.js';

test('department aliases match actual data without merging distinct departments', () => {
  const hr = DIRECTOR_DEPARTMENTS.find(d => d.id === 'hr');
  const warehouse = DIRECTOR_DEPARTMENTS.find(d => d.id === 'warehouse');
  assert.equal(matchesDepartment(hr, 'HR_ADMIN'), true);
  assert.equal(matchesDepartment(warehouse, 'Warehouse'), true);
  assert.equal(matchesDepartment(warehouse, 'inventory'), false);
});

test('task totals distinguish completion, cancellation and open issues', () => {
  assert.deepEqual(taskSummary([{status:'Completed'}, {status:'Cancelled'}, {status:'Blocked', deadlineDate:'2026-12-01'}, {status:'Assigned', deadlineDate:'2026-12-15'}], '2026-12-12'), {total:4, open:2, complete:1, cancelled:1, blocked:1, overdue:1});
});
