import { STARK_DEALER_DIRECTORY } from '../dealerDirectory';

export function coordinatorDealers(dealers, currentUser) {
  let source = dealers?.length ? dealers : STARK_DEALER_DIRECTORY;
  try {
    const imported = JSON.parse(localStorage.getItem('stark_imported_dealers') || '[]');
    if (Array.isArray(imported) && imported.length) source = imported;
  } catch { /* Use the available directory. */ }
  const uid = String(currentUser?.authUid || currentUser?.uid || currentUser?.id || '');
  const name = String(currentUser?.fullName || currentUser?.name || '').trim().toLowerCase();
  const first = name.split(/\s+/)[0] || '';
  return source.filter(dealer => {
    const assignedId = String(dealer.assignedToId || dealer.coordinatorId || '');
    if (assignedId) return assignedId === uid;
    const assigned = String(dealer['Sales Person'] || dealer.assignedStaff || dealer.assignedTo || '').trim().toLowerCase();
    const assignedFirst = assigned.split(/\s+/)[0] || '';
    return Boolean(name && assigned && (assigned === name || assigned.includes(name) || name.includes(assigned) || (first.length >= 3 && assignedFirst.startsWith(first.slice(0, 3)))));
  });
}
