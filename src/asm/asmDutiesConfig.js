export const DEFAULT_ASM_DEADLINES = {
  asm_check_in: '09:30',
  act_missed_duties: '11:30',
  asm_dealer_calls: '17:00',
  asm_new_dealer_calls: '17:30',
  review_evening_reports: '19:00',
  send_state_report: '19:30',
  asm_check_out: '20:00'
};

export const ASM_COMPULSORY_DUTIES = [
  {
    order: 1,
    id: 'asm_check_in',
    cadence: 'Daily',
    title: 'Check in on time',
    proofLabel: 'Server time & GPS location',
    proofType: 'location_checkin'
  },
  {
    order: 2,
    id: 'act_missed_duties',
    cadence: 'Daily',
    title: 'Act on every coordinator duty that was missed',
    proofLabel: 'Action taken, note & server time',
    proofType: 'auto_actions'
  },
  {
    order: 3,
    id: 'asm_dealer_calls',
    cadence: 'Daily',
    title: "Make the day's share of weekly dealer calls",
    proofLabel: 'Call time, duration & result',
    proofType: 'auto_calls'
  },
  {
    order: 4,
    id: 'asm_new_dealer_calls',
    cadence: 'Daily',
    title: 'Call new dealers who are due a call',
    proofLabel: 'Call time, duration & result',
    proofType: 'auto_calls'
  },
  {
    order: 5,
    id: 'review_evening_reports',
    cadence: 'Daily',
    title: "Review each coordinator's evening report",
    proofLabel: 'Accepted or sent back, with time',
    proofType: 'auto_reports'
  },
  {
    order: 6,
    id: 'send_state_report',
    cadence: 'Daily',
    title: 'Send the state report to the State Sales Manager',
    proofLabel: 'Submission server time',
    proofType: 'auto_reports'
  },
  {
    order: 7,
    id: 'asm_check_out',
    cadence: 'Daily',
    title: 'Check out on time',
    proofLabel: 'Server time & GPS location',
    proofType: 'location_checkout'
  }
];
