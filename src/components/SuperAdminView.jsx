import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowUpRight, CheckCircle2, Search, Trash2, ShieldCheck, Users, SlidersHorizontal } from 'lucide-react';
import { db } from '../firebase';
import Sidebar from '../Sidebar';
import { DIRECTOR_OPS_NAV } from '../operations/DirectorOpsShell';
import { normalizeRoleName } from '../permissions';
import { employeeVisibilityKey, GRANTABLE_PAGES } from '../pageVisibility';

// Routes that can be opened from dashboards or other pages as well as the sidebar.
const ADDITIONAL_PAGES = [
  ['assigned_tasks', 'Assigned Tasks'], ['team_performance', 'Team Performance'],
  ['teams', 'Teams'], ['daily_duties', 'Daily Duties'],
  ['sc_door_photos', 'Door Photos'],
  ['doo_dept_reports', 'Department Reports'], ['doo_submission_status', 'Report Submission Status'],
  ['doo_sales_overview', 'Sales Overview'], ['doo_ops_overview', 'Operations Overview'],
  ['doo_finance_overview', 'Finance Overview'], ['doo_dept_oversight', 'Department Performance'],
  ['doo_daily_sales_details', 'Daily Sales Details'], ['doo_todo', 'My To-Do'],
  ['doo_reminders', 'Reminders'], ['doo_calendar', 'Management Calendar'], ['doo_profile', 'My Profile']
].map(([id, label]) => ({ id, label }));

export function isSuperAdminUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  return email === 'ihjas.k@starkdoors.com';
}

