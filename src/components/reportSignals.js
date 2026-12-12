const completed = task => ['completed', 'done', 'approved'].includes(String(task.status || '').trim().toLowerCase());
const cancelled = task => ['cancelled', 'canceled'].includes(String(task.status || '').trim().toLowerCase());
const bookingQty = booking => Number(booking.totalQuantity) || (booking.lines || []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
export function reportSignals({ tasks = [], bookings = [], date, user, allowCompanySales = false, bookingState = 'unavailable' }) {
  const ids = [user?.id, user?.uid, user?.authUid, user?.employeeId].filter(Boolean).map(String);
  const own = tasks.filter(task => [task.assignedToId, task.assignedTo, task.assigneeId, ...(Array.isArray(task.assigneeIds) ? task.assigneeIds : [])].some(id => id && ids.includes(String(id))));
  const due = own.filter(task => String(task.deadlineDate || task.dueDate || task.taskDate || '').slice(0, 10) === date);
  const open = own.filter(task => !completed(task) && !cancelled(task));
  const blocked = open.filter(task => String(task.status || '').trim().toLowerCase() === 'blocked');
  const scopedBookings = bookings.filter(booking => allowCompanySales || ids.includes(String(booking.assignedToId || '')));
  const todayBookings = scopedBookings.filter(booking => String(booking.bookingDate || booking.bookedAt || '').slice(0, 10) === date && !['cancelled','canceled'].includes(String(booking.status || '').trim().toLowerCase()));
  return { due:due.length, done:due.filter(completed).length, open:open.length, blocked:blocked.length, bookingCount:bookingState === 'ready' ? todayBookings.length : null, bookedDoors:bookingState === 'ready' ? todayBookings.reduce((sum,booking) => sum + bookingQty(booking),0) : null };
}

export function reportFieldSuggestion(field, signals, companySales) {
  if (signals.bookingCount === null) return null;
  if (['Dealer Orders', 'Order Entry'].includes(field)) return `${signals.bookingCount} ${companySales ? 'company bookings' : 'bookings assigned to me'} on the selected date (${signals.bookedDoors} doors).`;
  if (companySales && field === 'Sales Status') return `${signals.bookingCount} company bookings on the selected date (${signals.bookedDoors} doors).`;
  return null;
}
