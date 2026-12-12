import React, { useState, useMemo } from 'react';
import {
  Building2, Users, CheckCircle2, Clock, AlertCircle, ArrowLeft,
  LayoutGrid, List, ChevronRight, UserCheck, Network, Search
} from 'lucide-react';
import { getTodayDateString } from '../dateUtils';
import { ORG_TREE } from '../orgTree';

function isDone(status) {
  const s = String(status || '').toLowerCase();
  return s === 'done' || s === 'completed' || s === 'approved';
}

export function GMDepartmentsView({
  departments = [],
  employees = [],
  tasks = [],
  reports = [],
  initialDeptKey = null,
  onSelectEmployeeReport
}) {
  const [viewMode, setViewMode] = useState('cards');
  const [selectedDeptId, setSelectedDeptId] = useState(initialDeptKey);
  const [deptTab, setDeptTab] = useState('overview');
  const todayStr = getTodayDateString();

  const deptSummaries = useMemo(() => {
    return departments.map((d) => {
      const deptId = String(d.id || '').toLowerCase();
      const deptEmps = employees.filter(
        (e) => String(e.departmentId || e.department || '').toLowerCase() === deptId
      );
      const deptTasks = tasks.filter(
        (t) => String(t.departmentId || t.department || '').toLowerCase() === deptId
      );
      const completed = deptTasks.filter((t) => isDone(t.status)).length;
      const overdue = deptTasks.filter(
        (t) => !isDone(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
      ).length;
      const pending = Math.max(0, deptTasks.length - completed);
      const blockers = deptTasks.filter((t) => String(t.status || '').toLowerCase() === 'blocked').length;
      const deptReports = reports.filter(
        (r) => String(r.departmentId || r.department || '').toLowerCase() === deptId
      );
      const head =
        deptEmps.find((e) => /head|manager|cso|cfo|supervisor|officer/i.test(String(e.role || e.designation || ''))) ||
        deptEmps[0];

      return {
        ...d,
        headName: head?.name || head?.employeeName || 'Unassigned',
        employeeCount: deptEmps.length,
        totalTasks: deptTasks.length,
        completed,
        pending,
        overdue,
        blockers,
        reportCount: deptReports.length,
        employees: deptEmps,
        tasks: deptTasks,
        reports: deptReports
      };
    });
  }, [departments, employees, tasks, reports, todayStr]);

  const activeDept = useMemo(
    () => deptSummaries.find((d) => String(d.id).toLowerCase() === String(selectedDeptId || '').toLowerCase()),
    [deptSummaries, selectedDeptId]
  );

  if (activeDept) {
    return (
      <div className="space-y-5">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelectedDeptId(null)}
              className="p-2 rounded-xl border border-[#E2E8F0] hover:bg-[#F3F6FA]"
              aria-label="Back to departments"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-lg font-bold text-[#172B40]">{activeDept.name}</h2>
              <p className="text-xs text-[#64748B]">
                Head: {activeDept.headName} · {activeDept.employeeCount} Employees · {activeDept.totalTasks} Tasks
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-[#F3F6FA] p-1 rounded-xl border border-[#E2E8F0]">
            {[
              { id: 'overview', label: 'Overview' },
              { id: 'employees', label: 'Team Members' },
              { id: 'tasks', label: 'Department Tasks' },
              { id: 'reports', label: 'Reports' },
              { id: 'blockers', label: 'Blockers' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setDeptTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  deptTab === tab.id ? 'bg-[#14283F] text-white' : 'text-[#64748B] hover:text-[#172B40]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {deptTab === 'overview' && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
              <div className="text-xs text-[#64748B]">Total Tasks</div>
              <div className="text-2xl font-bold text-[#172B40] mt-1">{activeDept.totalTasks}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
              <div className="text-xs text-[#64748B]">Completed</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">{activeDept.completed}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
              <div className="text-xs text-[#64748B]">Pending</div>
              <div className="text-2xl font-bold text-amber-700 mt-1">{activeDept.pending}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
              <div className="text-xs text-[#64748B]">Overdue</div>
              <div className="text-2xl font-bold text-rose-700 mt-1">{activeDept.overdue}</div>
            </div>
          </div>
        )}

        {deptTab === 'employees' && (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Employee</th>
                    <th className="px-4 py-3 font-semibold">Designation</th>
                    <th className="px-4 py-3 font-semibold">Assigned Tasks</th>
                    <th className="px-4 py-3 font-semibold">Completed</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {activeDept.employees.map((emp) => {
                    const empId = emp.id || emp.employeeId || emp.uid;
                    const empTasks = activeDept.tasks.filter(
                      (t) => t.assigneeId === empId || t.assignedTo === empId
                    );
                    const empDone = empTasks.filter((t) => isDone(t.status)).length;
                    return (
                      <tr key={empId} className="hover:bg-[#F3F6FA]/60">
                        <td className="px-4 py-3 font-semibold text-[#172B40]">{emp.name || emp.employeeName}</td>
                        <td className="px-4 py-3 text-[#64748B]">{emp.role || emp.designation}</td>
                        <td className="px-4 py-3">{empTasks.length}</td>
                        <td className="px-4 py-3 text-emerald-700 font-semibold">{empDone}</td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => onSelectEmployeeReport?.(emp)}
                            className="text-[#087F8C] font-semibold hover:underline"
                          >
                            View Work Report
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {deptTab === 'tasks' && (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Task</th>
                    <th className="px-4 py-3 font-semibold">Assignee</th>
                    <th className="px-4 py-3 font-semibold">Due Date</th>
                    <th className="px-4 py-3 font-semibold">Priority</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {activeDept.tasks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-[#64748B]">
                        No tasks in this department.
                      </td>
                    </tr>
                  ) : (
                    activeDept.tasks.map((t) => (
                      <tr key={t.id} className="hover:bg-[#F3F6FA]/60">
                        <td className="px-4 py-3 font-semibold text-[#172B40]">{t.title}</td>
                        <td className="px-4 py-3 text-[#64748B]">{t.assigneeName || 'Unassigned'}</td>
                        <td className="px-4 py-3 text-[#64748B]">{t.dueDate?.slice(0, 10) || '—'}</td>
                        <td className="px-4 py-3">{t.priority || 'Medium'}</td>
                        <td className="px-4 py-3 capitalize">{t.status || 'todo'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {deptTab === 'reports' && (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
            {activeDept.reports.length === 0 ? (
              <p className="text-xs text-[#64748B]">No reports submitted for this department yet.</p>
            ) : (
              <div className="space-y-2.5">
                {activeDept.reports.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-[#F3F6FA] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#172B40]">
                        {r.periodType || 'Daily'} Report · {r.periodKey || r.date || 'Current'}
                      </div>
                      <div className="text-[#64748B]">Submitted by {r.submittedByName || 'Manager'}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-[#E2E8F0] font-semibold capitalize">
                      {r.status || 'submitted'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {deptTab === 'blockers' && (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
            {activeDept.tasks.filter((t) => String(t.status || '').toLowerCase() === 'blocked').length === 0 ? (
              <p className="text-xs text-[#64748B]">No active blockers in this department.</p>
            ) : (
              <ul className="space-y-2">
                {activeDept.tasks
                  .filter((t) => String(t.status || '').toLowerCase() === 'blocked')
                  .map((t) => (
                    <li key={t.id} className="p-3 rounded-xl bg-rose-50 text-xs text-rose-900">
                      <div className="font-semibold">{t.title}</div>
                      <div className="text-rose-700 mt-0.5">{t.assigneeName || 'Unassigned'}</div>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#64748B]">
          Company-wide departmental overview. Click any department to drill down into team members, tasks, and reports.
        </p>
        <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1">
          <button
            onClick={() => setViewMode('cards')}
            className={`p-1.5 rounded-lg ${viewMode === 'cards' ? 'bg-[#14283F] text-white' : 'text-[#64748B]'}`}
            aria-label="Cards view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`p-1.5 rounded-lg ${viewMode === 'table' ? 'bg-[#14283F] text-white' : 'text-[#64748B]'}`}
            aria-label="Table view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {deptSummaries.map((d) => (
            <button
              key={d.id}
              onClick={() => setSelectedDeptId(d.id)}
              className="text-left bg-white border border-[#E2E8F0] rounded-2xl p-5 hover:border-[#087F8C]/50 hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#172B40]">{d.name}</span>
                <ChevronRight className="w-4 h-4 text-[#64748B]" />
              </div>
              <div className="text-xs text-[#64748B] mt-1">Head: {d.headName}</div>
              <div className="grid grid-cols-4 gap-2 mt-4 text-center text-xs">
                <div className="bg-[#F3F6FA] rounded-xl p-2">
                  <div className="font-bold text-[#172B40]">{d.employeeCount}</div>
                  <div className="text-[10px] text-[#64748B]">Staff</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2">
                  <div className="font-bold text-[#172B40]">{d.totalTasks}</div>
                  <div className="text-[10px] text-[#64748B]">Tasks</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2">
                  <div className="font-bold text-emerald-700">{d.completed}</div>
                  <div className="text-[10px] text-[#64748B]">Done</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2">
                  <div className="font-bold text-rose-600">{d.overdue}</div>
                  <div className="text-[10px] text-[#64748B]">Overdue</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F6FA] text-[#64748B] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Head</th>
                  <th className="px-4 py-3 font-semibold">Employees</th>
                  <th className="px-4 py-3 font-semibold">Tasks</th>
                  <th className="px-4 py-3 font-semibold">Completed</th>
                  <th className="px-4 py-3 font-semibold">Overdue</th>
                  <th className="px-4 py-3 font-semibold">Blockers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {deptSummaries.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedDeptId(d.id)}
                    className="hover:bg-[#F3F6FA]/60 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-semibold text-[#172B40]">{d.name}</td>
                    <td className="px-4 py-3 text-[#64748B]">{d.headName}</td>
                    <td className="px-4 py-3">{d.employeeCount}</td>
                    <td className="px-4 py-3">{d.totalTasks}</td>
                    <td className="px-4 py-3 text-emerald-700 font-semibold">{d.completed}</td>
                    <td className="px-4 py-3 text-rose-600 font-semibold">{d.overdue}</td>
                    <td className="px-4 py-3">{d.blockers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function GMDepartmentHeadsView({ employees = [], tasks = [], reports = [] }) {
  const [selectedHead, setSelectedHead] = useState(null);
  const todayStr = getTodayDateString();

  const heads = useMemo(() => {
    const specs = [
      { title: 'CSO', roles: ['cso', 'chief sales officer'], deptIds: ['sales', 'marketing'] },
      { title: 'Operations Manager', roles: ['operations manager', 'operations head'], deptIds: ['operations', 'warehouse', 'transportation', 'service', 'inventory', 'purchase'] },
      { title: 'CFO', roles: ['cfo', 'chief finance officer'], deptIds: ['finance'] }
    ];
    return specs.map((s) => {
      const emp = employees.find((e) => s.roles.includes(String(e.role || e.designation || '').toLowerCase()));
      const teamTasks = tasks.filter((t) =>
        s.deptIds.includes(String(t.departmentId || t.department || '').toLowerCase())
      );
      const completed = teamTasks.filter((t) => isDone(t.status)).length;
      const overdue = teamTasks.filter(
        (t) => !isDone(t.status) && t.dueDate && t.dueDate.slice(0, 10) < todayStr
      ).length;
      const pendingReports = reports.filter(
        (r) =>
          s.deptIds.includes(String(r.departmentId || r.department || '').toLowerCase()) &&
          ['submitted', 'under_review'].includes(String(r.status || '').toLowerCase())
      ).length;
      return {
        key: s.title,
        name: emp?.name || emp?.employeeName || `${s.title} (Unassigned)`,
        designation: emp?.role || s.title,
        department: s.deptIds[0].toUpperCase(),
        directReports: employees.filter((e) =>
          s.deptIds.includes(String(e.departmentId || e.department || '').toLowerCase())
        ).length,
        completionRate: teamTasks.length ? Math.round((completed / teamTasks.length) * 100) : 0,
        pendingReports,
        overdue,
        teamTasks
      };
    });
  }, [employees, tasks, reports, todayStr]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {heads.map((h) => (
          <div key={h.key} className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#14283F] text-white font-bold flex items-center justify-center">
                  {h.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-bold text-[#172B40]">{h.name}</div>
                  <div className="text-xs text-[#64748B]">{h.designation} · {h.department}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 mt-4 text-xs">
                <div className="bg-[#F3F6FA] rounded-xl p-2.5">
                  <div className="font-bold text-[#172B40]">{h.directReports}</div>
                  <div className="text-[#64748B]">Team Size</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2.5">
                  <div className="font-bold text-emerald-700">{h.completionRate}%</div>
                  <div className="text-[#64748B]">Completion</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2.5">
                  <div className="font-bold text-indigo-700">{h.pendingReports}</div>
                  <div className="text-[#64748B]">Pending Reports</div>
                </div>
                <div className="bg-[#F3F6FA] rounded-xl p-2.5">
                  <div className="font-bold text-rose-600">{h.overdue}</div>
                  <div className="text-[#64748B]">Overdue Tasks</div>
                </div>
              </div>
            </div>
            <button
              onClick={() => setSelectedHead(h)}
              className="mt-4 w-full py-2 rounded-xl border border-[#E2E8F0] hover:bg-[#14283F] hover:text-white text-xs font-semibold transition-colors"
            >
              Open Management Profile
            </button>
          </div>
        ))}
      </div>

      {selectedHead && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#172B40]">{selectedHead.name} — Team Tasks</h3>
            <button onClick={() => setSelectedHead(null)} className="text-xs text-[#64748B] hover:text-[#172B40]">
              Close
            </button>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {selectedHead.teamTasks.slice(0, 12).map((t) => (
              <div key={t.id} className="p-2.5 rounded-xl bg-[#F3F6FA] flex justify-between text-xs">
                <span className="font-medium text-[#172B40]">{t.title}</span>
                <span className="text-[#64748B] capitalize">{t.status || 'todo'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function GMOrgStructureView() {
  const entries = Object.entries(ORG_TREE);
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
      <h3 className="text-sm font-bold text-[#172B40] mb-4 flex items-center gap-2">
        <Network className="w-4 h-4 text-[#087F8C]" /> STARK STEEL DOORS — Master Organization Tree
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {entries.map(([role, node]) => (
          <div key={role} className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F3F6FA]/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#172B40]">{role}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[#64748B]">
                L{node.level} · {node.department}
              </span>
            </div>
            <div className="text-[11px] text-[#64748B] mt-1.5">
              Direct reports: {node.children?.length ? node.children.join(', ') : 'Frontline / Leaf'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
