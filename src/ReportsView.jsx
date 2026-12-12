import React, { useState, useMemo } from 'react';
import {
  Download, Calendar, CheckCircle2, TrendingUp,
  BarChart2, ChevronDown, ChevronRight, AlertTriangle,
  Layers, UserCheck, X
} from 'lucide-react';
import { TASK_STATUSES } from './rbac';
import { getTodayDateString, getDateOffset, isTodayLogWindowOpen } from './dateUtils';
import { COMPANY_DEPARTMENTS } from './orgTree';
import { getScope, SCOPES, normalizeRoleName, getReportingLevel, getVisibleUserIds } from './permissions';
import { DEPARTMENT_REPORTING_SPECS } from './config/departmentReportingSpecs';
import { getDesignationReportFields } from './config/designationReportForms';

export default function ReportsView({ tasks = [], employees = [], currentUser }) {
  const todayStr = getTodayDateString();
  const [period, setPeriod] = useState('today'); // 'today' | 'week' | 'month'
  const [expandedSpecId, setExpandedSpecId] = useState(null);
  const [selectedSpecDrawer, setSelectedSpecDrawer] = useState(null);
  const [dailyFormValues, setDailyFormValues] = useState({});
  const [dailySubmitted, setDailySubmitted] = useState(false);

  const isTodayOpen = isTodayLogWindowOpen();
  const designationFields = useMemo(() => getDesignationReportFields(currentUser?.role), [currentUser]);

  const userRole = normalizeRoleName(currentUser?.role || '');
  const userDept = (currentUser?.department || '').toLowerCase();
  const isFinanceManager =
    userRole === 'Accounts Manager' ||
    userRole === 'Finance Manager' ||
    userRole === 'CFO' ||
    userDept === 'finance' ||
    userDept === 'accounts';
  const scope = getScope(currentUser);
  const reportingLevel = getReportingLevel(currentUser);

  const reportingManager = useMemo(() => {
    const mgrId = currentUser?.reportingManagerId || currentUser?.reportsTo;
    if (!mgrId) return null;
    return employees.find(
      (e) => String(e.id || e.uid || e.employeeId) === String(mgrId)
    );
  }, [employees, currentUser]);

  const { startDate, endDate } = useMemo(() => {
    if (period === 'today') return { startDate: todayStr, endDate: todayStr };
    if (period === 'week') return { startDate: getDateOffset(-7), endDate: todayStr };
    return { startDate: getDateOffset(-30), endDate: todayStr };
  }, [period, todayStr]);

  // Filter tasks by date and authorized scope
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const taskDate = (t.taskDate || t.deadlineDate || t.createdAt || '').slice(0, 10);
      const inDate = !taskDate || (taskDate >= startDate && taskDate <= endDate);
      if (!inDate) return false;

      if (isFinanceManager && scope !== SCOPES.COMPANY) {
        const d = (t.department || t.departmentId || '').toLowerCase();
        return d === 'finance' || d === 'accounts' || t.taskType === 'Payment verification';
      }

      return true;
    });
  }, [tasks, startDate, endDate, isFinanceManager, scope]);

  // Overall KPIs
  const total = filteredTasks.length;
  const completed = filteredTasks.filter(
    (t) => t.status === TASK_STATUSES.COMPLETED || t.status === 'Completed'
  ).length;
  const overdue = filteredTasks.filter(
    (t) =>
      t.status !== TASK_STATUSES.COMPLETED &&
      t.status !== 'Completed' &&
      t.deadlineDate &&
      t.deadlineDate < todayStr
  ).length;
  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Department Breakdown
  const deptBreakdown = useMemo(() => {
    return COMPANY_DEPARTMENTS.map((d) => {
      const dTasks = filteredTasks.filter((t) => {
        const dept = (t.department || t.departmentName || t.departmentId || '').toLowerCase();
        return dept.includes(d.id.toLowerCase()) || dept.includes(d.name.toLowerCase());
      });
      const dTotal = dTasks.length;
      const dDone = dTasks.filter(
        (t) => t.status === TASK_STATUSES.COMPLETED || t.status === 'Completed'
      ).length;
      const dRate = dTotal > 0 ? Math.round((dDone / dTotal) * 100) : 0;
      return {
        ...d,
        total: dTotal,
        done: dDone,
        rate: dRate
      };
    });
  }, [filteredTasks]);

  // Scoped Department-wise Key Reports
  const visibleSpecs = useMemo(() => {
    if (scope === SCOPES.COMPANY) return DEPARTMENT_REPORTING_SPECS;
    if (isFinanceManager) {
      return DEPARTMENT_REPORTING_SPECS.filter((s) => s.deptKey === 'finance');
    }
    return DEPARTMENT_REPORTING_SPECS.filter(
      (s) => !userDept || s.deptKey === userDept || s.role.toLowerCase().includes(userRole.toLowerCase())
    );
  }, [scope, isFinanceManager, userDept, userRole]);

  const handleExport = () => {
    const csvRows = [
      ['Reporting Period', `${startDate} to ${endDate}`],
      ['Department / Activity', 'Total Tasks', 'Completed', 'Throughput Rate'],
      ...deptBreakdown.map((d) => [d.name, d.total, d.done, `${d.rate}%`])
    ];

    const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `StarkSteel_${isFinanceManager ? 'Finance' : 'Corporate'}_Report_${period}_${todayStr}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* 1. CORPORATE REPORTING HEADER */}
      <div className="bg-white rounded-2xl border border-[#E4EAE6] p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[#18251E] tracking-tight">
              Corporate Reporting & Analytics
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#05331F] text-[#D6B45C] border border-[#05331F]">
              Level {reportingLevel}
            </span>
          </div>
          <p className="text-xs text-[#748078]">
            STARK STEEL DOORS – Organizational Performance & Reporting Framework
          </p>
          <div className="flex items-center gap-3 flex-wrap text-xs text-[#18251E] pt-1">
            <span>
              <strong>{currentUser?.fullName || currentUser?.name || 'Employee'}</strong> ({userRole || 'Staff'})
            </span>
            <span className="text-[#748078]">•</span>
            <span className="capitalize text-[#748078]">{currentUser?.department || 'Operations'}</span>
            {reportingManager && (
              <>
                <span className="text-[#748078]">•</span>
                <span className="text-[#748078]">
                  Reports to: <strong className="text-[#18251E]">{reportingManager.fullName || reportingManager.name}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleExport}
            className="h-10 px-4 rounded-xl bg-[#05331F] hover:bg-[#174D37] text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer shadow-xs"
          >
            <Download className="w-4 h-4 text-[#D6B45C]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 3. REPORTING FREQUENCY SELECTOR */}
      <div className="bg-white rounded-2xl border border-[#E4EAE6] p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E4EAE6] pb-3">
          <div className="inline-flex p-1 bg-[#F8FAF9] border border-[#E4EAE6] rounded-xl self-start">
            {[
              { id: 'today', label: 'DAILY' },
              { id: 'week', label: 'WEEKLY' },
              { id: 'month', label: 'MONTHLY' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold tracking-wide transition cursor-pointer ${
                  period === tab.id
                    ? 'bg-[#05331F] text-white shadow-2xs'
                    : 'text-[#748078] hover:text-[#18251E]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-[#748078]">
            <Calendar className="w-4 h-4 text-[#05331F]" />
            <span>
              Period: <strong className="text-[#18251E]">{startDate}</strong> to{' '}
              <strong className="text-[#18251E]">{endDate}</strong>
            </span>
            {period === 'today' && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                Cutoff: 11:59 PM IST
              </span>
            )}
          </div>
        </div>

        {/* KPI Summary Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E4EAE6]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#748078]">Total Logged Tasks</span>
              <Layers className="w-4 h-4 text-[#05331F]" />
            </div>
            <p className="text-xl font-bold text-[#18251E] mt-1">{total}</p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E4EAE6]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#748078]">Completed Tasks</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xl font-bold text-[#05331F] mt-1">{completed}</p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E4EAE6]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#748078]">Overdue Tasks</span>
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            </div>
            <p className="text-xl font-bold text-rose-700 mt-1">{overdue}</p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E4EAE6]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#748078]">Throughput Rate</span>
              <TrendingUp className="w-4 h-4 text-[#D6B45C]" />
            </div>
            <p className="text-xl font-bold text-[#18251E] mt-1">{rate}%</p>
          </div>
        </div>
      </div>

      {/* LEVEL 1: INDIVIDUAL DESIGNATION-BASED DAILY REPORT */}
      {reportingLevel === 1 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!isTodayOpen) return;
            setDailySubmitted(true);
          }}
          className="bg-white rounded-2xl border border-[#E4EAE6] p-5 shadow-2xs space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E4EAE6] pb-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#18251E]">
                My Daily Report · {userRole || 'Team Member'}
              </h2>
              <p className="text-xs text-[#748078]">
                Designation-specific daily work entry ({todayStr})
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                dailySubmitted
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : isTodayOpen
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {dailySubmitted ? 'Submitted' : isTodayOpen ? 'Open until 11:59 PM IST' : 'Locked (11:59 PM IST Cutoff)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {designationFields.map((field) => (
              <div key={field}>
                <label className="block font-semibold text-[#18251E] mb-1">{field}</label>
                <input
                  type="text"
                  disabled={!isTodayOpen || dailySubmitted}
                  placeholder={`Enter ${field.toLowerCase()}...`}
                  value={dailyFormValues[field] || ''}
                  onChange={(e) =>
                    setDailyFormValues((prev) => ({ ...prev, [field]: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] focus:bg-white focus:outline-none focus:border-[#05331F] disabled:opacity-60"
                />
              </div>
            ))}
          </div>

          {!dailySubmitted && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={!isTodayOpen}
                className="px-5 py-2.5 rounded-xl bg-[#05331F] hover:bg-[#174D37] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Daily Report
              </button>
            </div>
          )}
        </form>
      )}

      {/* 4. DEPARTMENT-WISE KEY REPORTS TABLE (Managers & Executives Only) */}
      {reportingLevel >= 2 && (
      <div className="bg-white rounded-2xl border border-[#E4EAE6] shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E4EAE6] flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#18251E]">
              Department-wise Key Reports
            </h2>
            <p className="text-xs text-[#748078] mt-0.5">
              Live task throughput paired with STARK STEEL Daily, Weekly & Monthly reporting specifications
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F8FAF9] border-b border-[#E4EAE6] text-[#748078] font-semibold text-[11px]">
              <tr>
                <th className="py-3 px-4">Department / Role</th>
                <th className="py-3 px-4">Daily Report</th>
                <th className="py-3 px-4">Weekly Report</th>
                <th className="py-3 px-4">Monthly Report</th>
                <th className="py-3 px-4">Live Task Status</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EAE6]">
              {visibleSpecs.map((spec) => {
                const deptStat = deptBreakdown.find((d) => d.id === spec.deptKey) || {
                  total: 0,
                  done: 0,
                  rate: 0
                };
                const isExpanded = expandedSpecId === spec.id;

                return (
                  <React.Fragment key={spec.id}>
                    <tr className="hover:bg-[#F8FAF9] transition">
                      <td className="py-3 px-4 font-bold text-[#18251E]">{spec.role}</td>
                      <td className="py-3 px-4 text-[#748078]">{spec.daily.join(', ')}</td>
                      <td className="py-3 px-4 text-[#748078]">{spec.weekly.join(', ')}</td>
                      <td className="py-3 px-4 text-[#748078]">{spec.monthly.join(', ')}</td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#05331F] border border-emerald-200 font-semibold whitespace-nowrap">
                          {deptStat.done}/{deptStat.total} tasks ({deptStat.rate}%)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setExpandedSpecId(isExpanded ? null : spec.id)}
                          className="px-2.5 py-1 rounded-lg border border-[#E4EAE6] hover:bg-white text-[#05331F] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{isExpanded ? 'Hide' : 'View'}</span>
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-[#F8FAF9]">
                        <td colSpan={6} className="px-4 py-3 text-xs text-[#748078]">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span>
                              External ERP / Billing / Attendance figures:{' '}
                              <strong className="text-[#18251E]">Not configured</strong> (live Firestore task metrics shown above).
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedSpecDrawer({ ...spec, deptStat })}
                              className="text-[#05331F] font-semibold hover:underline cursor-pointer self-start sm:self-auto"
                            >
                              Open structured report view →
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* 5. DEPARTMENT PERFORMANCE ANALYTICS (Managers & Executives Only) */}
      {reportingLevel >= 2 && (
      <div className="bg-white rounded-2xl border border-[#E4EAE6] p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#18251E]">
              Department Performance Analytics
            </h2>
            <p className="text-xs text-[#748078]">
              Live task throughput percentage by department ({period === 'today' ? 'Daily' : period === 'week' ? 'Weekly' : 'Monthly'})
            </p>
          </div>
          <BarChart2 className="w-5 h-5 text-[#05331F]" />
        </div>

        <div className="space-y-3">
          {deptBreakdown.map((dept) => (
            <div key={dept.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#18251E]">{dept.name}</span>
                <span className="text-[#748078]">
                  {dept.done}/{dept.total} tasks (<strong className="text-[#05331F]">{dept.rate}%</strong>)
                </span>
              </div>
              <div className="w-full h-2 bg-[#F8FAF9] rounded-full overflow-hidden border border-[#E4EAE6]">
                <div
                  className="h-full bg-[#05331F] rounded-full transition-all duration-300"
                  style={{ width: `${dept.rate}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* REPORT DETAIL DRAWER */}
      {selectedSpecDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full p-6 shadow-2xl border-l border-[#E4EAE6] flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4EAE6] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#18251E]">{selectedSpecDrawer.role}</h3>
                  <p className="text-xs text-[#748078]">
                    Period: {startDate} to {endDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSpecDrawer(null)}
                  aria-label="Close report detail"
                  className="p-1.5 rounded-lg text-[#748078] hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E4EAE6] text-xs space-y-1">
                <p className="font-semibold text-[#18251E]">Live Firestore Task Summary</p>
                <p className="text-[#748078]">
                  Completed: <strong>{selectedSpecDrawer.deptStat.done}</strong> of{' '}
                  <strong>{selectedSpecDrawer.deptStat.total}</strong> ({selectedSpecDrawer.deptStat.rate}%)
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-bold text-[#05331F] uppercase text-[11px]">Daily Requirements</p>
                  <ul className="list-disc pl-5 mt-1 text-[#748078] space-y-0.5">
                    {selectedSpecDrawer.daily.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-bold text-[#05331F] uppercase text-[11px]">Weekly Requirements</p>
                  <ul className="list-disc pl-5 mt-1 text-[#748078] space-y-0.5">
                    {selectedSpecDrawer.weekly.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-bold text-[#05331F] uppercase text-[11px]">Monthly Requirements</p>
                  <ul className="list-disc pl-5 mt-1 text-[#748078] space-y-0.5">
                    {selectedSpecDrawer.monthly.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedSpecDrawer(null)}
              className="mt-6 w-full py-2.5 rounded-xl bg-[#05331F] text-white text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
