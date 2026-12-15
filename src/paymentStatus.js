export function isPaymentVerified(booking) {
  const values = [booking.paymentStatus, booking.accountsClearance, booking.status]
    .map((value) => String(value || '').trim().toLowerCase());
  if (values.some((value) => value.includes('hold'))) return false;
  return ['cleared', 'verified'].includes(values[0]) || values[1] === 'cleared' ||
    booking.accountsCleared === true ||
    ['accounts cleared', 'loading', 'dispatched', 'delivered', 'completed'].includes(values[2]);
}
