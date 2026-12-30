import React, { useState, useMemo, useRef } from 'react';
import { 
  Building2, Users, Briefcase, Plus, Upload, CheckCircle2, 
  Trash2, Edit, ChevronRight, Search, Filter, Shield, UserCheck, 
  FileSpreadsheet, MoreHorizontal, KeyRound, AlertCircle, Check, 
  X, Loader2, Download, ArrowDownRight, Network, Archive, RefreshCw,
  GitBranch, Save, Layers, Box
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { canManageEmployees, canManageOrgStructure, can, PERMISSIONS, isCompanyHead, COMPANY_HEAD_ROLES } from './permissions';
import { COMPANY_DEPARTMENTS, ORG_TREE, getRoleLevel } from './orgTree';
import { useDepartments } from './useDepartments';
import { writeAuditLog, subscribeToOrgSettings, updateOrgSettings, subscribeToDoorCatalog, saveDoorModel, deleteDoorModel } from './firestoreService';
import { STARK_DOOR_CATALOG } from './doorCatalog';
import EditDoorModelModal from './EditDoorModelModal';
import { apiCreateEmployee, apiSetEmployeeStatus, apiResetEmployeePassword } from './firebase';
import EditEmployeeModal from './EditEmployeeModal';
import EditDesignationModal from './EditDesignationModal';
import EditDepartmentModal from './EditDepartmentModal';
import EmployeeCard from './EmployeeCard';
import EmployeeToolbar from './EmployeeToolbar';
import EmployeeProfileDrawer from './EmployeeProfileDrawer';
import HierarchyTree from './HierarchyTree';
import DepartmentCard from './DepartmentCard';
import DesignationsTable from './DesignationsTable';
import { collection, doc, onSnapshot, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useToast } from './ToastContext';

export default function OrganizationManagementView({ 
  departments = [], 
  designations = [], 
  employees = [], 
  currentUser,
  onOpenAddEmployee,
  onEmployeeAdded,
  onEmployeeUpdated,
  onEmployeeDeleted,
  onDesignationUpdated,
  initialTab = 'directory'
}) {
  // Tabs: 'directory' | 'hierarchy' | 'depts' | 'designations'
  const [activeOrgTab, setActiveOrgTab] = useState(initialTab);

  // Search & Filter state for Directory
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('all');

  // Pagination state (24 cards per page)
  const [visibleCount, setVisibleCount] = useState(24);

  // Profile Drawer state
  const [profileDrawerEmployee, setProfileDrawerEmployee] = useState(null);

  // Modals state
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [editingDesignation, setEditingDesignation] = useState(null);
  const [isAddDesignationOpen, setIsAddDesignationOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [isAddDepartmentOpen, setIsAddDepartmentOpen] = useState(false);
  const [pendingUsers, setPendingUsers] = useState([]);

  React.useEffect(() => {
    return onSnapshot(collection(db, 'users'), (snap) => {
      const empEmails = new Set(employees.map((e) => String(e.email || '').trim().toLowerCase()).filter(Boolean));
      const empIds = new Set(employees.flatMap((e) => [e.id, e.uid]).filter(Boolean));
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((u) => {
          const email = String(u.email || '').trim().toLowerCase();
          const inEmp = empIds.has(u.id) || (email && empEmails.has(email));
          return !inEmp && !u.hrApproved && !u.role;
        });
      setPendingUsers(list);
    });
  }, [employees]);

  // Bulk Import state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importErrors, setImportErrors] = useState([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importedCredentialsSheet, setImportedCredentialsSheet] = useState(null);
  const [hasDownloadedCredentials, setHasDownloadedCredentials] = useState(false);

  // Dynamic Order Chain Settings State
  const [orgSettings, setOrgSettings] = useState({});
  const [selectedAccountsAssigneeId, setSelectedAccountsAssigneeId] = useState('');
  const [selectedQcAssigneeId, setSelectedQcAssigneeId] = useState('');
  const [selectedTnQcAssigneeId, setSelectedTnQcAssigneeId] = useState('');
  const [selectedTransportAssigneeId, setSelectedTransportAssigneeId] = useState('');
  const [selectedFinalDispatchAssigneeId, setSelectedFinalDispatchAssigneeId] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Door Catalog & Models State
  const [doorCatalogData, setDoorCatalogData] = useState([]);
  const [isAddDoorModelOpen, setIsAddDoorModelOpen] = useState(false);
  const [editingDoorModel, setEditingDoorModel] = useState(null);
  const [doorCategoryFilter, setDoorCategoryFilter] = useState('all');
  const [doorSearchTerm, setDoorSearchTerm] = useState('');

  // Modern Toast Context
  const { showToast, confirm } = useToast();

  const deptHook = useDepartments();
  const allDepartments = deptHook.allDepartments;
  const activeDepartments = deptHook.departments;

  const isHR = can(currentUser, PERMISSIONS.EMPLOYEE_VIEW);
  const canManageOrg = canManageOrgStructure(currentUser);
  const isDirectorOps = (currentUser?.role || '').toLowerCase().includes('director operations') || isCompanyHead(currentUser);
  const canManageDoors = isHR || canManageOrg || isDirectorOps;
  const currentUserId = currentUser?.id || currentUser?.uid || currentUser?.employeeId;

  // Subscribe to live org settings
  React.useEffect(() => {
    const unsub = subscribeToOrgSettings((settings) => {
      setOrgSettings(settings || {});
      if (settings?.accountsAssigneeId) setSelectedAccountsAssigneeId(settings.accountsAssigneeId);
      if (settings?.qcAssigneeId || settings?.warehouseAssigneeId) {
        setSelectedQcAssigneeId(settings.qcAssigneeId || settings.warehouseAssigneeId);
      }
      if (settings?.qcTnAssigneeId) {
        setSelectedTnQcAssigneeId(settings.qcTnAssigneeId);
      }
      if (settings?.transportAssigneeId) setSelectedTransportAssigneeId(settings.transportAssigneeId);
      if (settings?.finalDispatchAssigneeId) setSelectedFinalDispatchAssigneeId(settings.finalDispatchAssigneeId);
    });
    return () => unsub();
  }, []);

  // Subscribe to live door models (fallback to STARK_DOOR_CATALOG)
  React.useEffect(() => {
    const unsub = subscribeToDoorCatalog((models) => {
      if (models && models.length > 0) {
        // Merge catalog with factory defaults if some are not yet in Firestore
        const map = new Map();
        STARK_DOOR_CATALOG.forEach(item => map.set(item.model, item));
        models.forEach(item => map.set(item.model, item));
        setDoorCatalogData(Array.from(map.values()));
      } else {
        setDoorCatalogData(STARK_DOOR_CATALOG);
      }
    });
    return () => unsub();
  }, []);

  // Filter staff by department for routing selector
  const financeStaff = useMemo(() => {
    return employees.filter(e => {
      const d = (e.department || e.departmentId || '').toLowerCase();
      const r = (e.role || e.designation || '').toLowerCase();
      return (d === 'finance' || d === 'accounts' || r.includes('account'));
    });
  }, [employees]);

  const qcStaff = useMemo(() => {
    return employees.filter(e => {
      const d = (e.department || e.departmentId || '').toLowerCase();
      const r = (e.role || e.designation || '').toLowerCase();
      return d.includes('qc') || d.includes('quality') || r.includes('qc') || r.includes('quality');
    });
  }, [employees]);

  const transportStaff = useMemo(() => {
    return employees.filter(e => {
      const d = (e.department || e.departmentId || '').toLowerCase();
      const r = (e.role || e.designation || '').toLowerCase();
      return r.includes('transport manager') || r.includes('transport coordinator');
    });
  }, [employees]);

  const handleSaveRoutingSettings = async (e) => {
    e?.preventDefault();
    setIsSavingSettings(true);
    try {
      const accEmp = employees.find(emp => (emp.id || emp.uid || emp.employeeId) === selectedAccountsAssigneeId);
      const qcEmp = employees.find(emp => (emp.id || emp.uid || emp.employeeId) === selectedQcAssigneeId);
      const tnQcEmp = employees.find(emp => (emp.id || emp.uid || emp.employeeId) === selectedTnQcAssigneeId);
      const trEmp = employees.find(emp => (emp.id || emp.uid || emp.employeeId) === selectedTransportAssigneeId);
      const fdEmp = employees.find(emp => (emp.id || emp.uid || emp.employeeId) === selectedFinalDispatchAssigneeId);

      const updates = {};
      if (selectedAccountsAssigneeId) {
        updates.accountsAssigneeId = selectedAccountsAssigneeId;
        updates.accountsAssigneeName = accEmp ? (accEmp.fullName || accEmp.name) : 'Accounts Manager';
      }
      if (selectedQcAssigneeId) {
        updates.qcAssigneeId = selectedQcAssigneeId;
        updates.qcAssigneeName = qcEmp ? (qcEmp.fullName || qcEmp.name) : 'QC In-charge';
      }
      if (selectedTnQcAssigneeId) {
        updates.qcTnAssigneeId = selectedTnQcAssigneeId;
        updates.qcTnAssigneeName = tnQcEmp ? (tnQcEmp.fullName || tnQcEmp.name) : 'QC In-charge';
      }
      if (selectedTransportAssigneeId) {
        updates.transportAssigneeId = selectedTransportAssigneeId;
        updates.transportAssigneeName = trEmp ? (trEmp.fullName || trEmp.name) : 'Transport Manager';
      }
      if (selectedFinalDispatchAssigneeId) {
        updates.finalDispatchAssigneeId = selectedFinalDispatchAssigneeId;
        updates.finalDispatchAssigneeName = fdEmp ? (fdEmp.fullName || fdEmp.name) : 'Accounts Final Dispatch';
      }

      await updateOrgSettings(updates, currentUser);
      showToast('Order chain routing settings updated successfully!', 'success');
    } catch (err) {
      console.error('Failed to update routing settings:', err);
      showToast('Failed to save settings: ' + err.message, 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Filtered employees for directory
  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const mName = (emp.fullName || emp.name || '').toLowerCase().includes(q);
        const mEmail = (emp.email || '').toLowerCase().includes(q);
        const mEmpId = (emp.employeeId || '').toLowerCase().includes(q);
        const mRole = (emp.role || emp.designation || '').toLowerCase().includes(q);
        if (!mName && !mEmail && !mEmpId && !mRole) return false;
      }

      if (selectedDeptFilter !== 'all') {
        const empDept = (emp.department || emp.departmentId || '').toLowerCase();
        const target = selectedDeptFilter.toLowerCase();
        if (empDept !== target) {
          const empRole = (emp.role || emp.designation || '').toLowerCase();
          const branchMatch =
            (target === 'warehouse' && /warehouse|loading|dispatch/.test(empRole)) ||
            (target === 'transportation' && /transport|driver|delivery/.test(empRole)) ||
            (target === 'service' && /service|technician/.test(empRole)) ||
            (target === 'inventory' && /inventory|storekeeper/.test(empRole)) ||
            (target === 'purchase' && /purchase/.test(empRole)) ||
            (target === 'qc' && /\bqc\b|quality/.test(empRole));
          if (!branchMatch) return false;
        }
      }

      if (selectedStatusFilter !== 'all') {
        const empStatus = (emp.status || emp.employmentStatus || 'active').toLowerCase();
        if (empStatus !== selectedStatusFilter.toLowerCase()) return false;
      }

      return true;
    });
  }, [employees, searchTerm, selectedDeptFilter, selectedStatusFilter]);

  // Visible paginated slice
  const paginatedEmployees = useMemo(() => {
    return filteredEmployees.slice(0, visibleCount);
  }, [filteredEmployees, visibleCount]);

  // Toggle Employee Status (Activate / Deactivate)
  const handleToggleEmployeeStatus = async (emp) => {
    const curStatus = emp.status || emp.employmentStatus || 'active';
    const nextStatus = curStatus === 'active' ? 'inactive' : 'active';
    const requiredPerm = nextStatus === 'inactive' ? PERMISSIONS.EMPLOYEE_DEACTIVATE : PERMISSIONS.EMPLOYEE_ACTIVATE;

    // Check count of active company heads if attempting to deactivate a company head
    const targetIsCompanyHead = isCompanyHead(emp);
    const activeHeadCount = employees.filter(e => 
      isCompanyHead(e) && (e.status || e.employmentStatus || 'active').toLowerCase() !== 'inactive'
    ).length;

    if (nextStatus === 'inactive' && targetIsCompanyHead && activeHeadCount <= 1) {
      showToast('Safety Rule: The system must always keep at least one active company head. Cannot deactivate the last company head.', 'error');
      return;
    }

    if (!can(currentUser, requiredPerm, { ...emp, activeCompanyHeadsCount: activeHeadCount })) {
      showToast(`Permission denied: You are not authorized to ${nextStatus === 'inactive' ? 'deactivate' : 'activate'} this user.`, 'error');
      return;
    }

    // Special modal / prompt for deactivating another company head
    let auditReason = `Status changed to ${nextStatus}`;
    if (targetIsCompanyHead && nextStatus === 'inactive') {
      const reasonInput = prompt(`DEACTIVATING COMPANY HEAD (${emp.fullName || emp.name}): Please enter an operational justification/reason for the audit log:`);
      if (!reasonInput || !reasonInput.trim()) {
        showToast('Action cancelled: Reason is strictly required when altering a company head account.', 'warning');
        return;
      }
      auditReason = reasonInput.trim();
    }

    const confirmed = await confirm({
      title: `${nextStatus === 'inactive' ? 'Deactivate' : 'Activate'} Employee`,
      message: `Are you sure you want to ${nextStatus === 'inactive' ? 'deactivate' : 'activate'} ${emp.fullName || emp.name}?${targetIsCompanyHead ? ' (COMPANY HEAD ACCOUNT)' : ''}`,
      confirmText: nextStatus === 'inactive' ? 'Deactivate' : 'Activate',
      type: nextStatus === 'inactive' ? 'danger' : 'info'
    });
    if (!confirmed) return;

    try {
      await apiSetEmployeeStatus({ uid: emp.id, status: nextStatus });
      await updateDoc(doc(db, 'users', emp.id), { status: nextStatus, employmentStatus: nextStatus });
      
      // Write audit log
      await writeAuditLog({
        actorId: currentUserId,
        action: nextStatus === 'inactive' ? 'EMPLOYEE_DEACTIVATE' : 'EMPLOYEE_ACTIVATE',
        targetId: emp.id,
        before: { status: curStatus, role: emp.role },
        after: { status: nextStatus, role: emp.role },
        reason: auditReason
      });

      if (onEmployeeUpdated) {
        onEmployeeUpdated({ ...emp, status: nextStatus, employmentStatus: nextStatus });
      }
      showToast(`Employee ${nextStatus === 'inactive' ? 'deactivated' : 'activated'} successfully.`, 'success');
    } catch (err) {
      console.error('Status toggle error:', err);
      showToast(err.message || 'Failed to update employee status.', 'error');
    }
  };

  const [resetPwdEmp, setResetPwdEmp] = useState(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [resetPwdSaving, setResetPwdSaving] = useState(false);

  // Quick Password Reset Modal
  const handleQuickResetPassword = (emp) => {
    if (!can(currentUser, PERMISSIONS.EMPLOYEE_RESET_PASSWORD, emp)) {
      showToast('Permission denied: You cannot reset password for this user.', 'error');
      return;
    }
    setResetPwdEmp(emp);
    setResetPwdValue('');
  };

  const submitResetPassword = async (e) => {
    e.preventDefault();
    if (!resetPwdEmp) return;
    if (resetPwdValue.length < 8) {
      showToast('Password must be at least 8 characters long.', 'warning');
      return;
    }
    setResetPwdSaving(true);
    const emp = resetPwdEmp;
    const newPwd = resetPwdValue;

    try {
      await updateDoc(doc(db, 'employees', emp.id), {
        password: newPwd,
        mustChangePassword: true,
        updatedAt: new Date().toISOString()
      });

      // Write audit log
      await writeAuditLog({
        actorId: currentUserId,
        action: 'EMPLOYEE_RESET_PASSWORD',
        targetId: emp.id,
        before: null,
        after: { passwordReset: true },
        reason: 'Password reset via directory quick action'
      });

      showToast('Password reset successfully. User must change it on login.', 'success');
      setResetPwdEmp(null);
      setResetPwdValue('');
    } catch (err) {
      console.error('Reset password error:', err);
      showToast(err.message || 'Failed to reset password.', 'error');
    } finally {
      setResetPwdSaving(false);
    }
  };

  // Save / Update Department in Firestore
  const handleSaveDepartment = async (deptData) => {
    await setDoc(doc(db, 'departments', deptData.id), deptData, { merge: true });
    showToast(`Department "${deptData.name}" saved successfully.`, 'success');
  };

  // Archive Department (A department with active employees cannot be deleted, only archived)
  const handleArchiveDepartment = async (dept) => {
    const activeMemberCount = employees.filter(e => {
      const eDept = (e.department || e.departmentId || '').toLowerCase();
      const eStatus = (e.status || e.employmentStatus || 'active').toLowerCase();
      return eDept === dept.id.toLowerCase() && eStatus !== 'inactive';
    }).length;

    // Strict Director Operations check: cannot archive if active employees exist
    if (!can(currentUser, PERMISSIONS.DEPARTMENT_ARCHIVE, { ...dept, activeEmployeesCount: activeMemberCount })) {
      showToast(`Restriction: Department "${dept.name}" cannot be archived because it still has ${activeMemberCount} active employees.`, 'error');
      return;
    }

    if (activeMemberCount > 0 && dept.status !== 'archived') {
      const confirmed = await confirm({
        title: 'Archive Department',
        message: `"${dept.name}" has ${activeMemberCount} assigned employees. It cannot be deleted, but it will be archived. Proceed?`,
        confirmText: 'Archive Department',
        type: 'warning'
      });
      if (!confirmed) return;
    }

    const nextStatus = dept.status === 'archived' ? 'active' : 'archived';
    await updateDoc(doc(db, 'departments', dept.id), { status: nextStatus });

    // Write audit log
    await writeAuditLog({
      actorId: currentUserId,
      action: 'DEPARTMENT_ARCHIVE',
      targetId: dept.id,
      before: { status: dept.status || 'active' },
      after: { status: nextStatus },
      reason: `Department status changed to ${nextStatus}`
    });

    showToast(`Department "${dept.name}" ${nextStatus === 'archived' ? 'archived' : 'activated'}.`, 'success');
  };

  // Save / Update Designation in Firestore
  const handleSaveDesignation = async (desData) => {
    await setDoc(doc(db, 'designations', desData.id), desData, { merge: true });
    if (onDesignationUpdated) onDesignationUpdated(desData);
    showToast(`Designation "${desData.title}" saved successfully.`, 'success');
  };

  // Excel / CSV File Read & Validation
  const handleImportFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rawJson = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        const validatedRows = [];
        const existingEmails = new Set(employees.map(u => (u.email || '').toLowerCase()));

        rawJson.forEach((row, idx) => {
          const rowNum = idx + 2;
          const name = (row['Full Name'] || row['Name'] || row['fullName'] || '').toString().trim();
          const email = (row['Email'] || row['Work Email'] || row['email'] || '').toString().trim().toLowerCase();
          const empId = (row['Employee ID'] || row['employeeId'] || row['ID'] || `EMP-${1000 + idx}`).toString().trim();
          const dept = (row['Department'] || row['department'] || 'operations').toString().trim().toLowerCase();
          const desig = (row['Designation'] || row['designation'] || row['Role'] || 'Staff').toString().trim();
          const phone = (row['Phone'] || row['phone'] || '').toString().trim();

          const errors = [];
          if (!name) errors.push('Missing Name');
          if (!email || !email.includes('@')) errors.push('Invalid Email');
          if (existingEmails.has(email)) errors.push('Duplicate Email');

          validatedRows.push({
            rowNum,
            name,
            email,
            empId,
            department: dept,
            designation: desig,
            phone,
            isValid: errors.length === 0,
            error: errors.join(', ')
          });
        });

        setImportRows(validatedRows);
      } catch (err) {
        showToast('Failed to parse Excel file: ' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Execute Bulk Import of Valid Rows via Cloud Function
  const handleExecuteBulkImport = async () => {
    const validRows = importRows.filter(r => r.isValid);
    if (validRows.length === 0) {
      showToast('No valid rows found to import.', 'warning');
      return;
    }

    setIsImporting(true);
    const credentialsToExport = [];

    for (const r of validRows) {
      const generatedPwd = `Stark@${Math.floor(100000 + Math.random() * 900000)}`;
      try {
        await apiCreateEmployee({
          employeeId: r.empId,
          fullName: r.name,
          email: r.email,
          phone: r.phone,
          department: r.department,
          designation: r.designation,
          role: r.designation,
          status: 'active',
          password: generatedPwd,
          mustChangePassword: true
        });

        credentialsToExport.push({
          'Employee ID': r.empId,
          'Full Name': r.name,
          'Work Email': r.email,
          'Initial Password': generatedPwd,
          'Department': r.department,
          'Designation': r.designation
        });
      } catch (err) {
        console.warn(`Failed to import row ${r.rowNum} (${r.email}):`, err.message);
      }
    }

    setIsImporting(false);
    setIsImportModalOpen(false);

    if (credentialsToExport.length > 0) {
      setImportedCredentialsSheet(credentialsToExport);
      setHasDownloadedCredentials(false);
      showToast(`Successfully imported ${credentialsToExport.length} employees.`);
    }
  };

  // Download Generated Credentials Sheet
  const downloadCredentialsSheet = () => {
    if (!importedCredentialsSheet) return;
    const ws = XLSX.utils.json_to_sheet(importedCredentialsSheet);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Credentials');
    XLSX.writeFile(wb, 'Stark_Imported_Credentials.xlsx');
    setHasDownloadedCredentials(true);
    showToast('Credentials sheet downloaded.');
  };

  // Download Template
  const downloadTemplate = () => {
    const templateData = [
      { 'Full Name': 'Suresh Kumar', 'Work Email': 'suresh@starkdoors.com', 'Employee ID': 'EMP-180', 'Department': 'sales', 'Designation': 'Sales Coordinator', 'Phone': '+91 99000 00180' },
      { 'Full Name': 'Pooja Nair', 'Work Email': 'pooja@starkdoors.com', 'Employee ID': 'EMP-181', 'Department': 'operations', 'Designation': 'Loading Staff', 'Phone': '+91 99000 00181' }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'EmployeeTemplate');
    XLSX.writeFile(wb, 'Stark_Employee_Import_Template.xlsx');
  };

  // Reset Filters
  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedDeptFilter('all');
    setSelectedStatusFilter('all');
    setVisibleCount(24);
  };

  // Navigate to Directory from Department card
  const handleFilterByDepartment = (deptId) => {
    setSelectedDeptFilter(deptId);
    setActiveOrgTab('directory');
  };

  // Navigate to Directory from Designation table
  const handleFilterByDesignation = (desigTitle) => {
    setSearchTerm(desigTitle);
    setActiveOrgTab('directory');
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 font-sans">
      
      {/* 1. PAGE HEADER & TABS (hidden on standalone Order Chain Routing page) */}
      {initialTab !== 'order_routing' && (
      <>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Corporate Directory & Hierarchy
            </h1>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {employees.length} Employees
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Departmental structures, verified corporate users, designations, and live reporting lines.
          </p>
        </div>

        {/* Right Actions (Role-gated for HR & Leadership) */}
        {isHR && (
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="h-10 px-4 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 shadow-2xs focus-visible:ring-2 focus-visible:ring-emerald-500/40 w-full sm:w-auto"
            >
              <FileSpreadsheet className="w-[18px] h-[18px] text-slate-500" strokeWidth={1.75} />
              <span>Import Excel / CSV</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddEmployee}
              className="h-10 px-5 rounded-xl bg-[#14283F] hover:bg-[#0a4a2f] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 shadow-2xs focus-visible:ring-2 focus-visible:ring-emerald-500/40 w-full sm:w-auto"
            >
              <Plus className="w-[18px] h-[18px] text-emerald-300" strokeWidth={2} />
              <span>Add Employee</span>
            </button>
          </div>
        )}
      </div>

      {/* Bulk Credentials Banner (Under header, dismissal requires download) */}
      {importedCredentialsSheet && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <h3 className="font-semibold text-xs text-emerald-950">Bulk Import Complete</h3>
              <p className="text-xs text-emerald-800">
                Download generated credentials sheet now. Plain passwords cannot be retrieved later.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={downloadCredentialsSheet}
              className="h-9 px-3.5 rounded-lg bg-[#14283F] text-white text-xs font-semibold hover:bg-[#0a4a2f] flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <Download className="w-4 h-4" />
              <span>Download generated passwords</span>
            </button>

            {hasDownloadedCredentials && (
              <button
                type="button"
                onClick={() => setImportedCredentialsSheet(null)}
                aria-label="Dismiss banner"
                className="p-1.5 text-emerald-800 hover:text-emerald-950 rounded-lg hover:bg-emerald-100"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. TABS (Underline style inside a single bottom border, sticky) */}
      <div className="border-b border-slate-200 sticky top-0 bg-slate-50/95 backdrop-blur-xs z-20">
        <div 
          role="tablist" 
          className="flex items-center gap-8 overflow-x-auto no-scrollbar"
        >
          {[
            { id: 'directory', label: 'Employee Directory', icon: Users, count: filteredEmployees.length },
            { id: 'hierarchy', label: 'Hierarchy Tree', icon: Network },
            { id: 'depts', label: 'Departments', icon: Building2, count: allDepartments.length },
            { id: 'designations', label: 'Designations', icon: Briefcase, count: designations.length },
            { id: 'approvals', label: 'Login Approvals', icon: Shield, count: pendingUsers.length }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeOrgTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setActiveOrgTab(tab.id)}
                className={`flex items-center gap-2 py-3 text-sm transition-colors relative whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'text-[#14283F] font-semibold border-b-2 border-emerald-600'
                    : 'text-slate-500 hover:text-slate-900 border-b-2 border-transparent'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    isActive ? 'bg-emerald-100 text-[#14283F]' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. TAB CONTENT */}
      
      </>
      )}

      {/* TAB: LOGIN APPROVALS */}
      {activeOrgTab === 'approvals' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pending Login Approvals</h3>
              <p className="text-xs text-slate-500">Outside accounts waiting for HR approval to access the system.</p>
            </div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              {pendingUsers.length} Pending
            </span>
          </div>
          {pendingUsers.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No accounts waiting for HR approval.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingUsers.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{u.fullName || u.name || u.email || u.id}</span>
                    {u.email && <span className="ml-2 text-slate-600">({u.email})</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => updateDoc(doc(db, 'users', u.id), { hrApproved: true, role: 'Employee' })}
                    className="rounded-lg bg-[#05331F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#07472b] cursor-pointer"
                  >
                    Approve Access
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: EMPLOYEE DIRECTORY */}
      {pendingUsers.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
          <h3 className="text-xs font-bold text-amber-900">
            Pending Login Approvals ({pendingUsers.length})
          </h3>
          <div className="divide-y divide-amber-200/60">
            {pendingUsers.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <span className="font-bold text-slate-900">{u.fullName || u.name || u.email || u.id}</span>
                  {u.email && <span className="ml-2 text-slate-600">({u.email})</span>}
                </div>
                <button
                  type="button"
                  onClick={() => updateDoc(doc(db, 'users', u.id), { hrApproved: true, role: 'Employee' })}
                  className="rounded-lg bg-[#05331F] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#07472b] cursor-pointer"
                >
                  Approve Access
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {activeOrgTab === 'directory' && (
        <div role="tabpanel" className="space-y-6">
          
          {/* Toolbar */}
          <EmployeeToolbar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            departmentFilter={selectedDeptFilter}
            onDepartmentFilterChange={setSelectedDeptFilter}
            statusFilter={selectedStatusFilter}
            onStatusFilterChange={setSelectedStatusFilter}
            departments={(() => {
              const map = new Map();
              (activeDepartments || []).forEach((d) => {
                if (d?.id) map.set(String(d.id).toLowerCase(), d);
              });
              (employees || []).forEach((e) => {
                const raw = String(e.departmentId || e.department || '').trim();
                if (!raw) return;
                const key = raw.toLowerCase();
                if (!map.has(key)) {
                  map.set(key, { id: raw, name: raw });
                }
              });
              return Array.from(map.values());
            })()}
            totalCount={employees.length}
            filteredCount={filteredEmployees.length}
            onResetFilters={handleResetFilters}
          />

          {/* Directory Cards Grid */}
          {filteredEmployees.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                <Users className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <h3 className="font-semibold text-sm text-slate-900">No employees match your filters</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Try searching with a different term, changing department, or reset filters.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {paginatedEmployees.map(emp => (
                  <EmployeeCard
                    key={emp.id || emp.employeeId}
                    employee={emp}
                    isMe={(emp.id || emp.employeeId) === currentUserId}
                    isHR={isHR}
                    currentUser={currentUser}
                    onSelect={(e) => setProfileDrawerEmployee(e)}
                    onEdit={(e) => setEditingEmployee(e)}
                    onResetPassword={handleQuickResetPassword}
                    onToggleStatus={handleToggleEmployeeStatus}
                  />
                ))}
              </div>

              {/* Load more pagination */}
              {filteredEmployees.length > visibleCount && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount(prev => prev + 24)}
                    className="h-10 px-5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors shadow-2xs"
                  >
                    Load more ({filteredEmployees.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* TAB 2: HIERARCHY TREE */}
      {activeOrgTab === 'hierarchy' && (
        <div role="tabpanel">
          <HierarchyTree
            employees={employees}
            currentUserId={currentUserId}
            onSelectEmployee={(e) => setProfileDrawerEmployee(e)}
          />
        </div>
      )}

      {/* TAB 3: DEPARTMENTS */}
      {activeOrgTab === 'depts' && (
        <div role="tabpanel" className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Corporate Divisions & Departments
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Departments with active employees can only be archived to preserve operational integrity.
              </p>
            </div>

            {canManageOrg && (
              <button
                type="button"
                onClick={() => setIsAddDepartmentOpen(true)}
                className="h-10 px-4 bg-[#14283F] hover:bg-[#0a4a2f] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Department</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {allDepartments.map(dept => {
              const assignedMembers = employees.filter(e => 
                (e.department || e.departmentId || '').toLowerCase() === dept.id.toLowerCase()
              );
              return (
                <DepartmentCard
                  key={dept.id}
                  department={dept}
                  assignedCount={assignedMembers.length}
                  totalEmployeesCount={employees.length}
                  employees={employees}
                  canManageOrg={canManageOrg}
                  onSelect={handleFilterByDepartment}
                  onArchive={handleArchiveDepartment}
                  onEdit={() => setEditingDepartment(dept)}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: DESIGNATIONS */}
      {activeOrgTab === 'designations' && (
        <div role="tabpanel" className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Corporate Designations & Level Mapping
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Designations placed in org hierarchy preserving salary and task assignment bands.
              </p>
            </div>

            {canManageOrg && (
              <button
                type="button"
                onClick={() => setIsAddDesignationOpen(true)}
                className="h-10 px-4 bg-[#14283F] hover:bg-[#0a4a2f] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Designation</span>
              </button>
            )}
          </div>

          <DesignationsTable
            designations={designations}
            employees={employees}
            departments={allDepartments}
            canManageOrg={canManageOrg}
            onSelectDesignation={handleFilterByDesignation}
            onEditDesignation={(des) => setEditingDesignation(des)}
          />
        </div>
      )}

      {/* TAB 5: ORDER CHAIN ROUTING (HR & Management Configuration) */}
      {activeOrgTab === 'order_routing' && (isHR || canManageOrg) && (
        <div role="tabpanel" className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dealer Order & Dispatch Chain Routing
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure Accounts, QC, and Transport assignees. All stages run automatically when Sales books an order.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {[
              ['Stage 1', 'Sales Books Order', 'Creates dealerBookings (Booked)'],
              ['Stage 2', 'Accounts Desk', 'Payment / token verification'],
              ['Stage 3', 'QC Desk (Parallel)', 'Kerala & Tamil Nadu inspection'],
              ['Stage 4', 'Transport Desk', 'Route planning & driver assignment'],
              ['Stage 5', 'Loading & Dispatch', 'QC marks Loaded → Accounts Dispatched'],
            ].map(([st, title, desc]) => (
              <div key={st} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#05331F]">{st}</span>
                <p className="mt-0.5 font-bold text-slate-900">{title}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{desc}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6">
            <form onSubmit={handleSaveRoutingSettings} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                
                {/* 1. Accounts & Payment Verification Stage */}
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">
                      1
                    </span>
                    <h3 className="font-bold text-slate-900 text-xs">
                      Accounts Desk (Stage 2: Payment Verification)
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    The designated officer who receives the advance payment token / bank credit verification task for newly booked orders.
                  </p>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Designated Finance Officer *
                    </label>
                    <select
                      value={selectedAccountsAssigneeId}
                      onChange={(e) => setSelectedAccountsAssigneeId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-800 focus:outline-none focus:border-[#14283F]"
                    >
                      <option value="">-- Auto Select Department Head --</option>
                      {financeStaff.map(emp => {
                        const eid = emp.id || emp.uid || emp.employeeId;
                        return (
                          <option key={eid} value={eid}>
                            {emp.fullName || emp.name} ({emp.role || emp.designation} · ID: {emp.employeeId || emp.id})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* 2. Quality Inspection Stage */}
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xs">
                      2
                    </span>
                    <h3 className="font-bold text-slate-900 text-xs">
                      QC Desk (Stage 3: Quality Inspection)
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Receives the order at booking time for quality inspection, in parallel with Accounts verification. Transport waits for both sign-offs before dispatch.
                  </p>
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Kerala — QC In-charge / Supervisor
                      </label>
                      <select
                        value={selectedQcAssigneeId}
                        onChange={(e) => setSelectedQcAssigneeId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-800 focus:outline-none focus:border-[#14283F]"
                      >
                        <option value="">-- Auto Select QC Lead --</option>
                        {qcStaff.map(emp => {
                          const eid = emp.id || emp.uid || emp.employeeId;
                          return (
                            <option key={eid} value={eid}>
                              {emp.fullName || emp.name} ({emp.role || emp.designation} · ID: {emp.employeeId || emp.id})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Tamil Nadu — QC In-charge / Supervisor
                      </label>
                      <select
                        value={selectedTnQcAssigneeId}
                        onChange={(e) => setSelectedTnQcAssigneeId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-800 focus:outline-none focus:border-[#14283F]"
                      >
                        <option value="">-- Auto Select QC Lead --</option>
                        {qcStaff.map(emp => {
                          const eid = emp.id || emp.uid || emp.employeeId;
                          return (
                            <option key={eid} value={eid}>
                              {emp.fullName || emp.name} ({emp.role || emp.designation} · ID: {emp.employeeId || emp.id})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 3. Transportation & Dispatch Stage */}
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xs">
                      3
                    </span>
                    <h3 className="font-bold text-slate-900 text-xs">
                      Transport Desk (Stage 4: Vehicle Delivery)
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Receives the transport task at booking time; dispatch stays locked until Accounts clears payment and QC signs off.
                  </p>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Transport Manager / Coordinator
                    </label>
                    <select
                      value={selectedTransportAssigneeId}
                      onChange={(e) => setSelectedTransportAssigneeId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-800 focus:outline-none focus:border-[#14283F]"
                    >
                      <option value="">-- Auto Select Department Head --</option>
                      {transportStaff.map(emp => {
                        const eid = emp.id || emp.uid || emp.employeeId;
                        return (
                          <option key={eid} value={eid}>
                            {emp.fullName || emp.name} ({emp.role || emp.designation} · ID: {emp.employeeId || emp.id})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* 4. Loading & Dispatch (Accounts Dispatched) */}
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                      4
                    </span>
                    <h3 className="font-bold text-slate-900 text-xs">
                      Accounts Dispatch (Stage 5: Dispatched)
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    The designated Accounts officer who marks the order as Dispatched after QC marks it Loaded.
                  </p>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Accounts Dispatch Officer
                    </label>
                    <select
                      value={selectedFinalDispatchAssigneeId}
                      onChange={(e) => setSelectedFinalDispatchAssigneeId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-800 focus:outline-none focus:border-[#14283F]"
                    >
                      <option value="">-- Auto Select Department Head --</option>
                      {financeStaff.map(emp => {
                        const eid = emp.id || emp.uid || emp.employeeId;
                        return (
                          <option key={eid} value={eid}>
                            {emp.fullName || emp.name} ({emp.role || emp.designation} · ID: {emp.employeeId || emp.id})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Changes take effect immediately for all subsequent dealer door bookings logged by sales personnel.
                </span>
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="px-5 py-2.5 rounded-xl bg-[#14283F] hover:bg-[#0a4a2f] text-white font-semibold text-xs flex items-center gap-2 transition disabled:opacity-50 shadow-2xs"
                >
                  {isSavingSettings ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Save Routing Configuration</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 6: DOOR CATALOG & MODELS MASTER DATA (HR & Director Operations) */}
      {activeOrgTab === 'doors' && canManageDoors && (
        <div role="tabpanel" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <span>STARK Door Models & Specifications Master</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#14283F] font-bold">
                  {doorCatalogData.length} Models
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage factory production door models, categories, and size variants used in dealer bookings and order processing.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setEditingDoorModel(null);
                  setIsAddDoorModelOpen(true);
                }}
                className="h-10 px-4 bg-[#14283F] hover:bg-[#0a4a2f] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
              >
                <Plus className="w-4 h-4 text-emerald-300" />
                <span>Add Door Model</span>
              </button>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center gap-3 justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search models (e.g. SRK 001, SRK 504)..."
                value={doorSearchTerm}
                onChange={(e) => setDoorSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-[#14283F]"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-medium text-slate-500 shrink-0">Category:</span>
              <select
                value={doorCategoryFilter}
                onChange={(e) => setDoorCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:border-[#14283F]"
              >
                <option value="all">All Categories</option>
                <option value="Standard Series">Standard Series</option>
                <option value="Luxury Series">Luxury Series</option>
                <option value="Standard Series (90mm Series)">Standard Series (90mm Series)</option>
              </select>
            </div>
          </div>

          {/* Door Models Table / Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {doorCatalogData
              .filter(d => {
                const matchesCat = doorCategoryFilter === 'all' || d.category === doorCategoryFilter;
                const matchesSearch = !doorSearchTerm.trim() || 
                  (d.model || '').toLowerCase().includes(doorSearchTerm.toLowerCase()) ||
                  (d.variants || []).some(v => (v.size || '').toLowerCase().includes(doorSearchTerm.toLowerCase()));
                return matchesCat && matchesSearch;
              })
              .map((door) => {
                const continueCount = (door.variants || []).filter(v => v.status === 'CONTINUE').length;
                const stopCount = (door.variants || []).filter(v => v.status === 'STOP').length;

                return (
                  <div
                    key={door.model}
                    className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs hover:shadow-xs transition flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#14283F] flex items-center justify-center font-bold text-sm">
                            <Box className="w-5 h-5 text-emerald-800" />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-900 text-sm">
                              {door.model}
                            </h3>
                            <span className="inline-block text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md mt-0.5">
                              {door.category}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingDoorModel(door);
                            setIsAddDoorModelOpen(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                          title="Edit door model & variants"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      </div>

                      {door.description && (
                        <p className="text-[11px] text-slate-500 mt-2 line-clamp-2">
                          {door.description}
                        </p>
                      )}

                      {/* Variants Summary */}
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1.5">
                          <span className="font-semibold">Variants ({door.variants?.length || 0})</span>
                          <span className="text-[10px]">
                            <span className="text-emerald-700 font-bold">{continueCount} Active</span>
                            {stopCount > 0 && <span className="text-rose-600 font-bold ml-1.5">{stopCount} Stopped</span>}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto pr-1">
                          {(door.variants || []).slice(0, 5).map((v, idx) => (
                            <span
                              key={idx}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                                v.status === 'CONTINUE'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-rose-50 text-rose-700 line-through'
                              }`}
                            >
                              {v.size}
                            </span>
                          ))}
                          {(door.variants || []).length > 5 && (
                            <span className="px-1.5 py-0.5 text-[10px] text-slate-400 font-semibold">
                              +{(door.variants || []).length - 5} more
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-50 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">
                        Status: <strong className="text-slate-700">{door.status || 'Active'}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDoorModel(door);
                          setIsAddDoorModelOpen(true);
                        }}
                        className="text-emerald-700 hover:text-emerald-900 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <span>Configure</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* PROFILE SLIDE-OVER DRAWER */}
      <EmployeeProfileDrawer
        isOpen={Boolean(profileDrawerEmployee)}
        onClose={() => setProfileDrawerEmployee(null)}
        employee={profileDrawerEmployee}
        currentUser={currentUser}
        reportingManager={employees.find(e => 
          String(e.id || e.employeeId) === String(profileDrawerEmployee?.reportsTo || profileDrawerEmployee?.reportingManagerId)
        )}
        isMe={(profileDrawerEmployee?.id || profileDrawerEmployee?.employeeId) === currentUserId}
        isHR={isHR}
        onEdit={(e) => {
          setEditingEmployee(e);
        }}
        onResetPassword={handleQuickResetPassword}
        onToggleStatus={handleToggleEmployeeStatus}
      />

      {/* MODAL 1: Edit Employee */}
      <EditEmployeeModal
        isOpen={Boolean(editingEmployee)}
        onClose={() => setEditingEmployee(null)}
        employee={editingEmployee}
        departments={allDepartments}
        designations={designations}
        existingUsers={employees}
        currentUser={currentUser}
        onEmployeeUpdated={(updated) => {
          setProfileDrawerEmployee(previous => previous && String(previous.id || previous.employeeId) === String(updated.id || updated.employeeId) ? { ...previous, ...updated } : previous);
          if (onEmployeeUpdated) onEmployeeUpdated(updated);
          showToast('Employee profile updated successfully.');
        }}
        onEmployeeDeleted={(delId) => {
          if (onEmployeeDeleted) onEmployeeDeleted(delId);
        }}
      />

      {/* MODAL 2: Add / Edit Designation */}
      {(isAddDesignationOpen || editingDesignation) && (
        <EditDesignationModal
          isOpen={Boolean(isAddDesignationOpen || editingDesignation)}
          onClose={() => {
            setIsAddDesignationOpen(false);
            setEditingDesignation(null);
          }}
          designation={editingDesignation}
          departments={allDepartments}
          designations={designations}
          onDesignationSaved={handleSaveDesignation}
        />
      )}

      {/* MODAL 3: Add / Edit Department */}
      {(isAddDepartmentOpen || editingDepartment) && (
        <EditDepartmentModal
          isOpen={Boolean(isAddDepartmentOpen || editingDepartment)}
          onClose={() => {
            setIsAddDepartmentOpen(false);
            setEditingDepartment(null);
          }}
          department={editingDepartment}
          onDepartmentSaved={handleSaveDepartment}
        />
      )}

      {/* MODAL 4: Bulk Excel / CSV Import */}
      {isImportModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setIsImportModalOpen(false)}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold">
                  <FileSpreadsheet className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="font-semibold text-base text-slate-900">Bulk Import Employees</h3>
                  <p className="text-xs text-slate-500">Upload a spreadsheet to batch create enterprise accounts.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 text-xs">
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleImportFileChange}
                className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#14283F] file:text-white hover:file:bg-[#0a4a2f] file:cursor-pointer"
              />
              <button
                type="button"
                onClick={downloadTemplate}
                className="text-xs text-emerald-700 font-semibold underline flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Sample Template</span>
              </button>
            </div>

            {/* Preview Table */}
            {importRows.length > 0 && (
              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl overflow-x-auto text-xs">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3">Email</th>
                      <th className="py-2 px-3">Dept</th>
                      <th className="py-2 px-3">Designation</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importRows.map(r => (
                      <tr key={r.rowNum} className={r.isValid ? 'bg-white' : 'bg-red-50/50'}>
                        <td className="py-2 px-3 font-mono">{r.rowNum}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{r.name}</td>
                        <td className="py-2 px-3 font-mono">{r.email}</td>
                        <td className="py-2 px-3 uppercase">{r.department}</td>
                        <td className="py-2 px-3">{r.designation}</td>
                        <td className="py-2 px-3">
                          {r.isValid ? (
                            <span className="text-emerald-700 font-medium flex items-center gap-1">
                              <Check className="w-3 h-3" /> Ready
                            </span>
                          ) : (
                            <span className="text-red-600 font-medium">{r.error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
              <span className="text-slate-500">
                Ready to import: <strong className="text-slate-900">{importRows.filter(r => r.isValid).length}</strong> / {importRows.length} rows
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteBulkImport}
                  disabled={isImporting || importRows.filter(r => r.isValid).length === 0}
                  className="h-10 px-5 rounded-xl bg-[#14283F] hover:bg-[#0a4a2f] text-white font-semibold text-xs shadow-sm disabled:opacity-50 flex items-center gap-2"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-300" />
                      <span>Creating Accounts...</span>
                    </>
                  ) : (
                    <span>Execute Import</span>
                  )}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 5: Add / Edit Door Model */}
      {isAddDoorModelOpen && (
        <EditDoorModelModal
          isOpen={isAddDoorModelOpen}
          onClose={() => {
            setIsAddDoorModelOpen(false);
            setEditingDoorModel(null);
          }}
          model={editingDoorModel}
          currentUser={currentUser}
          onSave={async (doorData) => {
            try {
              await saveDoorModel(doorData, currentUser);
              showToast(`Door Model ${doorData.model} saved successfully!`, 'success');
              // Optimistic local state update
              setDoorCatalogData(prev => {
                const existingIdx = prev.findIndex(d => d.model === doorData.model);
                if (existingIdx >= 0) {
                  const updated = [...prev];
                  updated[existingIdx] = { ...updated[existingIdx], ...doorData };
                  return updated;
                }
                return [doorData, ...prev];
              });
            } catch (err) {
              console.error('Failed to save door model:', err);
              showToast('Error saving door model: ' + err.message, 'error');
              throw err;
            }
          }}
        />
      )}

      {resetPwdEmp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={submitResetPassword} role="dialog" aria-modal="true" aria-labelledby="reset-password-title" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="reset-password-title" className="text-base font-semibold text-slate-900">Reset Password</h3>
                <p className="text-xs text-slate-500">{resetPwdEmp.fullName || resetPwdEmp.name}</p>
              </div>
              <button type="button" disabled={resetPwdSaving} onClick={() => setResetPwdEmp(null)} aria-label="Close" className="text-slate-400 hover:text-slate-600 disabled:opacity-50"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label htmlFor="reset-password" className="mb-1.5 block text-xs font-medium text-slate-700">New password (minimum 8 characters)</label>
              <input id="reset-password" type="password" required minLength={8} autoFocus autoComplete="new-password" value={resetPwdValue} onChange={(e) => setResetPwdValue(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={resetPwdSaving} onClick={() => setResetPwdEmp(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={resetPwdSaving || resetPwdValue.length < 8} className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50">{resetPwdSaving ? 'Resetting...' : 'Reset Password'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
