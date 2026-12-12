export function calculateCsoSalesProgress(bookings, date, target) {
  const valid = bookings.filter(booking => {
    const day = String(booking.bookingDate || booking.bookedAt || '').slice(0, 10);
    return day.startsWith(date.slice(0, 7)) && day <= date && !['cancelled', 'canceled'].includes(String(booking.status || '').trim().toLowerCase());
  });
  const quantity = booking => Number(booking.totalQuantity) || (Array.isArray(booking.lines) ? booking.lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0) : 0);
  const monthDoors = valid.reduce((sum, booking) => sum + quantity(booking), 0);
  const today = valid.filter(booking => String(booking.bookingDate || booking.bookedAt || '').slice(0, 10) === date);
  return { monthDoors, todayDoors: today.reduce((sum, booking) => sum + quantity(booking), 0), todayOrders: today.length, remaining: target > 0 ? Math.max(0, target - monthDoors) : null, percent: target > 0 ? Math.round(monthDoors / target * 100) : null };
}
