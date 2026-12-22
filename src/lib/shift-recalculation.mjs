import { PAY_RATES, PAY_RATE_HISTORY_START_DATE } from "../config/pay-rates.js";
import { calculateShiftPay } from "./pace-calculations.mjs";
import { fromCentavos, hasPayrollPayments, toCentavos } from "./payroll-periods.mjs";
import { getAppliedRates, getPayRatesForDate } from "./pay-rate-history.mjs";

export function previewShiftRecalculation(
  shifts,
  payrollPeriods,
  payRateHistory,
  effectiveDate = PAY_RATE_HISTORY_START_DATE,
) {
  const lockedShiftIds = new Set(
    payrollPeriods
      .filter(hasPayrollPayments)
      .flatMap((period) => period.shiftIds),
  );
  const candidates = shifts.filter((shift) =>
    !shift.paid &&
    typeof shift.date === "string" &&
    shift.date >= effectiveDate &&
    !lockedShiftIds.has(shift.id),
  );
  const changes = [];
  let skippedCount = 0;

  for (const shift of candidates) {
    if (!Number.isFinite(shift.overtimeHours) ||
      shift.overtimeHours < 0 ||
      shift.overtimeHours > 24 ||
      !Number.isFinite(shift.amount)) {
      skippedCount += 1;
      continue;
    }
    const historyEntry = getPayRatesForDate(payRateHistory, shift.date);
    const appliedRates = getAppliedRates(historyEntry, shift.shiftType);
    if (!appliedRates ||
      (shift.overtimeHours > 0 && !Number.isFinite(appliedRates.appliedOvertimeRate))) {
      skippedCount += 1;
      continue;
    }

    const overtimeRate = appliedRates.appliedOvertimeRate ?? 0;
    const amount = calculateShiftPay(shift.shiftType, shift.overtimeHours, {
      ...PAY_RATES,
      day: appliedRates.appliedRate,
      night: appliedRates.appliedRate,
      dayOvertime: overtimeRate,
      nightOvertime: overtimeRate,
    });
    const updated = { ...shift, ...appliedRates, amount };
    if (JSON.stringify(updated) !== JSON.stringify(shift)) {
      changes.push({ before: shift, after: updated });
    }
  }

  return {
    changes,
    count: changes.length,
    eligibleCount: candidates.length,
    skippedCount,
    oldTotal: fromCentavos(changes.reduce((total, change) => total + toCentavos(change.before.amount), 0)),
    newTotal: fromCentavos(changes.reduce((total, change) => total + toCentavos(change.after.amount), 0)),
  };
}
