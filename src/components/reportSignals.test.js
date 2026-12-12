import test from 'node:test';
import assert from 'node:assert/strict';
import { reportFieldSuggestion, reportSignals } from './reportSignals.js';

test('daily signals respect assignee identity and selected booking date', () => {
  const user = { id:'staff-1' };
  const result = reportSignals({ user, date:'2026-12-12', bookingState:'ready', tasks:[{assignedTo:'staff-1',deadlineDate:'2026-12-12',status:'Completed'},{assignedTo:'staff-2',deadlineDate:'2026-12-12',status:'Blocked'}], bookings:[{assignedToId:'staff-1',bookingDate:'2026-12-12',totalQuantity:4},{assignedToId:'staff-2',bookingDate:'2026-12-12',totalQuantity:7},{assignedToId:'staff-1',bookingDate:'2026-12-12',status:'Cancelled',totalQuantity:2}] });
  assert.equal(result.due, 1); assert.equal(result.done, 1); assert.equal(result.bookedDoors, 4);
  assert.equal(reportFieldSuggestion('Dealer Orders',result,false), '1 bookings assigned to me on the selected date (4 doors).');
});
test('does not fabricate suggestions when booking data is unavailable', () => {
  assert.equal(reportFieldSuggestion('Dealer Orders', reportSignals({user:{id:'1'}, date:'2026-12-12'}), false), null);
});
