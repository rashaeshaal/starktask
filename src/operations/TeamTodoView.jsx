import React, { useMemo } from 'react';

export default function TeamTodoView({ tasks = [], employees = [], selectedDate, currentUser }) {
  const myIds = useMemo(
    () => new Set([currentUser?.id, currentUser?.uid, currentUser?.employeeId].filter(Boolean).map(String)),
    [currentUser]
  );
  const rows = useMemo(() => {
    const groups = new Map();
    tasks
      .filter((task) => {
        if (myIds.size === 0) return true;
        return (
          myIds.has(String(task.assignedById || '')) ||
          myIds.has(String(task.assignedBy || '')) ||
          myIds.has(String(task.createdBy || ''))
        );
      })
      .forEach(task => {
      const id = task.assignedToId || task.assignedTo || task.assigneeId;
      if (!id) return;
      const employee = employees.find(e => [e.id, e.uid, e.employeeId].includes(id));
      const name = task.assignedToName || task.assigneeName || employee?.fullName || employee?.name || 'Team member';
      if (!groups.has(id)) groups.set(id, { id, name, tasks: [] });
      groups.get(id).tasks.push(task);
    });
    return [...groups.values()].map(row => ({ ...row, done: row.tasks.filter(t => ['done', 'completed', 'approved'].includes(String(t.status || '').toLowerCase())).length }));
  }, [tasks, employees, selectedDate, myIds]);
  const allDone = rows.filter(row => row.done === row.tasks.length).length;
  return <div className="space-y-4 text-[#142444]"><div><h2 className="text-xl font-bold">Team To-Do – Today</h2><p className="mt-1 text-xs text-slate-500">Assigned task progress for {selectedDate}</p></div><div className="flex flex-wrap gap-3">{[['Team members', rows.length], ['All done', allDone], ['In progress', rows.length - allDone]].map(([label, count]) => <div key={label} className="min-w-28 rounded-xl border border-slate-200 bg-white px-4 py-3"><div className="text-xs text-slate-500">{label}</div><strong className="text-xl">{count}</strong></div>)}</div><section className="ops-panel"><h3 className="ops-title">Team progress</h3>{rows.length === 0 ? <p className="py-8 text-center text-xs text-slate-500">No assigned tasks due on this date.</p> : <div className="mt-3">{rows.map(row => <div key={row.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#10284b] text-[10px] font-bold text-white">{row.name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span><div className="min-w-40 flex-1"><strong className="block text-xs">{row.name}</strong><span className="text-[11px] text-slate-500">{row.done === row.tasks.length ? 'All tasks done' : `${row.tasks.length - row.done} remaining`}</span></div><div className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-slate-200"><div className={`h-full ${row.done === row.tasks.length ? 'bg-green-600' : 'bg-blue-600'}`} style={{width:`${row.done / row.tasks.length * 100}%`}}/></div><strong className="w-12 text-right text-xs">{row.done} / {row.tasks.length}</strong></div>)}</div>}</section></div>;
}
