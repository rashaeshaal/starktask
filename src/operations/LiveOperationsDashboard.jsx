import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where, Timestamp } from 'firebase/firestore';
import { AlertTriangle, ArrowRight, BadgeCheck, DoorOpen, Package, Store, Truck, Users } from 'lucide-react';
import { db } from '../firebase';
import { calculateSalesProgress } from './salesProgress';
import { DIRECTOR_DEPARTMENTS, matchesDepartment, taskSummary } from './departmentData';

const dateKey = value => {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  const d = value.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
};
const dayOffset = (date, offset) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
const quantity = booking => Number(booking.totalQuantity) || (booking.lines || []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
const finished = task => ['completed', 'done', 'approved', 'cancelled'].includes(String(task.status || '').toLowerCase());
const isActive = dealer => String(dealer.status || '').trim().toLowerCase() === 'active';

export default function LiveOperationsDashboard({ selectedDate, tasks = [], currentUser, hierarchyReports = [], onNavigate }) {
  const [data, setData] = useState({ bookings: null, dealers: null, events: null });
  const [errors, setErrors] = useState({});
  const [taskTab, setTaskTab] = useState('Today');
  const [salesTarget, setSalesTarget] = useState(null);
  const [targetState, setTargetState] = useState('loading');
  useEffect(() => {
    setTargetState('loading'); setSalesTarget(null);
    return onSnapshot(doc(db, 'salesTargets', selectedDate.slice(0, 7)), snap => { setSalesTarget(snap.exists() ? snap.data().targetDoors : null); setTargetState('ready'); }, () => setTargetState('error'));
  }, [selectedDate]);
  useEffect(() => {
    setData({ bookings: null, dealers: null, events: null });
    setErrors({});
    const firstDay = `${selectedDate.slice(0, 7)}-01`;
    const start = firstDay < dayOffset(selectedDate, -6) ? firstDay : dayOffset(selectedDate, -6);
    const from = Timestamp.fromDate(new Date(`${start}T00:00:00+05:30`));
    const until = Timestamp.fromDate(new Date(`${dayOffset(selectedDate, 1)}T00:00:00+05:30`));
    const sources = [
      ['bookings', collection(db, 'dealerBookings')],
      ['dealers', collection(db, 'dealers')],
      ['events', query(collection(db, 'doorEvents'), where('at', '>=', from), where('at', '<', until))]
    ];
    return (() => {
      const unsubs = sources.map(([key, ref]) => onSnapshot(ref, snap => {
        setData(prev => ({ ...prev, [key]: snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) }));
        setErrors(prev => ({ ...prev, [key]: null }));
      }, () => { setErrors(prev => ({ ...prev, [key]: true })); }));
      return () => unsubs.forEach(unsub => unsub());
    })();
  }, [selectedDate]);

  const info = useMemo(() => {
    const bookingDate = b => dateKey(b.bookingDate || b.bookedAt);
    const validBookings = (data.bookings || []).filter(b => !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()));
    const todaysBookings = validBookings.filter(b => bookingDate(b) === selectedDate);
    const monthBookings = validBookings.filter(b => bookingDate(b).startsWith(selectedDate.slice(0, 7)) && bookingDate(b) <= selectedDate);
    const selectedEvents = (data.events || []).filter(e => dateKey(e.at) === selectedDate);
    const monthEvents = (data.events || []).filter(e => dateKey(e.at).startsWith(selectedDate.slice(0, 7)) && dateKey(e.at) <= selectedDate);
    const dispatched = list => list.filter(e => String(e.status || '').toLowerCase() === 'dispatched').reduce((sum, e) => sum + (Number(e.doors) || 0), 0);
    const attention = tasks.filter(t => !finished(t) && (String(t.status || '').toLowerCase() === 'blocked' || ((t.deadlineDate || t.dueDate || '').slice(0, 10) && (t.deadlineDate || t.dueDate).slice(0, 10) < selectedDate)));
    const ids = [currentUser?.id, currentUser?.uid, currentUser?.employeeId].filter(Boolean).map(String);
    const myTasks = tasks.filter(t => !finished(t) && [t.assignedToId, t.assignedTo, t.assigneeId, ...(t.assigneeIds || [])].some(id => id && ids.includes(String(id)))).filter(t => {
      const due = String(t.deadlineDate || t.dueDate || t.taskDate || '').slice(0, 10);
      if (taskTab === 'Today') return due === selectedDate;
      if (taskTab === 'Overdue') return due && due < selectedDate;
      return due >= selectedDate && due <= dayOffset(selectedDate, 6);
    });
    const trend = Array.from({ length: 7 }, (_, i) => { const date = dayOffset(selectedDate, i - 6); return { date, value: validBookings.filter(b => bookingDate(b) === date).reduce((s, b) => s + quantity(b), 0) }; });
    const activities = [
      ...todaysBookings.map(b => ({ id: `booking-${b.id}`, title: `Dealer booking · ${quantity(b)} doors`, detail: b.dealerName || 'Dealer', at: b.bookedAt || b.bookingDate, icon: Package, color: 'blue' })),
      ...selectedEvents.map(e => ({ id: `event-${e.id}`, title: `${e.title || e.status || 'Door movement'} · ${Number(e.doors) || 0} doors`, detail: e.dealerName || e.createdByName || 'Operations', at: e.at, icon: Truck, color: 'green' }))
    ].sort((a, b) => { const time = x => x?.toDate ? x.toDate().getTime() : new Date(x || 0).getTime() || 0; return time(b.at) - time(a.at); }).slice(0, 5);
    return { booked: todaysBookings.reduce((s,b) => s + quantity(b),0), monthlyBooked: monthBookings.reduce((s,b) => s + quantity(b),0), dispatch: dispatched(selectedEvents), monthlyDispatch: dispatched(monthEvents), activeDealers: (data.dealers || []).filter(isActive).length, attention, myTasks, trend, activities, todaysBookings };
  }, [data, selectedDate, tasks, currentUser, taskTab]);
  const show = (key, value, suffix = '') => errors[key] ? 'Unavailable' : data[key] === null ? 'Loading…' : `${value.toLocaleString('en-IN')}${suffix}`;
  const progress = data.bookings !== null && !errors.bookings && targetState === 'ready' ? calculateSalesProgress(salesTarget, info.monthlyBooked) : null;
  const statusGroups = DIRECTOR_DEPARTMENTS.map(department => {
    const departmentTasks = tasks.filter(task => matchesDepartment(department, task.departmentId) || matchesDepartment(department, task.department) || matchesDepartment(department, task.departmentName));
    return { ...department, ...taskSummary(departmentTasks, selectedDate) };
  });
  const cards = [
    { label:'Doors Booked', value:show('bookings', info.booked), note:'Dealer bookings on selected date', icon:DoorOpen, color:'blue', page:'doo_department_sales' },
    { label:'Dispatched', value:show('events', info.dispatch), note:'Recorded door movement events', icon:Truck, color:'green', page:'doo_department_transport' },
    { label:'QC Passed', value:'—', note:'QC data not connected', icon:BadgeCheck, color:'purple' },
    { label:'Active Dealers', value:show('dealers', info.activeDealers), note:'Current dealer directory', icon:Users, color:'amber' },
    { label:'Showrooms', value:'—', note:'Showroom data not connected', icon:Store, color:'blue' },
    { label:'Needs Attention', value:info.attention.length, note:'Blocked or overdue tasks', icon:AlertTriangle, color:'red', page:'doo_tasks' }
  ];
  const max = Math.max(1, ...info.trend.map(p => p.value));
  const points = info.trend.map((p,i) => `${i * 60},${100 - p.value / max * 80}`).join(' ');
  return <div className="ops-dashboard space-y-4">
    {Object.values(errors).some(Boolean) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">Some data could not be loaded. Check your connection or access permissions.</p>}
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-6">{cards.map(({icon:Icon,...c}) => <button key={c.label} type="button" onClick={() => c.page && onNavigate(c.page)} className={`ops-metric ops-${c.color} text-left ${c.page ? '' : 'cursor-default'}`}><Icon className="h-8 w-8 shrink-0"/><span><span className="block text-xs font-semibold text-slate-700">{c.label}</span><strong className="mt-1 block text-xl text-slate-900">{c.value}</strong><span className="mt-1 block text-[11px] text-slate-600">{c.note}</span></span></button>)}</section>
    <section className="ops-panel"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="ops-title">Department status and progress</h3><p className="mt-1 text-xs text-slate-500">Current task workload by department; pending does not indicate report submission status.</p></div><button onClick={() => onNavigate('doo_tasks')} className="ops-link">View tasks <ArrowRight size={15}/></button></div><div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{statusGroups.map(group => <button type="button" key={group.name} onClick={() => onNavigate(`doo_department_${group.id}`)} className="rounded-lg border border-slate-200 p-3 text-left hover:border-blue-400"><div className="flex justify-between gap-2"><strong className="text-xs">{group.name}</strong><span className={`text-[10px] font-semibold ${group.blocked || group.overdue ? 'text-red-700' : 'text-slate-500'}`}>{group.blocked || group.overdue ? 'Needs attention' : group.total ? 'No flagged tasks' : 'No task data'}</span></div><div className="mt-2 text-xs text-slate-600">{group.total ? `${group.open} open / ${group.complete} completed` : 'No tasks recorded'}</div>{(group.blocked > 0 || group.overdue > 0) && <div className="mt-1 text-[11px] text-red-700">{group.blocked} blocked / {group.overdue} overdue</div>}</button>)}</div><p className="mt-3 text-[11px] text-slate-500">Overdue uses the selected date and current task status. Department report and financial figures appear only when connected.</p></section>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2.2fr)_minmax(300px,.95fr)]"><div className="space-y-4"><section className="ops-panel grid gap-5 md:grid-cols-2"><div><h3 className="ops-title">Monthly Sales Progress</h3><p className="mt-5 text-2xl font-bold">{show('bookings',info.monthlyBooked)} <span className="text-sm">doors booked</span></p><p className="mt-2 text-xs text-slate-500">Month to date through {selectedDate}</p>{progress ? <div className="mt-3 space-y-2"><div className="flex justify-between text-xs font-semibold"><span>{progress.achieved.toLocaleString('en-IN')} / {progress.target.toLocaleString('en-IN')} doors</span><span>{progress.percentage}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className={`h-full ${progress.met ? 'bg-green-600' : 'bg-blue-600'}`} style={{width:`${Math.min(progress.percentage,100)}%`}}/></div><p className={`text-xs font-semibold ${progress.met ? 'text-green-700' : 'text-slate-600'}`}>{progress.met ? 'Target met' : `${progress.remaining.toLocaleString('en-IN')} doors remaining`}</p></div> : <p className="mt-2 text-xs text-slate-500">{targetState === 'loading' || data.bookings === null ? 'Loading sales target and bookings?' : targetState === 'error' || errors.bookings ? 'Sales progress unavailable' : 'No company sales target set for this month.'}</p>}</div><div className="md:border-l md:border-slate-200 md:pl-5"><h3 className="ops-title">Bookings Trend <span className="text-xs font-normal text-slate-500">(Last 7 Days)</span></h3>{data.bookings && !errors.bookings ? <><svg viewBox="0 0 360 110" className="mt-4 h-[110px] w-full" role="img" aria-label="Doors booked each day for the last seven days"><polyline points={points} fill="none" stroke="#1880ca" strokeWidth="3"/>{info.trend.map((p,i) => <circle key={p.date} cx={i*60} cy={100-p.value/max*80} r="4" fill="#1880ca"><title>{`${p.date}: ${p.value} doors`}</title></circle>)}</svg><div className="flex justify-between text-[10px] text-slate-500">{info.trend.map(p => <span key={p.date} title={`${p.value} doors`}>{p.date.slice(5)}</span>)}</div></> : <p className="py-8 text-xs text-slate-500">{errors.bookings ? 'Bookings unavailable' : 'Loading bookings…'}</p>}</div></section>
    <section className="ops-panel"><div className="mb-3 flex justify-between"><h3 className="ops-title">Department Performance</h3><button className="ops-link" onClick={() => onNavigate('doo_dept_oversight')}>View Details <ArrowRight size={15}/></button></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{[['Sales & Dealers',show('bookings',info.booked,' doors'),'Bookings','doo_department_sales'],['Dispatch',show('events',info.dispatch,' doors'),'Door movement events','doo_department_transport'],['Inventory','—','Stock data not connected','doo_department_inventory'],['QC & Quality','—','QC data not connected','doo_department_quality'],['Customer Service','—','Service data not connected','doo_department_service'],['Accounts','—','Finance data not connected','doo_department_finance']].map(([name,value,sub,page]) => <button key={name} onClick={() => onNavigate(page)} className="ops-department text-left"><span className="ops-icon ops-blue"><Package size={22}/></span><span><span className="block text-xs font-semibold">{name}</span><strong className="block text-sm">{value}</strong><span className="block text-[11px] text-slate-500">{sub}</span></span></button>)}</div></section></div>
    <section className="ops-panel"><h3 className="ops-title">Key Activities</h3><p className="mt-1 text-[11px] text-slate-500">Bookings and door movements on {selectedDate}</p>{info.activities.length ? info.activities.map(({icon:Icon,...a}) => <div key={a.id} className="flex items-center gap-3 border-b border-slate-100 py-3"><span className={`ops-icon ops-${a.color}`}><Icon size={22}/></span><div><strong className="block text-xs">{a.title}</strong><span className="text-[11px] text-slate-500">{a.detail}</span></div></div>) : <p className="py-8 text-center text-xs text-slate-500">{data.bookings === null || data.events === null ? 'Activity data loading or unavailable.' : 'No recorded activities for this date.'}</p>}</section></div>
    <section className="ops-panel"><div className="flex items-center justify-between"><h3 className="ops-title">Daily reporting hierarchy</h3><button className="ops-link" onClick={() => onNavigate('doo_daily_report')}>View reports <ArrowRight size={15}/></button></div><p className="mt-1 text-xs text-slate-500">Submitted reports for {selectedDate}</p><div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{hierarchyReports.map(role => { const submitted = role.people.filter(person => person.report).length; const state = role.directoryStatus === 'error' ? 'Directory unavailable' : role.directoryStatus === 'loading' ? 'Loading directory' : !role.people.length ? 'No account configured' : role.people.some(person => person.status === 'loading') ? 'Loading' : role.people.some(person => person.status === 'error') ? 'Unavailable or access restricted' : submitted ? `${submitted} submitted` : 'No submitted report'; return <button key={role.id} onClick={() => onNavigate('doo_daily_report')} className="rounded-lg border border-slate-200 p-3 text-left hover:border-blue-400"><strong className="block text-xs">{role.label}</strong><span className="mt-1 block text-xs text-slate-500">{state}</span></button>; })}</div></section>
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]"><section className="ops-panel"><div className="flex justify-between"><h3 className="ops-title">My Tasks</h3><button className="ops-link" onClick={() => onNavigate('doo_tasks')}>View Tasks <ArrowRight size={15}/></button></div><div className="mt-3 flex gap-5 border-b border-slate-200">{['Today','This Week','Overdue'].map(tab => <button key={tab} onClick={() => setTaskTab(tab)} className={`pb-2 text-xs font-semibold ${tab === taskTab ? 'border-b-2 border-blue-600 text-blue-700' : 'text-slate-500'}`}>{tab}</button>)}</div>{info.myTasks.length ? info.myTasks.slice(0,5).map(t => <div key={t.id} className="flex justify-between gap-3 border-b border-slate-100 py-3 text-xs"><span className="font-semibold">{t.title || 'Untitled task'}</span><span className="text-slate-500">{(t.deadlineDate || t.dueDate || t.taskDate || '').slice(0,10)}</span></div>) : <p className="py-8 text-center text-xs text-slate-500">No {taskTab.toLowerCase()} tasks assigned to you.</p>}</section><section className="ops-panel"><h3 className="ops-title">Monthly KPI Summary</h3><p className="mt-1 text-[11px] text-slate-500">Month to date through {selectedDate}</p>{[['Doors booked',show('bookings',info.monthlyBooked)],['Doors dispatched',show('events',info.monthlyDispatch)],['Revenue','Not connected'],['QC pass rate','Not connected'],['Collections','Not connected']].map(([label,value]) => <div key={label} className="flex justify-between gap-3 border-b border-slate-100 py-3 text-xs"><strong>{label}</strong><span className="text-slate-600">{value}</span></div>)}</section></div>
  </div>;
}
