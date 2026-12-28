import React, { useEffect, useMemo, useState } from 'react';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc
} from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Settings,
  ShieldAlert,
  Upload,
  XCircle
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import {
  COMPULSORY_DUTIES,
  DEFAULT_DUTY_DEADLINES,
  hashFileSha256
} from './dailyDutiesConfig';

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
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function SalesCoordinatorDutiesView({ currentUser }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const logDocId = `${uid}_${today}`;
  const isManager = ['admin', 'gm', 'general manager', 'md', 'managing director', 'cso', 'chief sales officer', 'asm', 'ssm'].some((r) =>
    String(currentUser?.role || '').toLowerCase().includes(r)
  );

  const [dutyLog, setDutyLog] = useState(null);
  const [deadlines, setDeadlines] = useState(DEFAULT_DUTY_DEADLINES);
  const [editingDeadlines, setEditingDeadlines] = useState(false);
  const [draftDeadlines, setDraftDeadlines] = useState(DEFAULT_DUTY_DEADLINES);
  const [busyDutyId, setBusyDutyId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [checkoutReason, setCheckoutReason] = useState('');
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [nowHHMM, setNowHHMM] = useState(getCurrentHHMM);

  useEffect(() => {
    const timer = setInterval(() => setNowHHMM(getCurrentHHMM()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'salesCoordinatorDutyLogs', logDocId), (snap) => {
      setDutyLog(snap.exists() ? snap.data() : null);
    });
    return () => unsub();
  }, [logDocId]);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'orgSettings', 'salesCoordinatorDuties'), (snap) => {
      if (snap.exists() && snap.data()?.deadlines) {
        const merged = { ...DEFAULT_DUTY_DEADLINES, ...snap.data().deadlines };
        setDeadlines(merged);
        setDraftDeadlines(merged);
      }
    });
    return () => unsub();
  }, []);

  const dutiesState = dutyLog?.duties || {};
  const completedCount = useMemo(
    () => COMPULSORY_DUTIES.filter((d) => dutiesState[d.id]?.status === 'completed').length,
    [dutiesState]
  );
  const unfinishedBeforeCheckout = useMemo(
    () => COMPULSORY_DUTIES.filter((d) => d.id !== 'check_out' && dutiesState[d.id]?.status !== 'completed'),
    [dutiesState]
  );

  const captureLocation = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ lat: null, lng: null, label: 'Location unavailable' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          label: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`
        }),
        () => resolve({ lat: null, lng: null, label: 'Location permission denied' }),
        { timeout: 6000 }
      );
    });

  const handleCheckIn = async () => {
    setErrorMsg('');
    setBusyDutyId('check_in');
    try {
      const loc = await captureLocation();
      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', logDocId),
        {
          uid,
          employeeName: currentUser?.fullName || currentUser?.name || 'Sales Coordinator',
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            check_in: {
              status: 'completed',
              completedAt: serverTimestamp(),
              location: loc,
              proofSummary: `Checked in (${loc.label})`
            }
          }
        },
        { merge: true }
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to record check-in.');
    } finally {
      setBusyDutyId('');
    }
  };

  const handleCheckOut = async (reasonText = '') => {
    setErrorMsg('');
    setBusyDutyId('check_out');
    try {
      const loc = await captureLocation();
      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', logDocId),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            check_out: {
              status: 'completed',
              completedAt: serverTimestamp(),
              location: loc,
              unfinishedReason: reasonText.trim() || null,
              proofSummary: reasonText.trim()
                ? `Checked out with reason: ${reasonText.trim()}`
                : `Checked out (${loc.label})`
            }
          }
        },
        { merge: true }
      );
      setShowCheckoutModal(false);
      setCheckoutReason('');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to record check-out.');
    } finally {
      setBusyDutyId('');
    }
  };

  const handleScreenshotUpload = async (dutyId, file) => {
    if (!file) return;
    setErrorMsg('');
    setBusyDutyId(dutyId);
    try {
      const hash = await hashFileSha256(file);
      const hashRef = doc(db, 'salesCoordinatorScreenshotHashes', `${uid}_${hash}`);
      const existing = await getDoc(hashRef);
      if (existing.exists()) {
        setErrorMsg('Duplicate screenshot rejected: this file was already used earlier. Upload a fresh screenshot.');
        setBusyDutyId('');
        return;
      }

      await setDoc(hashRef, {
        uid,
        dutyId,
        date: today,
        fileName: file.name,
        uploadedAt: serverTimestamp()
      });

      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', logDocId),
        {
          uid,
          employeeName: currentUser?.fullName || currentUser?.name || 'Sales Coordinator',
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            [dutyId]: {
              status: 'completed',
              completedAt: serverTimestamp(),
              fileName: file.name,
              fileHash: hash,
              proofSummary: `Screenshot: ${file.name}`
            }
          }
        },
        { merge: true }
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to upload screenshot proof.');
    } finally {
      setBusyDutyId('');
    }
  };

  const handleRejectProof = async (dutyId) => {
    setBusyDutyId(dutyId);
    try {
      await setDoc(
        doc(db, 'salesCoordinatorDutyLogs', logDocId),
        {
          updatedAt: serverTimestamp(),
          duties: {
            [dutyId]: {
              status: 'rejected',
              rejectedAt: serverTimestamp(),
              rejectedBy: currentUser?.fullName || currentUser?.name || 'Manager'
            }
          }
        },
        { merge: true }
      );
    } finally {
      setBusyDutyId('');
    }
  };

  const handleSaveDeadlines = async () => {
    await setDoc(
      doc(db, 'orgSettings', 'salesCoordinatorDuties'),
      {
        deadlines: draftDeadlines,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser?.fullName || currentUser?.name || 'Manager'
      },
      { merge: true }
    );
    setEditingDeadlines(false);
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Today's Compulsory Duties</h1>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {completedCount} / {COMPULSORY_DUTIES.length} Done
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Duties auto-tick only when server-timestamped proof arrives. Manual ticking is disabled.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            {today}
          </span>
          {isManager && (
            <button
              type="button"
              onClick={() => setEditingDeadlines((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Settings size={14} /> Deadlines
            </button>
          )}
        </div>
      </header>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <ShieldAlert size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {editingDeadlines && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Configure Duty Deadlines</h2>
            <button
              type="button"
              onClick={handleSaveDeadlines}
              className="rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
            >
              Save Deadlines
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {COMPULSORY_DUTIES.map((d) => (
              <label key={d.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs border border-slate-200">
                <span className="truncate font-medium text-slate-700">{d.order}. {d.title}</span>
                <input
                  type="time"
                  value={draftDeadlines[d.id] || ''}
                  onChange={(e) => setDraftDeadlines((prev) => ({ ...prev, [d.id]: e.target.value }))}
                  className="rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                />
              </label>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-2.5">
        {COMPULSORY_DUTIES.map((duty) => {
          const entry = dutiesState[duty.id];
          const isDone = entry?.status === 'completed';
          const isRejected = entry?.status === 'rejected';
          const deadline = deadlines[duty.id] || '19:00';
          const isMissed = !isDone && nowHHMM > deadline;

          return (
            <div
              key={duty.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors ${
                isDone
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : isMissed || isRejected
                  ? 'border-rose-300 bg-rose-50/60'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="mt-0.5 shrink-0">
                  {isDone ? (
                    <CheckCircle2 size={20} className="text-emerald-600" />
                  ) : isMissed || isRejected ? (
                    <AlertTriangle size={20} className="text-rose-600" />
                  ) : (
                    <Lock size={18} className="text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {duty.order}. {duty.title}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      <Clock size={10} /> Due {deadline}
                    </span>
                    {isMissed && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        MISSED
                      </span>
                    )}
                    {isRejected && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        PROOF REJECTED
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {isDone
                      ? `${entry.proofSummary || 'Proof recorded'} · Server time: ${formatServerTime(entry.completedAt)}`
                      : `Required proof: ${duty.proofLabel}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {duty.proofType === 'location_checkin' && !isDone && (
                  <button
                    type="button"
                    disabled={busyDutyId === duty.id}
                    onClick={handleCheckIn}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
                  >
                    <MapPin size={14} /> Check In
                  </button>
                )}

                {duty.proofType === 'location_checkout' && !isDone && (
                  <button
                    type="button"
                    disabled={busyDutyId === duty.id}
                    onClick={() => {
                      if (unfinishedBeforeCheckout.length > 0) {
                        setShowCheckoutModal(true);
                      } else {
                        handleCheckOut('');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                  >
                    <MapPin size={14} /> Check Out
                  </button>
                )}

                {(duty.proofType === 'screenshot' || duty.proofType === 'media_screenshot') && !isDone && (
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer">
                    <Camera size={14} />
                    <span>{busyDutyId === duty.id ? 'Checking...' : 'Upload Proof'}</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      className="hidden"
                      onChange={(e) => handleScreenshotUpload(duty.id, e.target.files?.[0])}
                    />
                  </label>
                )}

                {(duty.proofType === 'auto_calls' || duty.proofType === 'auto_orders' || duty.proofType === 'auto_report') && !isDone && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                    <Upload size={12} /> Auto-tracked
                  </span>
                )}

                {isManager && isDone && (duty.proofType === 'screenshot' || duty.proofType === 'media_screenshot') && (
                  <button
                    type="button"
                    onClick={() => handleRejectProof(duty.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <XCircle size={12} /> Reject
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {showCheckoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">Unfinished Duties Reason Required</h3>
            <p className="text-xs text-slate-600">
              You have {unfinishedBeforeCheckout.length} unfinished duty(ies). Enter a written reason for your manager before checking out.
            </p>
            <textarea
              rows={3}
              value={checkoutReason}
              onChange={(e) => setCheckoutReason(e.target.value)}
              placeholder="Explain why duties are unfinished..."
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCheckoutModal(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!checkoutReason.trim() || busyDutyId === 'check_out'}
                onClick={() => handleCheckOut(checkoutReason)}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                Submit & Check Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
