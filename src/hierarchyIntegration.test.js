/**
 * Unit Tests for STARK STEEL DOORS Complete Hierarchy Integration
 * Tests:
 * 1. Master Organization Structure (MD -> GM -> CSO / Operations Manager / CFO -> Sub-roles)
 * 2. Direct & Indirect Downline Access (getVisibleUserIds)
 * 3. Cross-department restrictions
 * 4. 5-Level Reporting Framework resolution
 * 5. Approval routing, anti-self-approval & leave-cover stand-in
 */
import assert from 'node:assert';
import {
  SCOPES,
  getScope,
  getReportingLevel,
  getVisibleUserIds,
  canUserAssignTo,
  resolveTaskApproverId,
  canApproveTask,
  isCompanyHead,
  normalizeRoleName
} from './permissions.js';
import { ORG_TREE, getRoleLevel } from './orgTree.js';

console.log('--- STARTING HIERARCHY INTEGRATION TESTS ---');

// 1. Master Organization Structure & Company Head Authority
assert.strictEqual(isCompanyHead({ role: 'Managing Director' }), true, 'Managing Director is Company Head');
assert.strictEqual(isCompanyHead({ role: 'General Manager' }), true, 'General Manager is Company Head');
assert.strictEqual(normalizeRoleName('MD'), 'Managing Director', 'MD normalizes to Managing Director');
assert.strictEqual(normalizeRoleName('GM'), 'General Manager', 'GM normalizes to General Manager');
assert.strictEqual(normalizeRoleName('Chief Financial Officer'), 'CFO', 'Chief Financial Officer normalizes to CFO');
console.log('[PASS] Master hierarchy company heads & role normalization');

// 2. 5-Level Reporting Framework Resolution
assert.strictEqual(getReportingLevel({ role: 'Managing Director' }), 5, 'MD is Level 5');
assert.strictEqual(getReportingLevel({ role: 'General Manager' }), 4, 'GM is Level 4');
assert.strictEqual(getReportingLevel({ role: 'CSO' }), 3, 'CSO is Level 3');
assert.strictEqual(getReportingLevel({ role: 'Operations Manager' }), 3, 'Operations Manager is Level 3');
assert.strictEqual(getReportingLevel({ role: 'CFO' }), 3, 'CFO is Level 3');
assert.strictEqual(getReportingLevel({ role: 'Product Head' }), 2, 'Product Head is Level 2');
assert.strictEqual(getReportingLevel({ role: 'Service Manager' }), 2, 'Service Manager is Level 2');
assert.strictEqual(getReportingLevel({ role: 'Finance Manager' }), 2, 'Finance Manager is Level 2');
assert.strictEqual(getReportingLevel({ role: 'Sales Coordinator' }), 1, 'Sales Coordinator is Level 1');
assert.strictEqual(getReportingLevel({ role: 'Drivers' }), 1, 'Drivers is Level 1');
console.log('[PASS] 5-Level Reporting Framework resolution');

// 3. Direct & Indirect Downline Resolution
const mockEmployees = [
  { id: 'md_1', fullName: 'MD User', role: 'Managing Director', department: 'management', status: 'active' },
  { id: 'gm_1', fullName: 'GM User', role: 'General Manager', department: 'management', reportingManagerId: 'md_1', status: 'active' },
  { id: 'cso_1', fullName: 'CSO User', role: 'CSO', department: 'sales', reportingManagerId: 'gm_1', status: 'active' },
  { id: 'ph_1', fullName: 'Product Head', role: 'Product Head', department: 'sales', reportingManagerId: 'cso_1', status: 'active' },
  { id: 'ssm_1', fullName: 'SSM User', role: 'SSM', department: 'sales', reportingManagerId: 'ph_1', status: 'active' },
  { id: 'asm_1', fullName: 'ASM User', role: 'ASM', department: 'sales', reportingManagerId: 'ssm_1', status: 'active' },
  { id: 'sc_1', fullName: 'Sales Coord', role: 'Sales Coordinator', department: 'sales', reportingManagerId: 'asm_1', status: 'active' },
  { id: 'cfo_1', fullName: 'CFO User', role: 'CFO', department: 'finance', reportingManagerId: 'gm_1', status: 'active' },
  { id: 'fm_1', fullName: 'Finance Mgr', role: 'Finance Manager', department: 'finance', reportingManagerId: 'cfo_1', status: 'active' }
];

const ssmVisible = getVisibleUserIds(mockEmployees[4], mockEmployees);
assert.strictEqual(ssmVisible.includes('asm_1'), true, 'SSM sees direct report ASM');
assert.strictEqual(ssmVisible.includes('sc_1'), true, 'SSM sees indirect report Sales Coordinator');
assert.strictEqual(ssmVisible.includes('fm_1'), false, 'SSM does NOT see Finance Manager');
console.log('[PASS] Direct & indirect downline visibility + cross-department isolation');

// 4. Approval Routing & Anti-Self-Approval
const coordTask = { id: 't1', assignedToId: 'sc_1', status: 'Pending Review' };
assert.strictEqual(resolveTaskApproverId(coordTask, mockEmployees), 'asm_1', 'Sales Coordinator task routes to ASM');
assert.strictEqual(canApproveTask(mockEmployees[5], coordTask, mockEmployees), true, 'ASM can approve Sales Coordinator task');
assert.strictEqual(canApproveTask(mockEmployees[6], coordTask, mockEmployees), false, 'Sales Coordinator cannot self-approve');
console.log('[PASS] Reporting-manager approval routing & anti-self-approval');

// 5. ORG_TREE Structure Verification
assert.strictEqual(ORG_TREE['Managing Director'].children.includes('General Manager'), true, 'MD -> GM in ORG_TREE');
assert.strictEqual(ORG_TREE['General Manager'].children.includes('CSO'), true, 'GM -> CSO in ORG_TREE');
assert.strictEqual(ORG_TREE['General Manager'].children.includes('Operations Manager'), true, 'GM -> Operations Manager in ORG_TREE');
assert.strictEqual(ORG_TREE['General Manager'].children.includes('CFO'), true, 'GM -> CFO in ORG_TREE');
assert.strictEqual(getRoleLevel('Managing Director'), 1, 'MD is level 1 in ORG_TREE');
console.log('[PASS] ORG_TREE master hierarchy structure');

console.log('--- ALL HIERARCHY INTEGRATION TESTS PASSED ---');
