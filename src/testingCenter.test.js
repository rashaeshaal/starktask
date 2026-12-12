import assert from 'node:assert';
import { calculateEmployeeTaskReport } from './utils/taskReportEngine.js';
import { getScope, getReportingLevel, getVisibleUserIds, resolveTaskApproverId, canApproveTask } from './permissions.js';

console.log('--- STARTING TESTING CENTER AUTOMATED SCENARIOS ---');

const today = '2026-12-12';
const yesterday = '2026-12-11';
const weekStart = '2026-12-05';

const employees = [
  { id: 'md_1', fullName: 'MD', role: 'Managing Director', department: 'management', status: 'active' },
  { id: 'cso_1', fullName: 'CSO', role: 'CSO', department: 'sales', reportingManagerId: 'md_1', status: 'active' },
  { id: 'asm_1', fullName: 'ASM', role: 'ASM', department: 'sales', reportingManagerId: 'cso_1', status: 'active' },
  { id: 'sc_1', fullName: 'Sales Coord', role: 'Sales Coordinator', department: 'sales', reportingManagerId: 'asm_1', status: 'active' },
  { id: 'drv_1', fullName: 'Driver', role: 'Driver', department: 'transportation', status: 'active' }
];

const tasks = [
  { id: 't1', title: 'Call Dealer', assignedToId: 'sc_1', taskDate: today, deadlineDate: today, status: 'Completed', completedAt: `${today}T11:00:00` },
  { id: 't2', title: 'Old Pending', assignedToId: 'sc_1', taskDate: yesterday, deadlineDate: yesterday, status: 'In Progress' },
  { id: 't3', title: 'Delivery', assignedToId: 'drv_1', taskDate: today, deadlineDate: today, status: 'Assigned' }
];

const scDaily = calculateEmployeeTaskReport(tasks, employees[3], today, today, today);
assert.strictEqual(scDaily.metrics.assigned, 2, 'Includes today task + carried-forward task');
assert.strictEqual(scDaily.metrics.completed, 1, '1 completed today');
assert.strictEqual(scDaily.metrics.overdue, 1, '1 overdue carried-forward');
assert.strictEqual(scDaily.metrics.carriedForward, 1, '1 carried-forward');
assert.strictEqual(scDaily.metrics.completionRate, 50, '50% completion rate');

const scWeekly = calculateEmployeeTaskReport(tasks, employees[3], weekStart, today, today);
assert.strictEqual(scWeekly.metrics.assigned, 2, 'No duplicate counting in weekly aggregation');

assert.strictEqual(getVisibleUserIds(employees[3], employees).includes('drv_1'), false, 'Employee isolation');
assert.strictEqual(getVisibleUserIds(employees[1], employees).includes('sc_1'), true, 'Executive downline visibility');
assert.strictEqual(resolveTaskApproverId(tasks[0], employees), 'asm_1', 'Approval routes to ASM');
assert.strictEqual(canApproveTask(employees[3], tasks[0], employees), false, 'Anti-self-approval');
assert.strictEqual(getScope(employees[0]), 'company', 'MD has company scope');
assert.strictEqual(getReportingLevel(employees[0]), 5, 'MD is Level 5');

console.log('--- ALL TESTING CENTER SCENARIOS PASSED ---');
