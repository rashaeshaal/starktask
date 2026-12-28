import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TASK_PRIORITIES } from './rbac';
import { getTodayDateString } from './dateUtils';

export default function TaskCreateModal({
  isOpen,
  onClose,
  currentUser,
  initialPreset = null,
  initialTask = null,
  onSave
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState(TASK_PRIORITIES.MEDIUM);
  const [startDate, setStartDate] = useState(getTodayDateString());
  const [dueDate, setDueDate] = useState(getTodayDateString());
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const presetDate = initialTask?.dueDate || initialTask?.deadlineDate || initialPreset?.dueDate || getTodayDateString();
      setTitle(initialTask?.title || '');
      setDescription(initialTask?.description || '');
      setPriority(initialTask?.priority || TASK_PRIORITIES.MEDIUM);
      setStartDate(initialTask?.startDate || initialTask?.taskDate || initialPreset?.startDate || presetDate);
      setDueDate(presetDate);
      setError('');
    }
  }, [isOpen, initialTask, initialPreset?.startDate, initialPreset?.dueDate]);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Enter a task title.');
      return;
    }
    if (!startDate || !dueDate) {
      setError('Choose both a start date and a due date.');
      return;
    }
    if (dueDate < startDate) {
      setError('Due date cannot be earlier than the start date.');
      return;
    }
    if (!onSave) {
      setError('Task creation is unavailable. Please try again later.');
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      const departmentId = currentUser?.departmentId || currentUser?.department || 'operations';
      const departmentName = currentUser?.department || currentUser?.departmentName || 'Operations';
      const scheduleFields = { title: title.trim(), description: description.trim(), priority, startDate, taskDate: startDate, date: startDate, deadlineDate: dueDate, dueDate };
      await onSave(initialTask ? scheduleFields : {
        ...scheduleFields,
        title: title.trim(),
        description: description.trim(),
        department: currentUser?.department || departmentId,
        departmentId,
        departmentName,
        priority,
        status: 'Pending',
        progressPercentage: 0,
        startDate,
        taskDate: startDate,
        date: startDate,
        deadlineDate: dueDate,
        dueDate,
        deadlineTime: '18:00',
        assignedToId: null,
        assignedTo: null,
        assigneeIds: [],
        assignedToName: ''
      });
      setTitle('');
      setDescription('');
      setStartDate(getTodayDateString());
      setDueDate(getTodayDateString());
      onClose?.();
    } catch (saveError) {
      console.error('Failed to create task:', saveError);
      setError(saveError?.message || 'Failed to create task. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-task-title"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 id="create-task-title" className="text-lg font-bold text-slate-900">{initialTask ? 'Edit Schedule' : 'Add Schedule'}</h2>
            <p className="mt-1 text-xs text-slate-500">Create a schedule for your plans.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">Schedule title</span>
          <input
            autoFocus
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="Enter schedule title"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="Add schedule details"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Priority</span>
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {Object.values(TASK_PRIORITIES).map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Start date</span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700">
            Cancel
          </button>
          <button type="submit" disabled={isSaving} className="rounded-lg bg-[#14283F] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
            {isSaving ? 'Saving…' : 'Save Schedule'}
          </button>
        </div>
      </form>
    </div>
  );
}
