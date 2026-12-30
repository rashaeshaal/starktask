export function employeeVisibilityKey(employee) {
  const email = String(employee?.email || '').trim().toLowerCase();
  if (email) return `email:${email}`;
  const id = String(employee?.employeeId || employee?.id || '').trim();
  return id ? `employee:${id}` : '';
}

// Pages with explicit support for an employee-level grant in the standard workspace.
export const GRANTABLE_PAGES = {
  dealers: 'Dealers',
  daily_duties: 'Daily Duties',
  dealer_calls: 'Dealer Calls',
  sc_targets: 'Dealer Targets',
  sc_evening_report: 'Evening Report',
  sc_door_photos: 'Door Photos',
  asm_followup: 'ASM Follow-up',
  asm_new_dealers: 'New Dealers',
  asm_notices_reports: 'Notices & SSM',
  ssm_showrooms: 'SSM Showrooms',
  ssm_visits: 'Dealer Visits',
  ssm_materials_needs: 'Materials & Needs',
  ssm_reports_expenses: 'SSM Reports'
};

export function hasExplicitPageGrant(personVisibility, page) {
  return Object.hasOwn(GRANTABLE_PAGES, page) && personVisibility?.[page] === true;
}
