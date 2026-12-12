import React, { useState, useMemo } from 'react';
import {
  ShieldCheck, Users, Play, RotateCcw, CheckCircle2, XCircle,
  UserCheck, Layers, BarChart2
} from 'lucide-react';
import { MASTER_DEPARTMENTS, MASTER_DESIGNATIONS } from './orgStructure';
import { getScope, getReportingLevel, getVisibleUserIds, resolveTaskApproverId, canApproveTask } from './permissions';
import { calculateEmployeeTaskReport } from './utils/taskReportEngine';
import { getTodayDateString, getDateOffset } from './dateUtils';

function buildIsolatedTestEmployees() {
  const byDesId = new Map();
  const list = MASTER_DESIGNATIONS.map((des, idx) => {
    const emp = {
      id: `test_emp_${des.id}`,
      uid: `test_uid_${des.id}`,
      employeeId: `TEST-${100 + idx}`,
      fullName: `Test ${des.title}`,
      name: `Test ${des.title}`,
      email: `test.${des.id}@starkdoors.local`,
      role: des.title,
      designation: des.title,
      designationId: des.id,
      department: des.departmentId,
      departmentId: des.departmentId,
      reportingManagerId: null,
      status: 'active',
      isTestAccount: true
    };
    byDesId.set(des.id, emp);
    return emp;
  });

  // Wire reportingManagerId from MASTER_DESIGNATIONS
  MASTER_DESIGNATIONS.forEach((des) => {
    if (des.reportsToDesignationId && byDesId.has(des.reportsToDesignationId)) {
      const emp = byDesId.get(des.id);
      emp.reportingManagerId = byDesId.get(des.reportsToDesignationId).id;
    }
  });

  return list;
}

