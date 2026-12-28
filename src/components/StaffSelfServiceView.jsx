import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where
} from 'firebase/firestore';
import { Calendar, FileText, User } from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';

export default function StaffSelfServiceView({ currentUser }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const isManager = ['hr', 'admin', 'gm', 'general manager', 'md', 'managing director'].some((r) =>
    String(currentUser?.role || '').toLowerCase().includes(r)
  );

  const [tab, setTab] = useState('leave'); // leave | attendance | salary | profile
  const [leaves, setLeaves] = useState([]);
  const [leaveFrom, setLeaveFrom] = useState(today);
  const [leaveTo, setLeaveTo] = useState(today);
  const [leaveReason, setLeaveReason] = useState('');
  const [corrDate, setCorrDate] = useState(today);
  const [corrReason, setCorrReason] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const q = isManager
      ? query(collection(db, 'staffLeaveRequests'))
      : query(collection(db, 'staffLeaveRequests'), where('uid', '==', uid));
    const unsub = onSnapshot(q, (snap) => {
      setLeaves(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [uid, isManager]);

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    if (!leaveReason.trim()) return;
    await addDoc(collection(db, 'staffLeaveRequests'), {
      uid,
      employeeName: currentUser?.fullName || currentUser?.name || 'Staff',
      fromDate: leaveFrom,
      toDate: leaveTo,
      reason: leaveReason.trim(),
      status: 'Pending',
      createdAt: serverTimestamp()
    });
    setLeaveReason('');
    setMsg('Leave request submitted.');
  };

  const handleLeaveDecision = async (leave, status) => {
    await updateDoc(doc(db, 'staffLeaveRequests', leave.id), {
      status,
      decidedBy: currentUser?.fullName || currentUser?.name || 'Manager',
      decidedAt: serverTimestamp()
    });
  };

  const handleAttendanceCorrection = async (e) => {
    e.preventDefault();
    if (!corrReason.trim()) return;
    await addDoc(collection(db, 'staffAttendanceCorrections'), {
      uid,
      employeeName: currentUser?.fullName || currentUser?.name || 'Staff',
      date: corrDate,
      reason: corrReason.trim(),
      status: 'Pending',
      createdAt: serverTimestamp()
    });
    setCorrReason('');
    setMsg('Attendance correction request sent.');
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Portal (Self-Service)</h1>
          <p className="mt-0.5 text-xs text-slate-500">Leave, attendance corrections, salary slip, and profile.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['leave', 'Leave'],
            ['attendance', 'Attendance'],
            ['salary', 'Salary Slip'],
            ['profile', 'Profile']
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => { setTab(id); setMsg(''); }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === id ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">{msg}</div>}

      {tab === 'leave' && (
        <div className="space-y-4">
          <form onSubmit={handleApplyLeave} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><Calendar size={15} className="text-[#1D63D8]" /> Apply for Leave</h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
              <input type="date" value={leaveFrom} onChange={(e) => setLeaveFrom(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="date" value={leaveTo} onChange={(e) => setLeaveTo(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <textarea required rows={2} value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="Reason for leave *" className="w-full rounded-lg border border-slate-300 p-2.5 text-xs" />
            <div className="flex justify-end">
              <button type="submit" className="rounded-lg bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">Submit Leave</button>
            </div>
          </form>

          <div className="space-y-2">
            {leaves.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{l.employeeName} · {l.fromDate} to {l.toDate}</div>
                  <div className="text-slate-500">{l.reason}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${l.status === 'Approved' ? 'bg-emerald-100 text-emerald-700' : l.status === 'Rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>
                    {l.status}
                  </span>
                  {isManager && l.status === 'Pending' && (
                    <>
                      <button type="button" onClick={() => handleLeaveDecision(l, 'Approved')} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">Approve</button>
                      <button type="button" onClick={() => handleLeaveDecision(l, 'Rejected')} className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">Reject</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <form onSubmit={handleAttendanceCorrection} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Request Attendance Correction</h2>
          <input type="date" value={corrDate} onChange={(e) => setCorrDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <textarea required rows={2} value={corrReason} onChange={(e) => setCorrReason(e.target.value)} placeholder="Explain the attendance correction needed *" className="w-full rounded-lg border border-slate-300 p-2.5 text-xs" />
          <div className="flex justify-end">
            <button type="submit" className="rounded-lg bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">Submit Request</button>
          </div>
        </form>
      )}

      {tab === 'salary' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900"><FileText size={16} className="text-[#1D63D8]" /> My Salary Slip ({today.slice(0, 7)})</div>
          <p className="text-slate-500">Only your own salary slip is visible here.</p>
          <div className="rounded-xl bg-slate-50 p-4 space-y-1">
            <div><strong>Employee:</strong> {currentUser?.fullName || currentUser?.name}</div>
            <div><strong>Role:</strong> {currentUser?.role}</div>
            <div><strong>Status:</strong> Active · Payroll processed by HR/Accounts</div>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900"><User size={16} className="text-[#1D63D8]" /> My Profile</div>
          <div><strong>Name:</strong> {currentUser?.fullName || currentUser?.name}</div>
          <div><strong>Email:</strong> {currentUser?.email}</div>
          <div><strong>Phone:</strong> {currentUser?.phone || 'On file'}</div>
          <div><strong>Role:</strong> {currentUser?.role}</div>
        </div>
      )}
    </div>
  );
}
