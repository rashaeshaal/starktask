import React, { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { getTodayDateString } from './dateUtils';

const SCHEDULE_TYPES = ['Meeting', 'Site Visit', 'Call', 'Event', 'Personal'];
const REMINDER_OPTIONS = ['None', '10 min before', '30 min before', '1 hour before'];

export default function TaskCreateModal({
  isOpen,
  onClose,
  onSubmit,
  initialDate = '',
  initialTask = null
}) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState('Meeting');
  const [date, setDate] = useState(getTodayDateString());
  const [endDate, setEndDate] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [participants, setParticipants] = useState('');
  const [reminder, setReminder] = useState('None');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTask) {
      setTitle(initialTask.title || '');
      setType(SCHEDULE_TYPES.includes(initialTask.type) ? initialTask.type : 'Meeting');
      const d = String(initialTask.date || initialTask.startDate || initialTask.taskDate || getTodayDateString()).slice(0, 10);
      const ed = String(initialTask.endDate || initialTask.dueDate || initialTask.deadlineDate || '').slice(0, 10);
      setDate(d);
      setEndDate(ed && ed !== d ? ed : '');
      const isAllDay = initialTask.allDay !== undefined ? Boolean(initialTask.allDay) : !initialTask.startTime;
      setAllDay(isAllDay);
      setStartTime(initialTask.startTime || '09:00');
      setEndTime(initialTask.endTime || '10:00');
      setLocation(initialTask.location || '');
      setParticipants(initialTask.participants || '');
      setReminder(initialTask.reminder || 'None');
      setNotes(initialTask.notes || initialTask.description || '');
    } else {
      setTitle('');
      setType('Meeting');
      setDate(initialDate || getTodayDateString());
      setEndDate('');
      setAllDay(true);
      setStartTime('09:00');
      setEndTime('10:00');
      setLocation('');
      setParticipants('');
      setReminder('None');
      setNotes('');
    }
    setError('');
  }, [isOpen, initialDate, initialTask]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Schedule title is required.');
      return;
    }
    if (!date) {
      setError('Date is required.');
      return;
    }
    if (!initialTask && date < getTodayDateString()) {
      setError('Cannot create a schedule on a past date.');
      return;
    }
    if (endDate && endDate < date) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const effectiveEnd = endDate || date;
      await onSubmit({
        title: title.trim(),
        type,
        date,
        endDate: endDate || '',
        startDate: date,
        dueDate: effectiveEnd,
        deadlineDate: effectiveEnd,
        taskDate: date,
        allDay,
        startTime: allDay ? '' : startTime,
        endTime: allDay ? '' : endTime,
        location: location.trim(),
        participants: participants.trim(),
        reminder,
        notes: notes.trim(),
        description: notes.trim(),
        isSchedule: true,
        status: initialTask?.status || 'Planned'
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save schedule. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-2xs">
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-task-title"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 id="create-task-title" className="text-lg font-bold text-slate-900">
              {initialTask ? 'Edit Schedule' : 'Add Schedule'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {initialTask ? 'Update the details for this schedule.' : 'Plan a meeting, site visit, call, or event.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Client site visit"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {SCHEDULE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                value={date}
                min={!initialTask ? getTodayDateString() : undefined}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">End date (optional)</label>
              <input
                type="date"
                value={endDate}
                min={date}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>All day</span>
            </label>
            {!allDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Start time</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">End time</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Calicut Showroom"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reminder</label>
              <select
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {REMINDER_OPTIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Participants</label>
            <input
              type="text"
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              placeholder="e.g. Akhil, Aparna"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional notes..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#14283F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1D3854] disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {initialTask ? 'Save Schedule' : 'Add Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
