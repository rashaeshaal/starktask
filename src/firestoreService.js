import { dealerAssignmentIdentity, isDealerAssignedToUser } from './dealerAssignments';
import { 
  collection, doc, getDocs, getDoc, setDoc, addDoc, updateDoc, deleteDoc, 
  onSnapshot, query, where, orderBy, serverTimestamp, writeBatch 
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from './firebase';
import { MASTER_DEPARTMENTS, MASTER_DESIGNATIONS } from './orgStructure';
import { getTodayDateString, isDailyWorkLogLocked } from './dateUtils';
import { STARK_DEALER_DIRECTORY } from './dealerDirectory';
import { ENTERPRISE_EMPLOYEE_DIRECTORY } from './employeeDirectory';

import {
  getScope,
  getVisibleUserIds,
  SCOPES,
  isAccountsUser,
  isWarehouseUser,
  isQualityControlUser,
  isTransportUser
} from './permissions';

/**
 * PRODUCTION FIRESTORE COLLECTIONS
 */
export const USERS_COL = 'users';
export const EMPLOYEES_COL = 'employees';
export const TEAMS_COL = 'teams';
export const TEAM_MEMBERS_COL = 'teamMembers';
export const REPORTING_REL_COL = 'reportingRelationships';
export const DEPTS_COL = 'departments';
export const DESIGNATIONS_COL = 'designations';
export const TASKS_COL = 'tasks';
export const AUDIT_COL = 'taskAuditLogs';
export const AUDIT_LOGS_COL = 'auditLogs';
export const NOTIFS_COL = 'notifications';
export const RECURRING_COL = 'recurringTasks';
export const ORG_SETTINGS_COL = 'organizationSettings';
export const DEALERS_COL = 'dealers';
export const DEALER_BOOKINGS_COL = 'dealerBookings';
export const DOOR_CATALOG_COL = 'doorCatalog';

/**
 * Audit log write helper for sensitive operations:
 * Writes to `auditLogs` collection (actorId, action, targetId, before, after, reason, timestamp)
 */
export async function writeAuditLog({ actorId, action, targetId, before = null, after = null, reason = '' }) {
  try {
    const payload = {
      actorId: String(actorId || 'system'),
      action: String(action || 'UNKNOWN_ACTION'),
      targetId: String(targetId || ''),
      before: before || null,
      after: after || null,
      reason: String(reason || ''),
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp()
    };
    const docRef = await addDoc(collection(db, AUDIT_LOGS_COL), payload);
    return docRef.id;
  } catch (err) {
    console.warn('writeAuditLog warning (non-fatal):', err);
    return null;
  }
}

/**
 * Initializes the approved company structure (Departments, Designations, Users/Employees & Settings)
 * in Firestore whenever a new Firebase database is connected.
 */
export async function initializeCompanyStructure() {
  try {
    const deptsSnap = await getDocs(collection(db, DEPTS_COL));
    if (deptsSnap.empty) {
      console.log('Initializing official company structure in Cloud Firestore...');
      const batch = writeBatch(db);

      // 1. Departments
      for (const dept of MASTER_DEPARTMENTS) {
        batch.set(doc(db, DEPTS_COL, dept.id), {
          ...dept,
          createdAt: serverTimestamp()
        });
      }

      // 2. Designations
      for (const des of MASTER_DESIGNATIONS) {
        batch.set(doc(db, DESIGNATIONS_COL, des.id), {
          ...des,
          createdAt: serverTimestamp()
        });
      }

      // 3. Organization Settings Document
      batch.set(doc(db, ORG_SETTINGS_COL, 'general'), {
        companyName: 'STARK STEEL DOORS',
        systemName: 'SalesDoor Enterprise',
        sopVersion: '2.0',
        timezone: 'Asia/Kolkata',
        dailyTargetDoors: null,
        createdAt: serverTimestamp()
      });

      // 4. Seed official dealers if collection empty
      const dealersSnap = await getDocs(collection(db, DEALERS_COL));
      if (dealersSnap.empty) {
        for (const dlr of STARK_DEALER_DIRECTORY.slice(0, 30)) {
          batch.set(doc(db, DEALERS_COL, dlr.id), {
            id: dlr.id,
            name: dlr.name,
            code: dlr.code,
            region: dlr.region,
            assignedStaff: dlr.assignedStaff,
            assignedTo: dlr.assignedStaff,
            phone: '+91 99000 ' + Math.floor(10000 + Math.random() * 90000),
            email: dlr.staffEmail || 'dealer@starkdoors.com',
            address: `${dlr.name}, ${dlr.region}`,
            gstNumber: '32AABCS' + Math.floor(1000 + Math.random() * 9000) + 'A1Z5',
            status: 'Active',
            createdAt: serverTimestamp()
          });
        }
      }

      await batch.commit();
      console.log('Company structure successfully initialized in Cloud Firestore.');
    }
  } catch (err) {
    console.error('Error initializing company structure:', err);
  }
}

/**
 * 0. Subscribe to Organization Settings (e.g. org.rootEmployeeId, routing assignees)
 */
export function subscribeToOrgSettings(callback) {
  const docRef = doc(db, ORG_SETTINGS_COL, 'general');
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      callback({ id: docSnap.id, ...docSnap.data() });
    } else {
      callback({});
    }
  }, (err) => console.error('Org settings sync error:', err));
}

/**
 * Update Organization Settings
 */
export async function updateOrgSettings(settingsData, user = null) {
  const docRef = doc(db, ORG_SETTINGS_COL, 'general');
  await setDoc(docRef, {
    ...settingsData,
    lastUpdated: new Date().toISOString(),
    updatedById: user?.id || user?.uid || 'system',
    updatedByName: user?.fullName || user?.name || 'Administrator'
  }, { merge: true });
}

/**
 * 1. Subscribe to Departments
 */
export function subscribeToDepartments(callback) {
  const q = query(collection(db, DEPTS_COL), orderBy('id', 'asc'));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    callback(list);
  }, (err) => console.error('Departments sync error:', err));
}

/**
 * 2. Subscribe to Designations
 */
export function subscribeToDesignations(callback) {
  const q = query(collection(db, DESIGNATIONS_COL), orderBy('title', 'asc'));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    callback(list);
  }, (err) => console.error('Designations sync error:', err));
}

/**
 * 3. Subscribe to Real Employees Directory
 */
function hasCompanyReadScope(user) {
  return ['managing director', 'md', 'executive director', 'general manager', 'gm', 'director operations', 'director of operations', 'director of operations (doo)'].includes(String(user?.role || '').trim().toLowerCase());
}

function scopedDepartmentQuery(collectionName, user, field) {
  if (!user) return null;
  const ref = collection(db, collectionName);
  if (hasCompanyReadScope(user)) return query(ref);
  const department = user.department || user.departmentId;
  return department ? query(ref, where(field, '==', department)) : null;
}

export function subscribeToEmployees(callback, user) {
  const isHrManager = ['hr manager', 'hr & admin manager'].includes(String(user?.role || '').trim().toLowerCase());
  const q = isHrManager ? query(collection(db, EMPLOYEES_COL)) : scopedDepartmentQuery(EMPLOYEES_COL, user, 'department');
  if (!q) { callback([]); return () => {}; }
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    callback(list);
  }, (err) => console.error('Employees sync error:', err));
}

/**
 * 4. Subscribe to Real Operational Teams
 */
export function subscribeToTeams(callback, user) {
  const q = scopedDepartmentQuery(TEAMS_COL, user, 'departmentId');
  if (!q) { callback([]); return () => {}; }
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    callback(list);
  }, (err) => console.error('Teams sync error:', err));
}

