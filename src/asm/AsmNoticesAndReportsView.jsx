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
  Bell,
  Camera,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Send,
  Share2,
  X
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayDateString } from '../dateUtils';

export default function AsmNoticesAndReportsView({ currentUser, bookings = [] }) {
  const today = getTodayDateString();
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const asmState = String(currentUser?.state || currentUser?.region || 'All').trim();
  const isPoster = ['cso', 'chief sales officer', 'ssm', 'gm', 'general manager', 'md', 'managing director', 'admin'].some((r) =>
    String(currentUser?.role || '').toLowerCase().includes(r)
  );

  const [tab, setTab] = useState('notices'); // notices | report
  const [reportPeriod, setReportPeriod] = useState('Daily'); // Daily | Weekly | Monthly
  const [notices, setNotices] = useState([]);
  const [proofs, setProofs] = useState({});
  const [showNewNotice, setShowNewNotice] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeType, setNoticeType] = useState('Special Announcement');
  const [noticeBody, setNoticeBody] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'companyNotices'), (snap) => {
      setNotices(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'asmNoticeProofs'), where('asmUid', '==', uid));
    const unsub = onSnapshot(q, (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        map[String(d.data().noticeId)] = d.data();
      });
      setProofs(map);
    });
    return () => unsub();
  }, [uid]);

  const handlePostNotice = async (e) => {
    e.preventDefault();
    if (!noticeTitle.trim()) return;
    await addDoc(collection(db, 'companyNotices'), {
      title: noticeTitle.trim(),
      type: noticeType,
      body: noticeBody.trim(),
      targetState: asmState,
      postedBy: currentUser?.fullName || currentUser?.name || 'Management',
      postedDate: today,
      createdAt: serverTimestamp()
    });
    setShowNewNotice(false);
    setNoticeTitle('');
    setNoticeBody('');
  };

  const handleUploadNoticeProof = async (notice, file) => {
    if (!file) return;
    await setDoc(doc(db, 'asmNoticeProofs', `${uid}_${notice.id}`), {
      asmUid: uid,
      noticeId: notice.id,
      fileName: file.name,
      uploadedAt: serverTimestamp()
    });
  };

  const stateDoorsToday = useMemo(() => {
    return bookings
      .filter((b) => String(b.bookingDate || '').slice(0, 10) === today && !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()))
      .reduce((s, b) => s + (Number(b.totalQuantity) || 0), 0);
  }, [bookings, today]);

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      await setDoc(
        doc(db, 'asmStateReports', `${uid}_${today}_${reportPeriod}`),
        {
          asmUid: uid,
          asmName: currentUser?.fullName || currentUser?.name || 'ASM',
          state: asmState,
          date: today,
          period: reportPeriod,
          stateDoorsToday,
          remarks: remarks.trim() || null,
          submittedAt: serverTimestamp()
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'asmDutyLogs', `${uid}_${today}`),
        {
          uid,
          date: today,
          updatedAt: serverTimestamp(),
          duties: {
            send_state_report: {
              status: 'completed',
              completedAt: serverTimestamp(),
              proofSummary: `${reportPeriod} state report submitted to SSM`
            }
          }
        },
        { merge: true }
      );
      setMsg(`${reportPeriod} report submitted to State Sales Manager.`);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const csv = [
      'ASM,State,Date,Period,Doors Today,Remarks',
      `"${currentUser?.fullName || currentUser?.name || 'ASM'}","${asmState}",${today},${reportPeriod},${stateDoorsToday},"${remarks.replace(/"/g, '""')}"`
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `asm-state-report-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Company Notices & State Reports to SSM</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Share official notices to dealers and submit Daily/Weekly/Monthly reports to the State Sales Manager.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('notices')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === 'notices' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Company Notices ({notices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${tab === 'report' ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            State Report to SSM
          </button>
        </div>
      </header>

      {tab === 'notices' && (
        <div className="space-y-3">
          {isPoster && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowNewNotice(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer"
              >
                <Plus size={14} /> Post Company Notice
              </button>
            </div>
          )}

          {notices.map((n) => {
            const proof = proofs[n.id];
            const waText = encodeURIComponent(`*${n.title}* (${n.type})\n${n.body || ''}`);
            return (
              <div key={n.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Bell size={15} className="text-[#1D63D8]" />
                    <span className="text-sm font-bold text-slate-900">{n.title}</span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">{n.type}</span>
                    {proof && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 size={10} /> Sent
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.body}</p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`https://wa.me/?text=${waText}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Share2 size={13} /> Share to WhatsApp
                  </a>
                  {!proof && (
                    <label className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer">
                      <Camera size={13} /> Upload Proof
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadNoticeProof(n, e.target.files?.[0])} />
                    </label>
                  )}
                </div>
              </div>
            );
          })}
          {notices.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">
              No company notices posted yet.
            </div>
          )}
        </div>
      )}

      {tab === 'report' && (
        <form onSubmit={handleSubmitReport} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {['Daily', 'Weekly', 'Monthly'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReportPeriod(p)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    reportPeriod === p ? 'bg-[#1D63D8] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download size={14} /> Export CSV
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
            <strong>State Sales Today:</strong> {stateDoorsToday} Doors · <strong>Date:</strong> {today}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
              <FileText size={13} /> Reasons, Problems & Next Plan
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Add state summary, issues, and plan for SSM..."
              className="w-full rounded-xl border border-slate-300 p-3 text-xs"
            />
          </div>

          {msg && <p className="text-xs font-semibold text-emerald-700">{msg}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] disabled:opacity-50 cursor-pointer"
            >
              <Send size={14} /> {saving ? 'Submitting...' : `Submit ${reportPeriod} Report to SSM`}
            </button>
          </div>
        </form>
      )}

      {showNewNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form onSubmit={handlePostNotice} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Post Company Notice</h3>
              <button type="button" onClick={() => setShowNewNotice(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={18} /></button>
            </div>
            <input required value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} placeholder="Notice Title *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <select value={noticeType} onChange={(e) => setNoticeType(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option>Public / Company Holiday</option>
              <option>Company Function / Event</option>
              <option>Special Poster</option>
              <option>Special Announcement</option>
            </select>
            <textarea rows={3} value={noticeBody} onChange={(e) => setNoticeBody(e.target.value)} placeholder="Notice message..." className="w-full rounded-lg border border-slate-300 p-2.5 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewNotice(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#1D63D8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">Post Notice</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
