import type { ReportFlowStep } from './reportFlow';

const labels = { not_started: 'Not started', draft: 'Draft', submitted: 'Submitted', reviewed: 'Reviewed', late: 'Late' };
const styles = { done: 'border-green-300 bg-green-50 text-green-800', stuck: 'border-orange-300 bg-orange-50 text-orange-800', waiting: 'border-slate-200 bg-slate-50 text-slate-600' };

export default function ReportFlow({ steps }: { steps: ReportFlowStep[] }) {
  if (!steps.length) return <p className="text-sm text-slate-500">No reporting chain available.</p>;
  return <ol aria-label="Report flow" className="flex flex-wrap gap-2">{steps.map((step, index) => <li key={step.role} className={`rounded-xl border px-3 py-2 text-sm ${styles[step.state]}`}><span className="font-semibold">{index + 1}. {step.role}</span><span className="block text-xs">{labels[step.status]}{step.state === 'stuck' ? ' · Stuck here' : step.state === 'waiting' ? ' · Waiting' : ''}</span></li>)}</ol>;
}
