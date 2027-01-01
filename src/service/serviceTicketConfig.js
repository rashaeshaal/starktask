export const SERVICE_STATUSES = [
  'New',
  'Assigned',
  'Accepted',
  'On the way',
  'In progress',
  'Waiting for parts',
  'Revisit needed',
  'Resolved',
  'Closed',
  'Reopened',
  'Cancelled'
];

export const ISSUE_TYPES = [
  'Lock / Handle',
  'Alignment / Hinges',
  'Frame / Paint',
  'Glass / Panel',
  'Installation',
  'Other'
];

export const VISIT_SLOTS = [
  '09:00 AM – 11:00 AM',
  '11:00 AM – 01:00 PM',
  '02:00 PM – 04:00 PM',
  '04:00 PM – 06:00 PM'
];

export const PRIORITY_SLA_HOURS = {
  Urgent: 4,
  High: 24,
  Normal: 48,
  Low: 168 // 7 days
};

export function computeDueTimeIso(priority = 'Normal', fromDate = new Date()) {
  const hours = PRIORITY_SLA_HOURS[priority] || 48;
  return new Date(fromDate.getTime() + hours * 3600 * 1000).toISOString();
}

export function getServiceRole(user) {
  if (!user) return null;
  const role = String(user.role || user.designation || '').toLowerCase();
  const dept = String(user.department || user.departmentId || '').toLowerCase();
  if (role.includes('director') || role.includes('general manager') || role.includes('genaral manager') || role === 'gm' || role === 'md' || role.includes('admin')) {
    return 'director';
  }
  if (role.includes('service manager')) return 'manager';
  if (role.includes('service coordinator') || role.includes('service cordinator')) return 'coordinator';
  if (role.includes('service technician') || (dept === 'service' && role.includes('technician'))) return 'technician';
  if (dept === 'service') return 'coordinator';
  return null;
}

export function generateTicketNumber() {
  const d = new Date();
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SRV-${ymd}-${rand}`;
}
