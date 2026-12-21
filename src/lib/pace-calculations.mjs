import { PAY_RATES } from "../config/pay-rates.js";
import { fromCentavos, getPayrollPeriodFinancials, toCentavos } from "./payroll-periods.mjs";

export function roundMoney(amount) {
  if (!Number.isFinite(amount)) return 0;
  const centavos = amount * 100;
  return Math.round(centavos + Number.EPSILON * Math.max(1, Math.abs(centavos))) / 100;
}

export function calculateShiftPay(shiftType, overtimeHours, rates) {
  return calculateShiftPayBreakdown(shiftType, overtimeHours, rates).total;
}

export function calculateShiftPayBreakdown(shiftType, overtimeHours, rates) {
  // Pay rules: day base + day OT; night base only until a night OT rate is confirmed.
  // Night overtime is ignored because no rate is confirmed; it must never be priced.
  if (shiftType !== "day" && shiftType !== "night") throw new RangeError("Shift type must be day or night.");
  const nightDifferential = shiftType === "night" ? rates.nightDifferential : 0;
  const basePay = shiftType === "night" ? rates.night - nightDifferential : rates.day;
  const overtimePay = shiftType === "day" && Number.isFinite(overtimeHours) && overtimeHours > 0
    ? overtimeHours * rates.dayOvertime
    : 0;
  return {
    basePay: roundMoney(basePay),
    nightDifferential: roundMoney(nightDifferential),
    overtimePay: roundMoney(overtimePay),
    total: roundMoney(basePay + nightDifferential + overtimePay),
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
  return roundMoney(shifts.length * PAY_RATES.thirteenthMonthBasicPerShift);
}

export function getShiftsForYear(shifts, year) {
  const prefix = `${year}-`;
  return shifts.filter((shift) => shift.date.startsWith(prefix));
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

export function calculateSavingsTotals(goals) {
  // Savings goals are summed from one collection, so the iPhone goal is counted once.
  return goals.reduce((totals, goal) => {
    const balance = roundMoney(goal.transactions.reduce((sum, item) => sum + (item.type === "contribution" ? item.amount : -item.amount), 0));
    return { saved: roundMoney(totals.saved + balance), target: roundMoney(totals.target + goal.target) };
  }, { saved: 0, target: 0 });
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