/**
 * 5. Subscribe to Real Team Members
 */
export function subscribeToTeamMembers(callback, user) {
  const q = scopedDepartmentQuery(TEAM_MEMBERS_COL, user, 'departmentId');
  if (!q) { callback([]); return () => {}; }
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    callback(list);
  }, (err) => console.error('Team members sync error:', err));
}

/**
 * 6. Subscribe to Real Tasks Stream
 * Filters strictly by role scope (company, department, downline, self).
 * For downline/in-queries, chunks at 30 to comply with Firestore 'in' limits.
 */
export function subscribeToTasks(currentUser, callback, allEmployees = [], onError = () => {}) {
  if (!currentUser) return () => {};

  const configuredScope = getScope(currentUser);
  const scope = configuredScope === SCOPES.COMPANY && !hasCompanyReadScope(currentUser) ? SCOPES.DEPARTMENT : configuredScope;
  const uid = String(currentUser.id || currentUser.uid || currentUser.employeeId || '');

  // 1. Company Scope: Reads all tasks ordered by creation
  if (scope === SCOPES.COMPANY) {
    const q = query(collection(db, TASKS_COL), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snapshot) => {
      const list = [];
      snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
      callback(list);
    }, (err) => {
      console.error('Company tasks listener error:', err);
      // Fallback
      const fallbackQ = query(collection(db, TASKS_COL));
      return onSnapshot(fallbackQ, (fallbackSnap) => {
        const list = [];
        fallbackSnap.forEach(d => list.push({ id: d.id, ...d.data() }));
        callback(list);
      }, onError);
    });
  }

  // 2. Department Scope: Server-side query by department / departmentId
  if (scope === SCOPES.DEPARTMENT) {
    const userDept = (currentUser.department || currentUser.departmentId || '').toLowerCase();
    const q = query(
      collection(db, TASKS_COL),
      where('departmentId', '==', userDept)
    );

    return onSnapshot(q, (snapshot) => {
      const list = [];
      snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
      callback(list);
    }, (err) => {
      console.warn('Department task query failed, trying department name query:', err);
      const qAlt = query(
        collection(db, TASKS_COL),
        where('department', '==', currentUser.department || userDept)
      );
      return onSnapshot(qAlt, (altSnap) => {
        const list = [];
        altSnap.forEach(d => list.push({ id: d.id, ...d.data() }));
        callback(list);
      }, onError);
    });
  }

  // 3. Downline Scope: Chunks visible user IDs at 30 for Firestore 'in' queries
  if (scope === SCOPES.DOWNLINE) {
    const rawVisibleIds = getVisibleUserIds(currentUser, allEmployees);
    // Expand visible IDs with their employeeId and emp_ prefix variations
    const expandedIds = new Set(rawVisibleIds);
    allEmployees.forEach(emp => {
      const eId = String(emp.id || '');
      const eUid = String(emp.uid || '');
      const empNum = emp.employeeId ? String(emp.employeeId) : '';
      if (rawVisibleIds.includes(eId) || rawVisibleIds.includes(eUid) || (empNum && rawVisibleIds.includes(empNum))) {
        if (eId) expandedIds.add(eId);
        if (eUid) expandedIds.add(eUid);
        if (empNum) {
          expandedIds.add(empNum);
          expandedIds.add(`emp_${empNum}`);
        }
      }
    });
    // Add current user's own IDs
    expandedIds.add(String(currentUser.id || ''));
    expandedIds.add(String(currentUser.uid || ''));
    if (currentUser.employeeId) {
      expandedIds.add(String(currentUser.employeeId));
      expandedIds.add(`emp_${currentUser.employeeId}`);
    }

    const visibleIds = Array.from(expandedIds).filter(Boolean);
    
    // Chunking array at max 30 items
    const chunkSize = 30;
    const chunks = [];
    for (let i = 0; i < visibleIds.length; i += chunkSize) {
      chunks.push(visibleIds.slice(i, i + chunkSize));
    }

    const chunkResults = new Map();
    const emitAggregated = () => {
      const map = new Map();
      chunkResults.forEach(list => {
        list.forEach(item => map.set(item.id, item));
      });
      const aggregated = Array.from(map.values());
      aggregated.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return timeB - timeA;
      });
      callback(aggregated);
    };

    const unsubs = [];

    // Query 1: Tasks assigned to downline or self
    chunks.forEach((chunk, idx) => {
      const q = query(collection(db, TASKS_COL), where('assignedToId', 'in', chunk));
      unsubs.push(
        onSnapshot(q, (snap) => {
          const chunkList = [];
          snap.forEach(d => chunkList.push({ id: d.id, ...d.data() }));
          chunkResults.set(`assigned_${idx}`, chunkList);
          emitAggregated();
        }, (err) => {
          console.error(`Downline task chunk ${idx} error:`, err);
          onError(err);
        })
      );
    });

    // Query 2: Tasks assigned BY the current user (e.g. Shamna)
    const myIds = [currentUser.id, currentUser.uid, currentUser.employeeId, currentUser.employeeId ? `emp_${currentUser.employeeId}` : null].filter(Boolean).map(String);
    if (myIds.length > 0) {
      const qAssignedBy = query(collection(db, TASKS_COL), where('assignedById', 'in', myIds.slice(0, 30)));
      unsubs.push(
        onSnapshot(qAssignedBy, (snap) => {
          const byList = [];
          snap.forEach(d => byList.push({ id: d.id, ...d.data() }));
          chunkResults.set('assigned_by_me', byList);
          emitAggregated();
        }, (err) => {
          console.warn('Downline assignedById error:', err);
          onError(err);
        })
      );
    }

    return () => unsubs.forEach(unsub => unsub && unsub());
  }

  // 4. Self Scope: Frontline personnel
  // Listen to tasks assigned TO this user OR assigned BY this user
  const selfIds = [currentUser.authUid || currentUser.uid || currentUser.id].filter(Boolean).map(String);

  const listeners = [];
  const selfMap = new Map();

  const emitSelfTasks = () => {
    const list = Array.from(selfMap.values());
    list.sort((a, b) => {
      const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      return timeB - timeA;
    });
    callback(list);
  };

  // 4a. Assigned to me via assignedToId (chunks of 30)
  for (let i = 0; i < selfIds.length; i += 30) {
    const chunk = selfIds.slice(i, i + 30);
    const qAssigned = query(collection(db, TASKS_COL), where('assignedToId', 'in', chunk));
    listeners.push(
      onSnapshot(qAssigned, (snap) => {
        snap.forEach(d => selfMap.set(d.id, { id: d.id, ...d.data() }));
        emitSelfTasks();
      }, (err) => {
        console.warn('assignedToId query error, falling back:', err);
        onError(err);
      })
    );
  }

  // 4a-2. Also query assignedDriverId / driverId for drivers
  for (let i = 0; i < selfIds.length; i += 30) {
    const chunk = selfIds.slice(i, i + 30);
    const qDriverAssigned = query(collection(db, TASKS_COL), where('assignedDriverId', 'in', chunk));
    listeners.push(
      onSnapshot(qDriverAssigned, (snap) => {
        snap.forEach(d => selfMap.set(d.id, { id: d.id, ...d.data() }));
        emitSelfTasks();
      }, (err) => {
        console.warn('assignedDriverId query error:', err);
        onError(err);
      })
    );
  }

  // 4b. Assigned to me via assigneeIds array
  for (let i = 0; i < selfIds.length; i += 10) {
    const chunk = selfIds.slice(i, i + 10);
    const qAssigneeIds = query(collection(db, TASKS_COL), where('assigneeIds', 'array-contains-any', chunk));
    listeners.push(
      onSnapshot(qAssigneeIds, (snap) => {
        snap.forEach(d => selfMap.set(d.id, { id: d.id, ...d.data() }));
        emitSelfTasks();
      }, (err) => {
        console.warn('assigneeIds query error:', err);
        onError(err);
      })
    );
  }

  // 4c. Tasks created / assigned BY me
  for (let i = 0; i < selfIds.length; i += 30) {
    const chunk = selfIds.slice(i, i + 30);
    const qAssignedBy = query(collection(db, TASKS_COL), where('assignedById', 'in', chunk));
    listeners.push(
      onSnapshot(qAssignedBy, (snap) => {
        snap.forEach(d => selfMap.set(d.id, { id: d.id, ...d.data() }));
        emitSelfTasks();
      }, (err) => {
        console.warn('assignedById query error:', err);
        onError(err);
      })
    );
  }

  return () => listeners.forEach(unsub => unsub && unsub());
}

