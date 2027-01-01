import { getEmployeeProfileByEmail } from '../employeeDirectory';
import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { collection, deleteDoc, doc, getDocs, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { filterBookingsByScope, filterDealersByScope } from '../salesPermissions';

const Panel = ({ title, children }) => <section className="ops-panel"><h3 className="ops-title">{title}</h3><div className="mt-3">{children}</div></section>;
const Stats = ({ items }) => <div className="flex flex-wrap gap-3">{items.map(([label,value]) => <div key={label} className="workspace-stat min-w-28 flex-1 rounded-[24px] px-5 py-4"><span className="block text-xs text-slate-500">{label}</span><strong className="text-xl text-[#1F2340]">{value}</strong></div>)}</div>;
const Placeholder = ({ children }) => <p className="py-5 text-xs text-slate-500">{children}</p>;
const quantity = b => Number(b.totalQuantity) || (b.lines || []).reduce((n,l) => n + (Number(l.quantity) || 0),0);

export function SalesDirectoryOverview({ currentUser, dealers = [], bookings = [], employees = [], onManage }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 9;
  const [allDealersSource, setAllDealersSource] = useState([]);
  const [dealerError, setDealerError] = useState('');
  useEffect(() => onSnapshot(collection(db, 'dealers'), snap => {
    setAllDealersSource(snap.docs.map(d => ({ ...d.data(), id: d.id })));
    setDealerError('');
  }, () => setDealerError('Unable to load dealers.')), []);
  const [regionFilter, setRegionFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [bulkSalesPerson, setBulkSalesPerson] = useState('');
  const [bulkAssigning, setBulkAssigning] = useState(false);
  const [dealerForm, setDealerForm] = useState(null);
  const [savingDealer, setSavingDealer] = useState(false);
  const [fetchedEmployees, setFetchedEmployees] = useState([]);

  useEffect(() => {
    getDocs(collection(db, 'employees'))
      .then(snap => setFetchedEmployees(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
      .catch(() => {});
  }, []);

  const effectiveEmployees = fetchedEmployees.length > 0 ? fetchedEmployees : employees;

  const handleSaveDealer = async (e) => {
    e.preventDefault();
    if (!dealerForm?.name?.trim()) return;
    const matches = effectiveEmployees.filter(emp => (emp.fullName || emp.name || '') === dealerForm.salesPerson);
    const assignee = matches.length === 1 ? matches[0] : null;
    const assigneeId = assignee?.authUid || assignee?.uid || getEmployeeProfileByEmail(assignee?.email)?.id || assignee?.id || '';
    if (dealerForm.salesPerson && !assigneeId) { setDealerError('Select a sales person with an account to assign this dealer.'); return; }
    setSavingDealer(true);
    try {
      const id = dealerForm.id || `dlr_${dealerForm.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now()}`;
      await setDoc(doc(db, 'dealers', id), {
        id,
        name: dealerForm.name.trim(),
        'Customer Name': dealerForm.name.trim(),
        region: dealerForm.region.trim(),
        State: dealerForm.region.trim(),
        category: dealerForm.district.trim(),
        Category: dealerForm.district.trim(),
        phone: dealerForm.phone.trim(),
        Phone: dealerForm.phone.trim(),
        address: dealerForm.address.trim(),
        Address: dealerForm.address.trim(),
        assignedToId: assigneeId,
        assignedStaff: dealerForm.salesPerson.trim(),
        'Sales Person': dealerForm.salesPerson.trim(),
        status: dealerForm.status || 'Active',
        Status: dealerForm.status || 'Active',
        updatedAt: serverTimestamp()
      }, { merge: true });
      setDealerForm(null);
      setDealerError('');
    } catch {
      setDealerError('Unable to save dealer.');
    } finally {
      setSavingDealer(false);
    }
  };

  const scoped = allDealersSource;
  const scopedBookings = useMemo(() => filterBookingsByScope(bookings, currentUser, employees), [bookings,currentUser,employees]);
  const activeCount = scoped.filter(d => String(d['Status'] || d.status || 'Active').toLowerCase() === 'active').length;
  const inactiveCount = scoped.length - activeCount;
  const visible = scoped.filter(d => {
    const name = `${d['Customer Name'] || d.name || d.firmName || ''} ${d['State'] || d.region || d.district || ''}`.toLowerCase();
    const st = String(d['Status'] || d.status || 'Active').toLowerCase();
    return name.includes(search.toLowerCase()) && (status === 'all' || st === status) && (regionFilter === 'all' || String(d['State'] || d.region || d.state || '').trim() === regionFilter) && (categoryFilter === 'all' || String(d['Category'] || d.category || d['District'] || d.district || '').trim() === categoryFilter);
  });
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = visible.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleExportList = () => {
    const rows = visible.map((d, idx) => ({
      '#': idx + 1,
      Dealer: d['Customer Name'] || d.name || d.firmName || '',
      Region: d['State'] || d.region || d.state || '',
      District: d['District'] || d.district || '',
      Phone: d['Phone'] || d.phone || '',
      Address: d['Address'] || d.address || '',
      'Sales person': d['Sales Person'] || d.assignedStaff || d.assignedTo || '',
      Status: d['Status'] || d.status || 'Active'
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Dealers');
    XLSX.writeFile(wb, 'dealers_list.xlsx');
  };

  const getInitials = (name) => {
    const parts = String(name || 'D').trim().split(/\s+/);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
  };

  return (
    <div className="space-y-5 text-[#0F172A]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold">Dealers</h1>
          <p className="text-[13px] text-[#64748B]">Manage all dealers and their assignments</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDealerForm({ name: '', region: '', district: '', phone: '', address: '', salesPerson: '', status: 'Active' })}
            className="px-4 py-2 rounded-[8px] border border-[#152440] bg-white text-[#152440] text-[13px] font-semibold hover:bg-slate-50 cursor-pointer"
          >
            + Add Dealer
          </button>
          <button
            type="button"
            onClick={handleExportList}
            className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854] cursor-pointer"
          >
            Export list
          </button>
        </div>
      </div>

      {dealerError && <p role="alert" className="text-sm text-red-700">{dealerError}</p>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total dealers', value: scoped.length, dot: 'bg-blue-600' },
          { label: 'Active', value: activeCount, dot: 'bg-emerald-500' },
          { label: 'New this month', value: '—', dot: 'bg-violet-500' },
          { label: 'Outstanding', value: 'Not connected', dot: 'bg-amber-500', small: true }
        ].map(k => (
          <div key={k.label} className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[12px] text-[#64748B]">
              <span className={`w-2 h-2 rounded-full ${k.dot}`} />
              <span>{k.label}</span>
            </div>
            <div className={`${k.small ? 'text-[15px]' : 'text-[22px]'} font-bold tabular-nums text-[#0F172A]`}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
        <div className="p-3 border-b border-[#E2E8F0] flex flex-wrap items-center gap-3">
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search dealer or place"
            className="flex-1 min-w-[200px] px-3 py-1.5 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          />

          <select
            value={regionFilter}
            onChange={e => { setRegionFilter(e.target.value); setPage(1); }}
            className="px-3 py-1.5 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A]"
          >
            <option value="all">All Regions</option>
            {Array.from(new Set(scoped.map(d => String(d['State'] || d.region || d.state || '').trim()).filter(Boolean)))
              .sort((a, b) => a.localeCompare(b))
              .map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
          </select>

          <select
            value={categoryFilter}
            onChange={e => { setCategoryFilter(e.target.value); setPage(1); }}
            className="px-3 py-1.5 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A]"
          >
            <option value="all">All Categories</option>
            {Array.from(new Set(scoped.map(d => String(d['Category'] || d.category || d['District'] || d.district || '').trim()).filter(Boolean)))
              .sort((a, b) => a.localeCompare(b))
              .map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
          </select>

          <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
            <span>Added on</span>
            <input
              type="date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 text-[12px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A]"
            />
          </div>
        </div>

        {(regionFilter !== 'all' || categoryFilter !== 'all') && (
          <div className="px-3 py-2.5 bg-blue-50/70 border-b border-blue-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#14283F]">
              Assign all <strong>{[regionFilter !== 'all' ? regionFilter : '', categoryFilter !== 'all' ? categoryFilter : ''].filter(Boolean).join(' · ')}</strong> dealers ({visible.length}) to:
            </span>
            <div className="flex items-center gap-2">
              <select
                value={bulkSalesPerson}
                onChange={e => setBulkSalesPerson(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Select Sales Person</option>
                {effectiveEmployees
                  .filter(emp =>
                    String(emp.department || emp.departmentId || '').toLowerCase().includes('sales') ||
                    String(emp.role || '').toLowerCase().includes('sales')
                  )
                  .sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || '')))
                  .map(emp => {
                    const n = emp.fullName || emp.name || '';
                    return <option key={emp.id || n} value={n}>{n}</option>;
                  })}
              </select>
              <button
                type="button"
                disabled={!bulkSalesPerson || bulkAssigning}
                onClick={async () => {
                  const targets = visible;
                  const matches = effectiveEmployees.filter(emp => (emp.fullName || emp.name || '') === bulkSalesPerson);
                  const assignee = matches.length === 1 ? matches[0] : null;
                  const assigneeId = assignee?.authUid || assignee?.uid || getEmployeeProfileByEmail(assignee?.email)?.id || assignee?.id || '';
                  if (!assigneeId) { setDealerError('Select a sales person with an account to assign dealers.'); return; }
                  setBulkAssigning(true);
                  try {
                    for (const d of targets) {
                      const id = d.id || `dlr_${String(d['Customer Name'] || d.name || '').toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
                      await setDoc(doc(db, 'dealers', id), {
                        ...d,
                        id,
                        assignedToId: assigneeId,
                        assignedStaff: bulkSalesPerson,
                        'Sales Person': bulkSalesPerson,
                        updatedAt: serverTimestamp()
                      }, { merge: true });
                    }
                    setDealerError('');
                  } catch {
                    setDealerError('Unable to assign all dealers. Some assignments may have been saved.');
                  } finally {
                    setBulkAssigning(false);
                  }
                }}
                className="rounded-lg bg-[#152440] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D3854] disabled:opacity-50 cursor-pointer"
              >
                {bulkAssigning ? 'Assigning…' : 'Assign All'}
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B] bg-[#F8FAFC]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Dealer</th>
                <th className="py-2.5 px-4 font-semibold">Region</th>
                <th className="py-2.5 px-4 font-semibold">Category</th>
                <th className="py-2.5 px-4 font-semibold">Sales person</th>
                <th className="py-2.5 px-4 font-semibold">Bookings</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((d, idx) => {
                const name = d['Customer Name'] || d.name || d.firmName || 'Unnamed dealer';
                const region = d['State'] || d.region || d.state || '—';
                const phone = d['Phone'] || d.phone || '';
                const sp = d['Sales Person'] || d.assignedStaff || d.assignedTo || '—';
                const bCount = scopedBookings.filter(b =>
                  b.dealerId && String(b.dealerId) === String(d.id) &&
                  (!selectedDate || String(b.bookingDate || b.bookedAt || '').startsWith(selectedDate))
                ).length;
                const isActive = String(d['Status'] || d.status || 'Active').toLowerCase() === 'active';
                return (
                  <tr key={d.id || idx} className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-[8px] bg-blue-50 text-[#1D63D8] text-[11px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(name)}
                        </span>
                        <div>
                          <div className="font-semibold text-[#0F172A]">{name}</div>
                          <div className="text-[11px] text-[#64748B]">{region}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-[#0F172A]">{region}</td>
                    <td className="py-2.5 px-4 text-[#64748B]">{d['Category'] || d.category || d['District'] || d.district || '—'}</td>
                    <td className="py-2.5 px-4 text-[#0F172A]">{sp}</td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {bCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-[6px] bg-blue-50 text-[#1D63D8] font-semibold text-[12px]">{bCount}</span>
                      ) : (
                        <span className="text-[#64748B]">0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDealerForm({
                            id: d.id,
                            name,
                            region: region === '—' ? '' : region,
                            district: d['Category'] || d.category || d['District'] || d.district || '',
                            phone,
                            address: d['Address'] || d.address || '',
                            salesPerson: sp === '—' ? '' : sp,
                            status: isActive ? 'Active' : 'Inactive'
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button type="button" className="ml-2 px-2.5 py-1 rounded-lg border border-red-200 text-[11px] font-semibold text-red-700" onClick={async () => {
                        if (!window.confirm(`Delete ${name}?`)) return;
                        try { await deleteDoc(doc(db, 'dealers', d.id)); setDealerError(''); }
                        catch { setDealerError('Unable to delete dealer.'); }
                      }}>Delete</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!visible.length && <Placeholder>No dealers match these filters.</Placeholder>}
        </div>

        <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-[12px] text-[#64748B]">
          <span className="tabular-nums">
            Showing {visible.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, visible.length)} of {visible.length}
          </span>
          <div className="flex items-center gap-1">
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={`w-7 h-7 rounded-[6px] text-[12px] font-semibold tabular-nums ${
                  safePage === p ? 'bg-[#152440] text-white' : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                {p}
              </button>
            ))}
            {totalPages > 1 && (
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="px-2.5 h-7 rounded-[6px] border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#0F172A] disabled:opacity-40"
              >
                Next
              </button>
            )}
          </div>
        </div>
      </div>
      {dealerForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                {dealerForm.id ? 'Edit Dealer' : 'Add Dealer'}
              </h3>
              <button
                type="button"
                onClick={() => setDealerForm(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveDealer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dealer Name *</label>
                <input
                  type="text"
                  required
                  value={dealerForm.name}
                  onChange={e => setDealerForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Region / State</label>
                  <input
                    type="text"
                    value={dealerForm.region}
                    onChange={e => setDealerForm(f => ({ ...f, region: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={dealerForm.district}
                    onChange={e => setDealerForm(f => ({ ...f, district: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={dealerForm.phone}
                    onChange={e => setDealerForm(f => ({ ...f, phone: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sales Person</label>
                  <select
                    value={dealerForm.salesPerson}
                    onChange={e => setDealerForm(f => ({ ...f, salesPerson: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select Sales Person</option>
                    {(() => {
                      const salesEmps = effectiveEmployees.filter(emp =>
                        String(emp.department || emp.departmentId || '').toLowerCase().includes('sales') ||
                        String(emp.role || '').toLowerCase().includes('sales')
                      );
                      const names = salesEmps.length > 0
                        ? salesEmps.map(emp => ({ name: emp.fullName || emp.name || '', role: emp.role || 'Sales' }))
                        : Array.from(new Set(allDealersSource.map(d => String(d['Sales Person'] || d.assignedStaff || d.assignedTo || '').trim()).filter(Boolean)))
                            .map(name => ({ name, role: 'Sales' }));
                      return names
                        .filter(x => x.name)
                        .sort((a, b) => a.name.localeCompare(b.name))
                        .map(x => (
                          <option key={x.name} value={x.name}>
                            {x.name} ({x.role})
                          </option>
                        ));
                    })()}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={dealerForm.address}
                  onChange={e => setDealerForm(f => ({ ...f, address: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={dealerForm.status}
                  onChange={e => setDealerForm(f => ({ ...f, status: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDealerForm(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDealer}
                  className="rounded-lg bg-[#152440] px-4 py-2 font-semibold text-white hover:bg-[#1D3854] disabled:opacity-50 cursor-pointer"
                >
                  {savingDealer ? 'Saving…' : 'Save Dealer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function SalesOrdersOverview({ currentUser, bookings = [], employees = [], onManage }) {
  const today = getTodayDateString();
  const scoped = useMemo(() => filterBookingsByScope(bookings, currentUser, employees), [bookings,currentUser,employees]);
  const bookedToday = scoped.filter(b => String(b.bookingDate || b.bookedAt || '').slice(0,10) === today);
  const pending = scoped.filter(b => !['dispatched','completed','delivered','cancelled','canceled'].includes(String(b.status || '').toLowerCase()));
  return <div className="space-y-4 text-[#142444]"><div className="flex items-center justify-between gap-3"><div><h1 className="text-xl font-bold">Orders – Today</h1><p className="mt-1 text-xs text-slate-500">Bookings in your access scope</p></div><button onClick={onManage} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white">Manage orders</button></div><Stats items={[["Orders today",bookedToday.length],['Doors ordered',bookedToday.reduce((n,b) => n+quantity(b),0)],['Pending orders',pending.length],['Credit blocked','Not connected']]}/><Panel title="Order status"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{['Pending','Confirmed','Dispatched','Completed'].map(status => <div key={status} className="rounded-lg bg-[#e8f3fb] p-4"><span className="block text-xs text-slate-500">{status}</span><strong className="text-xl">{scoped.filter(b => String(b.status || '').toLowerCase() === status.toLowerCase()).length}</strong></div>)}</div><p className="mt-2 text-[11px] text-slate-500">Counts reflect the current recorded booking status.</p></Panel><Panel title="Pending orders"><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500"><tr>{['Order','Dealer','Doors','Required by','Status'].map(h => <th key={h} className="py-3 pr-4">{h}</th>)}</tr></thead><tbody>{pending.slice(0,20).map(b => <tr key={b.id} className="border-b border-slate-100"><td className="py-3 pr-4 font-semibold">{b.bookingNumber || b.orderNumber || b.id}</td><td>{b.dealerName || '—'}</td><td>{quantity(b)}</td><td>{b.requiredBy || '—'}</td><td>{b.status || '—'}</td></tr>)}</tbody></table>{!pending.length && <Placeholder>No pending orders.</Placeholder>}</div></Panel></div>;
}

export function SalesCollectionsOverview() {
  return <div className="space-y-4 text-[#142444]"><div><h1 className="text-xl font-bold">Collections &amp; Outstanding</h1><p className="mt-1 text-xs text-slate-500">Sales · dues, ageing and follow-ups</p></div><Stats items={[["Collected today",'—'],['Outstanding','—'],['Overdue 30+ days','—'],['MTD vs target','—']]}/><div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><Panel title="Outstanding by age"><Placeholder>Outstanding balances and ageing are not connected.</Placeholder></Panel><Panel title="Collection target"><Placeholder>Collection targets are not connected.</Placeholder></Panel></div><Panel title="Dealers to follow up"><Placeholder>Dealer balance data is not available.</Placeholder></Panel></div>;
}

export function SalesTargetsOverview({ employees = [], mode = 'company', currentUser }) {
  const [month, setMonth] = useState(getTodayDateString().slice(0, 7));
  const [target, setTarget] = useState(null);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('loading');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) { setStatus('invalid'); return undefined; }
    setStatus('loading'); setTarget(null); setDraft('');
    return onSnapshot(doc(db, 'salesTargets', month), snap => { const value = snap.exists() ? Number(snap.data().targetDoors) : null; setTarget(value > 0 ? value : null); setDraft(value > 0 ? String(value) : ''); setStatus('ready'); }, () => setStatus('error'));
  }, [month]);
  const canSet = ['chief sales officer','cso','managing director','executive director','general manager','director operations','director of operations (doo)'].includes(String(currentUser?.role || '').toLowerCase());
  const save = async event => {
    event.preventDefault();
    const amount = Number(draft);
    if (!auth.currentUser || !Number.isSafeInteger(amount) || amount <= 0) { setStatus('invalid'); return; }
    setSaving(true);
    try { await setDoc(doc(db, 'salesTargets', month), { month, targetDoors: amount, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() }); setStatus('saved'); }
    catch { setStatus('error'); }
    finally { setSaving(false); }
  };
  const targets = employees.filter(e => (e.department || e.departmentId || '').toLowerCase() === 'sales' && Number(e.salesMonthlyTarget) > 0);
  return <div className="space-y-4 text-[#142444]"><div><h1 className="text-xl font-bold">{mode === 'team' ? 'Team Targets' : 'Target Setting'}</h1><p className="mt-1 text-xs text-slate-500">Company monthly target and recorded team targets</p></div><Stats items={[["Company target",status === 'loading' ? 'Loading…' : status === 'error' ? 'Unavailable' : target ?? 'Not set'],['Team targets',targets.length],['Team target total',targets.reduce((n,e) => n+Number(e.salesMonthlyTarget),0)],['Achievement','See dashboard']]}/>{mode === 'company' && <Panel title="Company monthly sales target"><form onSubmit={save} className="flex flex-wrap items-end gap-3"><label className="text-xs font-semibold">Month<input type="month" required value={month} onChange={e => setMonth(e.target.value)} className="task-form-input"/></label><label className="text-xs font-semibold">Target (doors)<input type="number" min="1" step="1" required disabled={!canSet || status === 'loading' || status === 'error'} value={draft} onChange={e => setDraft(e.target.value)} className="task-form-input"/></label>{canSet && <button disabled={saving || status === 'loading' || status === 'error'} className="rounded-lg bg-blue-700 px-4 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save target'}</button>}</form><p className="mt-3 text-xs text-slate-500">A company target is separate from team allocations. Only authorized leadership can change it.</p>{status === 'invalid' && <p role="alert" className="mt-2 text-xs text-red-700">Enter a valid month and a positive whole number.</p>}{status === 'error' && <p role="alert" className="mt-2 text-xs text-red-700">Unable to load or save the target. Check access and connection.</p>}{status === 'saved' && <p role="status" className="mt-2 text-xs text-green-700">Target saved.</p>}</Panel>}<div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><Panel title={mode === 'team' ? 'Targets and achievement' : 'Recorded team targets'}>{targets.length ? <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-slate-200 text-[10px] uppercase text-slate-500"><tr><th className="py-3">Team member</th><th>Monthly target</th><th>Achievement</th></tr></thead><tbody>{targets.map(e => <tr key={e.id || e.uid || e.employeeId} className="border-b border-slate-100"><td className="py-3 font-semibold">{e.fullName || e.name || 'Team member'}</td><td>{e.salesMonthlyTarget} doors</td><td>Not connected</td></tr>)}</tbody></table></div> : <Placeholder>No monthly sales targets found in the available employee records.</Placeholder>}</Panel><Panel title="Target cascade"><Placeholder>Team allocation and individual achievement are not yet connected to the company target.</Placeholder></Panel></div></div>;
}
