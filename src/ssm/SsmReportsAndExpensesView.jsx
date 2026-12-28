import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  FileText,
  Receipt,
  RotateCcw,
  Send
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';

export default function SsmReportsAndExpensesView({ currentUser }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');

  const [tab, setTab] = useState('asm_review'); // asm_review | ssm_report | travel
  const [asmReports, setAsmReports] = useState([]);
  const [visitsToday, setVisitsToday] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [remarks, setRemarks] = useState('');
  const [reportMsg, setReportMsg] = useState('');

  // Travel expense form
  const [distanceKm, setDistanceKm] = useState('');
  const [ticketsCost, setTicketsCost] = useState('');
  const [stayCost, setStayCost] = useState('');
  const [foodCost, setFoodCost] = useState('');
  const [billPhotoName, setBillPhotoName] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'asmStateReports'), (snap) => {
      setAsmReports(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'ssmDealerVisits'), where('ssmUid', '==', uid), where('date', '==', today));
    const unsub = onSnapshot(q, (snap) => {
      setVisitsToday(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [uid, today]);

  useEffect(() => {
    const q = query(collection(db, 'ssmTravelExpenses'), where('ssmUid', '==', uid));
    const unsub = onSnapshot(q, (snap) => {
      setExpenses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [uid]);

  const handleReviewAsm = async (rep, status) => {
    await updateDoc(doc(db, 'asmStateReports', rep.id), {
      ssmReviewStatus: status,
      reviewedBy: currentUser?.fullName || currentUser?.name || 'SSM',
      reviewedAt: serverTimestamp()
    });
    await setDoc(
      doc(db, 'ssmDutyLogs', `${uid}_${today}`),
      {
        uid,
        date: today,
        updatedAt: serverTimestamp(),
        duties: {
          ssm_review_asm: {
            status: 'completed',
            completedAt: serverTimestamp(),
            proofSummary: `${status} ASM report (${rep.asmName})`
          }
        }
      },
      { merge: true }
    );
  };

  const handleSubmitSsmReport = async (e) => {
    e.preventDefault();
    setReportMsg('');
    await setDoc(
      doc(db, 'ssmDayReports', `${uid}_${today}`),
      {
        ssmUid: uid,
        ssmName: currentUser?.fullName || currentUser?.name || 'SSM',
        date: today,
        visitsCount: visitsToday.length,
        remarks: remarks.trim() || null,
        submittedAt: serverTimestamp()
      },
      { merge: true }
    );
    await setDoc(
      doc(db, 'ssmDutyLogs', `${uid}_${today}`),
      {
        uid,
        date: today,
        updatedAt: serverTimestamp(),
        duties: {
          ssm_day_report: {
            status: 'completed',
            completedAt: serverTimestamp(),
            proofSummary: `Day report submitted (${visitsToday.length} visits)`
          }
        }
      },
      { merge: true }
    );
    setReportMsg('SSM Day Report submitted.');
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const total = Number(ticketsCost || 0) + Number(stayCost || 0) + Number(foodCost || 0);
    await addDoc(collection(db, 'ssmTravelExpenses'), {
      ssmUid: uid,
      ssmName: currentUser?.fullName || currentUser?.name || 'SSM',
      date: today,
      distanceKm: Number(distanceKm || 0),
      ticketsCost: Number(ticketsCost || 0),
      stayCost: Number(stayCost || 0),
      foodCost: Number(foodCost || 0),
      totalAmount: total,
      billPhotoName: billPhotoName || 'Bill attached',
      status: 'Pending Approval',
      createdAt: serverTimestamp()
    });
    setDistanceKm('');
    setTicketsCost('');
    setStayCost('');
    setFoodCost('');
    setBillPhotoName('');
  };

  const handleExportCsv = () => {
    const csv = [
      'SSM,Date,Visits Done,Remarks',
      `"${currentUser?.fullName || currentUser?.name || 'SSM'}",${today},${visitsToday.length},"${remarks.replace(/"/g, '""')}"`
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ssm-day-report-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">SSM Reports, ASM Review & Travel</h1>
          <p className="mt-0.5 text-xs text-slate-500">Review ASM reports, submit your day report, and log travel expenses.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['asm_review', `ASM Reports (${asmReports.length})`],
            ['ssm_report', 'My Day Report'],
            ['travel', 'Travel Expenses']
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === id ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {tab === 'asm_review' && (
        <div className="space-y-2.5">
          {asmReports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div>
                <div className="font-bold text-sm text-slate-900">{r.asmName} · {r.period} ({r.date})</div>
                <div className="text-xs text-slate-500">State Doors Today: {r.stateDoorsToday ?? 0} · {r.remarks || 'No remarks'}</div>
                {r.ssmReviewStatus && (
                  <span className="mt-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">{r.ssmReviewStatus}</span>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => handleReviewAsm(r, 'Accepted')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer">
                  <CheckCircle2 size={13} /> Accept
                </button>
                <button type="button" onClick={() => handleReviewAsm(r, 'Sent Back')} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer">
                  <RotateCcw size={13} /> Send Back
                </button>
              </div>
            </div>
          ))}
          {asmReports.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">No ASM reports submitted yet.</div>
          )}
        </div>
      )}

      {tab === 'ssm_report' && (
        <form onSubmit={handleSubmitSsmReport} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><FileText size={16} className="text-[#1D63D8]" /> Auto-Filled Day Report ({today})</h2>
            <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Download size={13} /> Export CSV
            </button>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
            <strong>Dealers Visited Today:</strong> {visitsToday.length}
          </div>
          <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add remarks and next plan..." className="w-full rounded-xl border border-slate-300 p-3 text-xs" />
          {reportMsg && <p className="text-xs font-semibold text-emerald-700">{reportMsg}</p>}
          <div className="flex justify-end">
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">
              <Send size={14} /> Submit Day Report
            </button>
          </div>
        </form>
      )}

      {tab === 'travel' && (
        <div className="space-y-4">
          <form onSubmit={handleAddExpense} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><Receipt size={16} className="text-[#1D63D8]" /> Log Travel Expense</h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
              <input type="number" required value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} placeholder="Distance (km) *" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" value={ticketsCost} onChange={(e) => setTicketsCost(e.target.value)} placeholder="Tickets ₹" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" value={stayCost} onChange={(e) => setStayCost(e.target.value)} placeholder="Stay ₹" className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" value={foodCost} onChange={(e) => setFoodCost(e.target.value)} placeholder="Food ₹" className="rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                {billPhotoName || 'Attach Bill Photo'}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => setBillPhotoName(e.target.files?.[0]?.name || '')} />
              </label>
              <button type="submit" className="rounded-lg bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">Submit Expense Claim</button>
            </div>
          </form>

          <div className="space-y-2">
            {expenses.map((ex) => (
              <div key={ex.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{ex.date} · {ex.distanceKm} km · ₹{Number(ex.totalAmount || 0).toLocaleString()}</div>
                  <div className="text-slate-500">Bill: {ex.billPhotoName}</div>
                </div>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">{ex.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
