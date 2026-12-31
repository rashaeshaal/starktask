import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { ArrowRight, Package, Layers3, CalendarDays, Truck } from 'lucide-react';
import { getTodayDateString } from '../dateUtils';

function quantity(booking) {
  return Number(booking.totalQuantity) || (booking.lines || []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
}

function dateText(value) {
  if (!value) return '—';
  if (value.toDate) return value.toDate().toLocaleDateString('en-GB');
  return String(value).slice(0, 10);
}

export default function OperationsHeadDashboard({ bookings = [], bookingsLoadState = 'loading', onNavigate }) {
  const today = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState(today);
  const [callStats, setCallStats] = useState({ attempted: 0, answered: 0, stockList: 0, photoVideo: 0, updates: 0 });

  useEffect(() => {
    const qLogs = query(collection(db, 'salesCoordinatorCallLogs'), where('date', '==', selectedDate));
    const unsubLogs = onSnapshot(qLogs, (snap) => {
      const attemptedSet = new Set();
      const answeredSet = new Set();
      snap.docs.forEach((d) => {
        const data = d.data();
        if (data.dealerId) attemptedSet.add(String(data.dealerId));
        if (data.callResult === 'spoke' && data.dealerId) answeredSet.add(String(data.dealerId));
      });
      setCallStats((prev) => ({ ...prev, attempted: attemptedSet.size, answered: answeredSet.size }));
    });

    const qChk = query(collection(db, 'salesCoordinatorDealerChecklist'), where('date', '==', selectedDate));
    const unsubChk = onSnapshot(qChk, (snap) => {
      let stockList = 0;
      let photoVideo = 0;
      let updates = 0;
      snap.docs.forEach((d) => {
        const data = d.data();
        if (data.stock_list) stockList += 1;
        if (data.photo_video) photoVideo += 1;
        if (data.updates) updates += 1;
      });
      setCallStats((prev) => ({ ...prev, stockList, photoVideo, updates }));
    });

    return () => {
      unsubLogs();
      unsubChk();
    };
  }, [selectedDate]);
  const filteredBookings = useMemo(() => selectedDate ? bookings.filter((booking) => {
    const value = booking.bookingDate || booking.bookedAt || booking.createdAt;
    return (value?.toDate ? getTodayDateString(value.toDate()) : String(value || '').slice(0, 10)) === selectedDate;
  }) : bookings, [bookings, selectedDate]);
  const chartEndDate = selectedDate || today;
  const dailyTrend = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${chartEndDate}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index - 6);
    const key = date.toISOString().slice(0, 10);
    const count = bookings.filter((booking) => {
      const value = booking.bookingDate || booking.bookedAt || booking.createdAt;
      return (value?.toDate ? getTodayDateString(value.toDate()) : String(value || '').slice(0, 10)) === key;
    }).length;
    return { key, label: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date), count };
  }), [bookings, chartEndDate]);
  const totalDoors = useMemo(() => filteredBookings.reduce((sum, booking) => sum + quantity(booking), 0), [filteredBookings]);
  const completedCount = useMemo(() => filteredBookings.filter((booking) => ['dispatched', 'delivered', 'completed'].includes(String(booking.status || '').trim().toLowerCase())).length, [filteredBookings]);
  const statuses = useMemo(() => {
    const counts = new Map();
    filteredBookings.forEach((booking) => {
      const status = String(booking.status || 'Status unavailable').trim();
      counts.set(status, (counts.get(status) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [filteredBookings]);

  const recentBookings = useMemo(() => [...filteredBookings].sort((a, b) => {
    const dateValue = (bkg) => {
      const value = bkg.bookedAt || bkg.bookingDate || bkg.createdAt;
      return value?.toMillis ? value.toMillis() : Date.parse(value || '') || 0;
    };
    return dateValue(b) - dateValue(a);
  }), [filteredBookings]);

  return (
    <div className="space-y-6 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Door Booking Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Track bookings from order through dispatch and delivery.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2"><label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">Booking date<input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value || today)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800" /></label></div>
      </div>

      {bookingsLoadState === 'loading' ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading door bookings...</p>
      ) : bookingsLoadState === 'error' ? (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">Could not load door bookings. Check your connection and access permissions, then refresh.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {[
              { label: 'Total bookings', value: filteredBookings.length, detail: selectedDate ? 'Booked on selected date' : 'All recorded orders', icon: Package, color: 'bg-blue-50 text-blue-700' },
              { label: 'Doors booked', value: totalDoors, detail: selectedDate ? 'On selected date' : 'Across all bookings', icon: Layers3, color: 'bg-violet-50 text-violet-700' },
              { label: 'Dispatched or delivered', value: completedCount, detail: 'Based on booking status', icon: Truck, color: 'bg-emerald-50 text-emerald-700' }
            ].map(({ label, value, detail, icon: Icon, color }) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-500">{label}</span><span className={`rounded-lg p-1.5 ${color}`}><Icon className="h-4 w-4" /></span></div><p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value.toLocaleString()}</p><p className="mt-0.5 text-[11px] text-slate-500">{detail}</p></div>)}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Dealer Calls ({selectedDate})</h2>
              <p className="text-xs text-slate-500">Live coordinator call &amp; checklist activity</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-800">Attempted: {callStats.attempted}</span>
              <span className="rounded-lg bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800">Answered: {callStats.answered}</span>
              <span className="rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-blue-800">Stock list: {callStats.stockList}</span>
              <span className="rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-800">Photo / video: {callStats.photoVideo}</span>
              <span className="rounded-lg bg-amber-50 px-3 py-1.5 font-semibold text-amber-800">Updates: {callStats.updates}</span>
            </div>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="font-bold">Booking activity</h2><p className="mt-1 text-sm text-slate-500">Orders booked over the 7 days ending {chartEndDate}</p>
              <div role="img" aria-label={`Booking activity: ${dailyTrend.map(day => `${day.label}: ${day.count}`).join(', ')}`} className="mt-6 flex h-44 items-end gap-2 border-b border-slate-200 sm:gap-4">
                {dailyTrend.map((day) => <div key={day.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"><span className="text-xs font-semibold text-slate-600">{day.count}</span><div className="w-full max-w-12 rounded-t-lg bg-blue-600" style={{ height: `${Math.max(2, day.count / Math.max(1, ...dailyTrend.map(item => item.count)) * 115)}px` }} /><span className="pb-2 text-[10px] text-slate-500 sm:text-xs">{day.label}</span></div>)}
              </div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="font-bold">Booking status breakdown</h2><p className="mt-1 text-sm text-slate-500">{selectedDate ? 'Share of bookings on the selected date' : 'Share of all recorded bookings'}</p>
              {statuses.length ? <div className="mt-5 space-y-4">{statuses.map(([status, count], index) => <div key={status}><div className="mb-1.5 flex justify-between gap-2 text-xs"><span className="font-medium text-slate-700">{status}</span><span className="text-slate-500">{count} · {Math.round(count / filteredBookings.length * 100)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${['bg-blue-600', 'bg-emerald-500', 'bg-amber-500', 'bg-violet-500'][index % 4]}`} style={{ width: `${count / filteredBookings.length * 100}%` }} /></div></div>)}</div> : <p className="mt-6 text-sm text-slate-500">No booking statuses to display for this date.</p>}
            </section>
          </div>
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="font-bold">Booking flow status</h2><p className="mt-1 text-sm text-slate-500">Current recorded status for each booking</p></div>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{filteredBookings.length} bookings</span>
            </div>
            {statuses.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{statuses.map(([status, count]) => <div key={status} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-sm font-medium text-slate-600">{status}</p><p className="mt-2 text-2xl font-bold">{count}</p><p className="text-xs text-slate-500">{count === 1 ? 'booking' : 'bookings'}</p></div>)}</div> : <p className="mt-5 text-sm text-slate-500">No door bookings found.</p>}
          </section>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 border-b border-slate-100 p-6"><Package className="h-5 w-5 text-blue-700" /><h2 className="font-bold">Booking details</h2></div>
            {recentBookings.length ? <div className="overflow-x-auto"><table className="w-full min-w-[920px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Dealer / Customer', 'Door Model', 'Booked', 'Doors', 'Timeline Flow', 'Status'].map((heading) => <th key={heading} className="px-6 py-3 font-semibold">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{recentBookings.map((booking) => {
              const doorText = Array.isArray(booking.lines) && booking.lines.length > 0
                ? booking.lines.map(l => [l.model || l.doorModel, l.hand, l.size].filter(Boolean).join(' · ')).join(', ')
                : (booking.doorModel || booking.modelName || '—');
              const custSub = [booking.customerName, booking.customerPhone || booking.phone, booking.deliveryAddress || booking.area].filter(Boolean).join(' · ');
              const st = String(booking.status || '').toLowerCase();
              const acct = String(booking.accountsClearance || booking.paymentStatus || '').toLowerCase();
              const acctHold = acct.includes('hold');
              const acctDone = acct.includes('clear') || acct.includes('paid') || ['ready for dispatch', 'qc passed', 'dispatched', 'delivered', 'completed'].some(s => st.includes(s));
              const whDone = ['ready for dispatch', 'qc passed', 'dispatched', 'delivered', 'completed'].some(s => st.includes(s));
              const qcDone = ['qc passed', 'dispatched', 'delivered', 'completed'].some(s => st.includes(s)) || Boolean(booking.qcPassedAt || booking.qcStatus === 'Passed');
              const dispDone = ['dispatched', 'delivered', 'completed'].some(s => st.includes(s));
              const stages = [
                { label: 'Booked', state: 'done' },
                { label: 'Accounts', state: acctHold ? 'hold' : acctDone ? 'done' : 'pending' },
                { label: 'Warehouse', state: whDone ? 'done' : acctDone ? 'active' : 'pending' },
                { label: 'QC', state: qcDone ? 'done' : whDone ? 'active' : 'pending' },
                { label: 'Dispatched', state: dispDone ? 'done' : qcDone ? 'active' : 'pending' }
              ];
              return (
                <tr key={booking.id}>
                  <td className="px-6 py-4">
                    <span className="font-semibold text-slate-900">{booking.dealerName || booking.customerName || '—'}</span>
                    {custSub && <span className="block text-xs text-slate-500 mt-0.5 max-w-xs truncate">{custSub}</span>}
                  </td>
                  <td className="px-6 py-4 text-xs font-medium text-slate-700">{doorText}</td>
                  <td className="px-6 py-4">{dateText(booking.bookingDate || booking.bookedAt || booking.createdAt)}</td>
                  <td className="px-6 py-4 font-semibold">{quantity(booking)}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1">
                      {stages.map((s, idx) => (
                        <React.Fragment key={s.label}>
                          <div className="flex flex-col items-center">
                            <span
                              title={`${s.label}: ${s.state}`}
                              className={`h-2.5 w-2.5 rounded-full ${
                                s.state === 'done'
                                  ? 'bg-emerald-500'
                                  : s.state === 'hold'
                                  ? 'bg-rose-500'
                                  : s.state === 'active'
                                  ? 'bg-amber-400 ring-2 ring-amber-200'
                                  : 'bg-slate-200'
                              }`}
                            />
                            <span className="mt-1 text-[9px] font-medium text-slate-500">{s.label}</span>
                          </div>
                          {idx < stages.length - 1 && (
                            <div className={`h-0.5 w-4 -mt-3 ${s.state === 'done' ? 'bg-emerald-400' : 'bg-slate-200'}`} />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4"><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{booking.status || 'Status unavailable'}</span></td>
                </tr>
              );
            })}</tbody></table></div> : <p className="p-6 text-sm text-slate-500">Bookings will appear here when they are available.</p>}
          </section>
        </>
      )}
    </div>
  );
}