/**
 * 7. Subscribe to User Notifications
 */
export function subscribeToNotifications(userId, callback) {
  const ids = Array.isArray(userId) ? [...new Set(userId.filter(Boolean).map(String))] : (userId ? [String(userId)] : []);
  if (ids.length === 0) return () => {};
  // Query by recipientId only without orderBy to avoid requiring a composite index
  const q = query(
    collection(db, NOTIFS_COL),
    ids.length === 1 ? where('recipientId', '==', ids[0]) : where('recipientId', 'in', ids.slice(0, 10))
  );
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    // Client-side sort by createdAt descending
    list.sort((a, b) => {
      const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      return timeB - timeA;
    });
    callback(list);
  }, (err) => console.error('Notifications sync error:', err));
}

/**
 * Creates an in-app notification for a designated employee or role
 */
export async function createNotification({ recipientId, title, message, type = 'info', linkTab = null, linkId = null }) {
  if (!recipientId) return null;
  try {
    const payload = {
      recipientId: String(recipientId),
      title: String(title || 'Workflow Update'),
      message: String(message || ''),
      type,
      linkTab: linkTab || null,
      linkId: linkId || null,
      read: false,
      createdAt: serverTimestamp(),
      timestamp: new Date().toISOString()
    };
    const refDoc = await addDoc(collection(db, NOTIFS_COL), payload);
    return refDoc.id;
  } catch (err) {
    console.warn('createNotification warning (non-fatal):', err.message);
    return null;
  }
}

/**
 * 8. Subscribe to Dealers (Live Firestore with automatic fallback)
 */
export function subscribeToDealers(callback, user) {
  if (!user) { callback([]); return () => {}; }
  const all = hasCompanyReadScope(user) || ['chief sales officer', 'cso'].includes(String(user.role || '').trim().toLowerCase());
  const { ids, name } = dealerAssignmentIdentity(user);
  const queries = all ? [query(collection(db, DEALERS_COL))] : [
    ...(ids.length ? [query(collection(db, DEALERS_COL), where('assignedToId', 'in', ids))] : []),
    ...(name ? ['assignedStaff', 'Sales Person', 'assignedTo'].map(field => query(collection(db, DEALERS_COL), where(field, '==', name))) : [])
  ];
  if (!queries.length) { callback([]); return () => {}; }
  const results = new Map();
  const unsubscribers = queries.map((q, index) => onSnapshot(q, snapshot => {
    results.set(index, snapshot.docs.map(d => { const data = d.data(); return { ...data, id: d.id, name: data.name || data.dealerName || data['Customer Name'] || data['DEALER NAME'] || data.firmName || '', region: data.region || data.state || data.State || '' }; }));
    const merged = new Map();
    results.forEach(list => list.forEach(dealer => {
      if (all || isDealerAssignedToUser(dealer, user)) merged.set(dealer.id, dealer);
    }));
    callback([...merged.values()]);
  }, err => {
    console.warn('Dealers subscription error:', err);
    results.delete(index);
    const merged = new Map();
    results.forEach(list => list.forEach(dealer => { if (all || isDealerAssignedToUser(dealer, user)) merged.set(dealer.id, dealer); }));
    callback([...merged.values()]);
  }));
  return () => unsubscribers.forEach(unsubscribe => unsubscribe());
}

/**
 * 9. Subscribe to Dealer Bookings
 */
export function subscribeToDealerBookings(callback, user, onError = () => {}) {
  if (!user) { callback([]); return () => {}; }
  const all = hasCompanyReadScope(user) || ['chief sales officer', 'cso'].includes(String(user.role || '').trim().toLowerCase()) ||
    isWarehouseUser(user) || isAccountsUser(user) || isQualityControlUser(user) || isTransportUser(user) ||
    String(user.role || '').trim().toLowerCase() === 'operations head';
  const { ids } = dealerAssignmentIdentity(user);
  if (!all && !ids.length) { callback([]); return () => {}; }
  const q = all ? query(collection(db, DEALER_BOOKINGS_COL)) : query(collection(db, DEALER_BOOKINGS_COL), where('assignedToId', 'in', ids));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    callback(list);
  }, (err) => { console.error('Dealer bookings sync error:', err); onError(err); });
}

export function subscribeToOrderWorkflowTasks(callback, user) {
  if (!user || (!isQualityControlUser(user) && !isTransportUser(user))) {
    callback([]);
    return () => {};
  }

  const departmentIds = isTransportUser(user) ? ['qc', 'transportation'] : ['qc'];
  const q = departmentIds.length === 1
    ? query(collection(db, TASKS_COL), where('departmentId', '==', departmentIds[0]))
    : query(collection(db, TASKS_COL), where('departmentId', 'in', departmentIds));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach(docSnap => list.push({ id: docSnap.id, ...docSnap.data() }));
    callback(list);
  }, (err) => {
    console.error('Order workflow tasks sync error:', err);
    callback([]);
  });
}

/**
 * Creates a new task in Firestore
 */
export async function createFirestoreTask(taskData, creator) {
  const todayStr = getTodayDateString();
  const effectiveDate = taskData.taskDate || taskData.date || todayStr;

  // Strict daily work log enforcement: only current business date allowed
  if (taskData.isWorkLog || taskData.selfLogged) {
    if (effectiveDate !== todayStr) {
      throw new Error(`Daily work logs can only be created for the current business date (${todayStr}). Past and future dates are strictly rejected.`);
    }
    if (isDailyWorkLogLocked(effectiveDate)) {
      throw new Error("Today's work log is locked. Entries can no longer be modified.");
    }
  }

  const timestamp = new Date().toISOString();

  const taskPayload = {
    ...taskData,
    createdById: creator.id || creator.uid,
    createdByName: creator.fullName || creator.name,
    createdByRole: creator.role,
    assignedById: taskData.assignedById || creator.id || creator.uid,
    assignedByName: taskData.assignedByName || creator.fullName || creator.name,
    assignedByRole: taskData.assignedByRole || creator.role,
    createdAt: timestamp,
    lastUpdated: timestamp,
    taskDate: effectiveDate,
    status: taskData.status || 'Pending',
    progressPercentage: taskData.progressPercentage || 0,
    parentTaskId: taskData.parentTaskId || null,
    chainPath: taskData.chainPath || null,
    auditLogs: [
      {
        id: `log-${Date.now()}`,
        action: taskData.isWorkLog || taskData.selfLogged ? 'SELF_WORK_LOGGED' : 'TASK_CREATED',
        performedById: creator.id || creator.uid,
        performedByName: `${creator.fullName || creator.name} (${creator.role})`,
        timestamp,
        details: taskData.description || 'Task assigned'
      },
      ...(taskData.auditLogs || [])
    ]
  };

  const docRef = await addDoc(collection(db, TASKS_COL), taskPayload);
  return docRef.id;
}

