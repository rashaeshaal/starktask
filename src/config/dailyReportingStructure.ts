// Daily fields and reporting lines transcribed from the Stark Doors reporting structure.
export interface DailyReportingDefinition {
  role: string;
  reportsTo: string;
  fields: string[];
  deadline: string;
}

const definitions: [string, string, string][] = [
  ['Managing Director', '', 'Business Performance'],
  ['General Manager', 'Managing Director', 'Sales Status|Operations Status|Warehouse Status|Purchase Status|Dispatch Status|Service Status|HR Status|Pending Activities|Department Performance|Major Issues|Decisions Required'],
  ['Director of Operations', 'Managing Director', 'Sales Status|Operations Status|Warehouse Status|Purchase Status|Dispatch Status|Service Status|HR Status|Pending Activities|Department Performance|Major Issues|Decisions Required'],
  ['Chief Sales Officer', 'General Manager', 'Total Sales|Target Achievement|Dealer Orders|New Dealers|Dealer Activation|Outstanding|Collections|Market Visits|Team Performance|Pending Orders|Sales Issues|Tomorrow Plan'],
  ['Operations Manager', 'General Manager', 'Warehouse Status|Stock Status|Purchase Status|Dispatch Status|Transport Status|Service Status|HR Status|Regional Performance|Pending Issues'],
  ['Chief Finance Officer', 'General Manager', 'Total Sales|Total Collection|Total Outstanding|Bank Balance|Cash Balance|Total Expenses|Supplier Payments|Dealer Outstanding|Receivables|Payables|Profit Status|Financial Issues'],
  ['Product Head','Chief Sales Officer','Total Sales|State Sales|Dealer Orders|New Dealers|Collections|Outstanding|Target Achievement|Pending Orders'],
  ['Sales Head','Chief Sales Officer','Total Sales|State Sales|Dealer Orders|New Dealers|Collections|Outstanding|Target Achievement|Pending Orders'],
  ['Regional Sales Manager','Sales Head','Regional Sales|Dealer Visits|New Dealers|Orders|Collections|Outstanding|Market Issues'],
  ['Senior Sales Manager','Product Head','State Sales|Dealer Visits|New Dealers|Orders|Collections|Pending Orders|Outstanding|Competitor Activity'],
  ['Area Sales Manager','Senior Sales Manager','Daily Sales|Dealer Follow-up|Orders|Collections'],
  ['State Sales Manager','Product Head','State Sales|Dealer Visits|New Dealers|Orders|Collections|Outstanding|Competitor Activity'],
  ['Assistant Sales Manager','State Sales Manager','Daily Sales|Dealer Follow-up|Orders|Collections|Pending Orders'],
  ['Sales Executives','Assistant Sales Manager','Customer Visits|Dealer Visits|Leads|Orders|Follow-ups|Collections'],
  ['Sales Coordinators','Assistant Sales Manager','Order Entry|Order Status|Dealer Confirmation|Pending Orders|Dispatch Follow-up'],
  ['Marketing Head','Chief Sales Officer','Campaigns|Leads|Lead Conversion|Social Media|Marketing Activities|Marketing Expenses'],
  ['Regional Marketing Manager','Marketing Head','Regional Activities|Leads|Dealer Activities|Campaign Status'],
  ['Marketing Manager','Chief Sales Officer','Daily Activities|Campaigns|Lead Generation|Content Status'],
  ['Graphic Designer','Marketing Manager','Designs|Pending Designs|Completed Designs'],
  ['Photographer','Marketing Manager','Shoot Schedule|Completed Shoots|Pending Videos|Photo Updates'],
  ['Leads Coordinator','Marketing Manager','Total Leads|New Leads|Assigned Leads|Follow-ups|Converted Leads|Pending Leads'],
  ['Expansion Manager','Chief Sales Officer','New Showrooms|New Dealers|Site Visits|Showroom Progress|Agreements|Pending Openings'],
  ['Expansion Head','Chief Sales Officer','New Showrooms|New Dealers|Site Visits|Showroom Progress|Agreements|Pending Openings'],
  ['Expansion Executives','Expansion Head','Dealer Visits|New Leads|Site Visits|Follow-ups|Agreements|Showroom Updates'],
  ['HR Officer','Operations Head','Staff Attendance|Staff Leave|New Recruitment|Staff Performance|Disciplinary Issues|Pending Approvals'],
  ['Regional HR Manager','HR Officer','Regional Attendance|Staff Availability|Recruitment|Leave|HR Issues'],
  ['HR Manager','Operations Manager','Attendance|Leave|Staff Performance|Recruitment Status'],
  ['HR Executives','HR Manager','Attendance Entry|Leave Entry|Staff Records|Recruitment Updates'],
  ['Service Head','Operations Head','Total Complaints|New Complaints|Resolved Complaints|Pending Complaints|Customer Feedback|Service Performance'],
  ['Regional Service Manager','Service Head','Regional Complaints|Resolved Cases|Pending Cases|Technician Performance'],
  ['Service Manager','Operations Manager','Complaints|Service Visits|Resolved Cases|Pending Cases'],
  ['Service Coordinator','Service Manager','New Complaints|Assigned Complaints|Follow-ups|Pending Complaints'],
  ['Service Technicians','Service Coordinator','Customer Visits|Completed Service|Pending Service|Spare Requirements|Customer Feedback'],
  ['Regional Operations Manager','Operations Head','Regional Operations|Stock Status|Warehouse Status|Dispatch Status|Purchase Status|Regional Issues'],
  ['Regional Warehouse Manager','Regional Operations Manager','Stock|Inward|Outward|Pending Dispatch|Stock Shortage'],
  ['Warehouse Manager','Regional Warehouse Manager','Opening Stock|Inward|Outward|Closing Stock|Pending Orders|Damaged Stock'],
  ['Warehouse Supervisor','Operations Manager','Loading|Picking|Packing|Dispatch|Staff Attendance'],
  ['Inventory Team','Warehouse Supervisor','Stock Update|Stock Difference|Low Stock|Damaged Stock|Physical Verification'],
  ['QC & Dispatch Team','Warehouse Supervisor','Loading|Completed Loads|Pending Loads'],
  ['Loading Staff','Warehouse Supervisor','Loading|Completed Loads|Pending Loads'],
  ['Inventory Manager','Regional Warehouse Manager','Stock Update|Stock Difference|Low Stock|Damaged Stock|Physical Verification'],
  ['Transport Manager','Operations Manager','Vehicle Status|Delivery Status|Pending Deliveries|Transport Expenses|Delivery Issues'],
  ['Transport Coordinators','Transport Manager','Vehicle Allocation|Dispatch Schedule|Delivery Tracking|Pending Deliveries|Delivery Issues'],
  ['Delivery Partners','Transport Coordinator','Delivered Orders|Pending Deliveries|Delivery Proof|Delivery Issues'],
  ['Purchase Officer','Operations Head','Purchase Orders|Pending Purchases|Supplier Payments|Material Status|In-transit Stock'],
  ['Purchase Team','Operations Manager','Purchase Orders|Pending Purchases|Supplier Payments|Material Status|In-transit Stock'],
  ['Billing Team','Chief Finance Officer','Daily Billing'],
  ['Finance Manager','Chief Finance Officer','Daily Collection|Sales Entries|Purchase Entries|Payment Entries|Outstanding|Bank Reconciliation'],
  ['Finance Coordinator','Finance Manager','Cash Entries|Bank Entries|Sales Entries|Purchase Entries|Expense Entries|Payment Entries'],
  ['Regional Purchase Manager','Purchase Officer','Purchase Requirements|Supplier Follow-ups|Pending Orders|Material Updates'],
  ['Regional Accounts Manager','Chief Finance Officer','Regional Collection|Regional Outstanding|Regional Expenses|Bank Transactions|Payment Status'],
  ['Accounts Manager','Regional Accounts Manager','Daily Collection|Sales Entries|Purchase Entries|Payment Entries|Outstanding|Bank Reconciliation'],
  ['Accountants','Accounts Manager','Cash Entries|Bank Entries|Sales Entries|Purchase Entries|Expense Entries|Payment Entries'],
  ['Admin Manager','Operations Head','Office Attendance|Office Expenses|Office Maintenance|Admin Activities|Pending Approvals'],
  ['Admin Executives','Admin Manager','Office Activities|Document Updates|Office Expenses|Pending Work'],
  ['Housekeeping','Admin Manager','Cleaning Status|Maintenance Issues|Daily Checklist'],
  ['IT Manager','Operations Head','System Status|ERP Status|Application Status|Technical Issues|Pending Tickets|System Updates'],
  ['System Admin','IT Manager','Server Status|User Access|Backup Status|Network Status|Technical Issues'],
  ['SOP Executives','Operations Head','SOP Compliance|Department Audits|Process Violations|Pending Corrections|Compliance Status']
];

