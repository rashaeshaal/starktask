import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccess, PAGES } from './permissions.js';

test('QC and Transport departments can access order workflows, but Warehouse no longer receives the order route', () => {
  assert.equal(canAccess({ department: 'qc', role: 'QC Inspector' }, PAGES.BOOKINGS), true);
  assert.equal(canAccess({ department: 'transportation', role: 'Transport Coordinator' }, PAGES.BOOKINGS), true);
  assert.equal(canAccess({ department: 'warehouse', role: 'Warehouse In-charge' }, PAGES.BOOKINGS), false);
});
