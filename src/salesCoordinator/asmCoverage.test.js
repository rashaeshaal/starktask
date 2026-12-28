import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weeklyDealerCoverage, dealerResponseMismatches } from './asmCoverage.js';

test('weekly contact counts only calls where the ASM spoke within the week', () => {
  const dealers = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const calls = [{ dealerId: 'a', date: '2026-12-21', callResult: 'spoke' }, { dealerId: 'b', date: '2026-12-22', callResult: 'busy' }, { dealerId: 'c', date: '2026-12-20', callResult: 'spoke' }];
  const result = weeklyDealerCoverage(dealers, calls, '2026-12-21', '2026-12-27');
  assert.deepEqual(result.contacted.map(d => d.id), ['a']);
  assert.deepEqual(result.notContacted.map(d => d.id), ['b', 'c']);
});
test('mismatches require an explicit negative answer and corresponding evidence', () => {
  assert.equal(dealerResponseMismatches({ coordinatorCalls: 'no', stockList: 'sometimes' }, { coordinatorCalled: true, stockListSent: true }).length, 1);
  assert.equal(dealerResponseMismatches({ coordinatorCalls: 'no' }, {}).length, 0);
});
