import React, { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, ExternalLink, Shield, ShieldCheck, Users } from 'lucide-react';
import { db } from '../firebase';

const MANAGED_PAGES = [
  { id: 'daily_duties', label: 'Daily Duties (Coordinator)' },
  { id: 'dealer_calls', label: 'Dealer Calls' },
  { id: 'sc_targets', label: 'Targets & Rank' },
  { id: 'sc_evening_report', label: 'Evening Report' },
  { id: 'asm_followup', label: 'ASM Follow-up' },
  { id: 'asm_weekly_calls', label: 'Weekly Calls (ASM)' },
  { id: 'asm_new_dealers', label: 'New Dealers (ASM)' },
  { id: 'asm_notices_reports', label: 'Notices & SSM' },
  { id: 'ssm_showrooms', label: 'SSM Showrooms' },
  { id: 'ssm_visits', label: 'Dealer Visits (SSM)' },
  { id: 'ssm_materials_needs', label: 'Materials & Needs (SSM)' },
  { id: 'ssm_reports_expenses', label: 'SSM Reports & Travel' },
  { id: 'staff_messages', label: 'Staff Messages' },
  { id: 'staff_self_service', label: 'My Portal (Self-Service)' },
  { id: 'bookings', label: 'Door Bookings' },
  { id: 'organization', label: 'Employees & Org' },
  { id: 'reports', label: 'Reports' }
];

const ROLES = [
  'Sales Coordinator',
  'Asst Sales Manager',
  'State Sales Manager',
  'Operations Head',
  'HR & Admin Manager',
  'Employee'
];

export function isSuperAdminUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  return email === 'ihjas.k@starkdoors.com';
}

export default function SuperAdminView({ currentUser, employees = [], dealers = [], bookings = [], onNavigate }) {
  const [visibility, setVisibility] = useState({});
  const [selectedRole, setSelectedRole] = useState(ROLES[0]);
  const roles = [...new Set([...ROLES, ...employees.map(e => e.role).filter(Boolean)])].sort();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'orgSettings', 'pageVisibility'), (snap) => {
      if (snap.exists() && snap.data()?.roles) {
        setVisibility(snap.data().roles);
      }
    }, (err) => setError(`Could not load settings: ${err.message}`));
    return () => unsub();
  }, []);

  const rolePages = visibility[selectedRole] || {};

  const togglePage = (pageId) => {
    const currentVal = rolePages[pageId] !== false; // default true unless explicitly disabled
    setVisibility((prev) => ({
      ...prev,
      [selectedRole]: {
        ...(prev[selectedRole] || {}),
        [pageId]: !currentVal
      }
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg('');
    setError('');
    try {
      await setDoc(
        doc(db, 'orgSettings', 'pageVisibility'),
        {
          roles: visibility,
          updatedBy: currentUser?.fullName || currentUser?.name || 'Super Admin',
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      setSavedMsg('Page visibility settings saved.');
    } catch (err) {
      setError(`Could not save settings: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0B1B36] px-6 py-5 text-white shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck size={22} className="text-emerald-400" />
            <h1 className="text-xl font-bold">Super Admin Control Center</h1>
          </div>
          <p className="mt-1 text-xs text-slate-300">
            Director of Operations ({currentUser?.fullName || currentUser?.name || 'IHJAS K'}) · Role page visibility
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Visibility Rules'}
        </button>
      </header>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {savedMsg}
        </div>
      )}

      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</div>}
      {/* System Overview */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Total Employees</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{employees.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Total Dealers</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{dealers.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Total Bookings</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{bookings.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Managed Modules</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{MANAGED_PAGES.length}</div>
        </div>
      </section>

      {/* Page Visibility Matrix */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Shield size={16} className="text-[#1D63D8]" /> Page Visibility by Role
            </h2>
            <p className="text-xs text-slate-500">Select a role to hide pages from its navigation. Existing role permissions still apply; enabling a page does not grant access.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {roles.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRole(r)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  selectedRole === r ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {MANAGED_PAGES.map((p) => {
            const enabled = rolePages[p.id] !== false;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border p-3 text-xs ${
                  enabled ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => togglePage(p.id)}
                    className="h-4 w-4 accent-[#1D63D8] cursor-pointer"
                  />
                  <span>{p.label}</span>
                </label>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate(p.id)}
                    title={`Open ${p.label}`}
                    className="text-[#1D63D8] hover:text-[#1552B8] cursor-pointer"
                  >
                    <ExternalLink size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