export const DAILY_REPORTING_STRUCTURE: DailyReportingDefinition[] = definitions.map(([role, reportsTo, fields]) => ({ role, reportsTo, fields: fields.split('|'), deadline: '18:00' }));
const aliases: Record<string, string> = {
  'md': 'Managing Director', 'gm': 'General Manager', 'director operations': 'Director of Operations', 'director of operations (doo)': 'Director of Operations',
  'cso': 'Chief Sales Officer', 'cfo': 'Chief Finance Officer', 'chief financial officer': 'Chief Finance Officer',
  'ssm': 'Senior Sales Manager', 'asm': 'Area Sales Manager', 'asst sales manager': 'Assistant Sales Manager',
  'sales executive': 'Sales Executives', 'sales coordinator': 'Sales Coordinators', 'expansion executive': 'Expansion Executives',
  'hr executive': 'HR Executives', 'service technician': 'Service Technicians', 'technician': 'Service Technicians',
  'regional ops manager': 'Regional Operations Manager', 'transport coordinator': 'Transport Coordinators',
  'delivery partner': 'Delivery Partners', 'driver': 'Delivery Partners', 'drivers': 'Delivery Partners', 'accountant': 'Accountants', 'designer': 'Graphic Designer', 'operations head': 'Operations Manager', 'admin executive': 'Admin Executives', 'sop executive': 'SOP Executives'
};
export function getDailyReportingDefinition(role = ''): DailyReportingDefinition | null {
  const value = String(role).trim().toLowerCase();
  const canonical = /^product head\s*[-–—]/.test(value) ? 'Product Head' : (aliases[value] || value);
  return DAILY_REPORTING_STRUCTURE.find(item => item.role.toLowerCase() === canonical.toLowerCase()) || null;
}
