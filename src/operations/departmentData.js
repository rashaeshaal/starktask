export const DIRECTOR_DEPARTMENTS = [
  { id:'sales', name:'Sales & Dealers', aliases:['sales'], reportKeys:['sales','cso'] },
  { id:'marketing', name:'Marketing', aliases:['marketing'], reportKeys:['marketing'] },
  { id:'expansion', name:'Expansion', aliases:['expansion'], reportKeys:['expansion'] },
  { id:'finance', name:'Finance & Accounts', aliases:['finance','accounts','billing','finance accounts'], reportKeys:['finance','cfo','accounts'] },
  { id:'operations', name:'Operations', aliases:['operations','operation'], reportKeys:['operations'] },
  { id:'warehouse', name:'Warehouse', aliases:['warehouse','warehousing'], reportKeys:['warehouse'] },
  { id:'inventory', name:'Inventory & Stock', aliases:['inventory','stock'], reportKeys:['inventory'] },
  { id:'transport', name:'Transport & Dispatch', aliases:['transport','transportation','dispatch'], reportKeys:['transport','dispatch'] },
  { id:'purchase', name:'Purchase', aliases:['purchase','purchasing','procurement'], reportKeys:['purchase'] },
  { id:'service', name:'Customer Service', aliases:['service','customer service'], reportKeys:['service'] },
  { id:'hr', name:'HR', aliases:['hr','human resources','hr admin','hr administration','hr and admin'], reportKeys:['human resources','hr'] },
  { id:'admin', name:'Administration', aliases:['admin','administration'], reportKeys:['admin','administration'] },
  { id:'it', name:'IT', aliases:['it','information technology'], reportKeys:['information technology','it'] },
  { id:'sop', name:'SOP', aliases:['sop'], reportKeys:['sop'] },
  { id:'quality', name:'Quality Control', aliases:['qc','quality','quality control'], reportKeys:['quality','qc'] }
];
export const normalizeDepartment = value => String(value || '').toLowerCase().replace(/[_&/]+/g, ' ').replace(/\s+/g, ' ').trim();
export const matchesDepartment = (department, value) => department.aliases.includes(normalizeDepartment(value));
export const isClosedTask = task => ['completed','done','approved','cancelled','canceled'].includes(String(task.status || '').trim().toLowerCase());
export const taskDateKey = task => {
  const value = task.deadlineDate || task.dueDate || task.taskDate || task.date;
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
};

export function dailyTaskSummary(tasks, selectedDate) {
  const scheduled = tasks.filter(task => taskDateKey(task) === selectedDate);
  const cancelled = scheduled.filter(task => ['cancelled', 'canceled'].includes(String(task.status || '').trim().toLowerCase())).length;
  const active = scheduled.filter(task => !['cancelled', 'canceled'].includes(String(task.status || '').trim().toLowerCase()));
  const complete = active.filter(task => ['completed', 'done', 'approved'].includes(String(task.status || '').trim().toLowerCase())).length;
  const blocked = active.filter(task => String(task.status || '').trim().toLowerCase() === 'blocked').length;
  const inProgress = active.filter(task => ['in progress', 'doing', 'working', 'pending review', 'review', 'paused'].includes(String(task.status || '').trim().toLowerCase())).length;
  const total = active.length;
  const notStarted = total - complete - blocked - inProgress;
  return {
    total,
    complete,
    inProgress,
    notStarted,
    blocked,
    cancelled,
    completionPercent: total ? Math.round((complete / total) * 100) : 0
  };
}

export function taskSummary(tasks, selectedDate) {
  const open = tasks.filter(task => !isClosedTask(task));
  const complete = tasks.filter(task => ['completed','done','approved'].includes(String(task.status || '').trim().toLowerCase()));
  const cancelled = tasks.filter(task => ['cancelled','canceled'].includes(String(task.status || '').trim().toLowerCase()));
  return { total:tasks.length, open:open.length, complete:complete.length, cancelled:cancelled.length, blocked:open.filter(task => String(task.status || '').trim().toLowerCase() === 'blocked').length, overdue:open.filter(task => { const due = String(task.deadlineDate || task.dueDate || '').slice(0,10); return due && due < selectedDate; }).length };
}
