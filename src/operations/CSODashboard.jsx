import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { getDailyReportingDefinition } from '../config/dailyReportingStructure';
import { useReportBookings } from '../components/useReportBookings';
import { calculateCsoSalesProgress } from './csoSalesProgress';

export default function CSODashboard({ currentUser, onNavigate }) {
  const [date, setDate] = useState(getTodayDateString());
  const [target, setTarget] = useState({ status: 'loading', value: null });
  const [report, setReport] = useState({ status: 'loading', value: null });
  const bookings = useReportBookings(currentUser);
  const uid = auth.currentUser?.uid;
  const month = date.slice(0, 7);

  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) return undefined;
    setTarget({ status: 'loading', value: null });
    return onSnapshot(doc(db, 'salesTargets', month), snapshot => {
      const value = Number(snapshot.data()?.targetDoors);
      setTarget({ status: 'ready', value: value > 0 ? value : null });
    }, () => setTarget({ status: 'error', value: null }));
  }, [month]);

  useEffect(() => {
    if (!uid || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { setReport({ status: 'error', value: null }); return undefined; }
    setReport({ status: 'loading', value: null });
    return onSnapshot(doc(db, 'users', uid, 'dailyReports', date), snapshot => setReport({ status: 'ready', value: snapshot.exists() ? snapshot.data() : null }), () => setReport({ status: 'error', value: null }));
  }, [uid, date]);

  const progress = calculateCsoSalesProgress(bookings.items, date, target.value);
  const bookingState = bookings.status === 'loading' ? 'Loading…' : 'Unavailable';
  const targetState = target.status === 'loading' ? 'Loading…' : target.status === 'error' ? 'Unavailable' : 'Not set';
  const reportState = report.status === 'loading' ? 'Loading report…' : report.status === 'error' ? 'Report unavailable' : report.value ? (report.value.status === 'submitted' ? 'Submitted' : 'Draft') : 'Not started';
  const fields = getDailyReportingDefinition('CSO').fields;
  return <div className="space-y-4 text-[#142444]">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Reports to · General Manager</p><h1 className="mt-1 text-2xl font-bold">Chief Sales Officer</h1><p className="mt-1 text-xs text-slate-500">Sales performance · daily reporting</p></div><label className="text-xs font-semibold">Report date<input type="date" value={date} onChange={event => setDate(event.target.value)} className="task-form-input" /></label></div>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
      ['Doors booked', bookings.status === 'ready' ? progress.todayDoors : bookingState, 'Selected day'],
      ['Dealer orders', bookings.status === 'ready' ? progress.todayOrders : bookingState, 'Bookings on selected day'],
      ['Monthly target', target.value ?? targetState, 'Doors'],
      ['Target achievement', bookings.status === 'ready' && target.status === 'ready' && target.value ? `${progress.percent}%` : target.value ? bookingState : targetState, 'Booked doors through selected date']
    ].map(([label, value, detail]) => <div key={label} className="ops-panel"><p className="text-xs font-semibold text-slate-500">{label}</p><strong className="mt-2 block text-2xl">{value}</strong><p className="mt-1 text-xs text-slate-500">{detail}</p></div>)}</section>
    <section className="ops-panel"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="ops-title">Monthly sales target progress</h2><p className="mt-1 text-xs text-slate-500">Non-cancelled dealer bookings through {date}; booked doors are not confirmed invoiced sales.</p></div></div>{bookings.status !== 'ready' || target.status !== 'ready' ? <p className="mt-4 text-xs text-slate-500">{bookings.status !== 'ready' ? bookingState : targetState}</p> : !target.value ? <p className="mt-4 text-xs text-slate-500">No company sales target is set for {month}.</p> : <div className="mt-4"><div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{progress.monthDoors} / {target.value} doors</strong><span>{progress.remaining} doors remaining · {progress.percent >= 100 ? 'Target met' : `${progress.percent}% achieved`}</span></div><div className="mt-3 h-2 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-green-500" style={{ width: `${Math.min(100, progress.percent)}%` }} /></div></div>}</section>

    <div className="grid gap-4 lg:grid-cols-2">
      <section className="ops-panel">
        <h2 className="ops-title">7-Day Doors Booked</h2>
        <p className="mt-1 text-xs text-slate-500">Daily door volume ending {date}</p>
        {(() => {
          const days = Array.from({ length: 7 }, (_, i) => {
            const dt = new Date(`${date}T12:00:00Z`);
            dt.setUTCDate(dt.getUTCDate() + i - 6);
            const key = dt.toISOString().slice(0, 10);
            const count = bookings.items
              .filter(b => String(b.bookingDate || b.bookedAt || '').slice(0, 10) === key && !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()))
              .reduce((s, b) => s + (Number(b.totalQuantity ?? b.quantity ?? b.doors ?? 0) || 0), 0);
            const label = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dt);
            return { key, label, count };
          });
          const max = Math.max(1, ...days.map(d => d.count));
          return (
            <div className="mt-5 flex h-40 items-end gap-2 border-b border-slate-200">
              {days.map(d => (
                <div key={d.key} className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full">
                  <span className="text-[11px] font-bold text-[#14283F]">{d.count}</span>
                  <div className="w-full max-w-10 rounded-t-lg bg-[#1D63D8]" style={{ height: `${Math.max(4, (d.count / max) * 110)}px` }} />
                  <span className="pb-1.5 text-[10px] text-slate-500">{d.label}</span>
                </div>
              ))}
            </div>
          );
        })()}
      </section>

      <section className="ops-panel">
        <h2 className="ops-title">Top Dealers ({month})</h2>
        <p className="mt-1 text-xs text-slate-500">Highest booked door volume this month</p>
        {(() => {
          const map = new Map();
          bookings.items
            .filter(b => String(b.bookingDate || b.bookedAt || '').startsWith(month) && !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()))
            .forEach(b => {
              const name = b.dealerName || 'Dealer';
              const qty = Number(b.totalQuantity ?? b.quantity ?? b.doors ?? 0) || 0;
              map.set(name, (map.get(name) || 0) + qty);
            });
          const top = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
          const max = Math.max(1, ...top.map(t => t[1]));
          return top.length === 0 ? (
            <p className="mt-6 text-xs text-slate-400">No dealer bookings recorded for {month}.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {top.map(([name, qty]) => (
                <div key={name} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-800 truncate">{name}</span>
                    <span className="font-bold text-[#14283F]">{qty} doors</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${(qty / max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </section>
    </div>
    <section className="ops-panel"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="ops-title">Daily sales performance report</h2><p className="mt-1 text-xs text-slate-500">{date} · {reportState}</p></div><button type="button" onClick={() => onNavigate('daily_report')} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white">Open daily report</button></div><div className="mt-3 grid gap-x-6 md:grid-cols-2">{fields.map(field => <div key={field} className="border-t border-slate-100 py-3 text-xs"><strong>{field}</strong><p className="mt-1 whitespace-pre-wrap text-slate-600">{report.status === 'ready' ? (report.value?.values?.[field] || 'Not reported') : reportState}</p></div>)}</div></section>
  </div>;
}
