import React, { useState, useMemo } from 'react';
import {
  FileBarChart2, Download, Send, CheckCircle2, RotateCcw, Eye, UserCog, Clock, Printer
} from 'lucide-react';
import { getTodayDateString } from '../dateUtils';
import { exportReportToExcel, exportReportToPDF } from '../utils/reportExport';

function isDone(status) {
  const s = String(status || '').toLowerCase();
  return s === 'done' || s === 'completed' || s === 'approved';
}

export function GMEmployeeWorkReportsView({ employees = [], tasks = [], reports = [], initialEmployee = null }) {
  const [selectedEmpId, setSelectedEmpId] = useState(
    initialEmployee?.id || initialEmployee?.employeeId || employees[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState('overview');
  const todayStr = getTodayDateString();

  const selectedEmp = useMemo(
    () => employees.find((e) => (e.id || e.employeeId || e.uid) === selectedEmpId) || employees[0],
    [employees, selectedEmpId]
  );

  const empId = selectedEmp?.id || selectedEmp?.employeeId || selectedEmp?.uid;
  const empTasks = useMemo(
    () => tasks.filter((t) => t.assigneeId === empId || t.assignedTo === empId),
    [tasks, empId]
  );
  const empReports = useMemo(
    () => reports.filter((r) => r.submittedBy === empId || r.employeeId === empId),
    [reports, empId]
  );

  const stats = useMemo(() => {
    const total = empTasks.length;
    const completed = empTasks.filter((t) => isDone(t.status)).length;
    const overdue = empTasks.filter(
      (t) => !isDone(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
    ).length;
    const pending = Math.max(0, total - completed);
    return { total, completed, pending, overdue };
  }, [empTasks, todayStr]);

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'assigned', label: 'My Assigned Work' },
    { id: 'daily', label: 'Daily Work Logs' },
    { id: 'weekly', label: 'Weekly Reports' },
    { id: 'monthly', label: 'Monthly Reports' },
    { id: 'performance', label: 'Performance' },
    { id: 'history', label: 'Activity History' }
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <UserCog className="w-5 h-5 text-[#087F8C]" />
          <select
            value={selectedEmpId}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            className="px-3 py-1.5 text-sm font-semibold border border-[#E2E8F0] rounded-xl bg-white"
          >
            {employees.map((e) => {
              const id = e.id || e.employeeId || e.uid;
              return (
                <option key={id} value={id}>
                  {e.name || e.employeeName} — {e.role || e.designation}
                </option>
              );
            })}
          </select>
        </div>
        <div className="flex flex-wrap gap-1 bg-[#F3F6FA] p-1 rounded-xl border border-[#E2E8F0]">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                activeTab === t.id ? 'bg-[#14283F] text-white' : 'text-[#64748B]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Assigned Tasks</div>
            <div className="text-2xl font-bold text-[#172B40] mt-1">{stats.total}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Completed</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{stats.completed}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Pending</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">{stats.pending}</div>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
            <div className="text-xs text-[#64748B]">Overdue</div>
            <div className="text-2xl font-bold text-rose-700 mt-1">{stats.overdue}</div>
          </div>
        </div>
      )}

      {activeTab === 'assigned' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2">
          {empTasks.length === 0 ? (
            <p className="text-xs text-[#64748B]">No assigned tasks found for this employee.</p>
          ) : (
            empTasks.map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-[#F3F6FA] flex justify-between text-xs">
                <div>
                  <div className="font-semibold text-[#172B40]">{t.title}</div>
                  <div className="text-[#64748B]">Due: {t.dueDate?.slice(0, 10) || '—'}</div>
                </div>
                <span className="capitalize font-semibold">{t.status || 'todo'}</span>
              </div>
            ))
          )}
        </div>
      )}

      {(activeTab === 'daily' || activeTab === 'weekly' || activeTab === 'monthly') && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          {empReports.filter((r) => String(r.periodType || 'daily').toLowerCase() === activeTab).length === 0 ? (
            <div className="text-xs text-[#64748B] flex items-center gap-2">
              <Clock className="w-4 h-4" /> Not submitted
            </div>
          ) : (
            <div className="space-y-2.5">
              {empReports
                .filter((r) => String(r.periodType || 'daily').toLowerCase() === activeTab)
                .map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-[#F3F6FA] text-xs flex justify-between">
                    <span className="font-semibold text-[#172B40]">{r.periodKey || r.date || 'Report'}</span>
                    <span className="capitalize">{r.status || 'submitted'}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {(activeTab === 'performance' || activeTab === 'history') && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 text-xs text-[#64748B]">
          {stats.total === 0
            ? 'No recorded task activity yet.'
            : `Completion rate: ${Math.round((stats.completed / stats.total) * 100)}% (${stats.completed} of ${stats.total} tasks completed).`}
        </div>
      )}
    </div>
  );
}

export function GMCorporateReportsView({ tasks = [], reports = [], onSubmitToMD }) {
  const [freq, setFreq] = useState('daily');
  const [summaryNote, setSummaryNote] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');

  const handleExportExcel = () => {
    exportReportToExcel(
      `stark-corporate-${freq}-report`,
      tasks.map((t) => ({
        Title: t.title || '',
        Department: t.department || t.departmentId || '',
        Assignee: t.assigneeName || '',
        Status: t.status || '',
        DueDate: t.dueDate?.slice(0, 10) || ''
      })),
      'Corporate Report'
    );
  };

  const handleExportPDF = () => {
    exportReportToPDF(`Corporate ${freq.toUpperCase()} Report`, [
      { heading: 'Executive Summary', content: summaryNote || 'No executive commentary added.' },
      { heading: 'Total Company Tasks', content: String(tasks.length) },
      { heading: 'Completed Tasks', content: String(tasks.filter((t) => isDone(t.status)).length) },
      { heading: 'Department Reports', content: String(reports.length) }
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] p-1">
          {['daily', 'weekly', 'monthly', 'custom'].map((f) => (
            <button
              key={f}
              onClick={() => setFreq(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                freq === f ? 'bg-[#14283F] text-white' : 'text-[#64748B]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold hover:bg-[#F3F6FA]"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
          <button
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold hover:bg-[#F3F6FA]"
          >
            <Printer className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            onClick={() => {
              onSubmitToMD?.({ freq, summaryNote });
              setSubmittedMsg('Consolidated report submitted to Managing Director.');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#14283F] text-white text-xs font-semibold hover:bg-[#087F8C]"
          >
            <Send className="w-3.5 h-3.5" /> Submit to Managing Director
          </button>
        </div>
      </div>

      {submittedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          {submittedMsg}
        </div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#172B40] capitalize">{freq} Executive Summary</h3>
        <textarea
          value={summaryNote}
          onChange={(e) => setSummaryNote(e.target.value)}
          rows={4}
          placeholder="Add GM executive commentary, decisions required, and cross-department action plan for MD..."
          className="w-full p-3 text-xs border border-[#E2E8F0] rounded-xl bg-[#F3F6FA] focus:outline-none focus:ring-2 focus:ring-[#14283F]/20"
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F3F6FA]">
            <div className="font-bold text-[#172B40]">Total Company Tasks</div>
            <div className="text-xl font-bold mt-1">{tasks.length}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F3F6FA]">
            <div className="font-bold text-[#172B40]">Completed</div>
            <div className="text-xl font-bold text-emerald-700 mt-1">
              {tasks.filter((t) => isDone(t.status)).length}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F3F6FA]">
            <div className="font-bold text-[#172B40]">Department Reports</div>
            <div className="text-xl font-bold mt-1">{reports.length}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GMReportReviewsView({ reports = [], onReviewAction }) {
  const [comment, setComment] = useState('');

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
            <tr>
              <th className="px-4 py-3 font-semibold">Department</th>
              <th className="px-4 py-3 font-semibold">Submitted By</th>
              <th className="px-4 py-3 font-semibold">Period</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {reports.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                  No department reports submitted for review.
                </td>
              </tr>
            ) : (
              reports.map((r) => (
                <tr key={r.id} className="hover:bg-[#F3F6FA]/60">
                  <td className="px-4 py-3 font-semibold text-[#172B40]">{r.department || r.departmentId || '—'}</td>
                  <td className="px-4 py-3 text-[#64748B]">{r.submittedByName || 'Manager'}</td>
                  <td className="px-4 py-3 text-[#64748B]">{r.periodType || 'Daily'}</td>
                  <td className="px-4 py-3 capitalize">{r.status || 'submitted'}</td>
                  <td className="px-4 py-3 flex items-center gap-2">
                    <button
                      onClick={() => onReviewAction?.(r, 'approved', comment)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => onReviewAction?.(r, 'returned', comment)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Return
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
