import { getDailyReportingDefinition } from '../config/dailyReportingStructure';

export type StoredReportStatus = 'not_started' | 'draft' | 'submitted' | 'reviewed';
export type ReportStatus = StoredReportStatus | 'late';
const transitions: Record<StoredReportStatus, readonly StoredReportStatus[]> = { not_started: ['draft'], draft: ['submitted'], submitted: ['reviewed'], reviewed: [] };
export function assertReportTransition(from: StoredReportStatus, to: StoredReportStatus): void {
  if (!transitions[from]?.includes(to)) throw new Error(`Invalid report status transition: ${from} to ${to}`);
}
/** The deadline is interpreted in Asia/Kolkata; the instant itself is not late. */
export function lateStatus(report: { role: string; date: string; status: StoredReportStatus }, now: Date): ReportStatus {
  if (report.status === 'submitted' || report.status === 'reviewed') return report.status;
  const definition = getDailyReportingDefinition(report.role);
  if (!definition) throw new Error(`Unknown reporting role: ${report.role}`);
  const deadline = Date.parse(`${report.date}T${definition.deadline}:00+05:30`);
  if (!Number.isFinite(deadline) || !Number.isFinite(now.getTime())) throw new Error('Invalid report date or current time');
  return now.getTime() > deadline ? 'late' : report.status;
}
export interface ReportRecord { role: string; date: string; status: ReportStatus }
export interface ReportFlowStep { role: string; status: ReportStatus; state: 'done' | 'stuck' | 'waiting' }

/** Records must already be scoped to the relevant people; role alone does not identify an employee. */
export function getReportFlow(role: string, date: string, records: ReportRecord[]): ReportFlowStep[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Expected a report date in YYYY-MM-DD format');
  const chain: { role: string; status: ReportStatus }[] = [];
  const seen = new Set<string>();
  let current = getDailyReportingDefinition(role);
  if (!current) throw new Error(`Unknown reporting role: ${role}`);
  while (current) {
    if (seen.has(current.role)) throw new Error(`Reporting cycle at ${current.role}`);
    seen.add(current.role);
    const matching = records.filter(record => record.date === date && getDailyReportingDefinition(record.role)?.role === current!.role);
    if (matching.length > 1) throw new Error(`Multiple reports for ${current.role}; scope records to the reporting chain`);
    chain.push({ role: current.role, status: matching[0]?.status ?? 'not_started' });
    if (!current.reportsTo) break;
    const next = getDailyReportingDefinition(current.reportsTo);
    if (!next) throw new Error(`Unknown reporting role: ${current.reportsTo}`);
    current = next;
  }
  const stuck = chain.findIndex(step => step.status !== 'submitted' && step.status !== 'reviewed');
  return chain.map((step, index) => ({ ...step, state: stuck < 0 || index < stuck ? 'done' : index === stuck ? 'stuck' : 'waiting' }));
}