/**
 * Updates an existing task with audit logging (or creates it if taskId is missing)
 */
export async function updateFirestoreTask(taskId, updateData, user, options = {}) {
  if (!taskId) {
    return createFirestoreTask(updateData, user);
  }
  const timestamp = new Date().toISOString();
  const taskRef = doc(db, TASKS_COL, taskId);

  const existingSnap = await getDoc(taskRef);
  const existingData = existingSnap.exists() ? existingSnap.data() : {};

  // Check 11:59 PM daily lock on existing task date
  const targetDate = existingData.taskDate || existingData.date || existingData.deadlineDate || updateData.taskDate || updateData.date;
  if ((!options.scheduleStatusUpdate || existingData.isWorkLog || existingData.selfLogged) && isDailyWorkLogLocked(targetDate)) {
    throw new Error("Today's work log is locked. Entries can no longer be modified.");
  }

  const auditLog = {
    id: `log-${Date.now()}`,
    action: updateData.status ? `STATUS_UPDATED_${updateData.status.toUpperCase()}` : 'TASK_UPDATED',
    performedById: user.id || user.uid,
    performedByName: `${user.fullName || user.name} (${user.role})`,
    timestamp,
    details: updateData.submissionNotes || updateData.approvalRemarks || 'Task updated'
  };

  const mergedLogs = [auditLog, ...(existingData.auditLogs || [])];

  if (!existingSnap.exists()) {
    // If updating a virtual/synthetic task or a task that doesn't exist in Firestore yet, write with setDoc
    await setDoc(taskRef, {
      ...updateData,
      createdById: user.id || user.uid,
      createdByName: user.fullName || user.name,
      createdByRole: user.role,
      createdAt: timestamp,
      lastUpdated: timestamp,
      auditLogs: mergedLogs
    });
  } else {
    await updateDoc(taskRef, {
      ...updateData,
      lastUpdated: timestamp,
      auditLogs: mergedLogs
    });
  }

  // Roll up progress to parent task if this was a subtask
  const parentId = updateData.parentTaskId || existingData.parentTaskId;
  if (parentId) {
    try {
      const subtasksQ = query(collection(db, TASKS_COL), where('parentTaskId', '==', parentId));
      const subtasksSnap = await getDocs(subtasksQ);
      if (!subtasksSnap.empty) {
        let totalPct = 0;
        let count = 0;
        let allCompleted = true;
        subtasksSnap.forEach(d => {
          const sData = d.data();
          const sPct = Number(sData.progressPercentage || 0);
          totalPct += sPct;
          count += 1;
          if (sData.status !== 'Completed') {
            allCompleted = false;
          }
        });
        const rolledProgress = count > 0 ? Math.round(totalPct / count) : 0;
        const parentRef = doc(db, TASKS_COL, parentId);
        await updateDoc(parentRef, {
          progressPercentage: rolledProgress,
          ...(allCompleted ? { status: 'Completed' } : {}),
          lastUpdated: timestamp
        });
      }
    } catch (rollupErr) {
      console.warn('Subtask progress rollup warning:', rollupErr);
    }
  }

  // Sync payment verification status back to dealer booking if linked
  const targetBookingId = updateData.sourceBookingId || existingData.sourceBookingId || updateData.bookingId || existingData.bookingId;
  const isPayTask = (existingData.taskType === 'Payment verification' || updateData.taskType === 'Payment verification' ||
                    (existingData.title && existingData.title.toLowerCase().includes('payment')) ||
                    (updateData.title && updateData.title.toLowerCase().includes('payment')));

  const isQcTaskItem = (existingData.department || updateData.department || existingData.departmentId || updateData.departmentId || '').toLowerCase() === 'qc' ||
    existingData.taskType === 'Quality Inspection' || updateData.taskType === 'Quality Inspection' ||
    (existingData.title && existingData.title.toLowerCase().includes('qc inspection')) ||
    (updateData.title && updateData.title.toLowerCase().includes('qc inspection'));
  const isLegacyWarehouseTaskItem = (existingData.department === 'warehouse' || updateData.department === 'warehouse' ||
    existingData.departmentId === 'warehouse' || updateData.departmentId === 'warehouse' ||
    (existingData.title && existingData.title.toLowerCase().includes('warehouse picking')));

  const isTransportTaskItem = (existingData.department === 'transportation' || updateData.department === 'transportation' ||
                              existingData.departmentId === 'transportation' || updateData.departmentId === 'transportation' ||
                              (existingData.title && existingData.title.toLowerCase().includes('dispatch route')));

  if (targetBookingId) {
    try {
      const bRef = doc(db, DEALER_BOOKINGS_COL, targetBookingId);
      const bSnap = await getDoc(bRef);
      if (bSnap.exists()) {
        const bData = bSnap.data();
        let newBookingStatus = null;
        let noteText = '';

        if (isPayTask) {
          if (updateData.paymentStatus === 'Cleared' || updateData.accountsClearance === 'Cleared') {
            newBookingStatus = 'Accounts Cleared';
            noteText = 'Advance payment verified and cleared by Accounts.';
          } else if (updateData.paymentStatus === 'Payment Hold' || updateData.accountsClearance === 'Payment Hold') {
            newBookingStatus = 'Payment Hold';
            noteText = updateData.holdReason ? `Payment placed on hold: ${updateData.holdReason}` : 'Payment placed on hold by Accounts.';
          }
        } else if (
          (isQcTaskItem || isLegacyWarehouseTaskItem) &&
          (updateData.status === 'Completed' || existingData.status === 'Completed')
        ) {
          const paymentIsCleared = bData.paymentStatus === 'Cleared' ||
            bData.accountsClearance === 'Cleared' ||
            bData.status === 'Accounts Cleared';
          if (paymentIsCleared) {
            newBookingStatus = isQcTaskItem ? 'QC Cleared' : 'Picked';
            noteText = isQcTaskItem
              ? 'Quality inspection completed and signed off.'
              : 'Warehouse door picking and packing completed & signed off.';
          }
        } else if (isTransportTaskItem) {
          if (updateData.status === 'Completed' || existingData.status === 'Completed') {
            newBookingStatus = 'Delivered';
            noteText = 'Dealer delivery completed with signed POD.';
          } else if (updateData.status === 'Pending Review' || updateData.status === 'Waiting for Sign-Off' || updateData.approvalStatus === 'pending' || updateData.isDeliveryCompleted) {
            newBookingStatus = 'Delivered'; // Advance to Delivered once driver submits POD for sign-off
            noteText = 'Driver delivered doors to dealer and submitted signed POD for coordinator review.';
          } else if (updateData.isDispatched || updateData.departureTime || updateData.status === 'In Progress') {
            if (bData.status !== 'Delivered') {
              newBookingStatus = 'Dispatched';
              noteText = updateData.driverName 
                ? `Assigned to driver ${updateData.driverName} (${updateData.vehicleNumber || 'Vehicle'}). Dispatched for dealer delivery.`
                : 'Vehicle departed for dealer showroom delivery.';
            }
          }
        }

        const linkedTaskIds = Array.from(new Set([...(bData.linkedTaskIds || []), taskId]));

        const bookingUpdates = {
          linkedTaskIds,
          ...(newBookingStatus && newBookingStatus !== bData.status ? { status: newBookingStatus } : {}),
          ...(updateData.accountsClearance || updateData.paymentStatus ? {
            accountsClearance: updateData.accountsClearance || updateData.paymentStatus,
            paymentStatus: updateData.paymentStatus,
            holdReason: updateData.holdReason || null
          } : {}),
          ...(updateData.assignedDriverId || updateData.driverId ? {
            assignedDriverId: updateData.assignedDriverId || updateData.driverId,
            driverName: updateData.driverName || bData.driverName,
            driverId: updateData.driverId || updateData.assignedDriverId,
            vehicleNumber: updateData.vehicleNumber || bData.vehicleNumber,
            dispatchDate: updateData.customDispatchDate || updateData.pickupDate || bData.dispatchDate,
            departureWindow: updateData.departureWindow || bData.departureWindow,
            region: updateData.region || updateData.deliveryRegion || bData.region
          } : {}),
          ...(newBookingStatus === 'Delivered' ? { deliveredAt: timestamp, deliveryProofPhotos: updateData.photos || [] } : {}),
          lastUpdated: timestamp
        };

        if (newBookingStatus && newBookingStatus !== bData.status) {
          const updatedHistory = [
            ...(bData.statusHistory || []),
            {
              status: newBookingStatus,
              performedBy: user.fullName || user.name,
              performedByRole: user.role,
              timestamp,
              notes: noteText
            }
          ];
          bookingUpdates.statusHistory = updatedHistory;
        }

        await updateDoc(bRef, bookingUpdates);
      }
    } catch (bookingSyncErr) {
      console.warn('Booking sync warning from task update:', bookingSyncErr);
    }
  }
}

