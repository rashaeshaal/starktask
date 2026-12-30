import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Download, Printer, Filter, Calendar } from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { useReportBookings } from './useReportBookings';
import { dealerDailySales } from './dealerDailySales';
import { bookingsForSalesManager } from './salesReportScope';

export default function DailyDealerSalesReport({ currentUser }) {
  const [date, setDate] = useState(getTodayDateString);
  const [employees, setEmployees] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [staffLoadState, setStaffLoadState] = useState('loading');
  const [selectedAsmId, setSelectedAsmId] = useState('all');
  const bookings = useReportBookings(currentUser);

  useEffect(() => {
    let active = true;
    Promise.all([getDocs(collection(db, 'employees')), getDocs(collection(db, 'users'))])
      .then(([staff, users]) => { if (active) { setEmployees(staff.docs.map(d => ({ ...d.data(), id: d.id }))); setAccounts(users.docs.map(d => ({ ...d.data(), id: d.id }))); setStaffLoadState('ready'); } })
      .catch(() => { if (active) setStaffLoadState('error'); });
    return () => { active = false; };
  }, []);

  const asms = useMemo(() => {
    const managerIds = new Set(
      employees.map(e => e.reportingManagerId || e.reportsTo).filter(Boolean)
    );
    return employees
      .filter(emp => {
        const r = String(emp.role || emp.designation || '').toLowerCase();
        const dept = String(emp.department || emp.departmentId || '').toLowerCase();
        return (
          r.includes('asm') ||
          r.includes('area sales') ||
          r.includes('sales manager') ||
          (dept === 'sales' && (managerIds.has(emp.id) || managerIds.has(emp.employeeId)))
        );
      })
      .sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || '')));
  }, [employees]);

  const filteredBookings = useMemo(() => {
    if (selectedAsmId === 'all') return bookings.items;
    const asm = asms.find(a => a.id === selectedAsmId);
    return bookingsForSalesManager(bookings.items, employees, accounts, asm);
  }, [bookings.items, selectedAsmId, asms, employees, accounts]);

  const rows = useMemo(() => dealerDailySales(filteredBookings, date), [filteredBookings, date]);
  const total = rows.reduce((sum, row) => sum + row.doors, 0);

  const handleExportCsv = () => {
    const asmLabel = selectedAsmId === 'all'
      ? 'All ASMs'
      : (asms.find(a => a.id === selectedAsmId)?.fullName || 'ASM');
    const lines = [
      ['Daily Sales Report', date, asmLabel],
      [],
      ['Dealer', 'Total No of Doors'],
      ...rows.map(r => [`"${String(r.name).replace(/"/g, '""')}"`, r.doors]),
      ['TOTAL SALE', total]
    ];
    const csv = lines.map(l => l.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-sales-report-${date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 text-[#0F2744]">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-[#14283F]">Daily Sales Report</h1>
          <p className="mt-1 text-sm text-slate-500">
            Dealer bookings for <span className="font-semibold text-[#14283F]">{date}</span>
            {selectedAsmId !== 'all' && ` · ${asms.find(a => a.id === selectedAsmId)?.fullName || 'ASM'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 print:hidden">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1"><Filter className="h-3.5 w-3.5" /> ASM Filter</span>
            <select
              value={selectedAsmId}
              onChange={e => setSelectedAsmId(e.target.value)}
              disabled={staffLoadState !== 'ready'}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#0F2744] focus:border-[#14283F] focus:outline-none"
            >
              <option value="all">All ASMs</option>
              {asms.map(asm => (
                <option key={asm.id} value={asm.id}>
                  {asm.fullName || asm.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Report date</span>
            <input
              type="date"
              value={date}
              onChange={event => setDate(event.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#0F2744] focus:border-[#14283F] focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-[#14283F] bg-white px-4 py-2 text-sm font-semibold text-[#14283F] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#14283F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D3854] disabled:opacity-50 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / PDF
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {staffLoadState === 'error' && <p role="alert" className="mb-4 text-sm text-red-700">Could not load staff reporting relationships. The ASM filter is unavailable.</p>}
        {bookings.status === 'loading' ? (
          <p className="py-6 text-sm text-slate-500">Loading sales report…</p>
        ) : bookings.status === 'error' || bookings.status === 'unavailable' ? (
          <p role="alert" className="py-6 text-sm text-red-700">
            Could not load sales bookings. Check your connection and access permissions.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr
                  className="bg-[#14283F] text-white"
                  style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                >
                  <th scope="col" className="px-5 py-3.5 font-semibold">Dealer</th>
                  <th scope="col" className="w-44 px-5 py-3.5 text-right font-semibold">Total No of Doors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length ? rows.map((row, index) => (
                  <tr key={`${row.name}-${index}`} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3 font-semibold text-[#0F2744]">{row.name}</td>
                    <td className="px-5 py-3 text-right font-bold text-[#14283F]">{row.doors}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={2} className="px-5 py-8 text-center text-sm text-slate-500">
                      No bookings for this date.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr
                  className="bg-slate-100 border-t-2 border-[#14283F] text-base font-bold text-[#14283F]"
                  style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                >
                  <th scope="row" className="px-5 py-3.5 text-left">TOTAL SALE</th>
                  <td className="px-5 py-3.5 text-right">{total}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
