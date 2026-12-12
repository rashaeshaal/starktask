import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  query,
  orderBy,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';

const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 };

export function useTodos(uid) {
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!uid) {
      setTodos([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const colRef = collection(db, 'users', String(uid), 'todos');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data()
        }));
        setTodos(items);
        setLoading(false);
      },
      (err) => {
        console.error('useTodos onSnapshot error:', err);
        setError(err.message || 'Failed to load personal to-dos.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [uid]);

  const addTodo = useCallback(
    async (todoData) => {
      if (!uid) return null;
      const nowIso = new Date().toISOString();
      const payload = {
        title: (todoData.title || '').trim(),
        note: (todoData.note || '').trim(),
        priority: todoData.priority || 'Medium',
        status: todoData.status || 'todo',
        dueDate: todoData.dueDate || new Date().toISOString().slice(0, 10),
        subtasks: Array.isArray(todoData.subtasks) ? todoData.subtasks : [],
        recurrence: todoData.recurrence || 'none',
        createdAt: serverTimestamp(),
        updatedAt: nowIso,
        completedAt: todoData.status === 'done' ? nowIso : null
      };

      const tempId = `temp_${Date.now()}`;
      setTodos((prev) => [{ id: tempId, ...payload, createdAt: nowIso }, ...prev]);

      try {
        const docRef = await addDoc(collection(db, 'users', String(uid), 'todos'), payload);
        return docRef.id;
      } catch (err) {
        setTodos((prev) => prev.filter((t) => t.id !== tempId));
        setError(err.message || 'Failed to add to-do.');
        throw err;
      }
    },
    [uid]
  );

  const updateTodo = useCallback(
    async (todoId, updates) => {
      if (!uid || !todoId) return;
      const nowIso = new Date().toISOString();
      const nextUpdates = {
        ...updates,
        updatedAt: nowIso
      };

      if (updates.status === 'done' && !updates.completedAt) {
        nextUpdates.completedAt = nowIso;
      } else if (updates.status && updates.status !== 'done') {
        nextUpdates.completedAt = null;
      }

      setTodos((prev) =>
        prev.map((t) => (t.id === todoId ? { ...t, ...nextUpdates } : t))
      );

      try {
        const docRef = doc(db, 'users', String(uid), 'todos', String(todoId));
        await updateDoc(docRef, nextUpdates);
      } catch (err) {
        setError(err.message || 'Failed to update to-do.');
        throw err;
      }
    },
    [uid]
  );

  const deleteTodo = useCallback(
    async (todoId) => {
      if (!uid || !todoId) return;
      const previous = todos;
      setTodos((prev) => prev.filter((t) => t.id !== todoId));

      try {
        await deleteDoc(doc(db, 'users', String(uid), 'todos', String(todoId)));
      } catch (err) {
        setTodos(previous);
        setError(err.message || 'Failed to delete to-do.');
        throw err;
      }
    },
    [uid, todos]
  );

  const restoreTodo = useCallback(
    async (todoItem) => {
      if (!uid || !todoItem?.id) return;
      const { id, ...rest } = todoItem;
      setTodos((prev) => [{ id, ...rest }, ...prev]);

      try {
        await setDoc(doc(db, 'users', String(uid), 'todos', String(id)), {
          ...rest,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        setError(err.message || 'Failed to restore to-do.');
        throw err;
      }
    },
    [uid]
  );

  const sortedTodos = [...todos].sort((a, b) => {
    const aDone = a.status === 'done' ? 1 : 0;
    const bDone = b.status === 'done' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const pA = PRIORITY_RANK[a.priority] ?? 1;
    const pB = PRIORITY_RANK[b.priority] ?? 1;
    if (pA !== pB) return pA - pB;

    return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
  });

  return {
    todos: sortedTodos,
    loading,
    error,
    addTodo,
    updateTodo,
    deleteTodo,
    restoreTodo
  };
}