/**
 * Deletes a task from Firestore with strict 11:59 PM daily lock validation and audit logging
 */
export async function deleteFirestoreTask(taskId, user, options = {}) {
  if (!taskId) throw new Error('Task ID is required for deletion');

  const taskRef = doc(db, TASKS_COL, taskId);
  const existingSnap = await getDoc(taskRef);

  if (!existingSnap.exists()) {
    return; // Already deleted or doesn't exist
  }

  const existingData = existingSnap.data();
  const targetDate = existingData.taskDate || existingData.date || existingData.deadlineDate;

  // Strict 11:59 PM daily lock check
  if ((!options.personalSchedule || existingData.isWorkLog || existingData.selfLogged) && isDailyWorkLogLocked(targetDate)) {
    throw new Error("Today's work log is locked. Entries can no longer be modified.");
  }

  const timestamp = new Date().toISOString();

  // Record audit log before deletion to preserve audit history for permitted changes
  try {
    await addDoc(collection(db, AUDIT_COL), {
      id: `task-del-${Date.now()}`,
      action: 'TASK_DELETED',
      taskId,
      taskTitle: existingData.title || 'Untitled Task',
      taskDate: targetDate,
      assignedToId: existingData.assignedToId || null,
      assignedToName: existingData.assignedToName || null,
      deletedById: user?.id || user?.uid || 'Unknown',
      deletedByName: `${user?.fullName || user?.name || 'User'} (${user?.role || ''})`,
      timestamp,
      createdAt: serverTimestamp()
    });
  } catch (auditErr) {
    console.warn('Audit record before delete warning:', auditErr);
  }

  await deleteDoc(taskRef);
}

/**
 * Upload an attachment to Firebase Storage (images, pdfs, videos up to 25MB)
 */
export async function uploadTaskAttachment(file, taskId = 'general') {
  if (!file) throw new Error('No file provided');
  const MAX_SIZE = 25 * 1024 * 1024; // 25 MB
  if (file.size > MAX_SIZE) {
    throw new Error('File exceeds the 25 MB limit.');
  }

  const validTypes = ['image/', 'application/pdf', 'video/'];
  const isValid = validTypes.some(t => file.type.startsWith(t) || file.type === t);
  if (!isValid) {
    throw new Error('Unsupported file format. Please upload an image, PDF, or video.');
  }

  const cleanName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storagePath = `taskAttachments/${taskId}/${cleanName}`;
  const storageRef = ref(storage, storagePath);

  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type
  });

  return new Promise((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      null,
      (error) => reject(error),
      async () => {
        const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
        resolve({
          name: file.name,
          url: downloadUrl,
          size: file.size,
          type: file.type,
          storagePath
        });
      }
    );
  });
}

/**
 * Creates a Dealer Booking and its linked automated task chain
 * Flow: Sales booking -> Accounts, QC, and Transport tasks in parallel; dispatch waits for Accounts and QC.
 */
