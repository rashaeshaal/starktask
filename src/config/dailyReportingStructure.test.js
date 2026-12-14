import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_REPORTING_STRUCTURE, getDailyReportingDefinition } from './dailyReportingStructure.ts';

test('reporting structure contains the PDF departments and their reporting lines', () => {
  assert.ok(DAILY_REPORTING_STRUCTURE.length >= 48);
  assert.equal(getDailyReportingDefinition('Warehouse Manager').reportsTo, 'Regional Warehouse Manager');
  assert.deepEqual(getDailyReportingDefinition('Warehouse Manager').fields, ['Opening Stock', 'Inward', 'Outward', 'Closing Stock', 'Pending Orders', 'Damaged Stock']);
  assert.equal(getDailyReportingDefinition('SOP Executive').reportsTo, 'Operations Head');
  assert.equal(getDailyReportingDefinition('CFO').reportsTo, 'General Manager');
  assert.equal(getDailyReportingDefinition('CSO').reportsTo, 'General Manager');
  assert.equal(getDailyReportingDefinition('Operations Head').reportsTo, 'General Manager');
  assert.equal(getDailyReportingDefinition('General Manager').reportsTo, 'Managing Director');
  assert.equal(getDailyReportingDefinition('Sales Coordinator').reportsTo, 'Assistant Sales Manager');
});

test('role lookup fails closed for roles outside the reporting structure', () => {
  assert.equal(getDailyReportingDefinition('Unknown Role'), null);
  assert.equal(new Set(DAILY_REPORTING_STRUCTURE.map(item => item.role)).size, DAILY_REPORTING_STRUCTURE.length);
});

test('requested roles use their specific daily report items', () => {
  assert.equal(getDailyReportingDefinition('SSM').role, 'Senior Sales Manager');
  assert.deepEqual(getDailyReportingDefinition('ASM').fields, ['Daily Sales', 'Dealer Follow-up', 'Orders', 'Collections']);
  assert.equal(getDailyReportingDefinition('Leads Coordinator').reportsTo, 'Designer');
  assert.equal(getDailyReportingDefinition(getDailyReportingDefinition('Leads Coordinator').reportsTo).role, 'Graphic Designer');
  assert.ok(getDailyReportingDefinition('Transport Coordinator').fields.includes('Delivery Issues'));
  assert.deepEqual(getDailyReportingDefinition('Billing Team').fields, ['Daily Billing']);
});
