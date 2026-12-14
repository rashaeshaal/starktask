import test from 'node:test';
import assert from 'node:assert/strict';
import { getReportFlow, assertReportTransition, lateStatus, type StoredReportStatus } from './reportFlow';

const date = '2026-12-13';
const roles = ['Area Sales Manager', 'Senior Sales Manager', 'Product Head', 'Chief Sales Officer', 'General Manager', 'Managing Director'];
const records = (statuses: ('submitted' | 'reviewed' | 'draft' | 'late')[]) => roles.map((role, i) => ({ role, date, status: statuses[i] }));
test('a submitted chain has no stuck step', () => {
  assert.deepEqual(getReportFlow(roles[0], date, records(['submitted','submitted','reviewed','submitted','submitted','submitted'])).map(s => s.state), roles.map(() => 'done'));
});
test('the first unsubmitted person is stuck and later steps wait', () => {
  assert.deepEqual(getReportFlow(roles[0], date, records(['submitted','submitted','draft','submitted','submitted','submitted'])).map(s => s.state), ['done','done','stuck','waiting','waiting','waiting']);
});
test('late report is the stuck step', () => {
  const flow = getReportFlow(roles[0], date, records(['submitted','late','draft','submitted','submitted','submitted']));
  assert.equal(flow[1].status, 'late'); assert.equal(flow[1].state, 'stuck');
});

const states: StoredReportStatus[] = ['not_started', 'draft', 'submitted', 'reviewed'];
for (const from of states) for (const to of states) test(`transition ${from} to ${to}`, () => {
  const allowed = (from === 'not_started' && to === 'draft') || (from === 'draft' && to === 'submitted') || (from === 'submitted' && to === 'reviewed');
  if (allowed) assert.doesNotThrow(() => assertReportTransition(from, to));
  else assert.throws(() => assertReportTransition(from, to), /Invalid report status transition/);
});
test('late status uses the role deadline and supplied clock', () => {
  const report = { role: 'Area Sales Manager', date, status: 'draft' as const };
  assert.equal(lateStatus(report, new Date('2026-12-13T12:29:59.999Z')), 'draft');
  assert.equal(lateStatus(report, new Date('2026-12-13T12:30:00.000Z')), 'draft');
  assert.equal(lateStatus(report, new Date('2026-12-13T12:30:00.001Z')), 'late');
  assert.equal(lateStatus({ ...report, status: 'submitted' }, new Date('2026-12-14T00:00:00Z')), 'submitted');
});
