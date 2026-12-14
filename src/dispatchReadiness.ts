export type PreparationTeam = 'warehouse' | 'accounts' | 'transport';
export type PreparationStatus = 'pending' | 'in_progress' | 'completed';
export interface DispatchReadiness {
  warehouse: PreparationStatus;
  accounts: PreparationStatus;
  transport: PreparationStatus;
  accountsVerified: boolean;
}

export function missingPreparation(work: DispatchReadiness): PreparationTeam[] {
  return (['warehouse', 'accounts', 'transport'] as const).filter(team => work[team] !== 'completed');
}
export function canAccountsVerify(work: DispatchReadiness): boolean {
  return missingPreparation(work).length === 0 && !work.accountsVerified;
}
export function canReleaseToDispatch(work: DispatchReadiness): boolean {
  return missingPreparation(work).length === 0 && work.accountsVerified;
}