export default function SuperAdminView({ currentUser, employees = [], dealers = [], bookings = [], onNavigate }) {
  const [visibility, setVisibility] = useState({});
  const people = useMemo(() => employees.filter(e => employeeVisibilityKey(e)).slice().sort((a, b) => String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || ''))), [employees]);
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const getDepartment = person => String(person.departmentName || person.department || person.departmentId || '').trim() || 'Unassigned';
  const departments = useMemo(() => {
    const names = new Map();
    people.forEach(person => {
      const name = getDepartment(person);
      if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    });
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }, [people]);
  const filteredPeople = useMemo(() => {
    const query = employeeSearch.trim().toLowerCase();
    return people.filter(person => {
      const department = getDepartment(person).toLowerCase();
      const matchesDepartment = departmentFilter === 'all' || department === departmentFilter;
      const matchesSearch = !query || [person.fullName, person.name, person.role, person.employeeId].some(value => String(value || '').toLowerCase().includes(query));
      return matchesDepartment && matchesSearch;
    });
  }, [people, departmentFilter, employeeSearch]);
  const [selectedPerson, setSelectedPerson] = useState('');
  const employee = useMemo(() => people.find(e => employeeVisibilityKey(e) === selectedPerson), [people, selectedPerson]);
  const directorWorkspace = ['General Manager', 'Director Operations', 'Director of Operations (DOO)'].includes(normalizeRoleName(employee?.role));
  const previewRef = useRef(null);
  const [navigation, setNavigation] = useState({ all: [], selected: [] });
  const previewPeople = useMemo(() => {
    const unique = new Map();
    people.forEach(person => {
      const key = `${person.role || ''}|${person.department || person.departmentId || ''}`.toLowerCase();
      if (!unique.has(key)) unique.set(key, person);
    });
    return [...unique.values()];
  }, [people]);
  useEffect(() => {
    if (!people.some(person => employeeVisibilityKey(person) === selectedPerson)) setSelectedPerson(employeeVisibilityKey(people[0]));
  }, [people, selectedPerson]);
  useEffect(() => {
    if (filteredPeople.length && !filteredPeople.some(person => employeeVisibilityKey(person) === selectedPerson)) {
      setSelectedPerson(employeeVisibilityKey(filteredPeople[0]));
    }
  }, [filteredPeople, selectedPerson]);
  useLayoutEffect(() => {
    const getPages = node => [...(node?.querySelectorAll('button[data-page]') || [])].map(button => ({ id: button.getAttribute('data-page'), label: button.textContent.trim() }));
    const all = new Map();
    previewRef.current?.querySelectorAll('[data-preview]').forEach(node => getPages(node).forEach(page => { if (page.id && !all.has(page.id)) all.set(page.id, page); }));
    const selected = directorWorkspace ? [] : getPages(previewRef.current?.querySelector('[data-selected-preview]'));
    setNavigation({ all: [...all.values()], selected });
  }, [previewPeople, employee, directorWorkspace]);
  const directorPages = useMemo(() => DIRECTOR_OPS_NAV.filter(group => group.label !== 'ACCOUNT').flatMap(group => group.items.map(item => ({ id: item.id, label: item.label, superAdminOnly: item.superAdminOnly }))), []);
  const selectedIds = new Set(directorWorkspace ? directorPages.filter(p => !p.superAdminOnly || isSuperAdminUser(employee)).map(p => p.id) : navigation.selected.map(p => p.id));
  const rolePages = visibility.roles?.[employee?.role] || {};
  const personPages = visibility.users?.[selectedPerson] || {};
  const personGrants = visibility.grants?.[selectedPerson] || {};
  const pageGroups = useMemo(() => {
    const common = [...navigation.all, ...ADDITIONAL_PAGES.filter(p => !p.id.startsWith('doo_') && !navigation.all.some(item => item.id === p.id))].map(p => ({ ...p, workspace: 'Standard workspace' }));
    return ['Standard workspace'].map(title => ({ title, pages: common.map(p => {
      const available = selectedIds.has(p.id);
      const fixed = ['dashboard', 'daily_report', 'super_admin', 'doo_dashboard', 'doo_super_admin'].includes(p.id);
      const grantable = !directorWorkspace && Object.hasOwn(GRANTABLE_PAGES, p.id);
      return { ...p, available, fixed, grantable, roleHidden: rolePages[p.id] === false, editable: !fixed && (grantable || (available && rolePages[p.id] !== false)) };
    }) })).filter(group => group.pages.length);
  }, [navigation, directorPages, employee, directorWorkspace, visibility]);
  const availablePages = pageGroups.flatMap(group => group.pages);
  const [search, setSearch] = useState('');
  const [activeSubTab, setActiveSubTab] = useState('control');
  const [empSearch, setEmpSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'orgSettings', 'pageVisibility'), (snap) => {
      setVisibility(snap.data() || {});
    }, err => setError(`Could not load visibility rules: ${err.message}`));
    return () => unsub();
  }, []);

  const isPageEnabled = page => page.fixed ? page.available : personPages[page.id] !== undefined ? Boolean(personPages[page.id]) : (page.grantable && personGrants[page.id] === true) || (page.available && !page.roleHidden);
  const togglePage = (page) => {
    const enabled = !isPageEnabled(page);
    setVisibility(prev => ({ ...prev,
      users: { ...(prev.users || {}), [selectedPerson]: { ...(prev.users?.[selectedPerson] || {}), [page.id]: enabled } },
      grants: { ...(prev.grants || {}), [selectedPerson]: { ...(prev.grants?.[selectedPerson] || {}), ...(page.grantable ? { [page.id]: enabled } : {}) } }
    }));
    setSavedMsg('');
  };

  const setAllForPerson = (value) => {
    const next = { ...personPages };
    const grants = { ...personGrants };
    availablePages.filter(p => p.editable).forEach(p => { next[p.id] = value; });
    availablePages.filter(p => p.editable && p.grantable).forEach(p => { grants[p.id] = value; });
    setVisibility(prev => ({ ...prev, users: { ...(prev.users || {}), [selectedPerson]: next }, grants: { ...(prev.grants || {}), [selectedPerson]: grants } }));
    setSavedMsg('');
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg('');
    setError('');
    try {
      await setDoc(
        doc(db, 'orgSettings', 'pageVisibility'),
        {
          users: visibility.users || {},
          grants: visibility.grants || {},
          updatedBy: currentUser?.fullName || currentUser?.name || 'Super Admin',
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      setSavedMsg('Visibility rules saved.');
    } catch (err) {
      setError(`Could not save visibility rules: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pageGroups
      .filter((g) => g.title !== 'Director workspace')
      .map((g) => ({
        ...g,
        pages: g.pages.filter((p) => !q || p.label.toLowerCase().includes(q))
      }))
      .filter((g) => g.pages.length > 0);
  }, [search, pageGroups]);

  return (
    <div className="space-y-5 text-[#1F2340]">
      <div ref={previewRef} aria-hidden="true" inert={true} style={{ display: 'none' }}>
        {previewPeople.map(person => <div data-preview key={`${person.role}|${person.department || person.departmentId || ''}`}><Sidebar currentUser={person} activeTab="" onTabChange={() => {}} /></div>)}
        {!directorWorkspace && employee && <div data-selected-preview><Sidebar currentUser={employee} activeTab="" onTabChange={() => {}} /></div>}
      </div>
      <div className="flex items-center gap-4 px-1">
        <span className="bento-icon text-[#5137AD]"><ShieldCheck size={21} /></span>
        <div><h1 className="text-xl font-bold text-[#1F2340]">Super Admin</h1><p className="mt-1 text-sm text-[#475069]">Manage employee access and directory settings</p></div>
      </div>
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-white p-3 shadow-[0_10px_28px_rgba(31,35,64,0.08)]">
        <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-[#F5F4FA] p-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('control')}
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
              activeSubTab === 'control' ? 'bg-[#1F2340] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="inline-flex items-center gap-2"><SlidersHorizontal size={15} /> Page Control</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('directory')}
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
              activeSubTab === 'directory' ? 'bg-[#1F2340] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="inline-flex items-center gap-2"><Users size={15} /> Employee Directory ({employees.length})</span>
          </button>
        </div>
        {activeSubTab === 'control' && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-full bg-[#5137AD] px-5 py-3 text-xs font-bold text-white hover:bg-[#402b8b] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save visibility rules'}
          </button>
        )}
      </header>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {savedMsg}
        </div>
      )}

      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-800">{error}</div>}

      {activeSubTab === 'directory' && (
        <section className="rounded-[28px] bg-white p-5 sm:p-6 shadow-[0_10px_28px_rgba(31,35,64,0.08)] space-y-4">
          <div className="relative max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={empSearch}
              onChange={(e) => setEmpSearch(e.target.value)}
              placeholder="Search employee name, email, or role..."
              className="w-full rounded-2xl border border-[#DAD7E8] bg-[#F9F8FC] py-3 pl-9 pr-3 text-xs"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="border-b border-[#E9E2FF] text-[11px] font-semibold text-[#475069]">
                <tr>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees
                  .filter((e) => {
                    const q = empSearch.trim().toLowerCase();
                    if (!q) return true;
                    return `${e.fullName || e.name || ''} ${e.email || ''} ${e.role || ''}`.toLowerCase().includes(q);
                  })
                  .map((e) => (
                    <tr key={e.id || e.uid || e.email} className="hover:bg-[#F5F4FA]">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{e.fullName || e.name || '—'}</td>
                      <td className="py-2.5 px-3 text-slate-600">{e.email || '—'}</td>
                      <td className="py-2.5 px-3 text-slate-700">{e.role || '—'}</td>
                      <td className="py-2.5 px-3 text-slate-600 capitalize">{e.department || e.departmentId || '—'}</td>
                      <td className="py-2.5 px-3">
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          {e.employmentStatus || 'active'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            const empId = e.id || e.uid;
                            if (!empId) return;
                            if (!window.confirm(`Delete ${e.fullName || e.name || 'this employee'}?`)) return;
                            await Promise.all([
                              deleteDoc(doc(db, 'users', String(empId))).catch(() => {}),
                              deleteDoc(doc(db, 'employees', String(empId))).catch(() => {})
                            ]);
                          }}
                          title="Delete employee"
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Page Visibility by Role */}
      {activeSubTab === 'control' && (
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Page visibility by employee</h2>
          <p className="text-xs text-slate-500">
            Select an employee, choose supported pages, then save. Pages marked “Grant not supported yet” need additional permission work. Existing data scopes still apply.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(260px,30%)_minmax(0,1fr)] w-full">
          {/* Employee filter and list */}
          <aside className="rounded-[24px] bg-white p-4 shadow-[0_10px_28px_rgba(31,35,64,0.08)] self-start lg:sticky lg:top-4">
            <label htmlFor="employee-department" className="block px-2 pt-1 text-xs font-semibold text-slate-700">Department</label>
            <select
              id="employee-department"
              value={departmentFilter}
              onChange={event => setDepartmentFilter(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-[#DAD7E8] bg-[#F9F8FC] px-3 py-3 text-xs text-[#1F2340]"
            >
              <option value="all">All departments</option>
              {departments.map(department => <option key={department.toLowerCase()} value={department.toLowerCase()}>{department}</option>)}
            </select>
            <input
              type="search"
              aria-label="Search employees"
              placeholder="Search employees"
              value={employeeSearch}
              onChange={event => setEmployeeSearch(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-[#DAD7E8] bg-[#F9F8FC] px-3 py-3 text-xs text-[#1F2340]"
            />
            <p className="px-2 py-2 text-[10px] text-slate-500">{filteredPeople.length} employees</p>
            <div className="max-h-64 space-y-1 overflow-y-auto lg:max-h-[calc(100vh-300px)]">
            {filteredPeople.map((person) => {
              const key = employeeVisibilityKey(person);
              return <button key={key} type="button" onClick={() => setSelectedPerson(key)} className={`w-full text-left rounded-xl px-3 py-2.5 text-xs font-semibold ${selectedPerson === key ? 'bg-[#E9E2FF] text-[#403088]' : 'text-[#475069] hover:bg-[#F5F4FA]'}`}>
                <span className="block">{person.fullName || person.name || person.email}</span>
                <span className="block mt-1 text-[10px] font-normal text-slate-500">{person.role} · {getDepartment(person)}</span>
              </button>;
            })}
            {filteredPeople.length === 0 && <p className="px-2 py-3 text-xs text-slate-500">No employees match this filter.</p>}
            </div>
          </aside>

          {/* Right Grouped Toggles */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search pages"
                  className="w-full rounded-2xl border border-[#DAD7E8] bg-[#F9F8FC] py-3 pl-9 pr-3 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAllForPerson(true)}
                  disabled={!availablePages.some(p => p.editable)}
                  className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#403088] shadow-sm hover:bg-[#E9E2FF] disabled:opacity-50 cursor-pointer"
                >
                  Show all
                </button>
                <button
                  type="button"
                  onClick={() => setAllForPerson(false)}
                  disabled={!availablePages.some(p => p.editable)}
                  className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#403088] shadow-sm hover:bg-[#E9E2FF] disabled:opacity-50 cursor-pointer"
                >
                  Hide all
                </button>
              </div>
            </div>

            {!employee && <p className="text-xs text-slate-500">No employees available.</p>}
            {employee && <p className="text-xs text-slate-500">Showing settings for {employee.fullName || employee.name} ({employee.role}). Changes apply only to this employee.</p>}
            <div className="grid grid-cols-1 gap-4 w-full">
              {filteredGroups.map((group) => {
                const visibleCount = group.pages.filter(isPageEnabled).length;
                return (
                  <div key={group.title} className="rounded-[24px] bg-white p-5 shadow-[0_10px_28px_rgba(31,35,64,0.08)] space-y-2">
                    <div className="flex items-center justify-between pb-1">
                      <h3 className="text-xs font-bold text-slate-900">{group.title}</h3>
                      <span className="text-[11px] text-slate-400">
                        {visibleCount} of {group.pages.length} visible
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {group.pages.map((p) => {
                        const enabled = isPageEnabled(p);
                        return (
                          <div key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                            <div className="flex items-center gap-3">
                              {p.id !== 'dashboard' ? <button
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                onClick={() => togglePage(p)}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                                  enabled ? 'bg-[#5137AD]' : 'bg-slate-400'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                                    enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                                  }`}
                                />
                              </button> : <span className="text-[10px] text-slate-400">Fixed</span>}
                              <span className="font-medium text-slate-800">{p.label}</span>
                            </div>
                            {onNavigate && (
                              <button
                                type="button"
                                onClick={() => onNavigate(p.id)}
                                title={`Open ${p.label}`}
                                className="text-slate-400 hover:text-[#1D63D8] cursor-pointer"
                              >
                                <ArrowUpRight size={14} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      )}
    </div>
  );
}
