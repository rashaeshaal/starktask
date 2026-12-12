import React, { useState } from 'react';

function roleStatus(role) {
  if (role.directoryStatus === 'error') return 'Directory unavailable';
  if (role.directoryStatus === 'loading') return 'Loading directory';
  if (!role.people.length) return 'No account configured';
  if (role.people.some(person => person.status === 'loading')) return 'Loading';
  if (role.people.some(person => person.status === 'error')) return 'Unavailable or access restricted';
  const submitted = role.people.filter(person => person.report).length;
  return submitted ? `${submitted} submitted` : 'No submitted report';
}

export default function HierarchyOperationsView({ reports, selectedDate, onNavigate }) {
  const [activeRole, setActiveRole] = useState('gm');
  const role = reports.find(item => item.id === activeRole) || reports[0];
  return <div className="space-y-4 text-[#142444]"><div><p className="mt-1 text-xs text-slate-500">Submitted reports for {selectedDate} · CSO, Operations Manager and CFO report to the General Manager</p></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{reports.map(item => <button key={item.id} onClick={() => setActiveRole(item.id)} className={`ops-panel text-left ${activeRole === item.id ? 'border-blue-500' : ''}`}><span className="block text-xs font-semibold">{item.label}</span><strong className="mt-2 block text-sm">{roleStatus(item)}</strong><span className="mt-1 block text-[11px] text-slate-500">{item.report}</span></button>)}</div><section className="ops-panel"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="ops-title">{role?.label} · {role?.report}</h3><p className="mt-1 text-xs text-slate-500">{roleStatus(role)}</p></div><button onClick={() => onNavigate('doo_departments')} className="ops-link">View departments →</button></div>{role?.people.map(person => <div key={person.uid} className="mt-4 rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{person.fullName || person.name || person.role || role.label}</strong><span className="text-xs text-slate-500">{person.status === 'loading' ? 'Loading…' : person.status === 'error' ? 'Unavailable or access restricted' : person.report ? 'Submitted' : 'No submitted report'}</span></div>{person.report && <div className="mt-3 grid gap-x-6 md:grid-cols-2">{Object.entries(person.report.values || {}).map(([field,value]) => <div key={field} className="border-t border-slate-100 py-3 text-xs"><strong>{field}</strong><p className="mt-1 whitespace-pre-wrap text-slate-600">{String(value || '—')}</p></div>)}</div>}</div>)}{role?.directoryStatus === 'ready' && role.people.length === 0 && <p className="py-8 text-center text-xs text-slate-500">No active {role.label} account is configured in Firebase.</p>}<p className="mt-4 text-[11px] leading-5 text-slate-500">Only submitted daily reports stored in user accounts are shown. If a report is unavailable, check the account, Firebase access and deployed rules.</p></section></div>;
}
