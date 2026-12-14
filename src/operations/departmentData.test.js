import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRECTOR_DEPARTMENTS, dailyTaskSummary, matchesDepartment, taskDateKey, taskSummary } from './departmentData.js';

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

test('daily task progress only counts the selected date and excludes cancelled tasks from completion', () => {
  const tasks = [
    { status: 'Completed', deadlineDate: '2026-12-14' },
    { status: 'In Progress', taskDate: '2026-12-14' },
    { status: 'Assigned', dueDate: '2026-12-14' },
    { status: 'Blocked', deadlineDate: '2026-12-14' },
    { status: 'Cancelled', deadlineDate: '2026-12-14' },
    { status: 'Completed', deadlineDate: '2026-12-13' }
  ];

  assert.deepEqual(dailyTaskSummary(tasks, '2026-12-14'), {
    total: 4,
    complete: 1,
    inProgress: 1,
    notStarted: 1,
    blocked: 1,
    cancelled: 1,
    completionPercent: 25
  });
});

test('task timestamps are grouped by the company business timezone', () => {
  assert.equal(taskDateKey({ deadlineDate: '2026-12-13T20:00:00Z' }), '2026-12-14');
});
