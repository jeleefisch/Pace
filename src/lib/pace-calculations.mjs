import { PAY_RATES } from "../config/pay-rates.js";
import { fromCentavos, getPayrollPeriodFinancials, toCentavos } from "./payroll-periods.mjs";
import { getSavingsGoalBalanceCentavos } from "./savings-ledger.mjs";

export function roundMoney(amount) {
  if (!Number.isFinite(amount)) return 0;
  const centavos = amount * 100;
  return Math.round(centavos + Number.EPSILON * Math.max(1, Math.abs(centavos))) / 100;
}

export function calculateShiftPay(shiftType, overtimeHours, rates) {
  return calculateShiftPayBreakdown(shiftType, overtimeHours, rates).total;
}

export function calculateShiftPayBreakdown(shiftType, overtimeHours, rates) {
  if (shiftType !== "day" && shiftType !== "night") throw new RangeError("Shift type must be day or night.");
  const nightDifferential = shiftType === "night" ? rates.nightDifferential : 0;
  const basePay = shiftType === "night" ? rates.night - nightDifferential : rates.day;
  const overtimeRate = shiftType === "night" ? rates.nightOvertime : rates.dayOvertime;
  if (!Number.isFinite(overtimeHours) || overtimeHours < 0 || overtimeHours > 24) {
    throw new RangeError("Overtime hours must be between 0 and 24.");
  }
  if (overtimeHours > 0 && (!Number.isFinite(overtimeRate) || overtimeRate <= 0)) {
    throw new RangeError(`A confirmed ${shiftType} overtime rate is required.`);
  }
  const overtimePay = overtimeHours > 0 ? overtimeHours * overtimeRate : 0;
  return {
    basePay: roundMoney(basePay),
    nightDifferential: roundMoney(nightDifferential),
    overtimePay: roundMoney(overtimePay),
    total: roundMoney(basePay + nightDifferential + overtimePay),
  };
}

export function calculatePayrollPeriodPayBreakdown(period, shifts) {
  const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
  const totals = {
    basicPayCentavos: 0,
    overtimePayCentavos: 0,
    nightDifferentialCentavos: 0,
    otherEarningsCentavos: 0,
    totalCentavos: 0,
    hasNightOvertime: false,
  };

  for (const id of period.shiftIds) {
    const shift = shiftsById.get(id);
    if (!shift || !Number.isFinite(shift.amount)) continue;
    const amountCentavos = toCentavos(shift.amount);
    totals.totalCentavos += amountCentavos;

    if (!Number.isFinite(shift.appliedRate)) {
      totals.otherEarningsCentavos += amountCentavos;
      continue;
    }

    const basicPay = shift.shiftType === "night"
      ? Number.isFinite(shift.appliedBasicRate)
        ? shift.appliedBasicRate
        : shift.appliedRate - PAY_RATES.nightDifferential
      : shift.appliedRate;
    const basicPayCentavos = toCentavos(basicPay);
    const nightDifferentialCentavos = shift.shiftType === "night"
      ? Math.max(0, toCentavos(shift.appliedRate) - basicPayCentavos)
      : 0;
    const hasOvertime = Number.isFinite(shift.overtimeHours) && shift.overtimeHours > 0;
    const canCalculateOvertime = hasOvertime && Number.isFinite(shift.appliedOvertimeRate);
    const overtimePayCentavos = canCalculateOvertime
      ? toCentavos(shift.overtimeHours * shift.appliedOvertimeRate)
      : 0;

    totals.basicPayCentavos += basicPayCentavos;
    totals.nightDifferentialCentavos += nightDifferentialCentavos;
    totals.overtimePayCentavos += overtimePayCentavos;
    if (shift.shiftType === "night" && hasOvertime) totals.hasNightOvertime = true;
    totals.otherEarningsCentavos += amountCentavos - basicPayCentavos -
      nightDifferentialCentavos - overtimePayCentavos;
  }

  return {
    basicPay: fromCentavos(totals.basicPayCentavos),
    overtimePay: fromCentavos(totals.overtimePayCentavos),
    nightDifferential: fromCentavos(totals.nightDifferentialCentavos),
    nightDifferentialOvertime: totals.hasNightOvertime ? null : 0,
    otherEarnings: fromCentavos(totals.otherEarningsCentavos),
    expected: fromCentavos(totals.totalCentavos),
  };
}

export function calculatePayoutEstimate(shifts, payrollPeriods = []) {
  let unpaidCentavos = shifts.reduce((total, shift) =>
    total + (!shift.paid && Number.isFinite(shift.amount) ? toCentavos(shift.amount) : 0), 0);
  const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));

  for (const period of payrollPeriods) {
    const financials = getPayrollPeriodFinancials(period, shifts);
    if (financials.status !== "partly-received") continue;
    const unpaidPeriodCentavos = period.shiftIds.reduce((total, id) => {
      const shift = shiftsById.get(id);
      return total + (shift && !shift.paid ? toCentavos(shift.amount) : 0);
    }, 0);
    unpaidCentavos -= Math.min(
      unpaidPeriodCentavos,
      financials.receivedCentavos + financials.deductionsCentavos,
    );
  }
  // Keep the all-unpaid-shifts estimate, but subtract credits already applied to partly received periods.
  return fromCentavos(Math.max(0, unpaidCentavos));
}

export function sumShiftEarnings(shifts) {
  return roundMoney(shifts.reduce(
    (sum, shift) => sum + (Number.isFinite(shift.amount) ? shift.amount : 0),
    0,
  ));
}

