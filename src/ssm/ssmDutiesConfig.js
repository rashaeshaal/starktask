export const SHOWROOM_STAGES = [
  { id: 1, name: '1. Lead', requiredHint: 'Name, phone, town, present business, source' },
  { id: 2, name: '2. Meeting', requiredHint: 'Date, interest, investment ability, questions' },
  { id: 3, name: '3. Site visit', requiredHint: 'Map location, floor area, frontage, rent/own' },
  { id: 4, name: '4. Management approval', requiredHint: 'Approved or rejected with reason' },
  { id: 5, name: '5. Agreement', requiredHint: 'Signed agreement, terms & Accounts confirmation' },
  { id: 6, name: '6. Showroom work', requiredHint: 'Layout, name board, interior, start/finish dates' },
  { id: 7, name: '7. Display and training', requiredHint: 'Display doors received, materials placed, staff trained' },
  { id: 8, name: '8. Open', requiredHint: 'Opening date, photos & management confirmation' }
];

export const SSM_COMPULSORY_DUTIES = [
  { order: 1, id: 'ssm_start_day', cadence: 'Daily', title: 'Start working day', proofLabel: 'Server time & GPS location', proofType: 'location_start' },
  { order: 2, id: 'ssm_dealer_visits', cadence: 'Daily', title: 'Visit the dealers planned for the day', proofLabel: 'Shop check-in, live photo & visit form', proofType: 'auto' },
  { order: 3, id: 'ssm_move_leads', cadence: 'Daily', title: 'Move showroom leads forward', proofLabel: 'Stage change with note & next date', proofType: 'auto' },
  { order: 4, id: 'ssm_dealer_needs', cadence: 'Daily', title: 'Follow up open dealer needs', proofLabel: 'Update on each due need', proofType: 'auto' },
  { order: 5, id: 'ssm_review_asm', cadence: 'Daily', title: 'Review ASM reports', proofLabel: 'Accepted or sent back with time', proofType: 'auto' },
  { order: 6, id: 'ssm_day_report', cadence: 'Daily', title: 'Submit the day report', proofLabel: 'Submission server time', proofType: 'auto' },
  { order: 7, id: 'ssm_end_day', cadence: 'Daily', title: 'End working day', proofLabel: 'Server time & GPS location', proofType: 'location_end' }
];
