import test from 'node:test';
import assert from 'node:assert/strict';
import { missedCall } from './leadFollowUp';

test('missed call schedules next day, then tracks three follow-ups', () => {
  let lead = missedCall({ status:'new', missedFollowUps:0, nextFollowUp:null, needsReview:false }, '2026-12-30', 'No answer');
  assert.equal(lead.nextFollowUp, '2026-12-31');
  assert.throws(() => missedCall(lead, '2026-12-30', 'No answer'), /due on/);
  lead = missedCall(lead, '2026-12-31', 'No answer'); assert.equal(lead.nextFollowUp, '2027-01-01');
  lead = missedCall(lead, '2027-01-01', 'No answer'); assert.equal(lead.nextFollowUp, '2027-01-02');
  lead = missedCall(lead, '2027-01-02', 'No answer'); assert.equal(lead.needsReview, true); assert.equal(lead.status, 'pending'); assert.equal(lead.nextFollowUp, null);
  assert.throws(() => missedCall(lead, '2027-01-03', 'No answer'), /Review/);
});
test('reason is required', () => assert.throws(() => missedCall({ status:'new', missedFollowUps:0, nextFollowUp:null, needsReview:false }, '2026-12-13', ' '), /reason/));
