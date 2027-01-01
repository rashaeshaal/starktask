import { isDealerAssignedToUser } from '../dealerAssignments';

export function coordinatorDealers(dealers = [], currentUser) {
  return dealers.filter(dealer => isDealerAssignedToUser(dealer, currentUser));
}
