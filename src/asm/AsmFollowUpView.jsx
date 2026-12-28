import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldAlert,
  Users,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { ASM_COMPULSORY_DUTIES, DEFAULT_ASM_DEADLINES } from './asmDutiesConfig';

const ACTION_TYPES = [
  { id: 'call_message', label: 'Call / Message Coordinator' },
  { id: 'ask_reason', label: 'Ask Written Reason' },
  { id: 'give_task', label: 'Give Task with Deadline' },
  { id: 'hand_dealers', label: 'Hand Dealers to Another Coordinator' },
  { id: 'escalate_ssm', label: 'Escalate to State Sales Manager' }
];

function getCurrentHHMM() {
  return new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function formatServerTime(ts) {
  if (!ts) return '—';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
}

export default function AsmFollowUpView({ currentUser, employees = [], bookings = [] }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const asmState = String(currentUser?.state || currentUser?.region || '').trim().toLowerCase();

  const [activeSubTab, setActiveSubTab] = useState('coordinators'); // coordinators | duties
  const [asmDutyLog, setAsmDutyLog] = useState(null);
  const [coordDutyLogs, setCoordDutyLogs] = useState({});
  const [coordCallLogs, setCoordCallLogs] = useState([]);
  const [actions, setActions] = useState([]);
  const [nowHHMM, setNowHHMM] = useState(getCurrentHHMM);

  // Action modal state
  const [actionTarget, setActionTarget] = useState(null);
  const [actionType, setActionType] = useState('call_message');
  const [actionNote, setActionNote] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNowHHMM(getCurrentHHMM()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'asmDutyLogs', `${uid}_${today}`), (snap) => {
      setAsmDutyLog(snap.exists() ? snap.data() : null);
    });
    return () => unsub();
  }, [uid, today]);

  useEffect(() => {
    const q = query(collection(db, 'salesCoordinatorDutyLogs'), where('date', '==', today));
    const unsub = onSnapshot(q, (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        const data = d.data();
        map[String(data.uid)] = data;
      });
      setCoordDutyLogs(map);
    });
    return () => unsub();
  }, [today]);

  useEffect(() => {
    const q = query(collection(db, 'salesCoordinatorCallLogs'), where('date', '==', today));
    const unsub = onSnapshot(q, (snap) => {
      setCoordCallLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [today]);

  useEffect(() => {
    const q = query(collection(db, 'asmCoordinatorActions'), where('date', '==', today));
    const unsub = onSnapshot(q, (snap) => {
      setActions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [today]);

  const coordinators = useMemo(() => {
    return employees.filter((e) => {
      const isCoord = String(e.role || '').toLowerCase().includes('sales coordinator');
      if (!isCoord) return false;
      if (!asmState) return true;
      const eState = String(e.state || e.region || '').toLowerCase();
      return !eState || eState.includes(asmState);
    });
  }, [employees, asmState]);

  const coordinatorRows = useMemo(() => {
    return coordinators
      .map((c) => {
        const cUid = String(c.uid || c.id || c.employeeId);
        const duty = coordDutyLogs[cUid]?.duties || {};
        const checkedIn = duty.check_in?.status === 'completed';
        const statusUploaded = duty.whatsapp_status?.status === 'completed';
        const calls = coordCallLogs.filter((l) => String(l.uid) === cUid);
        const answeredCalls = calls.filter((l) => l.callResult === 'spoke').length;
        const ordersToday = bookings.filter(
          (b) => String(b.createdByUid || '') === cUid && String(b.bookingDate || '').slice(0, 10) === today
        );
        const coordActions = actions.filter((a) => String(a.coordinatorUid) === cUid);
        const missedCount = (!checkedIn && nowHHMM > '09:30' ? 1 : 0) + (!statusUploaded && nowHHMM > '12:00' ? 1 : 0);

        return {
          uid: cUid,
          name: c.fullName || c.name || 'Coordinator',
          region: c.region || c.state || 'Region',
          checkedIn,
          checkInTime: formatServerTime(duty.check_in?.completedAt),
          statusUploaded,
          callsAttempted: calls.length,
          answeredCalls,
          ordersCount: ordersToday.length,
          missedCount,
          actions: coordActions
        };
      })
      .sort((a, b) => b.missedCount - a.missedCount);
  }, [coordinators, coordDutyLogs, coordCallLogs, bookings, today, actions, nowHHMM]);

  const handleAsmCheck = async (dutyId) => {
    const loc = await new Promise((resolve) => {
      if (!navigator.geolocation) return resolve({ label: 'Location unavailable' });
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ label: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}` }),
        () => resolve({ label: 'Location denied' }),
        { timeout: 5000 }
      );
    });
    await setDoc(
      doc(db, 'asmDutyLogs', `${uid}_${today}`),
      {
        uid,
        asmName: currentUser?.fullName || currentUser?.name || 'ASM',
        date: today,
        updatedAt: serverTimestamp(),
        duties: {
          [dutyId]: {
            status: 'completed',
            completedAt: serverTimestamp(),
            proofSummary: `${dutyId === 'asm_check_in' ? 'Checked in' : 'Checked out'} (${loc.label})`
          }
        }
      },
      { merge: true }
    );
  };

  const handleSaveAction = async (e) => {
    e.preventDefault();
    if (!actionTarget || !actionNote.trim()) return;
    setSavingAction(true);
    try {
      await addDoc(collection(db, 'asmCoordinatorActions'), {
        asmUid: uid,
        asmName: currentUser?.fullName || currentUser?.name || 'ASM',
        coordinatorUid: actionTarget.uid,
        coordinatorName: actionTarget.name,
        date: today,
        actionType,
        note: actionNote.trim(),
        createdAt: serverTimestamp()
      });
      await setDoc(
        doc(db, 'asmDutyLogs', `${uid}_${today}`),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            act_missed_duties: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `Action recorded for ${actionTarget.name}`
            }
          }
        },
        { merge: true }
      );
      setActionTarget(null);
      setActionNote('');
    } finally {
      setSavingAction(false);
    }
  };

  const asmDutiesState = asmDutyLog?.duties || {};

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">ASM Control & Coordinator Follow-up</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Monitor your state's Sales Coordinators and complete your daily ASM duties.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('coordinators')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              activeSubTab === 'coordinators' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Coordinators ({coordinatorRows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('duties')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              activeSubTab === 'duties' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            My ASM Duties
          </button>
        </div>
      </header>

      {activeSubTab === 'coordinators' && (
        <div className="space-y-3">
          {coordinatorRows.map((c) => (
            <div
              key={c.uid}
              className={`rounded-2xl border p-4 shadow-2xs space-y-3 ${
                c.missedCount > 0 ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Users size={15} className="text-[#1D63D8]" />
                    <span className="text-sm font-bold text-slate-900">{c.name}</span>
                    <span className="text-xs text-slate-500">· {c.region}</span>
                    {c.missedCount > 0 && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        {c.missedCount} Missed
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActionTarget(c);
                    setActionType('call_message');
                    setActionNote('');
                  }}
                  className="rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
                >
                  Take Action
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-500">Check-in</span>
                  <div className="font-bold text-slate-900">{c.checkedIn ? c.checkInTime : 'Not checked in'}</div>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-500">WhatsApp Status</span>
                  <div className="font-bold text-slate-900">{c.statusUploaded ? 'Uploaded' : 'Pending'}</div>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-500">Dealer Calls</span>
                  <div className="font-bold text-slate-900">{c.answeredCalls} answered / {c.callsAttempted}</div>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-500">Orders Today</span>
                  <div className="font-bold text-slate-900">{c.ordersCount}</div>
                </div>
              </div>

              {c.actions.length > 0 && (
                <div className="text-[11px] text-slate-600 border-t border-slate-100 pt-2">
                  <strong>Recorded Actions:</strong>{' '}
                  {c.actions.map((a) => `${a.actionType}: ${a.note}`).join(' | ')}
                </div>
              )}
            </div>
          ))}
          {coordinatorRows.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">
              No Sales Coordinators found in your state.
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'duties' && (
        <div className="space-y-2.5">
          {ASM_COMPULSORY_DUTIES.map((duty) => {
            const entry = asmDutiesState[duty.id];
            const isDone = entry?.status === 'completed';
            const deadline = DEFAULT_ASM_DEADLINES[duty.id] || '20:00';
            const isMissed = !isDone && nowHHMM > deadline;

            return (
              <div
                key={duty.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
                  isDone ? 'border-emerald-200 bg-emerald-50/40' : isMissed ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  {isDone ? (
                    <CheckCircle2 size={20} className="text-emerald-600 mt-0.5" />
                  ) : isMissed ? (
                    <AlertTriangle size={20} className="text-rose-600 mt-0.5" />
                  ) : (
                    <Lock size={18} className="text-slate-400 mt-0.5" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{duty.order}. {duty.title}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        <Clock size={10} /> Due {deadline}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isDone ? `${entry.proofSummary} · ${formatServerTime(entry.completedAt)}` : `Proof: ${duty.proofLabel}`}
                    </p>
                  </div>
                </div>
                {(duty.proofType === 'location_checkin' || duty.proofType === 'location_checkout') && !isDone && (
                  <button
                    type="button"
                    onClick={() => handleAsmCheck(duty.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
                  >
                    <MapPin size={14} /> {duty.proofType === 'location_checkin' ? 'Check In' : 'Check Out'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {actionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleSaveAction} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Action — {actionTarget.name}</h3>
                <p className="text-xs text-slate-500">Missed duties stay open until an action is recorded.</p>
              </div>
              <button type="button" onClick={() => setActionTarget(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <select
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              {ACTION_TYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
            <textarea
              rows={3}
              required
              value={actionNote}
              onChange={(e) => setActionNote(e.target.value)}
              placeholder="Enter action details, reason deadline, or escalation note..."
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActionTarget(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={savingAction} className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer">
                {savingAction ? 'Saving...' : 'Save Action'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
