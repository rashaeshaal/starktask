import React, { useMemo, useState } from 'react';
import { Search, Edit2, MoreHorizontal, Store, ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZE = 25;

export default function DealersTab({
  dealers,
  searchQuery,
  setSearchQuery,
  onViewDealer,
  onEditDealer,
  onActionDealer,
  onOpenAddDealer
}) {
  const [regionFilter, setRegionFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [openMenuKey, setOpenMenuKey] = useState(null);

  const regions = useMemo(() => {
    const set = new Set();
    dealers.forEach(d => {
      const r = d['State'] || d.state || d.region || d['Customer Type'];
      if (r && String(r).trim()) set.add(String(r).trim());
    });
    return Array.from(set).sort();
  }, [dealers]);

  const types = useMemo(() => {
    const set = new Set();
    dealers.forEach(d => {
      const t = d['Type'] || 'Dealer';
      if (t && String(t).trim()) set.add(String(t).trim());
    });
    return Array.from(set).sort();
  }, [dealers]);

  const filtered = useMemo(() => {
    return dealers.filter(d => {
      const stateVal = String(d['State'] || d.state || d.region || '').trim();
      const custTypeVal = String(d['Customer Type'] || '').trim();
      const typeVal = String(d['Type'] || 'Dealer').trim();
      const statusVal = String(d['Status'] || d.status || 'Active').trim().toLowerCase();

      if (regionFilter !== 'all' && stateVal !== regionFilter && custTypeVal !== regionFilter) {
        return false;
      }
      if (typeFilter !== 'all' && typeVal !== typeFilter) {
        return false;
      }
      if (statusFilter !== 'all' && statusVal !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const name = String(d['Customer Name'] || d.name || '').toLowerCase();
        const shop = String(d['Shop Name'] || '').toLowerCase();
        const code = String(d.dealerCode || d.id || '').toLowerCase();
        const region = `${stateVal} ${custTypeVal}`.toLowerCase();
        if (!name.includes(q) && !shop.includes(q) && !code.includes(q) && !region.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [dealers, regionFilter, typeFilter, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasActiveFilters =
    searchQuery.trim() !== '' || regionFilter !== 'all' || typeFilter !== 'all' || statusFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setRegionFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setPage(1);
  };

  const renderMuted = (val) =>
    val && String(val).trim() ? (
      <span>{val}</span>
    ) : (
      <span className="text-[#64748B]">Not added</span>
    );

  const getRegionDisplay = (d) => {
    const stateVal = String(d['State'] || d.state || d.region || '').trim();
    const custTypeVal = String(d['Customer Type'] || '').trim();
    if (!stateVal && !custTypeVal) return <span className="text-[#64748B]">Not added</span>;
    if (stateVal && custTypeVal && stateVal.toLowerCase() !== custTypeVal.toLowerCase()) {
      return (
        <div>
          <div className="text-[#0F172A]">{stateVal}</div>
          <div className="text-[12px] text-[#64748B]">{custTypeVal}</div>
        </div>
      );
    }
    return <span>{stateVal || custTypeVal}</span>;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, region, code..."
            className="w-full pl-9 pr-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          />
        </div>

        <select
          value={regionFilter}
          onChange={(e) => { setRegionFilter(e.target.value); setPage(1); }}
          aria-label="Filter by region"
          className="px-3 py-2 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
        >
          <option value="all">All regions</option>
          {regions.map(r => <option key={r} value={r}>{r}</option>)}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
          aria-label="Filter by type"
          className="px-3 py-2 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
        >
          <option value="all">All types</option>
          {types.map(t => <option key={t} value={t}>{t}</option>)}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          aria-label="Filter by status"
          className="px-3 py-2 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="px-3 py-2 text-[13px] font-semibold text-[#1D63D8] hover:bg-[#1D63D8]/10 rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center space-y-3">
          <Store className="w-8 h-8 text-[#64748B] mx-auto" />
          <div className="space-y-1">
            <p className="text-[14px] font-semibold text-[#0F172A]">
              {hasActiveFilters ? 'No matching dealers' : 'No dealers yet'}
            </p>
            <p className="text-[13px] text-[#64748B]">
              {hasActiveFilters
                ? 'Try adjusting your search or filters.'
                : 'Add a dealer or import an Excel sheet to get started.'}
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              Clear filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAddDealer}
              className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854]"
            >
              Add dealer
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table (>=768px) */}
          <div className="hidden md:block bg-white border border-[#E2E8F0] rounded-[12px] overflow-x-auto">
            <table className="w-full text-left text-[14px] border-collapse">
              <thead className="bg-[#F4F7FB] border-b border-[#E2E8F0] sticky top-0 z-10 text-[12px] font-semibold text-[#64748B]">
                <tr>
                  <th className="py-3 px-4">Dealer</th>
                  <th className="py-3 px-4">Region</th>
                  <th className="py-3 px-4">District</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Sales person</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((d, i) => {
                  const globalIdx = (safePage - 1) * PAGE_SIZE + i;
                  const rowKey = d.id || globalIdx;
                  const custName = String(d['Customer Name'] || d.name || '').trim();
                  const shopName = String(d['Shop Name'] || '').trim();
                  const showShop = shopName && shopName.toLowerCase() !== custName.toLowerCase();
                  const phone = String(d['Phone'] || d.phone || '').trim();
                  const address = String(d['Address'] || d.address || '').trim();
                  const isActive = String(d['Status'] || d.status || 'Active').toLowerCase() === 'active';

                  return (
                    <tr
                      key={rowKey}
                      onClick={() => onViewDealer(d)}
                      className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F4F7FB]/60 cursor-pointer min-h-[52px]"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#0F172A]">{renderMuted(custName)}</div>
                        {showShop && <div className="text-[12px] text-[#64748B]">{shopName}</div>}
                      </td>
                      <td className="py-2.5 px-4">{getRegionDisplay(d)}</td>
                      <td className="py-2.5 px-4">{renderMuted(d['District'] || d.district)}</td>
                      <td className="py-2.5 px-4">
                        <div className="text-[#0F172A]">{renderMuted(phone)}</div>
                        {address && <div className="text-[12px] text-[#64748B] max-w-[240px] truncate">{address}</div>}
                      </td>
                      <td className="py-2.5 px-4">{renderMuted(d['Type'] || 'Dealer')}</td>
                      <td className="py-2.5 px-4">{renderMuted(d['Sales Person'] || d.assignedStaff || d.assignedTo)}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-[8px] text-[12px] font-semibold ${
                            isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td
                        className="py-2.5 px-4 text-right relative"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditDealer(d, globalIdx)}
                            aria-label={`Edit ${custName}`}
                            className="p-1.5 rounded-[8px] text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpenMenuKey(openMenuKey === rowKey ? null : rowKey)}
                            aria-label={`More actions for ${custName}`}
                            className="p-1.5 rounded-[8px] text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>

                        {openMenuKey === rowKey && (
                          <div className="absolute right-4 top-10 z-20 w-40 bg-white border border-[#E2E8F0] rounded-[8px] py-1 text-left shadow-sm">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null);
                                onActionDealer(d, globalIdx, isActive ? 'deactivate' : 'activate');
                              }}
                              className="w-full px-3 py-1.5 text-[13px] text-[#0F172A] hover:bg-slate-50 text-left"
                            >
                              {isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            <div className="my-1 border-t border-[#E2E8F0]" />
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null);
                                onActionDealer(d, globalIdx, 'delete');
                              }}
                              className="w-full px-3 py-1.5 text-[13px] text-rose-600 hover:bg-rose-50 text-left font-semibold"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards (<768px) */}
          <div className="md:hidden space-y-3">
            {paginated.map((d, i) => {
              const globalIdx = (safePage - 1) * PAGE_SIZE + i;
              const custName = String(d['Customer Name'] || d.name || '').trim();
              const isActive = String(d['Status'] || d.status || 'Active').toLowerCase() === 'active';
              return (
                <div
                  key={d.id || globalIdx}
                  onClick={() => onViewDealer(d)}
                  className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#0F172A]">{renderMuted(custName)}</div>
                      <div className="text-[12px] text-[#64748B]">{getRegionDisplay(d)}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-[8px] text-[12px] font-semibold ${
                        isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="text-[13px] text-[#64748B]">
                    {renderMuted(d['Phone'] || d.phone)}
                  </div>
                  <div
                    className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onEditDealer(d, globalIdx)}
                      className="px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] text-[12px] font-semibold text-[#0F172A]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onActionDealer(d, globalIdx, isActive ? 'deactivate' : 'activate')}
                      className="px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] text-[12px] font-semibold text-[#0F172A]"
                    >
                      {isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onActionDealer(d, globalIdx, 'delete')}
                      className="ml-auto px-3 py-1.5 rounded-[8px] text-[12px] font-semibold text-rose-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between bg-white border border-[#E2E8F0] rounded-[12px] px-4 py-2.5 text-[13px] text-[#64748B]">
              <span className="tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="p-1.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] disabled:opacity-40 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 tabular-nums font-semibold text-[#0F172A]">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="p-1.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] disabled:opacity-40 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
