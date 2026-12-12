import test from 'node:test';
import assert from 'node:assert/strict';
import { getPeriodicReportingSpec, getReportingPeriodKey } from './departmentReportingSpecs.js';

test('chart roles resolve to their department-specific reporting fields', () => {
  assert.deepEqual(getPeriodicReportingSpec('Sales Coordinator').daily, ['Calls', 'Follow-ups', 'Enquiries', 'Dealer updates']);
  assert.ok(getPeriodicReportingSpec('SSM').weekly.includes('Dealer performance'));
  assert.ok(getPeriodicReportingSpec('Warehouse Supervisor').monthly.includes('Inventory summary'));
  assert.ok(getPeriodicReportingSpec('Finance Manager').monthly.includes('P&L'));
  assert.equal(getPeriodicReportingSpec('Unknown role'), null);
});

test('daily, weekly and monthly reports use distinct stable period keys', () => {
  assert.equal(getReportingPeriodKey('daily', '2026-12-12'), '2026-12-12');
  assert.equal(getReportingPeriodKey('weekly', '2026-12-12'), 'weekly_2026-12-07');
  assert.equal(getReportingPeriodKey('weekly', '2026-12-13'), 'weekly_2026-12-07');
  assert.equal(getReportingPeriodKey('monthly', '2026-12-12'), 'monthly_2026-12');
  assert.equal(getReportingPeriodKey('daily', ''), '');
});
