import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, setDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { ENTERPRISE_EMPLOYEE_DIRECTORY } from '../employeeDirectory.js';

const app = initializeApp({
  apiKey: process.env.VITE_FIREBASE_API_KEY || "AIzaSyB_Sjfj6UBSqQHee5P1Dpf-ZKXHE8falUs",
  authDomain: "starktask-e74ac.firebaseapp.com",
  projectId: "starktask-e74ac"
});
const db = getFirestore(app);

async function syncEmployees() {
  const validIds = new Set(ENTERPRISE_EMPLOYEE_DIRECTORY.map((e) => String(e.employeeId || '').trim()));
  const validDocIds = new Set(ENTERPRISE_EMPLOYEE_DIRECTORY.map((e) => String(e.id || '').trim()));

  const snap = await getDocs(collection(db, 'employees'));
  let deleted = 0;
  for (const d of snap.docs) {
    const data = d.data();
    const empId = String(data.employeeId || '').trim();
    if (!validDocIds.has(d.id) && !validIds.has(empId)) {
      await deleteDoc(doc(db, 'employees', d.id));
      deleted++;
    }
  }

  let upserted = 0;
  for (const emp of ENTERPRISE_EMPLOYEE_DIRECTORY) {
    await setDoc(
      doc(db, 'employees', emp.id),
      {
        ...emp,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    upserted++;
  }

  console.log(`Sync complete: ${upserted} active employees upserted, ${deleted} old/resigned employees removed.`);
  process.exit(0);
}

syncEmployees().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