export async function createDealerBookingWithChain(bookingData, user) {
  const timestamp = new Date().toISOString();
  const bookingDate = bookingData.bookingDate || getTodayDateString();

  const totalQuantity = (bookingData.lines || []).reduce((sum, line) => sum + (parseInt(line.quantity, 10) || 1), 0);

  const nowHours = new Date().getHours();
  const isAfter11AM = nowHours >= 11;

  const initialStatus = 'Booked';

  const bookingPayload = {
    dealerId: bookingData.dealerId,
    dealerName: bookingData.dealerName,
    dealerCode: bookingData.dealerCode || '',
    region: bookingData.region || '',
    assignedTo: bookingData.assignedTo || user.fullName || user.name,
    assignedToId: bookingData.assignedToId || user.authUid || user.uid || user.id,
    teamId: bookingData.teamId || 'sales',
    lines: bookingData.lines || [],
    totalQuantity,
    requiredBy: bookingData.requiredBy,
    bookedAt: timestamp,
    bookingDate,
    deliveryAddress: bookingData.deliveryAddress || '',
    customerName: bookingData.customerName || '',
    siteAddressDetail: bookingData.siteAddressDetail || '',
    sitePhone: bookingData.sitePhone || '',
    sitePincode: bookingData.sitePincode || '',
    notes: bookingData.notes || '',
    paymentSlipUrl: bookingData.paymentSlipUrl || null,
    status: initialStatus,
    statusHistory: [
      {
        status: initialStatus,
        performedBy: user.fullName || user.name,
        performedByRole: user.role,
        timestamp,
        notes: 'Initial booking logged.'
      }
    ],
    linkedTaskIds: []
  };

  const bookingRef = await addDoc(collection(db, DEALER_BOOKINGS_COL), bookingPayload);
  const bookingId = bookingRef.id;

  // Retrieve dynamic assignee configuration or find active head dynamically from employees
  let dynamicAccountsId = null;
  let dynamicAccountsName = 'Accounts Manager';
  let dynamicQcId = null;
  let dynamicQcName = 'QC In-charge';
  let dynamicTransportId = null;
  let dynamicTransportName = 'Transport Manager';

  try {
    const settingsSnap = await getDoc(doc(db, ORG_SETTINGS_COL, 'general'));
    if (settingsSnap.exists()) {
      const s = settingsSnap.data();
      if (s.accountsAssigneeId) {
        dynamicAccountsId = s.accountsAssigneeId;
        dynamicAccountsName = s.accountsAssigneeName || 'Accounts Manager';
      }
      const isTamilNadu = String(bookingData.region || '').toLowerCase().includes('tamil');
      if (isTamilNadu && s.qcTnAssigneeId) {
        dynamicQcId = s.qcTnAssigneeId;
        dynamicQcName = s.qcTnAssigneeName || 'QC In-charge';
      } else if (s.qcAssigneeId || s.warehouseAssigneeId) {
        dynamicQcId = s.qcAssigneeId || s.warehouseAssigneeId;
        dynamicQcName = s.qcAssigneeName || s.warehouseAssigneeName || 'QC In-charge';
      }
      if (s.transportAssigneeId) {
        dynamicTransportId = s.transportAssigneeId;
        dynamicTransportName = s.transportAssigneeName || 'Transport Manager';
      }
    }

    // Dynamic resolution if not explicitly set in org settings
    if (!dynamicAccountsId || !dynamicQcId || !dynamicTransportId) {
      const employeesSnap = await getDocs(collection(db, EMPLOYEES_COL));
      let allEmps = employeesSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (allEmps.length === 0) {
        allEmps = ENTERPRISE_EMPLOYEE_DIRECTORY;
      }

      if (!dynamicAccountsId) {
        const accLead = allEmps.find(e => {
          const d = (e.department || e.departmentId || '').toLowerCase();
          const r = (e.role || e.designation || '').toLowerCase();
          return (d === 'finance' || d === 'accounts' || r.includes('accountant') || r.includes('accounts')) && (r.includes('manager') || r.includes('executive') || r.includes('accountant'));
        });
        if (accLead) {
          dynamicAccountsId = accLead.id || accLead.uid || accLead.employeeId;
          dynamicAccountsName = accLead.fullName || accLead.name || 'Accounts Manager';
        }
      }

      if (!dynamicQcId) {
        const qcLead = allEmps.find(e => {
          const d = (e.department || e.departmentId || '').toLowerCase();
          const r = (e.role || e.designation || '').toLowerCase();
          return d.includes('qc') || d.includes('quality') || r.includes('qc') || r.includes('quality');
        });
        if (qcLead) {
          dynamicQcId = qcLead.id || qcLead.uid || qcLead.employeeId;
          dynamicQcName = qcLead.fullName || qcLead.name || 'QC In-charge';
        }
      }

      if (!dynamicTransportId) {
        const trLead = allEmps.find(e => {
          const d = (e.department || e.departmentId || '').toLowerCase();
          const r = (e.role || e.designation || '').toLowerCase();
          return (d === 'transportation' || d === 'transport' || r.includes('transport')) && (r.includes('manager') || r.includes('coordinator'));
        });
        if (trLead) {
          dynamicTransportId = trLead.id || trLead.uid || trLead.employeeId;
          dynamicTransportName = trLead.fullName || trLead.name || 'Transport Manager';
        }
      }
    }
  } catch (confErr) {
    console.info('Using default order chain configuration:', confErr.message);
  }

  // All three departments receive their linked task when Sales books the order.
  const [accountsTaskId, qcTaskId, transportTaskId] = await Promise.all([
    createFirestoreTask({
      title: `Verify payment token - ${bookingData.dealerName}`,
      description: `Verify advance payment token/credit clearance for dealer booking #${bookingData.bookingCode || bookingId.slice(-6).toUpperCase()}. Salesperson: ${user.fullName || user.name}. Required-by date: ${bookingData.requiredBy}.`,
      taskType: 'Payment verification',
      taskCategory: 'Payment verification',
      reference: bookingData.bookingCode || bookingId.slice(-6).toUpperCase(),
      partyName: bookingData.dealerName,
      department: 'finance',
      departmentId: 'finance',
      assignedTo: dynamicAccountsId,
      assignedToId: dynamicAccountsId,
      assigneeIds: dynamicAccountsId ? [dynamicAccountsId] : [],
      assignedToName: dynamicAccountsName,
      priority: isAfter11AM ? 'High' : 'Medium',
      taskDate: bookingDate,
      date: bookingDate,
      deadlineDate: bookingData.requiredBy,
      requiredBy: bookingData.requiredBy,
      isLinkedSalesWork: true,
      salespersonName: user.fullName || user.name,
      salespersonId: user.id || user.uid,
      sourceBookingId: bookingId,
      bookingId,
      attachments: bookingData.paymentSlipUrl ? [{
        name: 'Payment Slip',
        url: bookingData.paymentSlipUrl,
        type: 'image/jpeg',
        uploadedAt: timestamp
      }] : [],
      paymentSlipUrl: bookingData.paymentSlipUrl || null
    }, user),

    createFirestoreTask({
      title: `[QC Inspection] ${bookingData.dealerName} - ${totalQuantity} Doors`,
      description: `Complete quality inspection for the dealer order before dispatch. Verify each model, size, finish, lock type, and total quantity. Lines: ${(bookingData.lines || []).map(l => `${l.quantity}x ${l.model} (${l.finish || ''})`).join(', ')}`,
      taskType: 'Quality Inspection',
      department: 'qc',
      departmentId: 'qc',
      assignedTo: dynamicQcId,
      assignedToId: dynamicQcId,
      assigneeIds: dynamicQcId ? [dynamicQcId] : [],
      assignedToName: dynamicQcName,
      priority: 'Medium',
      taskDate: bookingDate,
      date: bookingDate,
      deadlineDate: bookingData.requiredBy,
      requiredBy: bookingData.requiredBy,
      isLinkedSalesWork: true,
      bookingId,
      dealerName: bookingData.dealerName,
      quantity: totalQuantity,
      taskCategory: 'stark_door_order'
    }, user),

    createFirestoreTask({
      title: `[Dispatch Route] ${bookingData.dealerName} - ${totalQuantity} Doors`,
      description: `Prepare loading and dispatch delivery to ${bookingData.deliveryAddress} by required date: ${bookingData.requiredBy}. Dispatch is released after Accounts clearance and QC sign-off.`,
      taskType: 'Dispatch Route',
      department: 'transportation',
      departmentId: 'transportation',
      assignedTo: dynamicTransportId,
      assignedToId: dynamicTransportId,
      assigneeIds: dynamicTransportId ? [dynamicTransportId] : [],
      assignedToName: dynamicTransportName,
      priority: 'Medium',
      taskDate: bookingDate,
      date: bookingDate,
      deadlineDate: bookingData.requiredBy,
      requiredBy: bookingData.requiredBy,
      isLinkedSalesWork: true,
      bookingId,
      dealerName: bookingData.dealerName,
      quantity: totalQuantity,
      taskCategory: 'stark_door_order'
    }, user)
  ]);

  // Update booking with linked task IDs
  await updateDoc(bookingRef, {
    linkedTaskIds: [accountsTaskId, qcTaskId, transportTaskId]
  });

  const notifications = [];
  if (dynamicAccountsId) {
    notifications.push(createNotification({
      recipientId: dynamicAccountsId,
      title: 'New Payment Verification Required',
      message: `New door booking for ${bookingData.dealerName} (${totalQuantity} doors) created by ${user.fullName || user.name}. Advance verification required.`,
      type: 'warning',
      linkTab: 'bookings',
      linkId: bookingId
    }));
  }

  if (dynamicQcId) {
    notifications.push(createNotification({
      recipientId: dynamicQcId,
      title: 'New QC Inspection Required',
      message: `New door booking for ${bookingData.dealerName} (${totalQuantity} doors) is ready for inspection while Accounts verifies payment.`,
      type: 'info',
      linkTab: 'bookings',
      linkId: bookingId
    }));
  }

  if (dynamicTransportId) {
    notifications.push(createNotification({
      recipientId: dynamicTransportId,
      title: 'New Dispatch Order Received',
      message: `New door booking for ${bookingData.dealerName} (${totalQuantity} doors) is ready for transport planning. Dispatch will unlock after Accounts clearance and QC sign-off.`,
      type: 'info',
      linkTab: 'bookings',
      linkId: bookingId
    }));
  }

  await Promise.all(notifications);
  return bookingId;
}

/**
 * --- TEAM MANAGEMENT MODULE FIRESTORE SERVICES ---
 */

