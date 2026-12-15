/**
 * STARK STEEL – Order-to-Dispatch Workflow Dependency & Rules Engine
 * Single Source of Truth for Order Stages, Dependencies, Status Transitions & Blockers
 */

export const BOOKING_STAGES = {
  BOOKED: 'Booked',
  ACCOUNTS_CLEARED: 'Accounts Cleared',
  PICKED: 'Picked',
  LOADING: 'Loading',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered'
};

export const PAYMENT_STATES = {
  PENDING: 'Pending Token',
  HOLD: 'Payment Hold',
  CLEARED: 'Cleared'
};

export const ORDER_WORKFLOW_STEPS = [
  { id: 'step_1_booked', step: 1, name: 'Sales Booking', role: 'Sales', key: 'booked' },
  { id: 'step_2_accounts', step: 2, name: 'Accounts Verification', role: 'Accounts', key: 'accounts' },
  { id: 'step_3_qc', step: 3, name: 'Quality Inspection', role: 'QC', key: 'qc' },
  { id: 'step_4_dispatch', step: 4, name: 'Dispatch Clearance & Departure', role: 'Transportation', key: 'dispatch' },
  { id: 'step_5_delivered', step: 5, name: 'Dealer Delivery & POD Sign-Off', role: 'Delivery', key: 'delivered' }
];

/**
 * Checks whether an order workflow task is executable or locked by predecessor dependencies.
 * 
 * Hierarchy of Prerequisites:
 * 1. Accounts Verification: Always executable upon booking creation.
 * 2. Quality inspection: Starts in parallel with Accounts verification after booking.
 * 3. Transportation Dispatch: Requires Accounts CLEARED AND QC inspection completed & approved.
 * 4. Final Delivery: Requires Dispatch confirmed.
 * 5. Final Completion: Requires signed POD evidence uploaded and reviewed/approved.
 */
