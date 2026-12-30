import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dealerDailySales } from './dealerDailySales.js';

test('groups selected-day bookings by dealer and excludes cancelled orders', () => {
  const result = dealerDailySales([
    { dealerId: 'a', dealerName: 'A Dealer', bookingDate: '2026-12-30', totalQuantity: 2 },
    { dealerId: 'a', dealerName: 'A Dealer', bookingDate: '2026-12-30', lines: [{ quantity: 3 }] },
    { dealerId: 'b', dealerName: 'B Dealer', bookingDate: '2026-12-30', totalQuantity: 4, status: 'Cancelled' },
    { dealerId: 'c', dealerName: 'C Dealer', bookingDate: '2026-12-29', totalQuantity: 7 }
  ], '2026-12-30');
  assert.deepEqual(result, [{ name: 'A Dealer', doors: 5 }]);
});
