type ApprovedWeekTotals = { targetMinutes: number; actualMinutes: number };

type OvertimeCorrection = { minutes: number };

export function overtimeBalanceMinutes(
  approvedWeeks: readonly ApprovedWeekTotals[],
  corrections: readonly OvertimeCorrection[],
): number {
  let balanceMinutes = 0;
  for (const week of approvedWeeks) {
    balanceMinutes += week.actualMinutes - week.targetMinutes;
  }
  for (const correction of corrections) {
    balanceMinutes += correction.minutes;
  }
  return balanceMinutes;
}
