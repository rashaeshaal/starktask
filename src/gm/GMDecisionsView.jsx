import React, { useState } from 'react';
import { Scale, PlusCircle, CheckCircle2, Clock, AlertTriangle, X } from 'lucide-react';

const DECISION_STATUSES = [
  'Draft',
  'Issued',
  'In Progress',
  'Completed',
  'Awaiting MD Decision',
  'Cancelled'
];

export default function GMDecisionsView({
  decisions = [],
  departments = [],
  employees = [],
  currentUser,
  onCreateDecision,
  onUpdateDecisionStatus
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState({
    title: '',
    departmentId: departments[0]?.id || 'operations',
    problem: '',
    details: '',
    ownerId: '',
    expectedOutcome: '',
    deadline: '',
    followUpDate: '',
    status: 'Issued'
  });

  const filtered = decisions.filter(
    (d) => statusFilter === 'all' || String(d.status || '').toLowerCase() === statusFilter.toLowerCase()
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const owner = employees.find((emp) => (emp.id || emp.employeeId || emp.uid) === form.ownerId);
    onCreateDecision?.({
      ...form,
      ownerName: owner?.name || owner?.employeeName || 'Department Head',
      createdBy: currentUser?.id || currentUser?.uid || 'gm',
      createdByName: currentUser?.name || currentUser?.employeeName || 'General Manager',
      createdAt: new Date().toISOString()
    });
    setForm({
      title: '',
      departmentId: departments[0]?.id || 'operations',
      problem: '',
      details: '',
      ownerId: '',
      expectedOutcome: '',
      deadline: '',
      followUpDate: '',
      status: 'Issued'
    });
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Scale className="w-5 h-5 text-[#087F8C]" />
          <div>
            <h2 className="text-sm font-bold text-[#172B40]">Management Decisions</h2>
            <p className="text-xs text-[#64748B]">
              Record, issue, and track GM decisions or escalate MD-level decisions.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-xl bg-white"
          >
            <option value="all">All Statuses</option>
            {DECISION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#14283F] hover:bg-[#1D3854] text-white text-xs font-semibold"
          >
            <PlusCircle className="w-4 h-4" /> Record Decision
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-xs text-[#64748B]">
          No management decisions recorded yet. Click "Record Decision" to issue a new management action.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((d) => (
            <div key={d.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#172B40]">{d.title}</div>
                  <div className="text-[11px] text-[#64748B]">
                    Dept: {d.departmentId} · Owner: {d.ownerName || 'Department Head'}
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E4F3F3] text-[#087F8C]">
                  {d.status}
                </span>
              </div>
              {d.problem && <p className="text-xs text-[#64748B]">{d.problem}</p>}
              {d.expectedOutcome && (
                <div className="text-xs text-[#172B40] bg-[#F3F6FA] p-2.5 rounded-xl">
                  <span className="font-semibold">Expected outcome:</span> {d.expectedOutcome}
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-[11px] text-[#64748B]">
                <span>Deadline: {d.deadline || '—'}</span>
                <select
                  value={d.status}
                  onChange={(e) => onUpdateDecisionStatus?.(d.id, e.target.value)}
                  className="px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#172B40] font-semibold"
                >
                  {DECISION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E2E8F0] rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-bold text-[#172B40]">Record Management Decision</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 rounded-lg hover:bg-[#F3F6FA]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B40] mb-1">Decision Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl"
                placeholder="e.g., Resolve recurring dispatch delay"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B40] mb-1">Department</label>
                <select
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl bg-white"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B40] mb-1">Responsible Owner</label>
                <select
                  value={form.ownerId}
                  onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl bg-white"
                >
                  <option value="">Select Department Head...</option>
                  {employees.map((e) => {
                    const id = e.id || e.employeeId || e.uid;
                    return (
                      <option key={id} value={id}>
                        {e.name || e.employeeName} ({e.role || e.designation})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B40] mb-1">Problem / Opportunity</label>
              <textarea
                rows={2}
                value={form.problem}
                onChange={(e) => setForm({ ...form, problem: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B40] mb-1">Expected Outcome</label>
              <input
                value={form.expectedOutcome}
                onChange={(e) => setForm({ ...form, expectedOutcome: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B40] mb-1">Deadline</label>
                <input
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B40] mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-xl bg-white"
                >
                  {DECISION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#14283F] text-white"
              >
                Save Decision
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
