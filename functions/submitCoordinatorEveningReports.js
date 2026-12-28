const functions = require('firebase-functions');
const admin = require('firebase-admin');

const DUTIES = [
  ['check_in', 'Check in on time'],
  ['whatsapp_status', 'Put the photo or video on WhatsApp Status'],
  ['enter_orders', 'Enter orders and hand them to the other teams'],
  ['company_updates', 'Forward every company update to dealers']
];

function indiaDate(date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const part = name => parts.find(p => p.type === name).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function time(ts) {
  if (!ts) return '-';
  const date = ts.toDate ? ts.toDate() : new Date(ts);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
}
function doors(booking) {
  return Number(booking.totalQuantity) || (booking.lines || []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
}

async function createReport(db, uid, profile, date) {
  const reportRef = db.collection('salesCoordinatorEveningReports').doc(`${uid}_${date}`);
  const dutyRef = db.collection('salesCoordinatorDutyLogs').doc(`${uid}_${date}`);
  const [calls, bookings, dealers] = await Promise.all([
    db.collection('salesCoordinatorCallLogs').where('uid', '==', uid).where('date', '==', date).get(),
    db.collection('dealerBookings').where('createdByUid', '==', uid).where('bookingDate', '==', date).get(),
    db.collection('dealers').where('assignedToId', '==', uid).get()
  ]);
  const logs = calls.docs.map(d => d.data());
  const orders = bookings.docs.map(d => d.data()).filter(b => !['cancelled', 'canceled'].includes(String(b.status || '').toLowerCase()));
  const attempted = new Set(logs.filter(l => l.dealerId).map(l => String(l.dealerId)));
  const answered = new Set(logs.filter(l => l.dealerId && l.callResult === 'spoke').map(l => String(l.dealerId)));
  await db.runTransaction(async transaction => {
    const [existing, dutySnap] = await Promise.all([transaction.get(reportRef), transaction.get(dutyRef)]);
    if (existing.exists) return;
    const duty = dutySnap.exists ? dutySnap.data().duties || {} : {};
    const missed = DUTIES.filter(([id]) => duty[id]?.status !== 'completed').map(([, title]) => title);
    transaction.set(reportRef, {
      uid, coordinatorName: profile.fullName || profile.name || 'Sales Coordinator',
      region: profile.region || profile.state || '', date,
      checkInTime: time(duty.check_in?.completedAt), checkOutTime: time(duty.check_out?.completedAt),
      callsTotal: dealers.size, callsAttempted: attempted.size, callsAnswered: answered.size,
      ordersCount: orders.length, doorsCount: orders.reduce((sum, order) => sum + doors(order), 0),
      promisedAmount: logs.reduce((sum, log) => sum + (Number(log.promisedAmount) || 0), 0),
      missedDutiesCount: missed.length, missedDutyTitles: missed, remarks: null,
      submittedAt: admin.firestore.FieldValue.serverTimestamp(), submittedAutomatically: true
    });
    transaction.set(dutyRef, { uid, date, updatedAt: admin.firestore.FieldValue.serverTimestamp(), duties: { evening_report: { status: 'completed', completedAt: admin.firestore.FieldValue.serverTimestamp(), proofSummary: `Evening report submitted automatically (${orders.length} orders, ${answered.size} answered calls)` } } }, { merge: true });
  });
}

exports.submitCoordinatorEveningReports = functions.pubsub.schedule('0 18 * * *').timeZone('Asia/Kolkata').onRun(async context => {
  const db = admin.firestore();
  const date = indiaDate(new Date(context.timestamp));
  let pageToken;
  let failures = 0;
  do {
    const page = await admin.auth().listUsers(1000, pageToken);
    for (const account of page.users) {
      if (account.disabled) continue;
      try {
        const snap = await db.collection('users').doc(account.uid).get();
        if (!snap.exists) continue;
        const profile = snap.data();
        if (!String(profile.role || '').trim().toLowerCase().includes('sales coordinator') || ['inactive', 'disabled', 'resigned'].includes(String(profile.status || profile.employmentStatus || '').toLowerCase())) continue;
        await createReport(db, account.uid, profile, date);
      } catch (error) {
        failures++;
        console.error('Evening report failed', account.uid, error);
      }
    }
    pageToken = page.pageToken;
  } while (pageToken);
  if (failures) throw new Error(`Failed to create ${failures} evening reports`);
});