export default function TestingCenterView({ onSimulateEmployee }) {
  const todayStr = getTodayDateString();
  const [testEmployees, setTestEmployees] = useState(() => buildIsolatedTestEmployees());
  const [selectedEmpId, setSelectedEmpId] = useState(testEmployees[0]?.id || '');
  const [testResults, setTestResults] = useState([]);

  const selectedEmployee = useMemo(
    () => testEmployees.find((e) => e.id === selectedEmpId) || testEmployees[0],
    [testEmployees, selectedEmpId]
  );

  const runAutomatedSuite = () => {
    const results = [];
    const addResult = (name, passed, detail = '') => results.push({ name, passed, detail });

    const md = testEmployees.find((e) => e.role === 'Managing Director');
    const cso = testEmployees.find((e) => e.role === 'CSO');
    const asm = testEmployees.find((e) => e.role === 'ASM');
    const sc = testEmployees.find((e) => e.role === 'Sales Coordinator');
    const driver = testEmployees.find((e) => e.role === 'Driver');

    const isolatedTasks = [
      {
        id: 'test_t1',
        title: 'Test Sales Follow-up',
        assignedToId: sc?.id,
        taskDate: todayStr,
        deadlineDate: todayStr,
        status: 'Completed',
        completedAt: `${todayStr}T10:00:00`,
        department: 'sales'
      },
      {
        id: 'test_t2',
        title: 'Test Overdue Delivery',
        assignedToId: driver?.id,
        taskDate: getDateOffset(-3),
        deadlineDate: getDateOffset(-1),
        status: 'In Progress',
        department: 'transportation'
      }
    ];

    // 1. Employee Report Calculation
    const scReport = calculateEmployeeTaskReport(isolatedTasks, sc, todayStr, todayStr, todayStr);
    addResult('Daily Task Report Calculation', scReport.metrics.completed === 1 && scReport.metrics.completionRate === 100);

    // 2. Overdue & Carried-Forward
    const drvReport = calculateEmployeeTaskReport(isolatedTasks, driver, todayStr, todayStr, todayStr);
    addResult('Overdue & Carried-Forward Detection', drvReport.metrics.overdue === 1 && drvReport.metrics.carriedForward === 1);

    // 3. Employee Isolation
    const scVisible = getVisibleUserIds(sc, testEmployees);
    addResult('Employee Isolation (SELF scope)', !scVisible.includes(driver?.id));

    // 4. Manager Downline Visibility
    const csoVisible = getVisibleUserIds(cso, testEmployees);
    addResult('Executive Downline Visibility (CSO)', csoVisible.includes(sc?.id) && !csoVisible.includes(driver?.id));

    // 5. Approval Routing & Anti-Self-Approval
    const approverId = resolveTaskApproverId({ id: 'test_t1', assignedToId: sc?.id, status: 'Pending Review' }, testEmployees);
    addResult('Reporting-Manager Approval Routing', approverId === asm?.id);
    addResult('Anti-Self-Approval Enforcement', !canApproveTask(sc, { id: 'test_t1', assignedToId: sc?.id }, testEmployees));

    // 6. MD Company Scope
    addResult('MD Company-Wide Scope', getScope(md) === 'company' && getReportingLevel(md) === 5);

    setTestResults(results);
  };

  const passedCount = testResults.filter((r) => r.passed).length;
  const failedCount = testResults.filter((r) => !r.passed).length;

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#14283F]" />
            <h1 className="text-xl font-bold text-[#172B40]">Developer Testing Center</h1>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
              ISOLATED TEST ENV
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Route: <code>/dev/testing-center</code> · Test every designation, reporting level, and task-driven report without touching production data.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={runAutomatedSuite}
            className="h-9 px-4 rounded-xl bg-[#14283F] hover:bg-[#1D3854] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#D6B45C]" />
            <span>Run Automated Suite</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTestEmployees(buildIsolatedTestEmployees());
              setTestResults([]);
            }}
            className="h-9 px-3 rounded-xl border border-[#E2E8F0] hover:bg-[#F3F6FA] text-xs font-semibold text-[#172B40] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Test Data</span>
          </button>
        </div>
      </div>

      {/* Testing Progress Dashboard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
          <span className="text-[11px] font-semibold text-[#64748B]">Total Designations</span>
          <p className="text-xl font-bold text-[#172B40] mt-1">{MASTER_DESIGNATIONS.length}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
          <span className="text-[11px] font-semibold text-[#64748B]">Test Accounts Ready</span>
          <p className="text-xl font-bold text-[#14283F] mt-1">{testEmployees.length}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
          <span className="text-[11px] font-semibold text-[#64748B]">Tests Passed</span>
          <p className="text-xl font-bold text-emerald-700 mt-1">{passedCount}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0]">
          <span className="text-[11px] font-semibold text-[#64748B]">Tests Failed</span>
          <p className="text-xl font-bold text-rose-700 mt-1">{failedCount}</p>
        </div>
      </div>

      {/* Employee Selector & Inspector */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#172B40]">Select Isolated Test Employee</h2>
            <p className="text-xs text-[#64748B]">Inspect identity, reporting manager, level, and launch their UI experience</p>
          </div>
          {onSimulateEmployee && selectedEmployee && (
            <button
              type="button"
              onClick={() => onSimulateEmployee(selectedEmployee)}
              className="px-4 py-2 rounded-xl bg-[#14283F] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#D6B45C]" />
              <span>Simulate {selectedEmployee.role}</span>
            </button>
          )}
        </div>

        <select
          value={selectedEmpId}
          onChange={(e) => setSelectedEmpId(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] text-xs font-semibold text-[#172B40]"
        >
          {testEmployees.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.employeeId} · {emp.fullName} ({emp.department}) — Level {getReportingLevel(emp)}
            </option>
          ))}
        </select>

        {selectedEmployee && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0]">
              <span className="text-[#64748B]">Designation & Dept</span>
              <p className="font-bold text-[#172B40] mt-0.5">
                {selectedEmployee.role} ({selectedEmployee.department})
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0]">
              <span className="text-[#64748B]">Reporting Level & Scope</span>
              <p className="font-bold text-[#14283F] mt-0.5">
                Level {getReportingLevel(selectedEmployee)} · {getScope(selectedEmployee).toUpperCase()}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0]">
              <span className="text-[#64748B]">Reporting Manager</span>
              <p className="font-bold text-[#172B40] mt-0.5">
                {testEmployees.find((m) => m.id === selectedEmployee.reportingManagerId)?.fullName || 'Top of Chain'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Automated Test Results */}
      {testResults.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs space-y-3">
          <h2 className="text-sm font-bold text-[#172B40]">Automated Verification Results</h2>
          <div className="space-y-2">
            {testResults.map((res, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-xl bg-[#F3F6FA] border border-[#E2E8F0] text-xs"
              >
                <span className="font-semibold text-[#172B40]">{res.name}</span>
                {res.passed ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                    <CheckCircle2 className="w-4 h-4" /> PASS
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                    <XCircle className="w-4 h-4" /> FAIL
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
