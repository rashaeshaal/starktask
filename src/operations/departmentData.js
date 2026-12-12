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
export function taskSummary(tasks, selectedDate) {
  const open = tasks.filter(task => !isClosedTask(task));
  const complete = tasks.filter(task => ['completed','done','approved'].includes(String(task.status || '').trim().toLowerCase()));
  const cancelled = tasks.filter(task => ['cancelled','canceled'].includes(String(task.status || '').trim().toLowerCase()));
  return { total:tasks.length, open:open.length, complete:complete.length, cancelled:cancelled.length, blocked:open.filter(task => String(task.status || '').trim().toLowerCase() === 'blocked').length, overdue:open.filter(task => { const due = String(task.deadlineDate || task.dueDate || '').slice(0,10); return due && due < selectedDate; }).length };
}
