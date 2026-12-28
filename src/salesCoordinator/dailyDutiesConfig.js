export const DEFAULT_DUTY_DEADLINES = {
  check_in: '09:30',
  whatsapp_status: '12:00',
  enter_orders: '17:30',
  company_updates: '18:00',
  evening_report: '18:30',
  check_out: '19:00'
};

export const COMPULSORY_DUTIES = [
  {
    order: 1,
    id: 'check_in',
    title: 'Check in on time',
    proofLabel: 'Server time & GPS location',
    proofType: 'location_checkin'
  },
  {
    order: 2,
    id: 'whatsapp_status',
    title: 'Put the photo or video on WhatsApp Status',
    proofLabel: 'Unique screenshot upload & server time',
    proofType: 'screenshot'
  },
  {
    order: 3,
    id: 'enter_orders',
    title: 'Enter orders and hand them to the other teams',
    proofLabel: 'Order number, entry time & team acceptance',
    proofType: 'auto_orders'
  },
  {
    order: 4,
    id: 'company_updates',
    title: 'Forward every company update to dealers',
    proofLabel: 'Unique screenshot upload & server time',
    proofType: 'screenshot'
  },
  {
    order: 5,
    id: 'evening_report',
    title: 'Submit the evening report',
    proofLabel: 'Server submission time',
    proofType: 'auto_report'
  },
  {
    order: 6,
    id: 'check_out',
    title: 'Check out on time',
    proofLabel: 'Server time & GPS location',
    proofType: 'location_checkout'
  }
];

export async function hashFileSha256(file) {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