export function checkOrderTaskDependency(task, allTasks = [], booking = null) {
  if (!task) return { isLocked: false };

  // Non-order linked tasks are never locked by order dependencies
  const isOrderTask = task.isLinkedSalesWork || 
                      task.taskCategory === 'stark_door_order' || 
                      task.taskType === 'Payment verification' ||
                      Boolean(task.sourceBookingId) || 
                      Boolean(task.bookingId);
  if (!isOrderTask) {
    return { isLocked: false };
  }

  const bookingStatus = booking?.status || '';
  const isHold = booking?.paymentStatus === 'Payment Hold' || 
                 booking?.accountsClearance === 'Payment Hold' ||
                 bookingStatus === 'Payment Hold' ||
                 task.paymentStatus === 'Payment Hold';

  // 1. PAYMENT VERIFICATION (Accounts)
  if (task.taskType === 'Payment verification' || (task.title && task.title.toLowerCase().includes('payment token'))) {
    return { isLocked: false }; // Never locked, must be accessible by Accounts
  }

  // 2. QC tasks start with Accounts after booking, but a payment hold blocks inspection.
  const taskDepartment = (task.department || task.departmentId || '').toLowerCase();
  const isQcTask = taskDepartment === 'qc' ||
    task.taskType === 'Quality Inspection' ||
    (task.title && task.title.toLowerCase().includes('qc inspection'));
  const isLegacyWarehouseTask = taskDepartment === 'warehouse' ||
    (task.title && task.title.toLowerCase().includes('warehouse picking'));
  if (isQcTask || isLegacyWarehouseTask) {
    if (isHold) {
      return {
        isLocked: true,
        reason: `Order is on Payment Hold. ${isQcTask ? 'QC inspection' : 'Warehouse work'} is paused until Accounts clears payment.`,
        prerequisiteDept: 'Accounts',
        prerequisiteName: 'Advance Payment Clearance',
        prerequisiteStatus: 'Payment Hold'
      };
    }
    return { isLocked: false };
  }

  // 3. TRANSPORTATION DISPATCH & ROUTING TASKS
  const isTransportation = (task.department || task.departmentId || '').toLowerCase() === 'transportation' ||
                           (task.title && task.title.toLowerCase().includes('dispatch route'));
  if (isTransportation) {
    if (isHold) {
      return {
        isLocked: true,
        reason: 'Order is on Payment Hold. Transport dispatch is prohibited.',
        prerequisiteDept: 'Accounts',
        prerequisiteName: 'Advance Payment Clearance',
        prerequisiteStatus: 'Payment Hold'
      };
    }
    const isPaymentCleared = booking?.paymentStatus === 'Cleared' || 
                            booking?.accountsClearance === 'Cleared' ||
                            bookingStatus === BOOKING_STAGES.ACCOUNTS_CLEARED ||
                            bookingStatus === BOOKING_STAGES.LOADING ||
                            bookingStatus === BOOKING_STAGES.DISPATCHED ||
                            bookingStatus === BOOKING_STAGES.DELIVERED;
    if (!isPaymentCleared) {
      return {
        isLocked: true,
        reason: 'Dispatch is waiting for Accounts advance payment verification.',
        prerequisiteDept: 'Accounts',
        prerequisiteName: 'Advance Payment Clearance',
        prerequisiteStatus: 'Pending Verification'
      };
    }

    // Transport receives its task at booking but cannot dispatch before QC sign-off.
    const bookingId = task.sourceBookingId || task.bookingId;
    const qcPredecessor = allTasks.find(t =>
      (t.sourceBookingId === bookingId || t.bookingId === bookingId) &&
      ((t.department || t.departmentId || '').toLowerCase() === 'qc' || t.taskType === 'Quality Inspection')
    ) || allTasks.find(t =>
      (t.sourceBookingId === bookingId || t.bookingId === bookingId) &&
      ((t.department || t.departmentId || '').toLowerCase() === 'warehouse' ||
        (t.title && t.title.toLowerCase().includes('warehouse picking')))
    );

    if (!qcPredecessor || (qcPredecessor.status !== 'Completed' && qcPredecessor.approvalStatus !== 'approved')) {
      return {
        isLocked: true,
        reason: 'Dispatch is waiting for QC inspection to be completed.',
        prerequisiteDept: 'QC',
        prerequisiteName: 'Quality Inspection',
        prerequisiteStatus: qcPredecessor?.status || 'Pending'
      };
    }

    return { isLocked: false };
  }

  return { isLocked: false };
}

/**
 * Derives the visual workflow progress timeline for a booking based on real database records.
 */
