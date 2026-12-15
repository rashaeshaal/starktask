import test from 'node:test';
import assert from 'node:assert/strict';
import { checkOrderTaskDependency, deriveBookingTimeline } from './orderChainWorkflow.js';

test('Accounts and QC receive order work in parallel while dispatch waits for both', () => {
  const booking = {
    id: 'booking-1',
    status: 'Booked',
    paymentStatus: 'Pending Token'
  };
  const accountsTask = {
    id: 'accounts-1',
    bookingId: booking.id,
    taskType: 'Payment verification',
    status: 'Pending'
  };
  const qcTask = {
    id: 'qc-1',
    bookingId: booking.id,
    department: 'qc',
    taskType: 'Quality Inspection',
    status: 'Assigned',
    isLinkedSalesWork: true
  };
  const transportTask = {
    id: 'transport-1',
    bookingId: booking.id,
    department: 'transportation',
    taskType: 'Dispatch Route',
    taskCategory: 'stark_door_order'
  };

  assert.equal(checkOrderTaskDependency(qcTask, [accountsTask, qcTask, transportTask], booking).isLocked, false);
  assert.equal(checkOrderTaskDependency(transportTask, [accountsTask, qcTask, transportTask], booking).isLocked, true);

  const clearedBooking = { ...booking, status: 'Accounts Cleared', paymentStatus: 'Cleared' };
  assert.equal(checkOrderTaskDependency(
    transportTask,
    [accountsTask, qcTask, transportTask],
    clearedBooking
  ).isLocked, true);

  const completedQcTask = { ...qcTask, status: 'Completed' };
  assert.equal(checkOrderTaskDependency(
    transportTask,
    [accountsTask, completedQcTask, transportTask],
    clearedBooking
  ).isLocked, false);

  const timeline = deriveBookingTimeline(booking, [accountsTask, qcTask, transportTask]);
  assert.equal(timeline.find((stage) => stage.id === 'step_3_qc').status, 'waiting');
  assert.equal(timeline.find((stage) => stage.id === 'step_4_dispatch').status, 'waiting');

  const heldBooking = { ...booking, status: 'Payment Hold', paymentStatus: 'Payment Hold' };
  assert.equal(checkOrderTaskDependency(qcTask, [accountsTask, qcTask], heldBooking).isLocked, true);
});
