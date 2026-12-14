import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDailyReportingDefinition } from '../config/dailyReportingStructure';

type User = { id: string; role?: string; designation?: string; reportsTo?: unknown; ancestors?: unknown; downline?: unknown };

export function compareHierarchy(users: User[]): string[] {
  const errors: string[] = [];
  const parents = new Map<string, string | null>();
  const byRole = new Map<string, string[]>();
  for (const user of users) {
    const definition = getDailyReportingDefinition(user.role || user.designation || '');
    if (!definition) { errors.push(`${user.id}: unknown role`); continue; }
    byRole.set(definition.role, [...(byRole.get(definition.role) || []), user.id]);
  }
  for (const user of users) {
    const definition = getDailyReportingDefinition(user.role || user.designation || '');
    if (!definition) continue;
    if (!definition.reportsTo) { parents.set(user.id, null); continue; }
    const parentRole = getDailyReportingDefinition(definition.reportsTo);
    const candidates = parentRole ? (byRole.get(parentRole.role) || []).filter(id => id !== user.id) : [];
    if (candidates.length !== 1) { errors.push(`${user.id}: expected one ${definition.reportsTo} manager, found ${candidates.length}`); continue; }
    parents.set(user.id, candidates[0]);
  }
  const ancestors = new Map<string, string[]>();
  for (const user of users) {
    const chain: string[] = []; const seen = new Set([user.id]); let node = user.id;
    while (parents.has(node) && parents.get(node) !== null) {
      const parent = parents.get(node)!;
      if (seen.has(parent)) { errors.push(`${user.id}: reporting cycle`); break; }
      seen.add(parent); chain.push(parent); node = parent;
    }
    if (!parents.has(node)) { errors.push(`${user.id}: incomplete chain at ${node}`); continue; }
    ancestors.set(user.id, chain);
  }
  const same = (value: unknown, expected: string[]) => Array.isArray(value) && value.length === expected.length && value.every((item, index) => item === expected[index]);
  for (const user of users) {
    const chain = ancestors.get(user.id); if (!chain) continue;
    const downline = [...ancestors.entries()].filter(([, items]) => items.includes(user.id)).map(([id]) => id).sort();
    if ((user.reportsTo ?? null) !== parents.get(user.id)) errors.push(`${user.id}: reportsTo mismatch`);
    if (!same(user.ancestors, chain)) errors.push(`${user.id}: ancestors mismatch`);
    const actualDownline = Array.isArray(user.downline) ? [...user.downline].sort() : user.downline;
    if (!same(actualDownline, downline)) errors.push(`${user.id}: downline mismatch`);
  }
  return errors;
}

async function main() {
  const projectId = process.env.GOOGLE_CLOUD_PROJECT || 'starktask-e74ac';
  console.log(`Checking user hierarchy in Firebase project ${projectId} (read-only)...`);
  const app = initializeApp({ credential: applicationDefault(), projectId });
  const snapshot = await getFirestore(app).collection('users').get();
  const users = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
  if (!users.length) throw new Error('No user documents found; refusing to pass an empty hierarchy.');
  const errors = compareHierarchy(users);
  console.log(`Checked ${users.length} users; ${errors.length} mismatches or unresolved entries.`);
  if (errors.length) { errors.forEach(error => console.error(`FAIL: ${error}`)); process.exitCode = 1; }
  else console.log('PASS: all hierarchy fields match the typed role configuration.');
}
main().catch(error => { console.error(`Hierarchy check failed: ${error.message}`); process.exitCode = 1; });
