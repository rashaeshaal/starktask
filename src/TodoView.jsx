import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Plus, Search, List, LayoutGrid, CheckCircle2, Circle, Clock,
  Trash2, Edit3, Calendar, Repeat, ChevronDown, ChevronRight,
  RotateCcw, AlertCircle, X
} from 'lucide-react';
import { useTodos } from './hooks/useTodos';
import { getTodayDateString, getDateOffset } from './dateUtils';

function getGreeting(name) {
  const hour = new Date().getHours();
  const time = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = (name || '').trim().split(' ')[0] || 'there';
  return `${time}, ${first}`;
}

function addDaysToIso(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const PRIORITY_STYLES = {
  High: 'bg-rose-50 text-rose-700 border-rose-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Low: 'bg-slate-100 text-slate-600 border-slate-200'
};

export default function TodoView({ currentUser }) {
  const uid = currentUser?.uid || currentUser?.id || currentUser?.employeeId || '';
  const todayStr = getTodayDateString();
  const tomorrowStr = getDateOffset(1);

  const { todos, loading, error, addTodo, updateTodo, deleteTodo, restoreTodo } = useTodos(uid);

  // Quick Add State
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [dueDate, setDueDate] = useState(todayStr);
  const [priority, setPriority] = useState('Medium');
  const [recurrence, setRecurrence] = useState('none');
  const [showAddOptions, setShowAddOptions] = useState(false);

  // Filters & View State
  const [activeTab, setActiveTab] = useState('today'); // today | overdue | upcoming | all | done
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('list'); // list | board

  // Inline Edit & Subtasks State
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [newSubtaskText, setNewSubtaskText] = useState('');

  // Undo Snackbar State
  const [deletedItem, setDeletedItem] = useState(null);
  const undoTimerRef = useRef(null);

  // Drag & Drop State for Board
  const [draggedId, setDraggedId] = useState(null);

  const quickInputRef = useRef(null);

  // "/" keyboard shortcut to focus quick add
  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        quickInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Counts for tabs & header
  const counts = useMemo(() => {
    let todayOpen = 0;
    let todayDone = 0;
    let overdue = 0;
    let upcoming = 0;
    let done = 0;

    todos.forEach((t) => {
      const isDone = t.status === 'done';
      if (isDone) {
        done++;
        if (t.dueDate === todayStr) todayDone++;
      } else {
        if (t.dueDate && t.dueDate < todayStr) overdue++;
        else if (t.dueDate === todayStr) todayOpen++;
        else if (t.dueDate && t.dueDate > todayStr) upcoming++;
      }
    });

    return {
      todayOpen,
      todayDone,
      today: todayOpen,
      overdue,
      upcoming,
      all: todos.length,
      done
    };
  }, [todos, todayStr]);

  // Filtered list
  const filteredTodos = useMemo(() => {
    return todos.filter((t) => {
      const isDone = t.status === 'done';
      if (activeTab === 'today' && (isDone || t.dueDate !== todayStr)) return false;
      if (activeTab === 'overdue' && (isDone || !t.dueDate || t.dueDate >= todayStr)) return false;
      if (activeTab === 'upcoming' && (isDone || !t.dueDate || t.dueDate <= todayStr)) return false;
      if (activeTab === 'done' && !isDone) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (t.title || '').toLowerCase().includes(q);
        const matchNote = (t.note || '').toLowerCase().includes(q);
        if (!matchTitle && !matchNote) return false;
      }
      return true;
    });
  }, [todos, activeTab, searchQuery, todayStr]);

  // Grouped list for List View
  const groupedTodos = useMemo(() => {
    const groups = {
      Overdue: [],
      Today: [],
      Tomorrow: [],
      Later: [],
      Done: []
    };

    filteredTodos.forEach((t) => {
      if (t.status === 'done') {
        groups.Done.push(t);
      } else if (t.dueDate && t.dueDate < todayStr) {
        groups.Overdue.push(t);
      } else if (t.dueDate === todayStr) {
        groups.Today.push(t);
      } else if (t.dueDate === tomorrowStr) {
        groups.Tomorrow.push(t);
      } else {
        groups.Later.push(t);
      }
    });

    return groups;
  }, [filteredTodos, todayStr, tomorrowStr]);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addTodo({
      title: title.trim(),
      note: note.trim(),
      dueDate,
      priority,
      recurrence,
      status: 'todo',
      subtasks: []
    });
    setTitle('');
    setNote('');
    setRecurrence('none');
  };

  const handleCycleStatus = async (todo) => {
    const nextStatus =
      todo.status === 'todo' ? 'doing' : todo.status === 'doing' ? 'done' : 'todo';

    await updateTodo(todo.id, { status: nextStatus });

    // Create next occurrence if completing a recurring to-do
    if (nextStatus === 'done' && todo.recurrence && todo.recurrence !== 'none') {
      const days = todo.recurrence === 'daily' ? 1 : 7;
      const nextDate = addDaysToIso(todo.dueDate || todayStr, days);
      await addTodo({
        title: todo.title,
        note: todo.note || '',
        priority: todo.priority || 'Medium',
        dueDate: nextDate,
        recurrence: todo.recurrence,
        status: 'todo',
        subtasks: (todo.subtasks || []).map((s) => ({ ...s, done: false }))
      });
    }
  };

  const handleDelete = async (todo) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setDeletedItem(todo);
    await deleteTodo(todo.id);
    undoTimerRef.current = setTimeout(() => {
      setDeletedItem(null);
    }, 5000);
  };

  const handleUndo = async () => {
    if (!deletedItem) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const itemToRestore = deletedItem;
    setDeletedItem(null);
    await restoreTodo(itemToRestore);
  };

  const handleClearCompleted = async () => {
    const doneItems = todos.filter((t) => t.status === 'done');
    for (const item of doneItems) {
      await deleteTodo(item.id);
    }
  };

  const handleSaveInlineEdit = async (todo) => {
    if (editingTitle.trim() && editingTitle.trim() !== todo.title) {
      await updateTodo(todo.id, { title: editingTitle.trim() });
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const handleAddSubtask = async (todo) => {
    if (!newSubtaskText.trim()) return;
    const nextSubtasks = [
      ...(todo.subtasks || []),
      { id: `sub_${Date.now()}`, text: newSubtaskText.trim(), done: false }
    ];
    await updateTodo(todo.id, { subtasks: nextSubtasks });
    setNewSubtaskText('');
  };

  const handleToggleSubtask = async (todo, subId) => {
    const nextSubtasks = (todo.subtasks || []).map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s
    );
    await updateTodo(todo.id, { subtasks: nextSubtasks });
  };

  const renderStatusIcon = (status) => {
    if (status === 'done') {
      return <CheckCircle2 className="w-5 h-5 text-[#10B981]" />;
    }
    if (status === 'doing') {
      return <Clock className="w-5 h-5 text-amber-500" />;
    }
    return <Circle className="w-5 h-5 text-slate-300 hover:text-[#05331F]" />;
  };

  const renderTodoRow = (todo) => {
    const isDone = todo.status === 'done';
    const isOverdue = !isDone && todo.dueDate && todo.dueDate < todayStr;
    const subtasks = todo.subtasks || [];
    const doneSubs = subtasks.filter((s) => s.done).length;
    const isExpanded = expandedId === todo.id;

    return (
      <div
        key={todo.id}
        className="group bg-white rounded-2xl border border-slate-200/80 px-4 py-3 transition hover:border-slate-300"
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleCycleStatus(todo)}
            aria-label={`Cycle status for ${todo.title}`}
            className="shrink-0 focus:outline-none focus:ring-2 focus:ring-[#10B981] rounded-full cursor-pointer"
          >
            {renderStatusIcon(todo.status)}
          </button>

          <div className="flex-1 min-w-0">
            {editingId === todo.id ? (
              <input
                type="text"
                autoFocus
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
                onBlur={() => handleSaveInlineEdit(todo)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveInlineEdit(todo);
                  if (e.key === 'Escape') {
                    setEditingId(null);
                    setEditingTitle('');
                  }
                }}
                className="w-full px-2 py-1 text-sm border border-[#05331F] rounded-lg focus:outline-none"
              />
            ) : (
              <div
                onDoubleClick={() => {
                  setEditingId(todo.id);
                  setEditingTitle(todo.title);
                }}
                className={`text-sm font-medium truncate cursor-text ${
                  isDone ? 'line-through text-slate-400' : 'text-slate-800'
                }`}
                title="Double-click to edit"
              >
                {todo.title}
              </div>
            )}

            {todo.note && (
              <p className="text-xs text-slate-500 truncate mt-0.5">{todo.note}</p>
            )}
          </div>

          {/* Subtasks indicator */}
          {subtasks.length > 0 && (
            <button
              type="button"
              onClick={() => setExpandedId(isExpanded ? null : todo.id)}
              className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center gap-1 cursor-pointer"
              aria-label="Toggle subtasks"
            >
              <span>
                {doneSubs}/{subtasks.length}
              </span>
              {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          )}

          {/* Recurrence badge */}
          {todo.recurrence && todo.recurrence !== 'none' && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-[#07472B] font-medium">
              <Repeat className="w-3 h-3" />
              {todo.recurrence}
            </span>
          )}

          {/* Due chip */}
          {todo.dueDate && (
            <span
              className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border whitespace-nowrap ${
                isOverdue
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {todo.dueDate === todayStr
                ? 'Today'
                : todo.dueDate === tomorrowStr
                ? 'Tomorrow'
                : todo.dueDate}
            </span>
          )}

          {/* Priority chip */}
          <span
            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
              PRIORITY_STYLES[todo.priority] || PRIORITY_STYLES.Medium
            }`}
          >
            {todo.priority || 'Medium'}
          </span>

          {/* Hover actions */}
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
            <button
              type="button"
              onClick={() => setExpandedId(isExpanded ? null : todo.id)}
              aria-label="Subtasks"
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#05331F] hover:bg-slate-100 cursor-pointer"
              title="Subtasks"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingId(todo.id);
                setEditingTitle(todo.title);
              }}
              aria-label="Edit to-do"
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#05331F] hover:bg-slate-100 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDelete(todo)}
              aria-label="Delete to-do"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Subtasks Drawer */}
        {isExpanded && (
          <div className="mt-3 pt-3 border-t border-slate-100 pl-8 space-y-2">
            {subtasks.map((sub) => (
              <label key={sub.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(sub.done)}
                  onChange={() => handleToggleSubtask(todo, sub.id)}
                  className="rounded border-slate-300 text-[#05331F] focus:ring-[#10B981]"
                />
                <span className={sub.done ? 'line-through text-slate-400' : ''}>{sub.text}</span>
              </label>
            ))}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Add a subtask..."
                value={newSubtaskText}
                onChange={(e) => setNewSubtaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask(todo);
                  }
                }}
                className="flex-1 px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#05331F]"
              />
              <button
                type="button"
                onClick={() => handleAddSubtask(todo)}
                className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] space-y-6 pb-16">
      {/* 1. Header Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          {getGreeting(currentUser?.fullName || currentUser?.name)}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {new Date().toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
            year: 'numeric'
          })}{' '}
          · {counts.todayOpen} to do today, {counts.todayDone} done
        </p>
      </div>

      {/* 2. Quick Add Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            ref={quickInputRef}
            type="text"
            placeholder='Add a personal to-do... (Press "/" to focus)'
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="flex-1 h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:border-[#05331F]"
          />

          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="Due date"
              className="h-10 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-[#05331F]"
            />

            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              aria-label="Priority"
              className="h-10 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-[#05331F]"
            >
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>

            <button
              type="button"
              onClick={() => setShowAddOptions(!showAddOptions)}
              aria-label="Toggle note and recurrence options"
              className="h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              {showAddOptions ? 'Less' : 'Note'}
            </button>

            <button
              type="submit"
              disabled={!title.trim()}
              className="h-10 px-4 rounded-xl bg-[#05331F] hover:bg-[#07472B] disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#10B981]" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {showAddOptions && (
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100">
            <input
              type="text"
              placeholder="Optional note..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="flex-1 h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-[#05331F]"
            />
            <select
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value)}
              aria-label="Recurrence"
              className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-[#05331F]"
            >
              <option value="none">No repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>
        )}
      </form>

      {/* 3. Filter Tabs, Search & List/Board Toggle */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'today', label: 'Today', count: counts.today },
            { id: 'overdue', label: 'Overdue', count: counts.overdue },
            { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
            { id: 'all', label: 'All', count: counts.all },
            { id: 'done', label: 'Done', count: counts.done }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-8 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#05331F] text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search to-dos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:border-[#05331F]"
            />
          </div>

          {activeTab === 'done' && counts.done > 0 && (
            <button
              type="button"
              onClick={handleClearCompleted}
              className="h-8 px-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
            >
              Clear completed
            </button>
          )}

          <div className="inline-flex p-0.5 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`p-1.5 rounded-lg cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-[#05331F] shadow-2xs' : 'text-slate-500'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              aria-label="Board view"
              className={`p-1.5 rounded-lg cursor-pointer ${
                viewMode === 'board' ? 'bg-white text-[#05331F] shadow-2xs' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-14 bg-white rounded-2xl border border-slate-200/80 animate-pulse" />
          ))}
        </div>
      ) : filteredTodos.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">
            {activeTab === 'today'
              ? 'Nothing due today. Add a to-do above.'
              : activeTab === 'overdue'
              ? 'No overdue to-dos. You are all caught up.'
              : activeTab === 'done'
              ? 'No completed to-dos yet.'
              : 'No to-dos found. Add one above to get started.'}
          </p>
        </div>
      ) : viewMode === 'list' ? (
        /* 4. List View */
        <div className="space-y-5">
          {Object.entries(groupedTodos).map(([groupName, items]) => {
            if (items.length === 0) return null;
            return (
              <div key={groupName} className="space-y-2">
                <h2
                  className={`text-xs font-bold uppercase tracking-wider px-1 ${
                    groupName === 'Overdue' ? 'text-rose-600' : 'text-slate-500'
                  }`}
                >
                  {groupName} ({items.length})
                </h2>
                <div className="space-y-2">{items.map(renderTodoRow)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        /* 5. Board View */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { id: 'todo', label: 'To do' },
            { id: 'doing', label: 'In progress' },
            { id: 'done', label: 'Done' }
          ].map((col) => {
            const colItems = filteredTodos.filter((t) => (t.status || 'todo') === col.id);
            return (
              <div
                key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={async () => {
                  if (draggedId) {
                    await updateTodo(draggedId, { status: col.id });
                    setDraggedId(null);
                  }
                }}
                className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3 min-h-[260px]"
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {col.label}
                  </h3>
                  <span className="text-xs font-semibold text-slate-400">{colItems.length}</span>
                </div>

                <div className="space-y-2">
                  {colItems.map((item) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => setDraggedId(item.id)}
                      className="p-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] hover:border-[#05331F]/40 cursor-grab active:cursor-grabbing space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            item.status === 'done' ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {item.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          aria-label="Delete to-do"
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">{item.dueDate || 'No date'}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full border font-medium ${
                            PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.Medium
                          }`}
                        >
                          {item.priority || 'Medium'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 7. Undo Snackbar */}
      {deletedItem && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#05331F] text-white px-4 py-3 rounded-2xl shadow-lg flex items-center gap-3 text-xs">
          <span>Deleted "{deletedItem.title}"</span>
          <button
            type="button"
            onClick={handleUndo}
            className="font-bold text-[#10B981] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={() => setDeletedItem(null)}
            aria-label="Dismiss undo"
            className="text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
