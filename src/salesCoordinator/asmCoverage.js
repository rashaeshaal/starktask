/** Summarize weekly dealer contact using recorded calls, not attempts. */
export function weeklyDealerCoverage(dealers, calls, startDate, endDate) {
  const spoken = new Set(calls.filter(call => call.date >= startDate && call.date <= endDate && call.callResult === 'spoke').map(call => String(call.dealerId)));
  const contacted = dealers.filter(dealer => spoken.has(String(dealer.id)));
  return { contacted, notContacted: dealers.filter(dealer => !spoken.has(String(dealer.id))) };
}

/** Compare explicit dealer answers with coordinator evidence for the same dealer. */
export function dealerResponseMismatches(answer, evidence) {
  const issues = [];
  if (answer.coordinatorCalls === 'no' && evidence.coordinatorCalled) issues.push('Dealer reports no daily call despite a recorded coordinator call.');
  if (answer.stockList === 'no' && evidence.stockListSent) issues.push('Dealer reports no stock list despite a recorded delivery.');
  if (answer.photos === 'no' && evidence.photosSent) issues.push('Dealer reports no photos despite a recorded delivery.');
  return issues;
}
