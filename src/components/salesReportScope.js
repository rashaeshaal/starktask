const normalize = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const ids = person => [person.id, person.uid, person.authUid, person.employeeId].filter(Boolean).map(value => String(value).trim());

export function bookingsForSalesManager(bookings, employees, accounts, manager) {
  if (!manager) return [];
  const accountsByEmail = new Map(accounts.filter(account => account.email).map(account => [normalize(account.email), account]));
  const identities = person => {
    const account = accountsByEmail.get(normalize(person.email));
    return [...ids(person), ...(account ? ids(account) : [])];
  };
  const included = new Set(identities(manager));
  const names = new Set([normalize(manager.fullName || manager.name)].filter(Boolean));
  let changed = true;
  while (changed) {
    changed = false;
    for (const employee of employees) {
      const employeeIds = identities(employee);
      if (!employeeIds.length || employeeIds.some(id => included.has(id))) continue;
      const managerId = String(employee.reportingManagerId || employee.managerId || employee.reportsTo || '').trim();
      const managerName = normalize(employee.reportingManagerName || employee.managerName);
      if ((managerId && (included.has(managerId) || names.has(normalize(managerId)))) || (managerName && names.has(managerName))) {
        employeeIds.forEach(id => included.add(id));
        const name = normalize(employee.fullName || employee.name);
        if (name) names.add(name);
        changed = true;
      }
    }
  }
  return bookings.filter(booking => [booking.assignedToId, booking.salesExecutiveId, booking.createdByUid, booking.createdById, booking.createdBy].some(value => value && included.has(String(value).trim())));
}
