import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc, collection, doc, getDocs, onSnapshot, orderBy, query,
  serverTimestamp, updateDoc
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  AlertTriangle, Calendar, Camera, CheckCircle2, Clock, MapPin,
  Phone, Plus, RefreshCw, Search, ShieldCheck, User, Wrench, X
} from 'lucide-react';
import { db, storage } from '../firebase';
import { getTodayDateString } from '../dateUtils';
import {
  computeDueTimeIso, generateTicketNumber, getServiceRole,
  ISSUE_TYPES, VISIT_SLOTS
} from './serviceTicketConfig';

const STATUS_BADGE = {
  New: 'bg-slate-100 text-slate-700',
  Assigned: 'bg-blue-50 text-blue-700',
  Accepted: 'bg-indigo-50 text-indigo-700',
  'On the way': 'bg-amber-50 text-amber-700',
  'In progress': 'bg-amber-100 text-amber-800',
  'Waiting for parts': 'bg-purple-50 text-purple-700',
  'Revisit needed': 'bg-orange-50 text-orange-700',
  Resolved: 'bg-emerald-50 text-emerald-700',
  Closed: 'bg-emerald-100 text-emerald-900',
  Reopened: 'bg-rose-50 text-rose-700',
  Cancelled: 'bg-slate-200 text-slate-600'
};