// Create a new Team
export async function createTeam(teamData, creatorUser) {
  const teamRef = doc(collection(db, TEAMS_COL));
  const todayStr = getTodayDateString();
  const timeNow = new Date().toLocaleTimeString();

  const payload = {
    ...teamData,
    id: teamRef.id,
    createdById: creatorUser.id || creatorUser.uid,
    createdByName: `${creatorUser.fullName || creatorUser.name} (${creatorUser.role || ''})`,
    status: 'active',
    createdAt: `${todayStr} ${timeNow}`,
    memberCount: teamData.members?.length || 0,
    serverTimestamp: serverTimestamp()
  };

  await setDoc(teamRef, payload);
  return teamRef.id;
}

// Update Team (Edit title, description, department, status, leader)
export async function updateTeam(teamId, updateData, user) {
  const teamRef = doc(db, TEAMS_COL, teamId);
  await updateDoc(teamRef, {
    ...updateData,
    updatedAt: serverTimestamp(),
    lastModifiedBy: `${user.fullName || user.name} (${user.role || ''})`
  });
}

// Add members to Team with duplicate prevention & audit record
export async function addTeamMembers(teamId, teamName, memberEmployees, addedByUser) {
  const todayStr = getTodayDateString();
  const timeNow = new Date().toLocaleTimeString();
  const batch = writeBatch(db);

  for (const emp of memberEmployees) {
    const empId = emp.id || emp.uid;
    // Unique composite ID: teamId_employeeId to strictly prevent duplicate membership
    const memberDocRef = doc(db, TEAM_MEMBERS_COL, `${teamId}_${empId}`);
    batch.set(memberDocRef, {
      id: `${teamId}_${empId}`,
      teamId,
      teamName,
      employeeId: emp.employeeId || empId,
      userId: empId,
      fullName: emp.fullName || emp.name,
      role: emp.role || emp.designation,
      department: emp.department || emp.departmentId,
      email: emp.email || '',
      addedById: addedByUser.id || addedByUser.uid,
      addedByName: `${addedByUser.fullName || addedByUser.name} (${addedByUser.role || ''})`,
      addedAt: `${todayStr} ${timeNow}`,
      status: 'active',
      serverTimestamp: serverTimestamp()
    }, { merge: true });
  }

  await batch.commit();

  // Update team member count
  const allMembersSnap = await getDocs(query(collection(db, TEAM_MEMBERS_COL), where('teamId', '==', teamId), where('status', '==', 'active')));
  await updateDoc(doc(db, TEAMS_COL, teamId), {
    memberCount: allMembersSnap.size,
    updatedAt: serverTimestamp()
  });
}

// Sync all team members when editing a team (adds new, removes unselected, updates reporting lead)
export async function syncTeamMembers(teamId, teamName, memberEmployees, user) {
  const todayStr = getTodayDateString();
  const timeNow = new Date().toLocaleTimeString();

  // 1. Get existing members in Firestore
  const curSnap = await getDocs(query(collection(db, TEAM_MEMBERS_COL), where('teamId', '==', teamId)));
  const existingDocMap = new Map();
  curSnap.forEach(d => {
    const data = d.data();
    const uid = data.userId || data.employeeId;
    if (uid) existingDocMap.set(String(uid), d.id);
  });

  const newMemberUids = new Set(memberEmployees.map(m => String(m.id || m.userId || m.employeeId)));

  const batch = writeBatch(db);

  // 2. Delete removed members
  for (const [uid, docId] of existingDocMap.entries()) {
    if (!newMemberUids.has(uid)) {
      batch.delete(doc(db, TEAM_MEMBERS_COL, docId));
    }
  }

  // 3. Upsert selected members with reportingLeadId / reportsTo
  for (const emp of memberEmployees) {
    const empId = String(emp.id || emp.userId || emp.employeeId);
    const memberDocRef = doc(db, TEAM_MEMBERS_COL, `${teamId}_${empId}`);
    batch.set(memberDocRef, {
      id: `${teamId}_${empId}`,
      teamId,
      teamName,
      employeeId: emp.employeeId || empId,
      userId: empId,
      fullName: emp.fullName || emp.name,
      role: emp.role || emp.designation,
      department: emp.department || emp.departmentId,
      email: emp.email || '',
      reportingLeadId: emp.reportingLeadId || null,
      reportingLeadName: emp.reportingLeadName || null,
      addedById: user.id || user.uid,
      addedByName: `${user.fullName || user.name} (${user.role || ''})`,
      addedAt: `${todayStr} ${timeNow}`,
      status: 'active',
      serverTimestamp: serverTimestamp()
    }, { merge: true });
  }

  await batch.commit();

  // 4. Update team member count
  const allMembersSnap = await getDocs(query(collection(db, TEAM_MEMBERS_COL), where('teamId', '==', teamId), where('status', '==', 'active')));
  await updateDoc(doc(db, TEAMS_COL, teamId), {
    memberCount: allMembersSnap.size,
    updatedAt: serverTimestamp()
  });
}

// Remove member from Team
export async function removeTeamMember(teamId, userId) {
  const memberDocRef = doc(db, TEAM_MEMBERS_COL, `${teamId}_${userId}`);
  await deleteDoc(memberDocRef);

  const allMembersSnap = await getDocs(query(collection(db, TEAM_MEMBERS_COL), where('teamId', '==', teamId), where('status', '==', 'active')));
  await updateDoc(doc(db, TEAMS_COL, teamId), {
    memberCount: allMembersSnap.size,
    updatedAt: serverTimestamp()
  });
}

// Transfer team member to another team
export async function transferTeamMember(fromTeamId, toTeamId, toTeamName, employee, user) {
  await removeTeamMember(fromTeamId, employee.id || employee.uid);
  await addTeamMembers(toTeamId, toTeamName, [employee], user);
}

/**
 * Update an employee profile in the users collection
 */
export async function saveEmployeeProfile(employeeId, data) {
  const docRef = doc(db, USERS_COL, employeeId);
  await updateDoc(docRef, {
    ...data,
    lastUpdated: serverTimestamp()
  });
  return employeeId;
}

/**
 * Add or reassign a dealer
 */
export async function saveDealerRecord(dealerData, user) {
  const timestamp = new Date().toISOString();

  if (dealerData.id && !dealerData.id.startsWith('dlr_new_')) {
    const docRef = doc(db, DEALERS_COL, dealerData.id);
    const existingSnap = await getDoc(docRef);
    const existing = existingSnap.exists() ? existingSnap.data() : {};

    const reassignHistory = existing.reassignHistory || [];
    if (dealerData.assignedStaff && dealerData.assignedStaff !== existing.assignedStaff) {
      reassignHistory.push({
        from: existing.assignedStaff || 'Unassigned',
        to: dealerData.assignedStaff,
        by: user.fullName || user.name,
        timestamp
      });
    }

    await updateDoc(docRef, {
      ...dealerData,
      assignedTo: dealerData.assignedStaff,
      lastUpdated: timestamp,
      reassignHistory
    });
    return dealerData.id;
  } else {
    const payload = {
      ...dealerData,
      assignedTo: dealerData.assignedStaff || user.fullName || user.name,
      createdAt: timestamp,
      status: 'Active',
      reassignHistory: [
        {
          from: 'None',
          to: dealerData.assignedStaff || user.fullName || user.name,
          by: user.fullName || user.name,
          timestamp
        }
      ]
    };
    const ref = await addDoc(collection(db, DEALERS_COL), payload);
    return ref.id;
  }
}

/**
 * --- DOOR CATALOG & MODELS MASTER DATA SERVICES ---
 * Allows HR Manager, Director Operations, and Executive Director to add, edit, and toggle door models & variants.
 */

