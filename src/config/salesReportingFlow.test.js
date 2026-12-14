import test from 'node:test';
import assert from 'node:assert/strict';
import { getDailyReportingDefinition } from './dailyReportingStructure.ts';
import { isDirectSubordinate, isDownlineRole, normalizeRole } from '../orgTree.js';
import { isConfiguredSalesReport } from '../salesReportingChain.js';

test('sales roles use the reporting fields and manager roles from the hierarchy', () => {
  const cases = [
    ['Product Head - ABS', 'Chief Sales Officer', ['Total Sales', 'State Sales', 'Dealer Orders', 'New Dealers', 'Collections', 'Outstanding', 'Target Achievement', 'Pending Orders']],
    ['Senior Sales Manager', 'Product Head', ['State Sales', 'Dealer Visits', 'New Dealers', 'Orders', 'Collections', 'Pending Orders', 'Outstanding', 'Competitor Activity']],
    ['Area Sales Manager', 'Senior Sales Manager', ['Daily Sales', 'Dealer Follow-up', 'Orders', 'Collections']],
    ['Sales Coordinator', 'Assistant Sales Manager', ['Order Entry', 'Order Status', 'Dealer Confirmation', 'Pending Orders', 'Dispatch Follow-up']]
  ];
  for (const [role, manager, fields] of cases) {
    const definition = getDailyReportingDefinition(role);
    assert.equal(definition.reportsTo, manager);
    assert.deepEqual(definition.fields, fields);
  }
  assert.equal(getDailyReportingDefinition('Product Head - Windows/FRP').role, 'Product Head');
});

test('task assignment follows the configured person-to-person sales reporting chain', () => {
  const cso = { id: 'cso', role: 'CSO' };
  const product = { id: 'product', role: 'Product Head - ABS', reportingManagerId: 'cso' };
  const ssm = { id: 'ssm', role: 'State Sales Manager', reportingManagerId: 'product' };
  const asm = { id: 'asm', role: 'Asst Sales Manager', reportingManagerId: 'ssm' };
  const coordinator = { id: 'coordinator', role: 'Sales Coordinator', reportingManagerId: 'asm' };
  const other = { id: 'other', role: 'Sales Coordinator', reportingManagerId: 'other-asm' };
  const people = [cso, product, ssm, asm, coordinator, other];
  assert.equal(isConfiguredSalesReport(product, coordinator, people), true);
  assert.equal(isConfiguredSalesReport(asm, coordinator, people), true);
  assert.equal(isConfiguredSalesReport(asm, other, people), false);
  assert.equal(isConfiguredSalesReport(product, { ...ssm, reportingManagerId: null }, people), false);
  assert.equal(isConfiguredSalesReport(ssm, product, people), false);
});

test('sales hierarchy normalizes employee titles and keeps each role at the correct level', () => {
  assert.equal(normalizeRole('Product Head - ABS'), 'Product Head');
  assert.equal(isDirectSubordinate('Chief Sales Officer', 'Product Head - ABS'), true);
  assert.equal(isDirectSubordinate('Chief Sales Officer', 'Senior Sales Manager'), false);
  assert.equal(isDirectSubordinate('Product Head - ABS', 'Senior Sales Manager'), true);
  assert.equal(isDirectSubordinate('Senior Sales Manager', 'Area Sales Manager'), true);
  assert.equal(isDirectSubordinate('Area Sales Manager', 'Sales Coordinator'), true);
  assert.equal(isDownlineRole('Product Head - ABS', 'Sales Coordinator'), true);
});