export function calculateDailyShiftEarnings(shifts, daysInMonth) {
  const dailyAmounts = Array(daysInMonth).fill(0);
  for (const shift of shifts) {
    if (typeof shift.date !== "string") continue;
    const day = Number(shift.date.slice(8, 10));
    if (Number.isInteger(day) && day >= 1 && day <= dailyAmounts.length) {
      dailyAmounts[day - 1] = roundMoney(dailyAmounts[day - 1] + (Number.isFinite(shift.amount) ? shift.amount : 0));
    }
  }
  return dailyAmounts;
}

// The 13th-month basic-pay component always uses the configured basic rate per shift.
export function calculateThirteenthMonthBasicPay(shifts) {
  return roundMoney(shifts.reduce((total, shift) =>
    total + getThirteenthMonthBasicRate(shift), 0));
}

export function getThirteenthMonthBasicRate(shift) {
  if (typeof shift?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(shift.date)) {
    // The confirmed basic-pay rule is PHP 600 before Dec 1, 2026 and PHP 645 from that date.
    return shift.date >= "2026-12-01"
      ? PAY_RATES.thirteenthMonthBasicPerShift
      : PAY_RATES.thirteenthMonthBasicBeforeEffectiveDate;
  }
  return Number.isFinite(shift?.appliedBasicRate)
    ? shift.appliedBasicRate
    : PAY_RATES.thirteenthMonthBasicBeforeEffectiveDate;
}

export function getShiftsForYear(shifts, year) {
  const prefix = `${year}-`;
  return shifts.filter((shift) => typeof shift.date === "string" && shift.date.startsWith(prefix));
}

export function calculateThirteenthMonth(shifts, year, priorBasicPay) {
  // A shift is dated once on its saved start date; count paid and unpaid shifts equally.
  if (!Number.isFinite(priorBasicPay) || priorBasicPay < 0) {
    throw new RangeError("Prior basic pay must be provided as a nonnegative amount.");
  }
  const thisYearShifts = getShiftsForYear(shifts, year);
  const basicPay = calculateThirteenthMonthBasicPay(thisYearShifts);
  return roundMoney((basicPay + priorBasicPay) / 12);
}

export function calculateThirteenthMonthBreakdown(shifts, year, priorBasicPay) {
  if (!Number.isFinite(priorBasicPay) || priorBasicPay < 0) {
    throw new RangeError("Prior basic pay must be provided as a nonnegative amount.");
  }
  const yearShifts = getShiftsForYear(shifts, year);
  const monthlyCounts = Array(12).fill(0);
  const monthlyBasicPay = Array(12).fill(0);
  for (const shift of yearShifts) {
    const month = Number(shift.date.slice(5, 7));
    if (Number.isInteger(month) && month >= 1 && month <= 12) {
      monthlyCounts[month - 1] += 1;
      monthlyBasicPay[month - 1] += getThirteenthMonthBasicRate(shift);
    }
  }
  const monthlyContributions = monthlyCounts.map((shiftCount, index) => ({
    month: index + 1,
    shiftCount,
    basicPay: roundMoney(monthlyBasicPay[index]),
    contribution: roundMoney(monthlyBasicPay[index] / 12),
  }));
  const priorContribution = roundMoney(priorBasicPay / 12);
  const estimate = calculateThirteenthMonth(yearShifts, year, priorBasicPay);
  return {
    year,
    monthlyContributions,
    prePaceBasicPay: priorBasicPay,
    prePaceContribution: priorContribution,
    totalBasicPay: roundMoney(
      monthlyContributions.reduce((sum, item) => sum + item.basicPay, 0) + priorBasicPay,
    ),
    estimate,
    contributionTotal: roundMoney(
      monthlyContributions.reduce((sum, item) => sum + item.contribution, priorContribution),
    ),
  };
}

export function getThirteenthMonthYears(shifts, priorPayByYear, currentYear) {
  const years = [
    ...shifts.map((shift) => Number(shift.date?.slice(0, 4))).filter(Number.isInteger),
    ...Object.keys(priorPayByYear ?? {}).map(Number).filter(Number.isInteger),
    currentYear,
  ];
  const minimum = Math.min(...years);
  const maximum = Math.max(...years);
  return Array.from({ length: maximum - minimum + 1 }, (_, index) => maximum - index);
}

export function calculateSavingsTotals(goals) {
  // Savings goals are summed from one collection, so the iPhone goal is counted once.
  const totals = goals.reduce((result, goal) => {
    result.saved += getSavingsGoalBalanceCentavos(goal);
    if (!goal.archived) result.target += toCentavos(goal.target);
    return result;
  }, { saved: 0, target: 0 });
  return { saved: fromCentavos(totals.saved), target: fromCentavos(totals.target) };
}

export function getNextPayday(anchorDate, today) {
  // Payday recurs every 14 days from the user's chosen anchor date.
  if (!anchorDate || !today) return null;
  const [year, month, day] = anchorDate.split("-").map(Number);
  const nextDate = new Date(year, month - 1, day, 12);
  if (Number.isNaN(nextDate.getTime())) return null;
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (nextDate < todayStart) {
    const days = Math.round((Date.UTC(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate()) - Date.UTC(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate())) / 86400000);
    nextDate.setDate(nextDate.getDate() + Math.ceil(days / 14) * 14);
  }
  return nextDate;
}
