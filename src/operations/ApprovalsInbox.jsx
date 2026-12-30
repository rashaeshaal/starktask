import React, { useMemo, useState } from 'react';
import {
  Search, CheckCircle2, RotateCcw, ArrowLeft, Calendar,
  Building2, Paperclip, Clock, FileText, Loader2, Inbox
} from 'lucide-react';
import { updateFirestoreTask } from '../firestoreService';
import { getTodayDateString } from '../dateUtils';

function formatDisplayDate(raw) {
  if (!raw) return '—';
  const str = raw?.toDate ? raw.toDate().toISOString().slice(0, 10) : String(raw).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return String(raw);
  const today = getTodayDateString();
  const d = new Date(`${str}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return str;
  const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
  if (str === today) return `Today, ${dayMonth}`;
  const currentYear = today.slice(0, 4);
  return str.slice(0, 4) === currentYear
    ? dayMonth
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

function formatSubmittedTime(raw) {
  if (!raw) return null;
  const d = raw?.toDate ? raw.toDate() : new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}

function capitalizeText(val) {
  if (!val) return 'General';
  return String(val)
    .trim()
    .split(/\s+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function getInitials(name) {
  const parts = String(name || 'TM').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function priorityBadgeClass(priority) {
  const p = String(priority || 'Medium').toLowerCase();
  if (p === 'urgent') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (p === 'high') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (p === 'low') return 'bg-slate-100 text-slate-600 border-slate-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

function getApprovalBucket(task) {
  const ap = String(task.approvalStatus || '').toLowerCase();
  const st = String(task.status || '').toLowerCase();
  if (ap === 'approved') return 'approved';
  if (ap === 'rejected' || ap === 'sent_back' || st === 'revision requested') return 'sent_back';
  return 'pending';
}

export default function ApprovalsInbox({
  tasks = [],
  loading = false,
  currentUser,
  onApprovalDecided,
  showToast
}) {
  const [activeTab, setActiveTab] = useState('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let sent_back = 0;
    tasks.forEach(t => {
      const b = getApprovalBucket(t);
      if (b === 'approved') approved += 1;
      else if (b === 'sent_back') sent_back += 1;
      else pending += 1;
    });
    return { pending, approved, sent_back };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter(t => {
      if (getApprovalBucket(t) !== activeTab) return false;
      if (priorityFilter !== 'all' && String(t.priority || 'Medium').toLowerCase() !== priorityFilter) {
        return false;
      }
      if (dateFilter) {
        const dStr = String(t.deadlineDate || t.dueDate || t.taskDate || t.date || '').slice(0, 10);
        if (dStr !== dateFilter) return false;
      }
      if (q) {
        const title = String(t.title || '').toLowerCase();
        const person = String(t.assignedToName || t.assigneeName || '').toLowerCase();
        if (!title.includes(q) && !person.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, activeTab, searchQuery, priorityFilter, dateFilter]);

  const selected = useMemo(
    () => filteredTasks.find(t => t.id === selectedId) || filteredTasks[0] || null,
    [filteredTasks, selectedId]
  );

  const handleDecision = async (decision) => {
    if (!selected || submitting) return;
    const myId = currentUser?.id || currentUser?.uid || currentUser?.employeeId;
    if (myId && (selected.assignedToId === myId || selected.assignedTo === myId)) {
      showToast?.('You cannot approve or decide on your own task.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const approverName = currentUser?.fullName || currentUser?.name || 'Manager';
      const updates = decision === 'approve'
        ? {
            approvalStatus: 'approved',
            status: 'Completed',
            approvedBy: myId || 'manager',
            approvedByName: approverName,
            approvedAt: nowIso,
            ...(comment.trim() ? { approvalComment: comment.trim() } : {})
          }
        : {
            approvalStatus: 'rejected',
            status: 'Revision Requested',
            rejectedBy: myId || 'manager',
            rejectedByName: approverName,
            rejectedAt: nowIso,
            ...(comment.trim() ? { approvalComment: comment.trim(), revisionReason: comment.trim() } : {})
          };

      await updateFirestoreTask(selected.id, updates, currentUser);
      onApprovalDecided?.({ ...selected, ...updates });
      setComment('');
      setMobileShowDetail(false);
      showToast?.(
        decision === 'approve' ? 'Task approved successfully.' : 'Task sent back for revision.',
        'success'
      );
    } catch (err) {
      console.error('Approval decision error:', err);
      showToast?.(err?.message || 'Could not save decision. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const requesterName = selected?.assignedToName || selected?.assigneeName || 'Team member';
  const submittedTime = formatSubmittedTime(selected?.completedAt || selected?.submittedAt || selected?.lastUpdated);
  const notesText = selected?.notes || selected?.completionNotes || selected?.remarks || selected?.approvalComment;
  const attachments = Array.isArray(selected?.attachments) ? selected.attachments : [];

  return (
    <div className="flex flex-col h-[calc(100vh-110px)] text-[#142444]">
      {/* Header */}
      <div className="shrink-0 mb-4 flex flex-col gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142444]">Sign-Offs</h1>
          <p className="mt-0.5 text-xs text-slate-500">Task submissions waiting for your decision</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Tabs */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            {[
              { id: 'pending', label: 'Pending', count: counts.pending },
              { id: 'approved', label: 'Approved', count: counts.approved },
              { id: 'sent_back', label: 'Sent back', count: counts.sent_back }
            ].map(tab => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSelectedId(null);
                    setMobileShowDetail(false);
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#17683b] text-white'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Priority Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search task or person..."
                className="w-56 rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#10B981] focus:outline-none focus:ring-2 focus:ring-[#10B981]/20"
              />
            </div>
            <select
              value={priorityFilter}
              onChange={e => setPriorityFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#10B981] focus:outline-none focus:ring-2 focus:ring-[#10B981]/20"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={e => setDateFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#10B981] focus:outline-none focus:ring-2 focus:ring-[#10B981]/20"
            />
          </div>
        </div>
      </div>

      {/* Split View: List 40% / Detail 60% */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[2fr_3fr] gap-4">
        {/* List Panel */}
        <section
          className={`rounded-xl border border-slate-200 bg-white shadow-2xs overflow-y-auto ${
            mobileShowDetail ? 'hidden lg:block' : 'block'
          }`}
        >
          {loading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="animate-pulse rounded-xl border border-slate-100 p-4 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-slate-200" />
                  <div className="h-3 w-1/2 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 rounded-full bg-emerald-50 p-3 text-[#10B981]">
                <Inbox className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-800">Nothing waiting for you</p>
              <p className="mt-1 text-xs text-slate-500">
                No {activeTab.replace('_', ' ')} task submissions match your current filters.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredTasks.map(task => {
                const isSelected = selected?.id === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(task.id);
                      setMobileShowDetail(true);
                      setComment('');
                    }}
                    className={`w-full text-left p-4 transition-colors cursor-pointer focus:outline-none ${
                      isSelected
                        ? 'bg-blue-50 border-l-4 border-l-[#1D4ED8]'
                        : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                        {task.title || 'Untitled task'}
                      </p>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${priorityBadgeClass(
                          task.priority
                        )}`}
                      >
                        {task.priority || 'Medium'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {task.assignedToName || task.assigneeName || 'Team member'}
                      </span>
                      <span>·</span>
                      <span>{capitalizeText(task.departmentName || task.department)}</span>
                      <span>·</span>
                      <span>Due {formatDisplayDate(task.deadlineDate || task.dueDate)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Detail Panel */}
        <section
          className={`rounded-xl border border-slate-200 bg-white shadow-2xs flex flex-col overflow-hidden ${
            mobileShowDetail
              ? 'fixed inset-0 z-50 lg:static lg:z-auto rounded-none lg:rounded-xl'
              : 'hidden lg:flex'
          }`}
        >
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">Nothing waiting for you</p>
              <p className="mt-1 text-xs text-slate-500">Select a task submission from the list to review.</p>
            </div>
          ) : (
            <>
              {/* Mobile Back Bar */}
              <div className="lg:hidden shrink-0 flex items-center gap-2 border-b border-slate-200 px-4 py-3 bg-white">
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#05331F] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Sign-Offs
                </button>
              </div>

              {/* Scrollable Detail Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-slate-900">{selected.title || 'Untitled task'}</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(
                          selected.priority
                        )}`}
                      >
                        {selected.priority || 'Medium'}
                      </span>
                      <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-[#05331F]">
                        {activeTab === 'approved'
                          ? 'Approved'
                          : activeTab === 'sent_back'
                          ? 'Sent back'
                          : 'Awaiting approval'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Requester & Metadata */}
                <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-[#F8FAFC] p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#05331F] text-xs font-bold text-white">
                    {getInitials(requesterName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{requesterName}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {capitalizeText(selected.departmentName || selected.department)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        Due {formatDisplayDate(selected.deadlineDate || selected.dueDate)}
                      </span>
                      {submittedTime && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Submitted {submittedTime}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {selected.description && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Description</h3>
                    <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">{selected.description}</p>
                  </div>
                )}

                {notesText && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" /> Notes
                    </h3>
                    <p className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                      {notesText}
                    </p>
                  </div>
                )}

                {attachments.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5" /> Attachments ({attachments.length})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((att, idx) => {
                        const url = typeof att === 'string' ? att : att?.url;
                        const name = typeof att === 'string' ? `Attachment ${idx + 1}` : att?.name || `Attachment ${idx + 1}`;
                        return url ? (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#05331F] hover:bg-slate-50"
                          >
                            <Paperclip className="w-3.5 h-3.5 text-[#10B981]" />
                            {name}
                          </a>
                        ) : null;
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Footer */}
              {activeTab === 'pending' && (
                <div className="shrink-0 border-t border-slate-200 bg-white p-4 space-y-3">
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    placeholder="Add a comment or reason if sending back (optional)..."
                    className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#10B981] focus:outline-none focus:ring-2 focus:ring-[#10B981]/20"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDecision('send_back')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Send back
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDecision('approve')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#17683b] px-5 py-2 text-xs font-semibold text-white hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      Approve
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
