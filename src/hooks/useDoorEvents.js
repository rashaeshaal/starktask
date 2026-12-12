import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { db } from '../firebase';

export function useDoorEvents() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startTs = Timestamp.fromDate(startOfToday);

    const q = query(
      collection(db, 'doorEvents'),
      where('at', '>=', startTs),
      orderBy('at', 'desc')
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data()
        }));
        setEvents(list);
        setLoading(false);
      },
      (err) => {
        console.error('useDoorEvents onSnapshot error:', err);
        setError(err.message || 'Failed to load today door events.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  const logDoorEvent = useCallback(async (eventData, user) => {
    const payload = {
      status: eventData.status || 'booked',
      doors: Number(eventData.doors) || 0,
      title: (eventData.title || '').trim(),
      ref: (eventData.ref || '').trim(),
      dealerId: eventData.dealerId || '',
      dealerName: (eventData.dealerName || '').trim(),
      vehicle: (eventData.vehicle || '').trim(),
      createdBy: user?.uid || user?.id || user?.employeeId || 'system',
      createdByName: user?.fullName || user?.name || 'Staff',
      at: serverTimestamp()
    };

    const docRef = await addDoc(collection(db, 'doorEvents'), payload);
    return docRef.id;
  }, []);

  return { events, loading, error, logDoorEvent };
}
