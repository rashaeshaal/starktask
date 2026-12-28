import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Lock,
  MapPin,
  Plus,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import { SHOWROOM_STAGES, SSM_COMPULSORY_DUTIES } from './ssmDutiesConfig';

function formatServerTime(ts) {
  if (!ts) return '—';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
}

export default function SsmShowroomView({ currentUser }) {
  const today = getTodayDateString();
  const monthPrefix = today.slice(0, 7);
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const isManagement = ['cso', 'chief sales officer', 'gm', 'general manager', 'md', 'managing director', 'admin'].some((r) =>
    String(currentUser?.role || '').toLowerCase().includes(r)
  );

  const [tab, setTab] = useState('pipeline'); // pipeline | duties
  const [leads, setLeads] = useState([]);
  const [dutyLog, setDutyLog] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [advanceLead, setAdvanceLead] = useState(null);

  // Add lead form
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadTown, setLeadTown] = useState('');
  const [leadBusiness, setLeadBusiness] = useState('');
  const [leadSource, setLeadSource] = useState('');
  const [nextActionDate, setNextActionDate] = useState(today);
  const [stageNote, setStageNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'ssmShowroomLeads'));
    const unsub = onSnapshot(q, (snap) => {
      setLeads(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'ssmDutyLogs', `${uid}_${today}`), (snap) => {
      setDutyLog(snap.exists() ? snap.data() : null);
    });
    return () => unsub();
  }, [uid, today]);

  const openedThisMonth = useMemo(
    () => leads.filter((l) => l.stage === 8 && l.managementConfirmed && String(l.openedDate || '').startsWith(monthPrefix)).length,
    [leads, monthPrefix]
  );

  const handleAddLead = async (e) => {
    e.preventDefault();
    if (!leadName.trim() || !leadPhone.trim() || !leadTown.trim()) return;
    setSaving(true);
    try {
      await addDoc(collection(db, 'ssmShowroomLeads'), {
        ssmUid: uid,
        ssmName: currentUser?.fullName || currentUser?.name || 'SSM',
        state: currentUser?.state || currentUser?.region || '',
        name: leadName.trim(),
        phone: leadPhone.trim(),
        town: leadTown.trim(),
        presentBusiness: leadBusiness.trim(),
        source: leadSource.trim(),
        stage: 1,
        nextActionDate,
        managementConfirmed: false,
        createdAt: serverTimestamp()
      });
      setShowAdd(false);
      setLeadName('');
      setLeadPhone('');
      setLeadTown('');
      setLeadBusiness('');
      setLeadSource('');
    } finally {
      setSaving(false);
    }
  };

  const handleAdvanceStage = async (e) => {
    e.preventDefault();
    if (!advanceLead || !stageNote.trim()) return;
    const nextStage = Math.min(8, Number(advanceLead.stage || 1) + 1);
    await updateDoc(doc(db, 'ssmShowroomLeads', advanceLead.id), {
      stage: nextStage,
      lastNote: stageNote.trim(),
      nextActionDate,
      ...(nextStage === 8 ? { openedDate: today } : {}),
      updatedAt: serverTimestamp()
    });
    await setDoc(
      doc(db, 'ssmDutyLogs', `${uid}_${today}`),
      {
        uid,
        date: today,
        updatedAt: serverTimestamp(),
        duties: {
          ssm_move_leads: {
            status: 'completed',
            completedAt: serverTimestamp(),
            proofSummary: `Moved ${advanceLead.name} to Stage ${nextStage}`
          }
        }
      },
      { merge: true }
    );
    setAdvanceLead(null);
    setStageNote('');
  };

  const handleConfirmOpen = async (lead) => {
    await updateDoc(doc(db, 'ssmShowroomLeads', lead.id), {
      managementConfirmed: true,
      confirmedBy: currentUser?.fullName || currentUser?.name || 'Management',
      confirmedAt: serverTimestamp()
    });
  };

  const handleSsmCheck = async (dutyId) => {
    const loc = await new Promise((resolve) => {
      if (!navigator.geolocation) return resolve({ label: 'Location unavailable' });
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ label: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}` }),
        () => resolve({ label: 'Location denied' }),
        { timeout: 5000 }
      );
    });
    await setDoc(
      doc(db, 'ssmDutyLogs', `${uid}_${today}`),
      {
        uid,
        date: today,
        updatedAt: serverTimestamp(),
        duties: {
          [dutyId]: {
            status: 'completed',
            completedAt: serverTimestamp(),
            proofSummary: `${dutyId === 'ssm_start_day' ? 'Started day' : 'Ended day'} (${loc.label})`
          }
        }
      },
      { merge: true }
    );
  };

  const dutiesState = dutyLog?.duties || {};

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">SSM Exclusive Showrooms & Duties</h1>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
              {openedThisMonth} / 2 Opened ({monthPrefix})
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Track exclusive showroom openings across 8 stages. No sales target or sales rank is shown.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('pipeline')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === 'pipeline' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Showroom Pipeline ({leads.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('duties')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === 'duties' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            My SSM Duties
          </button>
        </div>
      </header>

      {openedThisMonth < 2 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
          <AlertTriangle size={15} className="shrink-0" />
          <span>Early Warning: {openedThisMonth} of 2 exclusive showrooms confirmed open this month.</span>
        </div>
      )}

      {tab === 'pipeline' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
            >
              <Plus size={14} /> Add Showroom Lead
            </button>
          </div>

          <div className="space-y-2.5">
            {leads.map((lead) => {
              const stageObj = SHOWROOM_STAGES.find((s) => s.id === Number(lead.stage || 1)) || SHOWROOM_STAGES[0];
              const isOverdue = lead.stage < 8 && lead.nextActionDate && lead.nextActionDate < today;

              return (
                <div
                  key={lead.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 shadow-2xs ${
                    isOverdue ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 size={15} className="text-[#1D63D8]" />
                      <span className="text-sm font-bold text-slate-900">{lead.name}</span>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                        {stageObj.name}
                      </span>
                      {isOverdue && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          OVERDUE ({lead.nextActionDate})
                        </span>
                      )}
                      {lead.managementConfirmed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 size={10} /> Confirmed Open
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {lead.town} · {lead.phone} · Next action: {lead.nextActionDate || '—'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {lead.stage < 8 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdvanceLead(lead);
                          setStageNote('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
                      >
                        Move Stage <ArrowRight size={13} />
                      </button>
                    )}
                    {lead.stage === 8 && !lead.managementConfirmed && isManagement && (
                      <button
                        type="button"
                        onClick={() => handleConfirmOpen(lead)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Confirm Opening
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {leads.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">
                No showroom leads added yet.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'duties' && (
        <div className="space-y-2.5">
          {SSM_COMPULSORY_DUTIES.map((duty) => {
            const entry = dutiesState[duty.id];
            const isDone = entry?.status === 'completed';
            return (
              <div key={duty.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${isDone ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
                <div className="flex items-start gap-3">
                  {isDone ? <CheckCircle2 size={20} className="text-emerald-600 mt-0.5" /> : <Lock size={18} className="text-slate-400 mt-0.5" />}
                  <div>
                    <div className="text-sm font-bold text-slate-900">{duty.order}. {duty.title}</div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isDone ? `${entry.proofSummary} · ${formatServerTime(entry.completedAt)}` : `Proof: ${duty.proofLabel}`}
                    </p>
                  </div>
                </div>
                {(duty.proofType === 'location_start' || duty.proofType === 'location_end') && !isDone && (
                  <button
                    type="button"
                    onClick={() => handleSsmCheck(duty.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
                  >
                    <MapPin size={14} /> {duty.proofType === 'location_start' ? 'Start Day' : 'End Day'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleAddLead} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Add Exclusive Showroom Lead</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={18} /></button>
            </div>
            <input required value={leadName} onChange={(e) => setLeadName(e.target.value)} placeholder="Lead / Party Name *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} placeholder="Phone *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required value={leadTown} onChange={(e) => setLeadTown(e.target.value)} placeholder="Town / City *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input value={leadBusiness} onChange={(e) => setLeadBusiness(e.target.value)} placeholder="Present Business" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input value={leadSource} onChange={(e) => setLeadSource(e.target.value)} placeholder="How the lead came" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="date" value={nextActionDate} onChange={(e) => setNextActionDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">Save Lead</button>
            </div>
          </form>
        </div>
      )}

      {advanceLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handleAdvanceStage} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Move Stage — {advanceLead.name}</h3>
              <button type="button" onClick={() => setAdvanceLead(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={18} /></button>
            </div>
            <p className="text-xs text-slate-500">
              Next: <strong>{SHOWROOM_STAGES.find((s) => s.id === Number(advanceLead.stage || 1) + 1)?.name}</strong>
            </p>
            <textarea required rows={3} value={stageNote} onChange={(e) => setStageNote(e.target.value)} placeholder="Record required stage details & notes..." className="w-full rounded-lg border border-slate-300 p-2.5 text-xs" />
            <input type="date" required value={nextActionDate} onChange={(e) => setNextActionDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdvanceLead(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">Advance Stage</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
