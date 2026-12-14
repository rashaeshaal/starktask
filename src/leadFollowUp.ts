export type LeadFollowUp = { status: 'new' | 'pending' | 'contacted'; missedFollowUps: number; nextFollowUp: string | null; needsReview: boolean };
export function nextBusinessDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid date');
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw new Error('Invalid date');
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}
export function missedCall(lead: LeadFollowUp, today: string, reason: string): LeadFollowUp {
  if (!reason.trim()) throw new Error('Enter a reason for the missed call.');
  if (lead.status === 'contacted') throw new Error('This lead has already been contacted.');
  if (lead.needsReview) throw new Error('Three follow-ups were missed. Review this lead.');
  if (lead.status === 'pending' && lead.nextFollowUp && today < lead.nextFollowUp) throw new Error(`Next follow-up is due on ${lead.nextFollowUp}.`);
  const count = lead.status === 'pending' ? lead.missedFollowUps + 1 : 0;
  return { status: 'pending', missedFollowUps: count, nextFollowUp: count >= 3 ? null : nextBusinessDate(today), needsReview: count >= 3 };
}
