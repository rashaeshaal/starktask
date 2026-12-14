import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccountsVerify, canReleaseToDispatch, missingPreparation, type DispatchReadiness } from './dispatchReadiness';
const ready: DispatchReadiness = { warehouse: 'completed', accounts: 'completed', transport: 'completed', accountsVerified: false };
for (const team of ['warehouse', 'accounts', 'transport'] as const) test(`${team} must complete before verification and dispatch`, () => {
  const work = { ...ready, [team]: 'in_progress' as const };
  assert.deepEqual(missingPreparation(work), [team]);
  assert.equal(canAccountsVerify(work), false);
  assert.equal(canReleaseToDispatch({ ...work, accountsVerified: true }), false);
});
test('accounts verification follows all completion and gates dispatch', () => {
  assert.equal(canAccountsVerify(ready), true);
  assert.equal(canReleaseToDispatch(ready), false);
  assert.equal(canReleaseToDispatch({ ...ready, accountsVerified: true }), true);
});
