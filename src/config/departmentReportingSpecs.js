/**
 * STARK STEEL DOORS – 5-Level Reporting Hierarchy & Department-wise Key Reports Specification
 */

export const FIVE_LEVEL_REPORTING = [
  {
    level: 5,
    title: 'Managing Director (MD)',
    responsibility: 'Final Review & Decisions'
  },
  {
    level: 4,
    title: 'General Manager (GM)',
    responsibility: 'Consolidated Department Reports'
  },
  {
    level: 3,
    title: 'CSO / Operations Manager / CFO',
    responsibility: 'Department Performance Review & Actions'
  },
  {
    level: 2,
    title: 'Department Head / Manager',
    responsibility: 'Team Reports'
  },
  {
    level: 1,
    title: 'Team Member / Coordinator',
    responsibility: 'Daily Work Report & Data Entry'
  }
];

export const DEPARTMENT_REPORTING_SPECS = [
  {
    id: 'sales_coord',
    role: 'Sales Coordinator',
    deptKey: 'sales',
    daily: ['Calls', 'Follow-ups', 'Enquiries', 'Dealer updates'],
    weekly: ['Leads', 'Meeting status', 'Conversion'],
    monthly: ['Target versus achievement', 'Dealer activity']
  },
  {
    id: 'ssm_asm',
    role: 'SSM / ASM',
    deptKey: 'sales',
    daily: ['Team reports', 'Dealer issues', 'Order status'],
    weekly: ['Dealer performance', 'Issues and closure'],
    monthly: ['State / area sales', 'Growth', 'Collection']
  },
  {
    id: 'product_head',
    role: 'Product Head',
    deptKey: 'sales',
    daily: ['Product enquiries', 'Issues', 'New requests'],
    weekly: ['Product performance', 'Development status'],
    monthly: ['Product-wise sales', 'New product progress']
  },
  {
    id: 'expansion_mgr',
    role: 'Expansion Manager',
    deptKey: 'sales',
    daily: ['Showroom setup progress', 'Site updates'],
    weekly: ['Showroom construction', 'Material and layout'],
    monthly: ['New showroom status', 'Investment', 'Openings']
  },
  {
    id: 'marketing_mgr',
    role: 'Marketing Manager',
    deptKey: 'marketing',
    daily: ['Campaign activities', 'Leads', 'Content updates'],
    weekly: ['Campaign performance', 'Lead quality'],
    monthly: ['Overall marketing ROI', 'Brand and lead growth']
  },
  {
    id: 'service_mgr',
    role: 'Service Manager',
    deptKey: 'service',
    daily: ['Service requests', 'Job allocation', 'Closures'],
    weekly: ['Service performance', 'Pending cases'],
    monthly: ['Service KPI', 'TAT', 'Closure percentage', 'Complaints']
  },
  {
    id: 'transport_mgr',
    role: 'Transport Manager',
    deptKey: 'transportation',
    daily: ['Dispatches', 'Route status', 'Delivery updates'],
    weekly: ['On-time delivery', 'Route efficiency'],
    monthly: ['Total dispatch', 'Delivery performance', 'Cost']
  },
  {
    id: 'warehouse_sup',
    role: 'Warehouse Supervisor',
    deptKey: 'warehouse',
    daily: ['Inward', 'Outward', 'QC status', 'Stock balance'],
    weekly: ['Stock movement', 'QC and dispatch summary'],
    monthly: ['Inventory summary', 'Shortages', 'Aging stock']
  },
  {
    id: 'purchase_team',
    role: 'Purchase Team',
    deptKey: 'purchase',
    daily: ['Purchase requests', 'PO status', 'Material updates'],
    weekly: ['PO progress', 'Supplier status', 'Price updates'],
    monthly: ['Purchase summary', 'Cost and supplier performance']
  },
  {
    id: 'hr_manager',
    role: 'HR Manager',
    deptKey: 'hr_admin',
    daily: ['Attendance', 'Leave', 'Manpower updates'],
    weekly: ['Recruitment', 'Training', 'Discipline', 'Issues'],
    monthly: ['Manpower status', 'Attrition', 'HR activities']
  },
  {
    id: 'billing_team',
    role: 'Billing Team',
    deptKey: 'finance',
    daily: ['Invoices', 'Billing count and value'],
    weekly: ['Billing summary', 'Pending bills'],
    monthly: ['Total billing', 'Realizations', 'Aging']
  },
  {
    id: 'finance_mgr',
    role: 'Finance Manager',
    deptKey: 'finance',
    daily: ['Collections', 'Payments', 'Cash flow updates'],
    weekly: ['A/R', 'A/P', 'Overdue collection status'],
    monthly: ['P&L', 'Cash flow', 'Outstanding', 'Financial summary']
  }
];
