import React, { useState, useMemo } from 'react';
import {
  PackageCheck,
  Truck,
  Navigation,
  CheckCircle2,
  ArrowUpDown,
  Plus,
  AlertCircle
} from 'lucide-react';

const STATUS_META = {
  booked: {
    label: 'Booked',
    pill: 'bg-slate-100 text-slate-700 border-slate-200',
    iconBg: 'bg-slate-100 text-slate-600',
    Icon: PackageCheck
  },
  loaded: {
    label: 'Loaded',
    pill: 'bg-amber-50 text-amber-700 border-amber-200',
    iconBg: 'bg-amber-50 text-amber-600',
    Icon: PackageCheck
  },
  dispatched: {
    label: 'On the way',
    pill: 'bg-sky-50 text-sky-700 border-sky-200',
    iconBg: 'bg-sky-50 text-sky-600',
    Icon: Navigation
  },
  delivered: {
    label: 'Delivered',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconBg: 'bg-emerald-50 text-emerald-600',
    Icon: CheckCircle2
  }
};

function formatEventTime(at) {
  if (!at) return '';
  const dateObj = at?.toDate ? at.toDate() : new Date(at);
  if (Number.isNaN(dateObj.getTime())) return '';
  return dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatEventSentence(ev) {
  const count = Number(ev.doors) || 0;
  const doorWord = count === 1 ? 'door' : 'doors';
  const dealer = ev.dealerName || 'Dealer';
  const vehicle = ev.vehicle ? ` on ${ev.vehicle}` : '';

  if (ev.status === 'loaded') {
    return `${count} ${doorWord} loaded${vehicle} for ${dealer}`;
  }
  if (ev.status === 'dispatched') {
    return `${count} ${doorWord} on the way${vehicle} for ${dealer}`;
  }
  if (ev.status === 'delivered') {
    return `${count} ${doorWord} delivered for ${dealer}`;
  }
  return `${count} ${doorWord} booked by ${dealer}`;
}

export default function DirectorTodayTimeline({
  events = [],
  loading = false,
  error = null,
  canLogUpdate = false,
  onOpenLogModal
}) {
  const [filter, setFilter] = useState('all'); // all | booked | loaded | dispatched | delivered
  const [newestFirst, setNewestFirst] = useState(true);

  const totals = useMemo(() => {
    const counts = { booked: 0, loaded: 0, dispatched: 0, delivered: 0 };
    (events || []).forEach((ev) => {
      if (counts[ev.status] !== undefined) {
        counts[ev.status] += Number(ev.doors) || 0;
      }
    });
    return counts;
  }, [events]);

  const summarySentence = useMemo(() => {
    const totalAll = totals.booked + totals.loaded + totals.dispatched + totals.delivered;
    if (totalAll === 0) return 'No door activity yet today.';
    return `${totals.booked} doors booked, ${totals.loaded} loaded, ${totals.dispatched} on the way, ${totals.delivered} delivered today.`;
  }, [totals]);

  const displayedEvents = useMemo(() => {
    const filtered =
      filter === 'all'
        ? [...(events || [])]
        : (events || []).filter((ev) => ev.status === filter);
    return newestFirst ? filtered : filtered.reverse();
  }, [events, filter, newestFirst]);

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 text-[15px] text-slate-800">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Today's door movement</h2>
          <p className="text-[15px] text-slate-600 mt-1">{summarySentence}</p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setNewestFirst((prev) => !prev)}
            className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#10B981]"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span>{newestFirst ? 'Newest first' : 'Oldest first'}</span>
          </button>

          {canLogUpdate && onOpenLogModal && (
            <button
              type="button"
              onClick={onOpenLogModal}
              className="px-3.5 py-2 rounded-xl bg-[#05331F] hover:bg-[#07472B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#10B981]"
            >
              <Plus className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Log door update</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-2 flex-wrap">
        {[
          { id: 'all', label: 'All', disabled: false },
          { id: 'booked', label: 'Booked', disabled: totals.booked === 0 },
          { id: 'loaded', label: 'Loaded', disabled: totals.loaded === 0 },
          { id: 'dispatched', label: 'On the way', disabled: totals.dispatched === 0 },
          { id: 'delivered', label: 'Delivered', disabled: totals.delivered === 0 }
        ].map((chip) => {
          const isActive = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={isActive}
              disabled={chip.disabled}
              onClick={() => setFilter(chip.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#10B981] ${
                isActive
                  ? 'bg-[#05331F] text-white border-[#05331F]'
                  : chip.disabled
                  ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed'
                  : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 bg-slate-50 rounded-2xl border border-slate-100 animate-pulse" />
          ))}
        </div>
      ) : displayedEvents.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#F8FAFC] border border-slate-200/70 text-center">
          <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-[15px] font-medium text-slate-600">Nothing has moved yet today</p>
        </div>
      ) : (
        /* Vertical Timeline */
        <div className="relative pl-4 sm:pl-6 space-y-4">
          <div className="absolute left-[19px] sm:left-[27px] top-3 bottom-3 w-0.5 bg-slate-200" />
          {displayedEvents.map((ev) => {
            const meta = STATUS_META[ev.status] || STATUS_META.booked;
            const Icon = meta.Icon;
            const subParts = [ev.title, ev.ref, ev.createdByName].filter(Boolean);

            return (
              <div key={ev.id} className="relative flex items-start gap-3 sm:gap-4">
                <div
                  className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 border border-white shadow-2xs ${meta.iconBg}`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                <div className="flex-1 min-w-0 bg-[#F8FAFC] rounded-2xl border border-slate-200/70 px-4 py-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-[15px] font-medium text-slate-900">
                      {formatEventSentence(ev)}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${meta.pill}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs text-slate-400 font-medium">
                        {formatEventTime(ev.at)}
                      </span>
                    </div>
                  </div>
                  {subParts.length > 0 && (
                    <p className="text-xs text-slate-500 mt-1">{subParts.join(' · ')}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