export default function ServiceTicketsView({ currentUser, employees = [], dealers = [] }) {
  const serviceRole = getServiceRole(currentUser);
  const myId = String(currentUser?.id || currentUser?.uid || currentUser?.employeeId || '');
  const myName = currentUser?.fullName || currentUser?.name || 'Staff';
  const today = getTodayDateString();

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [managerTab, setManagerTab] = useState('unassigned'); // unassigned | workload | verify | overdue | all

  const [showNewModal, setShowNewModal] = useState(false);
  const [linkedParent, setLinkedParent] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [visits, setVisits] = useState([]);
  const [history, setHistory] = useState([]);

  const [visitModalTicket, setVisitModalTicket] = useState(null);
  const [rejectModal, setRejectModal] = useState(null); // { ticket, mode: 'reject'|'cancel', reason: '' }

  // New ticket form state
  const [form, setForm] = useState({
    customerName: '', phone: '', address: '', dealerName: '', orderId: '',
    doorModel: '', issueType: ISSUE_TYPES[0], description: '', priority: 'Normal',
    visitDate: today, visitSlot: VISIT_SLOTS[0], technicianId: ''
  });
  const [saving, setSaving] = useState(false);

  // Visit form state
  const [visitForm, setVisitForm] = useState({
    location: '', notes: '', partsUsed: '', outcome: 'Resolved',
    beforeFile: null, afterFile: null
  });
  const [visitSaving, setVisitSaving] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'serviceTickets'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      setTickets(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (err) => {
      setError(err?.message || 'Could not load service tickets.');
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!selectedTicket?.id) {
      setVisits([]);
      setHistory([]);
      return undefined;
    }
    const u1 = onSnapshot(
      query(collection(db, 'serviceTickets', selectedTicket.id, 'visits'), orderBy('createdAt', 'desc')),
      snap => setVisits(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'serviceTickets', selectedTicket.id, 'history'), orderBy('createdAt', 'desc')),
      snap => setHistory(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    return () => { u1(); u2(); };
  }, [selectedTicket?.id]);

  // Technicians reporting to current manager (or all technicians for director/coordinator)
  const technicians = useMemo(() => {
    return employees.filter(e => {
      const r = String(e.role || e.designation || '').toLowerCase();
      const d = String(e.department || e.departmentId || '').toLowerCase();
      const isTech = r.includes('technician') || (d === 'service' && !r.includes('manager') && !r.includes('coordinator'));
      if (!isTech) return false;
      if (serviceRole === 'manager') {
        const mgr = String(e.reportingManagerId || e.reportsTo || '');
        return mgr === myId || mgr === currentUser?.employeeId || mgr === `emp_${currentUser?.employeeId}`;
      }
      return true;
    });
  }, [employees, serviceRole, myId, currentUser?.employeeId]);

  const logHistory = async (ticketId, action, details = '') => {
    await addDoc(collection(db, 'serviceTickets', ticketId, 'history'), {
      action,
      details,
      actorId: myId,
      actorName: myName,
      actorRole: currentUser?.role || serviceRole,
      createdAt: serverTimestamp()
    });
  };

  const visibleTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter(t => {
      if (serviceRole === 'technician' && String(t.technicianId || '') !== myId) return false;
      if (q) {
        const matchNum = String(t.ticketNumber || '').toLowerCase().includes(q);
        const matchPhone = String(t.phone || '').toLowerCase().includes(q);
        const matchCust = String(t.customerName || '').toLowerCase().includes(q);
        if (!matchNum && !matchPhone && !matchCust) return false;
      }
      return true;
    });
  }, [tickets, serviceRole, myId, search]);

  const isOverdue = (t) => {
    if (['Resolved', 'Closed', 'Cancelled'].includes(t.status)) return false;
    return t.dueTime && t.dueTime < new Date().toISOString();
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!form.customerName.trim() || !form.phone.trim()) return;
    setSaving(true);
    try {
      const tech = technicians.find(t => (t.id || t.uid) === form.technicianId);
      const status = tech ? 'Assigned' : 'New';
      const docRef = await addDoc(collection(db, 'serviceTickets'), {
        ticketNumber: generateTicketNumber(),
        ...form,
        technicianName: tech ? (tech.fullName || tech.name) : '',
        status,
        dueTime: computeDueTimeIso(form.priority),
        parentTicketId: linkedParent?.id || null,
        parentTicketNumber: linkedParent?.ticketNumber || null,
        createdById: myId,
        createdByName: myName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await logHistory(docRef.id, 'TICKET_CREATED', `Status: ${status}${tech ? `, Assigned to ${tech.fullName || tech.name}` : ''}`);
      setShowNewModal(false);
      setLinkedParent(null);
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTech = async (ticket, techId) => {
    const tech = technicians.find(t => (t.id || t.uid) === techId);
    if (!tech) return;
    const techName = tech.fullName || tech.name;
    await updateDoc(doc(db, 'serviceTickets', ticket.id), {
      technicianId: tech.id || tech.uid,
      technicianName: techName,
      status: 'Assigned',
      updatedAt: serverTimestamp()
    });
    await logHistory(ticket.id, 'ASSIGNED', `Assigned to ${techName}`);
  };

  const handleStatusStep = async (ticket, nextStatus, extra = {}) => {
    await updateDoc(doc(db, 'serviceTickets', ticket.id), {
      status: nextStatus,
      ...extra,
      updatedAt: serverTimestamp()
    });
    await logHistory(ticket.id, 'STATUS_CHANGE', `Changed to ${nextStatus}${extra.reason ? ` (${extra.reason})` : ''}`);
  };

  const handleSubmitVisit = async (e) => {
    e.preventDefault();
    if (!visitModalTicket) return;
    if (visitForm.outcome === 'Resolved' && (!visitForm.beforeFile || !visitForm.afterFile || !visitForm.notes.trim())) {
      alert('Resolved status requires Before photo, After photo, and Notes.');
      return;
    }
    setVisitSaving(true);
    try {
      let beforeUrl = '';
      let afterUrl = '';
      if (visitForm.beforeFile) {
        const r1 = ref(storage, `serviceTickets/${visitModalTicket.id}/visits/${Date.now()}_before_${visitForm.beforeFile.name}`);
        await uploadBytes(r1, visitForm.beforeFile);
        beforeUrl = await getDownloadURL(r1);
      }
      if (visitForm.afterFile) {
        const r2 = ref(storage, `serviceTickets/${visitModalTicket.id}/visits/${Date.now()}_after_${visitForm.afterFile.name}`);
        await uploadBytes(r2, visitForm.afterFile);
        afterUrl = await getDownloadURL(r2);
      }
      await addDoc(collection(db, 'serviceTickets', visitModalTicket.id, 'visits'), {
        technicianId: myId,
        technicianName: myName,
        checkInTime: new Date().toISOString(),
        location: visitForm.location.trim(),
        notes: visitForm.notes.trim(),
        partsUsed: visitForm.partsUsed.trim(),
        outcome: visitForm.outcome,
        beforePhotoUrl: beforeUrl,
        afterPhotoUrl: afterUrl,
        createdAt: serverTimestamp()
      });
      await updateDoc(doc(db, 'serviceTickets', visitModalTicket.id), {
        status: visitForm.outcome,
        lastVisitBy: myId,
        lastVisitByName: myName,
        updatedAt: serverTimestamp()
      });
      await logHistory(visitModalTicket.id, 'VISIT_RECORDED', `Outcome: ${visitForm.outcome}`);
      setVisitModalTicket(null);
      setVisitForm({ location: '', notes: '', partsUsed: '', outcome: 'Resolved', beforeFile: null, afterFile: null });
    } finally {
      setVisitSaving(false);
    }
  };

  const canVerify = (t) => {
    if (t.lastVisitBy === myId) return false; // Nobody verifies their own work
    return serviceRole === 'manager' || serviceRole === 'director';
  };

  const managerFiltered = useMemo(() => {
    if (managerTab === 'unassigned') return visibleTickets.filter(t => !t.technicianId && t.status !== 'Closed' && t.status !== 'Cancelled');
    if (managerTab === 'verify') return visibleTickets.filter(t => t.status === 'Resolved' || t.status === 'Cancel Requested');
    if (managerTab === 'overdue') return visibleTickets.filter(isOverdue);
    return visibleTickets;
  }, [visibleTickets, managerTab]);

  return (
    <div className="space-y-4 text-[#142444]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-[#14283F]">Service Tickets</h1>
          <p className="text-xs text-slate-500">
            {serviceRole === 'technician' ? "Today's assigned service visits" : 'Service complaints, assignments, and verification'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket # or phone..."
              className="rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs w-52"
            />
          </div>
          {(serviceRole === 'coordinator' || serviceRole === 'manager' || serviceRole === 'director') && (
            <button
              type="button"
              onClick={() => { setLinkedParent(null); setShowNewModal(true); }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#14283F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D3854] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New Ticket
            </button>
          )}
        </div>
      </div>

      {/* Manager Tabs */}
      {(serviceRole === 'manager' || serviceRole === 'director') && (
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'unassigned', label: 'Unassigned' },
            { id: 'workload', label: 'Technician Workload' },
            { id: 'verify', label: 'Verification Queue' },
            { id: 'overdue', label: 'Overdue' },
            { id: 'all', label: 'All Tickets' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setManagerTab(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                managerTab === tab.id ? 'bg-[#1D63D8] text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {loading && <p className="text-xs text-slate-500 p-4">Loading service tickets...</p>}
      {error && <p className="text-xs text-rose-600 p-4">{error}</p>}

      {/* Technician Workload Board */}
      {(serviceRole === 'manager' || serviceRole === 'director') && managerTab === 'workload' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {technicians.map(tech => {
            const tid = tech.id || tech.uid;
            const assigned = tickets.filter(t => t.technicianId === tid && !['Closed', 'Cancelled'].includes(t.status));
            return (
              <div key={tid} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{tech.fullName || tech.name}</span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">{assigned.length} active</span>
                </div>
                <p className="text-xs text-slate-500">{tech.role || 'Service Technician'}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Ticket List / Technician Mobile Cards */}
      {managerTab !== 'workload' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {(serviceRole === 'manager' || serviceRole === 'director' ? managerFiltered : visibleTickets).length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              No service tickets found.
            </div>
          ) : (serviceRole === 'manager' || serviceRole === 'director' ? managerFiltered : visibleTickets).map(t => {
            const overdue = isOverdue(t);
            const nextStep =
              t.status === 'Assigned' ? { label: 'Accept', next: 'Accepted' } :
              t.status === 'Accepted' ? { label: 'On the way', next: 'On the way' } :
              t.status === 'On the way' ? { label: 'Start Work', next: 'In progress' } :
              null;

            return (
              <div key={t.id} onClick={() => setSelectedTicket(t)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3 cursor-pointer hover:border-blue-300">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-blue-700">{t.ticketNumber}</span>
                    <h3 className="text-sm font-bold text-slate-900">{t.customerName}</h3>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[t.status] || 'bg-slate-100'}`}>
                      {t.status}
                    </span>
                    {overdue && <span className="text-[10px] font-bold text-rose-600">Overdue</span>}
                  </div>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p>{t.issueType} · {t.doorModel || 'Door'}</p>
                  <p className="truncate">{t.address}</p>
                  {t.visitDate && <p className="text-[11px] text-slate-500">Visit: {t.visitDate} ({t.visitSlot})</p>}
                  {t.technicianName && <p className="text-[11px] font-medium text-slate-700">Tech: {t.technicianName}</p>}
                </div>

                {/* Technician Mobile-First Actions */}
                {serviceRole === 'technician' && t.status !== 'Closed' && t.status !== 'Cancelled' && (
                  <div className="pt-2 border-t border-slate-100 space-y-2" onClick={e => e.stopPropagation()}>
                    <div className="grid grid-cols-2 gap-2">
                      <a href={`tel:${t.phone}`} className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700">
                        <Phone className="w-3.5 h-3.5" /> Call
                      </a>
                      <a href={`https://maps.google.com/?q=${encodeURIComponent(t.address || '')}`} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700">
                        <MapPin className="w-3.5 h-3.5" /> Map
                      </a>
                    </div>
                    {nextStep ? (
                      <button
                        type="button"
                        onClick={() => handleStatusStep(t, nextStep.next)}
                        className="w-full rounded-xl bg-[#1D63D8] py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        {nextStep.label}
                      </button>
                    ) : t.status === 'In progress' && (
                      <button
                        type="button"
                        onClick={() => setVisitModalTicket(t)}
                        className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Record Visit &amp; Resolve
                      </button>
                    )}
                    {t.status === 'Assigned' && (
                      <button
                        type="button"
                        onClick={() => setRejectModal({ ticket: t, mode: 'reject', reason: '' })}
                        className="w-full rounded-xl border border-rose-200 py-1.5 text-[11px] font-semibold text-rose-700 cursor-pointer"
                      >
                        Reject Assignment
                      </button>
                    )}
                  </div>
                )}

                {/* Manager Quick Assign / Verify */}
                {(serviceRole === 'manager' || serviceRole === 'director') && (
                  <div className="pt-2 border-t border-slate-100 space-y-2" onClick={e => e.stopPropagation()}>
                    {t.status !== 'Closed' && t.status !== 'Cancelled' && (
                      <select
                        value={t.technicianId || ''}
                        onChange={(e) => handleAssignTech(t, e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Assign Technician...</option>
                        {technicians.map(tech => (
                          <option key={tech.id || tech.uid} value={tech.id || tech.uid}>
                            {tech.fullName || tech.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {t.status === 'Resolved' && canVerify(t) && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleStatusStep(t, 'Closed')}
                          className="rounded-xl bg-emerald-600 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Verify &amp; Close
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusStep(t, 'Revisit needed')}
                          className="rounded-xl border border-amber-300 bg-amber-50 py-1.5 text-xs font-semibold text-amber-800 cursor-pointer"
                        >
                          Revisit Needed
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* New Ticket Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#14283F]">
                {linkedParent ? `Repeat Complaint (${linkedParent.ticketNumber})` : 'New Service Ticket'}
              </h3>
              <button type="button" onClick={() => setShowNewModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateTicket} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="Customer Name *" value={form.customerName} onChange={e => setForm(f => ({ ...f, customerName: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2" />
                <input required placeholder="Phone *" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <input placeholder="Address" value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="Dealer Name" value={form.dealerName} onChange={e => setForm(f => ({ ...f, dealerName: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2" />
                <input placeholder="Door Model" value={form.doorModel} onChange={e => setForm(f => ({ ...f, doorModel: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.issueType} onChange={e => setForm(f => ({ ...f, issueType: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2">
                  {ISSUE_TYPES.map(i => <option key={i} value={i}>{i}</option>)}
                </select>
                <select value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2">
                  <option value="Urgent">Urgent (4h)</option>
                  <option value="High">High (24h)</option>
                  <option value="Normal">Normal (48h)</option>
                  <option value="Low">Low (7 days)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" value={form.visitDate} onChange={e => setForm(f => ({ ...f, visitDate: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2" />
                <select value={form.visitSlot} onChange={e => setForm(f => ({ ...f, visitSlot: e.target.value }))} className="rounded-xl border border-slate-200 px-3 py-2">
                  {VISIT_SLOTS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <textarea rows={2} placeholder="Issue description..." value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-[#14283F] px-4 py-2 font-semibold text-white">{saving ? 'Saving...' : 'Create Ticket'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Visit Modal */}
      {visitModalTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-3">
            <h3 className="text-base font-bold text-[#14283F]">Record Visit — {visitModalTicket.ticketNumber}</h3>
            <form onSubmit={handleSubmitVisit} className="space-y-3 text-xs">
              <input placeholder="Check-in Location" value={visitForm.location} onChange={e => setVisitForm(f => ({ ...f, location: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <div className="grid grid-cols-2 gap-3">
                <label className="block border border-dashed border-slate-300 rounded-xl p-2 text-center cursor-pointer">
                  <Camera className="w-4 h-4 mx-auto mb-1 text-slate-400" />
                  <span>{visitForm.beforeFile ? visitForm.beforeFile.name : 'Before Photo *'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={e => setVisitForm(f => ({ ...f, beforeFile: e.target.files?.[0] || null }))} />
                </label>
                <label className="block border border-dashed border-slate-300 rounded-xl p-2 text-center cursor-pointer">
                  <Camera className="w-4 h-4 mx-auto mb-1 text-slate-400" />
                  <span>{visitForm.afterFile ? visitForm.afterFile.name : 'After Photo *'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={e => setVisitForm(f => ({ ...f, afterFile: e.target.files?.[0] || null }))} />
                </label>
              </div>
              <input placeholder="Parts used / needed" value={visitForm.partsUsed} onChange={e => setVisitForm(f => ({ ...f, partsUsed: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <textarea rows={2} required placeholder="Visit notes *" value={visitForm.notes} onChange={e => setVisitForm(f => ({ ...f, notes: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <select value={visitForm.outcome} onChange={e => setVisitForm(f => ({ ...f, outcome: e.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="Resolved">Resolved</option>
                <option value="Waiting for parts">Waiting for parts</option>
                <option value="Revisit needed">Revisit needed</option>
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setVisitModalTicket(null)} className="rounded-xl border border-slate-200 px-4 py-2">Cancel</button>
                <button type="submit" disabled={visitSaving} className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white">{visitSaving ? 'Saving...' : 'Submit Visit'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject / Cancel Reason Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3 text-xs">
            <h3 className="text-sm font-bold">{rejectModal.mode === 'reject' ? 'Reject Assignment' : 'Request Cancellation'}</h3>
            <textarea rows={3} required placeholder="Enter reason..." value={rejectModal.reason} onChange={e => setRejectModal(r => ({ ...r, reason: e.target.value }))} className="w-full rounded-xl border border-slate-200 p-2.5" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectModal(null)} className="rounded-xl border border-slate-200 px-3 py-1.5">Cancel</button>
              <button
                type="button"
                disabled={!rejectModal.reason.trim()}
                onClick={async () => {
                  const { ticket, mode, reason } = rejectModal;
                  setRejectModal(null);
                  if (mode === 'reject') {
                    await handleStatusStep(ticket, 'New', { technicianId: '', technicianName: '', reason });
                  } else {
                    await handleStatusStep(ticket, 'Cancel Requested', { reason });
                  }
                }}
                className="rounded-xl bg-rose-600 px-3 py-1.5 font-semibold text-white"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Detail Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setSelectedTicket(null)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl max-h-[85vh] overflow-y-auto space-y-4 text-xs" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-bold text-blue-700">{selectedTicket.ticketNumber}</span>
                <h3 className="text-base font-bold">{selectedTicket.customerName}</h3>
              </div>
              <button type="button" onClick={() => setSelectedTicket(null)}><X className="w-4 h-4" /></button>
            </div>
            <p><strong>Phone:</strong> {selectedTicket.phone} · <strong>Address:</strong> {selectedTicket.address}</p>
            <p><strong>Issue:</strong> {selectedTicket.issueType} · <strong>Priority:</strong> {selectedTicket.priority}</p>
            {selectedTicket.description && <p className="rounded-xl bg-slate-50 p-3">{selectedTicket.description}</p>}
            {selectedTicket.status === 'Closed' && (
              <button
                type="button"
                onClick={() => {
                  setLinkedParent(selectedTicket);
                  setForm(f => ({ ...f, customerName: selectedTicket.customerName, phone: selectedTicket.phone, address: selectedTicket.address, dealerName: selectedTicket.dealerName || '', doorModel: selectedTicket.doorModel || '' }));
                  setSelectedTicket(null);
                  setShowNewModal(true);
                }}
                className="rounded-xl bg-[#14283F] px-3 py-2 font-semibold text-white cursor-pointer"
              >
                Create Linked Repeat Complaint
              </button>
            )}
            <div>
              <h4 className="font-bold mb-1">Visits ({visits.length})</h4>
              {visits.map(v => (
                <div key={v.id} className="rounded-xl border border-slate-200 p-2.5 mb-2 space-y-1">
                  <p className="font-semibold">{v.technicianName} — {v.outcome}</p>
                  <p>{v.notes}</p>
                </div>
              ))}
            </div>
            <div>
              <h4 className="font-bold mb-1">History ({history.length})</h4>
              {history.map(h => (
                <p key={h.id} className="text-[11px] text-slate-500">• {h.actorName}: {h.action} — {h.details}</p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
