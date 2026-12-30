export function dealerDailySales(bookings, date) {
  const dealers = new Map();
  for (const booking of bookings) {
    const value = booking.bookingDate || booking.bookedAt || booking.createdAt;
    const bookingDate = value?.toDate ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value.toDate()) : String(value || '').slice(0, 10);
    if (bookingDate !== date || ['cancelled', 'canceled'].includes(String(booking.status || '').trim().toLowerCase())) continue;
    const name = String(booking.dealerName || booking.dealer || '').trim() || 'Unknown dealer';
    const key = String(booking.dealerId || name.toLocaleLowerCase()).trim();
    const doors = Number(booking.totalQuantity) || (Array.isArray(booking.lines) ? booking.lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0) : 0);
    const previous = dealers.get(key);
    dealers.set(key, { name, doors: (previous?.doors || 0) + doors });
  }
  return [...dealers.values()].sort((a, b) => a.name.localeCompare(b.name));
}
