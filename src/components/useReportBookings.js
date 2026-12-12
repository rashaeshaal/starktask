import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { canAccessSales } from '../salesPermissions';

export function useReportBookings(user) {
  const [state, setState] = useState({ status:'loading', items:[] });
  const role = String(user?.role || '').trim().toLowerCase();
  const companySales = ['managing director','executive director','general manager','director operations','director of operations (doo)','chief sales officer','cso'].includes(role);
  const uid = auth.currentUser?.uid || '';
  const userId = user?.id || '';
  const employeeId = user?.employeeId || '';
  useEffect(() => {
    if (!uid || !canAccessSales(user)) { setState({status:'unavailable',items:[]}); return undefined; }
    setState({status:'loading',items:[]});
    const ids = [...new Set([uid, userId, employeeId].filter(Boolean).map(String))];
    const ref = collection(db, 'dealerBookings');
    const scoped = companySales ? ref : query(ref, where('assignedToId','in',ids));
    return onSnapshot(scoped, snap => setState({status:'ready',items:snap.docs.map(item => ({id:item.id,...item.data()}))}), () => setState({status:'error',items:[]}));
  }, [uid, userId, employeeId, companySales, user?.role, user?.department, user?.departmentId]);
  return { ...state, companySales };
}
