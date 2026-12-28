import test from 'node:test';
import assert from 'node:assert/strict';
import { employeeVisibilityKey, hasExplicitPageGrant } from './pageVisibility.js';

test('employee grants are keyed by normalized login email', () => {
  assert.equal(employeeVisibilityKey({ email: '  Employee@StarkDoors.com ' }), 'email:employee@starkdoors.com');
  assert.equal(employeeVisibilityKey({ employeeId: '101' }), 'employee:101');
});

test('only explicitly supported pages can be granted', () => {
  assert.equal(hasExplicitPageGrant({ dealer_calls: true }, 'dealer_calls'), true);
  assert.equal(hasExplicitPageGrant({ dealer_calls: false }, 'dealer_calls'), false);
  assert.equal(hasExplicitPageGrant({}, 'dealer_calls'), false);
  assert.equal(hasExplicitPageGrant({ super_admin: true }, 'super_admin'), false);
  assert.equal(hasExplicitPageGrant({ organization: true }, 'organization'), false);
});
