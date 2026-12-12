import { normalizeRoleName } from '../permissions';

export const DESIGNATION_REPORT_FORMS = {
  'Sales Coordinator': [
    'Calls completed',
    'Dealer follow-ups',
    'New enquiries',
    'Dealer updates',
    'Orders generated',
    'Pending follow-ups'
  ],
  SSM: [
    'Team sales performance',
    'Dealer visits',
    'Sales achievement',
    'Team progress',
    'Order status',
    'Dealer issues'
  ],
  ASM: [
    'Team sales performance',
    'Dealer visits',
    'Sales achievement',
    'Team progress',
    'Order status',
    'Dealer issues'
  ],
  Designer: [
    'Designs received',
    'Designs completed',
    'Pending designs',
    'Revisions',
    'Design approval status'
  ],
  'Graphic Designer': [
    'Designs received',
    'Designs completed',
    'Pending designs',
    'Revisions',
    'Design approval status'
  ],
  'Leads Coordinator': [
    'Leads received',
    'Leads contacted',
    'Follow-ups completed',
    'Qualified leads',
    'Converted leads',
    'Pending leads'
  ],
  'Service Coordinator': [
    'Service requests received',
    'Jobs allocated',
    'Technician assignments',
    'Completed jobs',
    'Pending service cases',
    'Customer complaints'
  ],
  Technician: [
    'Assigned service jobs',
    'Jobs completed',
    'Repairs performed',
    'Pending repairs',
    'Parts required',
    'Technical issues'
  ],
  Technicians: [
    'Assigned service jobs',
    'Jobs completed',
    'Repairs performed',
    'Pending repairs',
    'Parts required',
    'Technical issues'
  ],
  'Transport Coordinator': [
    'Vehicle allocation',
    'Dispatches scheduled',
    'Drivers assigned',
    'Deliveries completed',
    'Pending deliveries',
    'Dispatch issues'
  ],
  Driver: [
    'Assigned deliveries',
    'Delivery status',
    'Route completed',
    'Distance travelled',
    'Proof of delivery',
    'Failed deliveries and reasons'
  ],
  Drivers: [
    'Assigned deliveries',
    'Delivery status',
    'Route completed',
    'Distance travelled',
    'Proof of delivery',
    'Failed deliveries and reasons'
  ],
  'QC & Dispatch Team': [
    'Doors received',
    'QC inspections',
    'Approved items',
    'Rejected items',
    'Packing completed',
    'Dispatch-ready items'
  ],
  'QC Inspector': [
    'Doors received',
    'QC inspections',
    'Approved items',
    'Rejected items',
    'Packing completed',
    'Dispatch-ready items'
  ],
  'Inventory Team': [
    'Stock inward',
    'Stock outward',
    'Current stock',
    'Material shortages',
    'Damaged items',
    'Stock adjustments'
  ],
  Storekeeper: [
    'Stock inward',
    'Stock outward',
    'Current stock',
    'Material shortages',
    'Damaged items',
    'Stock adjustments'
  ],
  'Purchase Team': [
    'Purchase requests',
    'Purchase orders',
    'Supplier updates',
    'Material received',
    'Pending orders',
    'Price changes'
  ],
  'HR Executive': [
    'Attendance',
    'Leave updates',
    'Recruitment progress',
    'Employee records',
    'Manpower updates'
  ],
  'Billing Team': [
    'Invoices generated',
    'Billing count',
    'Billing value',
    'Pending invoices',
    'Corrections'
  ],
  'Finance Coordinator': [
    'Collections',
    'Payments',
    'Cash flow updates',
    'Pending transactions',
    'Outstanding amounts'
  ],
  Accountant: [
    'Collections',
    'Payments',
    'Cash flow updates',
    'Pending transactions',
    'Outstanding amounts'
  ]
};

export function getDesignationReportFields(role) {
  const norm = normalizeRoleName(role || '');
  if (DESIGNATION_REPORT_FORMS[norm]) return DESIGNATION_REPORT_FORMS[norm];
  if (DESIGNATION_REPORT_FORMS[role]) return DESIGNATION_REPORT_FORMS[role];
  return [
    'Activities completed',
    'Pending tasks',
    'Blockers and issues',
    'Next-day plan'
  ];
}
