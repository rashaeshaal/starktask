export function buildSalesEmployeeBreakdown(people = [], bookings = [], directory = []) {
  const normalize = value => String(value || '').trim().toLowerCase();
  const aliases = value => {
    const id = normalize(value);
    return id ? [...new Set([id, id.replace(/^emp_/, '')])] : [];
  };
  const findDirectoryPerson = person => {
    const email = normalize(person.email);
    const employeeId = normalize(person.employeeId).replace(/^emp_/, '');
    const exact = directory.filter(entry => (email && normalize(entry.email) === email) || (employeeId && normalize(entry.employeeId).replace(/^emp_/, '') === employeeId));
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) return null;
    const name = normalize(person.fullName || person.name);
    const candidates = directory.filter(entry => normalize(entry.fullName || entry.name) === name && name && normalize(entry.role) === normalize(person.role));
    if (candidates.length !== 1) return null;
    // A different explicit employee ID is not the same employee, even if the names match.
    if (employeeId && employeeId !== normalize(candidates[0].employeeId).replace(/^emp_/, '')) return null;
    return candidates[0];
  };
  const groups = new Map();
  people.forEach(person => {
    const official = findDirectoryPerson(person);
    const officialDepartment = normalize(official?.department || official?.departmentId);
    const role = normalize(official?.role || person.role);
    // Exclude unrelated departments even if an account has an incorrect sales department.
    if (official && officialDepartment !== 'sales') return;
    if (!official && !role.includes('sales')) return;
    const key = official ? `directory:${normalize(official.employeeId || official.id || official.email)}` : `account:${normalize(person.id)}`;
    const group = groups.get(key) || { ...person, fullName: official?.fullName || person.fullName, role: official?.role || person.role, members: [], bookedDoors: 0 };
    group.members.push(person);
    groups.set(key, group);
  });
  const rows = [...groups.values()].map(group => {
    const targets = [...new Set(group.members.filter(person => person.status === 'ready' && person.target != null && Number.isFinite(Number(person.target))).map(person => Number(person.target)))];
    const status = group.members.some(person => person.status === 'loading') ? 'loading'
      : group.members.some(person => person.status === 'error') ? 'error'
      : targets.length > 1 ? 'conflict' : 'ready';
    return { ...group, status, target: targets.length === 1 ? targets[0] : null };
  });
  const idIndex = new Map();
  const nameIndex = new Map();
  const add = (index, key, row) => {
    if (!key) return;
    if (!index.has(key)) index.set(key, row);
    else if (index.get(key) !== row) index.set(key, null);
  };
  rows.forEach(row => row.members.forEach(person => {
    [person.id, person.uid, person.authUid, person.employeeId].forEach(value => aliases(value).forEach(id => add(idIndex, id, row)));
    [person.fullName, person.name].forEach(value => add(nameIndex, normalize(value), row));
  }));
  rows.forEach(row => { row.allocatedTarget = 0; });
  rows.forEach(row => {
    if (row.status !== 'ready' || row.target == null || row.target <= 0) return;
    const assigners = new Set(row.members
      .filter(person => person.status === 'ready' && Number(person.target) === row.target && person.assignedBy)
      .flatMap(person => aliases(person.assignedBy))
      .map(id => idIndex.get(id)).filter(Boolean));
    if (assigners.size === 1) {
      const manager = [...assigners][0];
      if (manager !== row) manager.allocatedTarget += row.target;
    }
  });
  let unassignedDoors = 0;
  bookings.forEach(booking => {
    const quantity = Number(booking.totalQuantity) || (Array.isArray(booking.lines) ? booking.lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0) : 0);
    const ids = [booking.assignedToId, booking.createdByUid, booking.bookedBy, booking.salespersonId].filter(Boolean);
    const matches = new Set(ids.flatMap(aliases).map(id => idIndex.get(id)).filter(Boolean));
    if (!ids.length) {
      const name = normalize(booking.assignedTo || booking.coordinatorName || booking.bookedByName || booking.salespersonName);
      const match = nameIndex.get(name);
      if (match) matches.add(match);
    }
    if (matches.size === 1) [...matches][0].bookedDoors += quantity;
    else unassignedDoors += quantity;
  });
  return { rows, unassignedDoors };
}