export function deriveBookingTimeline(booking, allTasks = []) {
  if (!booking) return [];

  const bId = booking.id;
  const linkedTasks = allTasks.filter(t => t.sourceBookingId === bId || t.bookingId === bId);

  const payTask = linkedTasks.find(t => t.taskType === 'Payment verification' || (t.title && t.title.toLowerCase().includes('payment')));
  const qcTask = linkedTasks.find(t =>
    (t.department || t.departmentId || '').toLowerCase() === 'qc' || t.taskType === 'Quality Inspection'
  );
  const legacyWarehouseTask = !qcTask && linkedTasks.find(t =>
    (t.department || t.departmentId || '').toLowerCase() === 'warehouse'
  );
  const qualityTask = qcTask || legacyWarehouseTask;
  const trTask = linkedTasks.find(t => (t.department === 'transportation' || t.departmentId === 'transportation'));

  const isHold = booking.status === 'Payment Hold' || booking.paymentStatus === 'Payment Hold';
  const isPayCleared = booking.paymentStatus === 'Cleared' || booking.accountsClearance === 'Cleared' ||
                       booking.status === 'Accounts Cleared' || booking.status === 'Loading' ||
                       booking.status === 'Dispatched' || booking.status === 'Delivered';

  const isQcCompleted = qualityTask?.status === 'Completed' || qualityTask?.approvalStatus === 'approved' ||
                        booking.status === 'QC Cleared' || booking.status === 'Loading' ||
                        booking.status === 'Dispatched' || booking.status === 'Delivered' ||
                        (Boolean(legacyWarehouseTask) && ['Picked', 'Loading', 'Dispatched', 'Delivered'].includes(booking.status));
  const isQcInProgress = ['In Progress', 'Accepted', 'Pending Review'].includes(qualityTask?.status);
  const isDispatchReady = isPayCleared && isQcCompleted;

  const isDispatched = booking.status === 'Dispatched' || booking.status === 'Delivered' || Boolean(booking.driverName) || Boolean(booking.assignedDriverId) || trTask?.isDispatched;
  const isTrSubmitted = trTask?.status === 'Pending Review' || trTask?.status === 'Waiting for Sign-Off' || trTask?.status === 'Completed' || trTask?.isDeliveryCompleted;
  const isDelivered = booking.status === 'Delivered' || (trTask && (trTask.status === 'Completed' || trTask.approvalStatus === 'approved'));

  return [
    {
      id: 'step_1_booked',
      title: 'Sales Booking',
      dept: 'Sales',
      status: 'completed',
      actor: booking.assignedTo || 'Sales Desk',
      timestamp: booking.bookedAt || booking.bookingDate,
      notes: 'Initial booking logged.'
    },
    {
      id: 'step_2_accounts',
      title: 'Payment Verification',
      dept: 'Accounts',
      status: isHold ? 'hold' : isPayCleared ? 'completed' : 'pending',
      actor: payTask?.clearedByName || payTask?.heldByName || payTask?.assignedToName || 'Accounts Desk',
      timestamp: payTask?.clearedAt || payTask?.heldAt || null,
      notes: isHold ? (booking.holdReason || payTask?.holdReason || 'Placed on Payment Hold') : isPayCleared ? 'Payment token verified and cleared' : 'Awaiting payment token verification',
      task: payTask
    },
    {
      id: 'step_3_qc',
      title: legacyWarehouseTask ? 'Warehouse Picking' : 'Quality Inspection',
      dept: legacyWarehouseTask ? 'Warehouse' : 'QC',
      status: isHold ? 'blocked' : isQcCompleted ? 'completed' : isQcInProgress ? 'in_progress' : 'waiting',
      actor: qualityTask?.assignedToName || (legacyWarehouseTask ? 'Warehouse Desk' : 'QC Desk'),
      timestamp: qualityTask?.approvedAt || qualityTask?.completedAt || null,
      notes: isQcCompleted
        ? 'QC inspection completed and signed off'
        : isQcInProgress
          ? 'Quality inspection in progress'
          : qualityTask
            ? isPayCleared
              ? `${legacyWarehouseTask ? 'Warehouse' : 'QC'} task is ready to begin.`
              : `${legacyWarehouseTask ? 'Warehouse' : 'QC'} task is ready while Accounts verifies payment.`
            : 'Waiting for QC task assignment',
      task: qualityTask
    },
    {
      id: 'step_4_dispatch',
      title: 'Dispatch & Transport',
      dept: 'Transportation',
      status: isHold ? 'blocked' : isDispatched ? 'completed' : isDispatchReady ? 'in_progress' : 'waiting',
      actor: trTask?.assignedToName || 'Transport Manager',
      timestamp: booking.dispatchedAt || null,
      notes: isDispatched
        ? 'Vehicle departed for dealer showroom'
        : !isPayCleared
          ? 'Waiting for Accounts payment clearance'
          : !isQcCompleted
            ? 'Waiting for QC inspection'
            : 'Ready for dispatch',
      task: trTask
    },
    {
      id: 'step_5_delivered',
      title: 'Dealer Delivery & POD',
      dept: 'Transportation',
      status: isDelivered ? 'completed' : isTrSubmitted ? 'completed' : isDispatched ? 'in_progress' : 'waiting',
      actor: trTask?.driverName || booking.driverName || 'Driver',
      timestamp: booking.deliveredAt || trTask?.submittedAt || null,
      notes: isDelivered 
        ? 'Signed Proof of Delivery (POD) verified & signed off' 
        : isTrSubmitted 
        ? 'Delivered to dealer · Submitted for coordinator sign-off' 
        : isDispatched 
        ? 'In transit to dealer' 
        : 'Awaiting dispatch',
      task: trTask
    }
  ];
}

