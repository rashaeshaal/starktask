import assert from 'node:assert';
import { getScope, getReportingLevel, normalizeRoleName } from './permissions.js';

console.log('--- STARTING GENERAL MANAGER (LEVEL 4) TESTS ---');

const gmUser = { id: 'gm_1', fullName: 'GM User', role: 'General Manager', department: 'management' };

assert.strictEqual(normalizeRoleName('GM'), 'General Manager', 'GM normalizes to General Manager');
assert.strictEqual(getReportingLevel(gmUser), 4, 'GM is Reporting Level 4');
assert.strictEqual(getScope(gmUser), 'company', 'GM has company-wide oversight scope');

console.log('--- ALL GENERAL MANAGER (LEVEL 4) TESTS PASSED ---');
