import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

export const HIERARCHY_REPORT_ROLES = [
  { id:'gm', label:'General Manager', report:'Overall Operations', aliases:['general manager','gm'] },
  { id:'cso', label:'Chief Sales Officer', report:'Sales Performance', aliases:['chief sales officer','cso'] },
  { id:'operations', label:'Operations Manager', report:'Operations Performance', aliases:['operations manager','operations head'] },
  { id:'cfo', label:'Chief Financial Officer', report:'Financial Performance', aliases:['chief financial officer','chief finance officer','cfo'] }
];
const roleId = value => HIERARCHY_REPORT_ROLES.find(role => role.aliases.includes(String(value || '').trim().toLowerCase()))?.id;
export function useHierarchyReports(date, enabled = true) {
  const [state, setState] = useState({ status:'loading', users:[], records:{} });
  useEffect(() => {
    let children = [];
    if (!enabled || !date) { setState({status:'idle', users:[], records:{}}); return undefined; }
    setState({status:'loading', users:[], records:{}});
    const stop = onSnapshot(collection(db, 'users'), snapshot => {
      children.forEach(fn => fn()); children = [];
      const users = snapshot.docs.map(item => ({ ...item.data(), uid:item.id })).filter(user => roleId(user.role || user.designation) && !['resigned','inactive','disabled'].includes(String(user.status || user.employmentStatus || '').toLowerCase()));
      setState({status:'ready', users, records:Object.fromEntries(users.map(user => [user.uid, { status:'loading' }]))});
      users.forEach(user => {
        const unsubscribe = onSnapshot(doc(db, 'users', user.uid, 'dailyReports', date), report => {
          const data = report.exists() ? report.data() : null;
          setState(previous => ({...previous, records:{...previous.records, [user.uid]:{ status:'ready', report:data?.status === 'submitted' ? data : null }}}));
        }, () => setState(previous => ({...previous, records:{...previous.records, [user.uid]:{ status:'error' }}})));
        children.push(unsubscribe);
      });
    }, () => { children.forEach(fn => fn()); children = []; setState({status:'error', users:[], records:{}}); });
    return () => { stop(); children.forEach(fn => fn()); };
  }, [date, enabled]);
  return HIERARCHY_REPORT_ROLES.map(role => ({ ...role, directoryStatus:state.status, people:state.users.filter(user => roleId(user.role || user.designation) === role.id).map(user => ({...user, ...(state.records[user.uid] || {status:'loading'})})) }));
}