// Subscribe to door catalog (with real-time updates)
export function subscribeToDoorCatalog(callback) {
  const q = query(collection(db, DOOR_CATALOG_COL), orderBy('model', 'asc'));
  return onSnapshot(q, (snapshot) => {
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    callback(list);
  }, (err) => {
    console.warn('Door catalog sync fallback:', err);
    callback([]);
  });
}

// Save or create a door model
export async function saveDoorModel(doorData, user) {
  const timestamp = new Date().toISOString();
  const modelCode = (doorData.model || '').trim().toUpperCase();
  const docId = doorData.id || modelCode.replace(/\s+/g, '_');
  const docRef = doc(db, DOOR_CATALOG_COL, docId);

  const payload = {
    model: modelCode,
    category: doorData.category || 'Standard Series',
    variants: Array.isArray(doorData.variants) ? doorData.variants : [],
    status: doorData.status || 'Active',
    description: doorData.description || '',
    updatedAt: timestamp,
    updatedById: user?.id || user?.uid || 'system',
    updatedByName: user?.fullName || user?.name || 'Authorized Staff'
  };

  if (!doorData.id) {
    payload.createdAt = timestamp;
    payload.createdById = user?.id || user?.uid || 'system';
    payload.createdByName = user?.fullName || user?.name || 'Authorized Staff';
  }

  await setDoc(docRef, payload, { merge: true });
  return docId;
}

// Delete or toggle status of a door model
export async function deleteDoorModel(modelId) {
  const docRef = doc(db, DOOR_CATALOG_COL, modelId);
  await deleteDoc(docRef);
}

/**
 * Sales requests permission from Accounts and QC to edit a booked order (before dispatch).
 */
export async function requestBookingEdit(bookingId, { requestedBy, requestedById, reason }) {
  if (!bookingId) throw new Error('Booking ID is required');
  const bRef = doc(db, DEALER_BOOKINGS_COL, bookingId);
  const snap = await getDoc(bRef);
  if (!snap.exists()) throw new Error('Booking not found');
  const data = snap.data();
  if (data.status === 'Dispatched' || data.status === 'Delivered') {
    throw new Error('Cannot request edit after dispatch');
  }
  const timestamp = new Date().toISOString();
  await updateDoc(bRef, {
    editRequest: {
      status: 'pending',
      reason: reason || 'Order modification requested',
      requestedBy: requestedBy || 'Sales',
      requestedById: requestedById || 'system',
      requestedAt: timestamp,
      accountsApproval: 'pending',
      accountsReviewedBy: null,
      accountsReviewedAt: null,
      qcApproval: 'pending',
      qcReviewedBy: null,
      qcReviewedAt: null
    },
    updatedAt: timestamp
  });
}

/**
 * Accounts or QC accepts/rejects a pending booking edit request.
 * Both Accounts and QC must approve before Sales can edit.
 */
export async function respondToBookingEditRequest(bookingId, department, decision, reviewerName) {
  if (!bookingId) throw new Error('Booking ID is required');
  const dept = (department || '').toLowerCase();
  if (dept !== 'accounts' && dept !== 'qc') {
    throw new Error('Only Accounts or QC can respond to booking edit requests');
  }
  const bRef = doc(db, DEALER_BOOKINGS_COL, bookingId);
  const snap = await getDoc(bRef);
  if (!snap.exists()) throw new Error('Booking not found');
  const data = snap.data();
  const req = data.editRequest;
  if (!req || req.status === 'completed') {
    throw new Error('No active edit request found');
  }
  const timestamp = new Date().toISOString();
  const updatedReq = { ...req };
  if (dept === 'accounts') {
    updatedReq.accountsApproval = decision;
    updatedReq.accountsReviewedBy = reviewerName || 'Accounts';
    updatedReq.accountsReviewedAt = timestamp;
  } else {
    updatedReq.qcApproval = decision;
    updatedReq.qcReviewedBy = reviewerName || 'QC';
    updatedReq.qcReviewedAt = timestamp;
  }

  if (updatedReq.accountsApproval === 'rejected' || updatedReq.qcApproval === 'rejected') {
    updatedReq.status = 'rejected';
  } else if (updatedReq.accountsApproval === 'approved' && updatedReq.qcApproval === 'approved') {
    updatedReq.status = 'approved';
  } else {
    updatedReq.status = 'pending';
  }

  await updateDoc(bRef, {
    editRequest: updatedReq,
    updatedAt: timestamp
  });
}

/**
 * Applies the edited booking fields once both Accounts and QC have approved.
 */
export async function applyBookingEdit(bookingId, updates, editedBy) {
  if (!bookingId) throw new Error('Booking ID is required');
  const bRef = doc(db, DEALER_BOOKINGS_COL, bookingId);
  const snap = await getDoc(bRef);
  if (!snap.exists()) throw new Error('Booking not found');
  const data = snap.data();
  if (data.status === 'Dispatched' || data.status === 'Delivered') {
    throw new Error('Cannot edit booking after dispatch');
  }
  if (data.editRequest?.status !== 'approved') {
    throw new Error('Both Accounts and QC must approve before editing');
  }
  const timestamp = new Date().toISOString();
  const history = Array.isArray(data.statusHistory) ? [...data.statusHistory] : [];
  history.push({
    status: data.status || 'Booked',
    timestamp,
    by: editedBy || 'Sales',
    note: `Order edited after Accounts & QC approval: ${data.editRequest?.reason || ''}`.trim()
  });

  await updateDoc(bRef, {
    ...updates,
    status: 'Booked',
    paymentStatus: 'Pending Token',
    accountsClearance: 'Pending',
    editRequest: {
      ...data.editRequest,
      status: 'completed',
      completedAt: timestamp,
      completedBy: editedBy || 'Sales'
    },
    lastEditedBy: editedBy || 'Sales',
    lastEditedAt: timestamp,
    statusHistory: history,
    updatedAt: timestamp
  });

  // Sync updated order details to linked tasks and reset Accounts/QC tasks for re-verification
  try {
    const linkedQ = query(collection(db, TASKS_COL), where('sourceBookingId', '==', bookingId));
    const linkedSnap = await getDocs(linkedQ);
    const taskSyncFields = {
      ...(updates.doorModel !== undefined ? { doorModel: updates.doorModel } : {}),
      ...(updates.doorHand !== undefined ? { doorHand: updates.doorHand } : {}),
      ...(updates.size !== undefined ? { size: updates.size } : {}),
      ...(updates.category !== undefined ? { category: updates.category } : {}),
      ...(updates.requiredByDate !== undefined ? { dueDate: updates.requiredByDate, requiredByDate: updates.requiredByDate } : {}),
      ...(updates.siteAddress !== undefined ? { siteAddress: updates.siteAddress } : {}),
      ...(updates.phoneNumber !== undefined ? { phoneNumber: updates.phoneNumber } : {}),
      ...(updates.pincode !== undefined ? { pincode: updates.pincode } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      updatedAt: timestamp
    };

    for (const tDoc of linkedSnap.docs) {
      const tData = tDoc.data();
      const dept = (tData.department || tData.departmentId || '').toLowerCase();
      const isAccountsOrQc =
        dept === 'accounts' ||
        dept === 'qc' ||
        tData.taskType === 'Payment verification' ||
        tData.taskType === 'Quality Inspection';

      await updateDoc(doc(db, TASKS_COL, tDoc.id), {
        ...taskSyncFields,
        ...(isAccountsOrQc ? { status: 'Pending' } : {}),
        ...(dept === 'accounts' || tData.taskType === 'Payment verification'
          ? { paymentStatus: 'Pending Token' }
          : {})
      });
    }
  } catch (syncErr) {
    console.warn('Linked task sync warning after booking edit:', syncErr);
  }
}
