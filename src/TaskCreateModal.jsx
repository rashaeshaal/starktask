import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { TASK_PRIORITIES } from './rbac';
import { getTodayDateString } from './dateUtils';

export default function TaskCreateModal({
  isOpen,
  onClose,
  departments = [],
  initialPreset = null,
  onSave
}) {
  const defaultDepartment = useMemo(
    () => departments.find((department) => department.id === 'operations')?.id || departments[0]?.id || 'operations',
    [departments]
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState(defaultDepartment);
  const [priority, setPriority] = useState(TASK_PRIORITIES.MEDIUM);
  const [deadlineDate, setDeadlineDate] = useState(getTodayDateString());
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen && departments.length && !departments.some((department) => department.id === departmentId)) {
      setDepartmentId(defaultDepartment);
    }
  }, [isOpen, departments, departmentId, defaultDepartment]);

  useEffect(() => {
    if (isOpen) setDeadlineDate(initialPreset?.dueDate || getTodayDateString());
  }, [isOpen, initialPreset?.dueDate]);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Enter a task title.');
      return;
    }
    if (!onSave) {
      setError('Task creation is unavailable. Please try again later.');
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      const departmentName = departments.find((department) => department.id === departmentId)?.name || departmentId;
      await onSave({
        title: title.trim(),
        description: description.trim(),
        department: departmentId,
        departmentId,
        departmentName,
        priority,
        status: 'Pending',
        progressPercentage: 0,
        deadlineDate,
        deadlineTime: '18:00',
        taskDate: deadlineDate,
        assignedToId: null,
        assignedTo: null,
        assigneeIds: [],
        assignedToName: ''
      });
      setTitle('');
      setDescription('');
      setDeadlineDate(getTodayDateString());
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
            <h2 id="create-task-title" className="text-lg font-bold text-slate-900">Add Task</h2>
            <p className="mt-1 text-xs text-slate-500">Create an unassigned task. Use Assign Task to assign work to an employee.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">Task title</span>
          <input
            autoFocus
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="Enter task title"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="Add task details"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Department</span>
            <select
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {departments.map((department) => (
                <option key={department.id} value={department.id}>{department.name}</option>
              ))}
              {!departments.length && <option value="operations">Operations</option>}
            </select>
          </label>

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
            <span className="text-xs font-semibold text-slate-700">Due date</span>
            <input
              type="date"
              value={deadlineDate}
              onChange={(event) => setDeadlineDate(event.target.value)}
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
            {isSaving ? 'Saving…' : 'Create Task'}
          </button>
        </div>
      </form>
    </div>
  );
}
