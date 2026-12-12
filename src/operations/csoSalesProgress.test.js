import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCsoSalesProgress } from './csoSalesProgress.js';
import { getDailyReportingDefinition } from '../config/dailyReportingStructure.js';

test('CSO daily reporting follows the General Manager reporting line and required duties', () => {
  const report = getDailyReportingDefinition('CSO');
  assert.equal(report.reportsTo, 'General Manager');
  assert.deepEqual(report.fields, ['Total Sales', 'Target Achievement', 'Dealer Orders', 'New Dealers', 'Dealer Activation', 'Outstanding', 'Collections', 'Market Visits', 'Team Performance', 'Pending Orders', 'Sales Issues', 'Tomorrow Plan']);
});

test('sales target progress includes only non-cancelled bookings in the selected month through the selected date', () => {
  const bookings = [
    { bookingDate: '2026-12-01', totalQuantity: 20 },
    { bookingDate: '2026-12-12', lines: [{ quantity: 5 }, { quantity: 3 }] },
    { bookingDate: '2026-12-12', totalQuantity: 100, status: 'cancelled' },
    { bookingDate: '2026-12-13', totalQuantity: 100 },
    { bookingDate: '2026-11-30', totalQuantity: 100 }
  ];
  assert.deepEqual(calculateCsoSalesProgress(bookings, '2026-12-12', 40), { monthDoors: 28, todayDoors: 8, todayOrders: 1, remaining: 12, percent: 70 });
  assert.equal(calculateCsoSalesProgress(bookings, '2026-12-12', 0).percent, null);
  assert.equal(calculateCsoSalesProgress(bookings, '2026-12-12', 10).remaining, 0);
});
