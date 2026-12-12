import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSalesProgress } from './salesProgress.js';

test('calculates sales progress and never shows a negative remaining target', () => {
  assert.deepEqual(calculateSalesProgress(5000, 1600), { target: 5000, achieved: 1600, remaining: 3400, percentage: 32, met: false });
  assert.deepEqual(calculateSalesProgress(100, 125), { target: 100, achieved: 125, remaining: 0, percentage: 125, met: true });
});

test('does not turn a missing or invalid target into an achievement', () => {
  assert.equal(calculateSalesProgress(null, 5), null);
  assert.equal(calculateSalesProgress(0, 5), null);
  assert.equal(calculateSalesProgress(100, -1), null);
});
