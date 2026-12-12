import { normalizeRoleName } from '../permissions';

export const DESIGNATION_REPORT_FORMS = {
  'Managing Director': ['Business Performance'],
  'Director of Operations (DOO)': [
    'Sales Status',
    'Operations Status',
    'Warehouse Status',
    'Purchase Status',
    'Dispatch Status',
    'Service Status',
    'HR Status',
    'Pending Activities',
    'Department Performance',
    'Major Issues',
    'Decisions Required'
  ],
  'CSO': ['Sales Performance'],
  'Operations Head': ['Operations Performance'],
  'CFO': ['Financial Performance'],
  'Sales Head': ['Sales Performance', 'Regional Targets', 'Team Summary'],
  'Regional Sales Manager': ['Regional Sales Performance', 'State Targets', 'Dealer Escalations'],
  'State Sales Manager': ['State Sales Performance', 'Dealer Visits', 'Order Status'],
  'Assistant Sales Manager': ['Area Sales Performance', 'Dealer Visits', 'Team Progress'],
  'Sales Executives': ['Calls completed', 'Dealer visits', 'New enquiries', 'Orders generated'],
  'Marketing Head': ['Marketing Performance', 'Campaign ROI', 'Lead Generation'],
  'Regional Marketing Manager': ['Regional Campaigns', 'Lead Quality', 'Brand Activities'],
  'Expansion Head': ['New Showroom Openings', 'Expansion Pipeline', 'Investment Status'],
  'Expansion Executives': ['Site Visits', 'Showroom Setup Progress', 'Vendor Coordination'],
  'HR Officer': ['HR Operations Summary', 'Manpower Planning', 'Policy Compliance'],
  'Regional HR Manager': ['Regional Attendance', 'Recruitment Status', 'Employee Relations'],
  'HR Executives': ['Attendance', 'Leave Updates', 'Recruitment Coordination'],
  'Service Head': ['Service Performance', 'SLA Compliance', 'Escalated Complaints'],
  'Regional Service Manager': ['Regional Service Jobs', 'Technician Allocation', 'Pending Cases'],
  'Service Technicians': ['Assigned service jobs', 'Jobs completed', 'Repairs performed', 'Parts required'],
  'Regional Operations Manager': ['Regional Warehouse Status', 'Transport & Dispatch Status', 'Operational Blockers'],
  'Regional Warehouse Manager': ['Regional Stock Balance', 'Inward/Outward Summary', 'QC & Dispatch'],
  'Warehouse Manager': ['Warehouse Operations', 'Stock Allocation', 'Loading & Dispatch'],
  'Inventory Manager': ['Stock Inward', 'Stock Outward', 'Current Stock', 'Material Shortages'],
  'Delivery Partners': ['Assigned deliveries', 'Delivery status', 'Route completed', 'Proof of delivery'],
  'Purchase Officer': ['Purchase Requests', 'Purchase Orders', 'Supplier Performance'],
  'Regional Purchase Manager': ['Regional Procurement', 'Material Received', 'Price Updates'],
  'Regional Accounts Manager': ['Regional Collections', 'Payments', 'Ledger Reconciliations'],
  'Accountants': ['Invoices generated', 'Collections', 'Payments', 'Pending reconciliations'],
  'Admin Executives': ['Facility Maintenance', 'Admin Requests', 'Housekeeping Oversight'],
  'IT Manager': ['IT Infrastructure', 'System Uptime', 'Support Tickets'],
  'System Admin': ['User Access', 'Hardware/Network Status', 'Backup Verification'],
  'SOP Executives': ['SOP Audits', 'Process Compliance', 'Deviation Reports'],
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
