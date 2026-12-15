import React, { useEffect, useState } from 'react';
import { ArrowLeft, Target, CheckCircle2 } from 'lucide-react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';

const dateKey = value => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
};

const bookingQty = b =>
  Number(b.totalQuantity) ||
  (b.lines || []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);

const isDispatched = b =>
  ['dispatched', 'delivered', 'completed'].includes(String(b.status || '').trim().toLowerCase());

export default function DailySalesStaffProgressView({ selectedDate, onBack }) {
  const [staff, setStaff] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'users'), where('department', '==', 'sales'));
    const unsubUsers = onSnapshot(q, snap => {
      const byName = new Map();
      for (const d of snap.docs) {
        const emp = { id: d.id, ...d.data() };
        const role = String(emp.role || emp.designation || '').toLowerCase();
        if (!role.includes('sales')) continue;
        const key = String(emp.fullName || emp.name || emp.email || emp.id).trim().toLowerCase();
        const existing = byName.get(key);
        const ids = [emp.id, emp.uid, emp.employeeId].filter(Boolean);
        if (existing) {
          existing.allIds = Array.from(new Set([...existing.allIds, ...ids]));
        } else {
          byName.set(key, { ...emp, allIds: ids });
        }
      }
      setStaff(Array.from(byName.values()));
      setLoading(false);
    });

    const unsubBookings = onSnapshot(collection(db, 'dealerBookings'), snap => {
      setBookings(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubUsers();
      unsubBookings();
    };
  }, [selectedDate]);

  const dailyMap = {};
  const dayBookings = bookings.filter(
    b => dateKey(b.bookingDate || b.bookedAt || b.createdAt || b.date) === selectedDate
  );

  for (const emp of staff) {
    const empIds = new Set(
      (emp.allIds || [emp.id, emp.uid, emp.employeeId]).filter(Boolean).map(v => String(v).toLowerCase())
    );
    const empName = String(emp.fullName || emp.name || '').trim().toLowerCase();

    const empBookings = dayBookings.filter(b => {
      const bId = String(b.assignedToId || b.salesPersonId || b.createdBy || b.userId || b.employeeId || b.bookedBy || '').toLowerCase();
      const bName = String(b.assignedTo || b.salesPersonName || b.createdByName || b.bookedByName || b.assignedToName || '').trim().toLowerCase();
      return (bId && empIds.has(bId)) || (empName && bName === empName);
    });

    const targetDoors = empBookings.reduce((sum, b) => sum + bookingQty(b), 0);
    const doors = empBookings.filter(isDispatched).reduce((sum, b) => sum + bookingQty(b), 0);
    dailyMap[emp.id] = { targetDoors, doors };
  }

  const totalTarget = staff.reduce((s, e) => s + (Number(dailyMap[e.id]?.targetDoors) || 0), 0);
  const totalDone = staff.reduce((s, e) => s + (Number(dailyMap[e.id]?.doors) || 0), 0);
  const overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalDone / totalTarget) * 100)) : 0;

  return (
    <div className="space-y-4 text-[#172B4D]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </button>
          <div>
            <h1 className="text-xl font-bold">Today&apos;s Sales Staff Progress</h1>
            <p className="text-xs text-slate-500">Booked vs dispatched doors for {selectedDate}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Target className="h-4 w-4 text-[#2878E5]" />
            Total Booked
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{totalTarget} Doors</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <CheckCircle2 className="h-4 w-4 text-[#16A36A]" />
            Total Dispatched
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{totalDone} Doors</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Overall Completion</div>
          <div className="mt-2 text-2xl font-bold text-[#2878E5]">{overallPct}%</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3 text-sm font-bold">
          Sales Team ({staff.length})
        </div>
        {loading ? (
          <p className="p-6 text-center text-xs text-slate-500">Loading sales staff progress...</p>
        ) : staff.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No sales staff found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {staff.map(emp => {
              const rec = dailyMap[emp.id] || {};
              const target = Number(rec.targetDoors) || 0;
              const done = Number(rec.doors) || 0;
              const pct = target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0;
              return (
                <div key={emp.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-xs">
                  <div className="min-w-45">
                    <div className="font-bold text-slate-900">{emp.fullName || emp.name || emp.email}</div>
                    <div className="text-[11px] text-slate-500">{emp.role || emp.designation || 'Sales'}</div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div>
                      <span className="block text-[10px] text-slate-400">Booked</span>
                      <strong className="text-sm text-slate-800">{target} Doors</strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Dispatched</span>
                      <strong className="text-sm text-emerald-700">{done} Doors</strong>
                    </div>
                  </div>
                  <div className="w-full sm:w-44">
                    <div className="mb-1 flex justify-between text-[11px] font-semibold">
                      <span className="text-slate-500">Progress</span>
                      <span className="text-slate-800">{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#2878E5]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
