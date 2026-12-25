import { SHIFT_HOURS } from "../config/pay-rates.js";
import { fromCentavos, toCentavos } from "./payroll-periods.mjs";
import { getSavingsGoalBalanceCentavos, getSavingsTransactionDeltaCentavos } from "./savings-ledger.mjs";

const monthIndex = (year, month) => year * 12 + month - 1;
const monthPrefix = (year, month) => `${year}-${String(month).padStart(2, "0")}-`;

function summarize(shifts, payrollPeriods, year, month) {
  const prefix = monthPrefix(year, month);
  const periodShifts = shifts.filter((shift) => typeof shift.date === "string" && shift.date.startsWith(prefix));
  const earnedCentavos = periodShifts.reduce((sum, shift) => sum + (Number.isFinite(shift.amount) ? toCentavos(shift.amount) : 0), 0);
  const receivedCentavos = payrollPeriods.reduce((sum, period) => sum + period.payments.reduce(
    (periodSum, payment) => periodSum + (typeof payment.date === "string" && payment.date.startsWith(prefix) ? toCentavos(payment.amount) : 0), 0,
  ), 0);
  return {
    year,
    month,
    shifts: periodShifts.length,
    regularHours: periodShifts.length * SHIFT_HOURS,
    overtimeHours: periodShifts.reduce((sum, shift) => sum + (Number.isFinite(shift.overtimeHours) && shift.overtimeHours > 0 ? shift.overtimeHours : 0), 0),
    earnings: fromCentavos(earnedCentavos),
    received: fromCentavos(receivedCentavos),
    hasData: periodShifts.length > 0 || receivedCentavos > 0,
  };
}

export function compareEarnings(current, previous) {
  const change = fromCentavos(toCentavos(current) - toCentavos(previous));
  return { change, percent: previous > 0 ? (change / previous) * 100 : null };
}

export function getMonthlyFinancialSummary(shifts, payrollPeriods, year, month) {
  const current = summarize(shifts, payrollPeriods, year, month);
  const previousDate = new Date(Date.UTC(year, month - 2, 1));
  const previous = summarize(shifts, payrollPeriods, previousDate.getUTCFullYear(), previousDate.getUTCMonth() + 1);
  return { ...current, previous, comparison: compareEarnings(current.earnings, previous.earnings), previousAvailable: previous.hasData };
}

export function getYearlyFinancialSummary(shifts, payrollPeriods, year, today = new Date()) {
  const months = Array.from({ length: 12 }, (_, index) => summarize(shifts, payrollPeriods, year, index + 1));
  const previousMonths = Array.from({ length: 12 }, (_, index) => summarize(shifts, payrollPeriods, year - 1, index + 1));
  const earningsCentavos = months.reduce((sum, month) => sum + toCentavos(month.earnings), 0);
  const receivedCentavos = months.reduce((sum, month) => sum + toCentavos(month.received), 0);
  const previousEarnings = fromCentavos(previousMonths.reduce((sum, month) => sum + toCentavos(month.earnings), 0));
  const selectedThrough = year === today.getFullYear()
    ? `${year}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
    : year < today.getFullYear() ? `${year}-12-31` : `${year}-00-00`;
  const yearToDateEarnings = fromCentavos(shifts.reduce((sum, shift) =>
    typeof shift.date === "string" && shift.date >= `${year}-01-01` && shift.date <= selectedThrough && Number.isFinite(shift.amount)
      ? sum + toCentavos(shift.amount) : sum, 0));
  const total = {
    year,
    shifts: months.reduce((sum, month) => sum + month.shifts, 0),
    regularHours: months.reduce((sum, month) => sum + month.regularHours, 0),
    overtimeHours: months.reduce((sum, month) => sum + month.overtimeHours, 0),
    earnings: fromCentavos(earningsCentavos),
    received: fromCentavos(receivedCentavos),
    yearToDateEarnings,
    months,
  };
  return { ...total, previousEarnings, comparison: compareEarnings(total.earnings, previousEarnings), previousAvailable: previousMonths.some((month) => month.hasData) };
}

export function shiftMonth(year, month, amount) {
  const date = new Date(Date.UTC(year, month - 1 + amount, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

export function shiftYear(year, amount) {
  return year + amount;
}

export function projectSavingsGoal(goal, today = new Date(), windowMonths = 6) {
  const balanceCentavos = getSavingsGoalBalanceCentavos(goal);
  const targetCentavos = toCentavos(goal.target);
  const remainingCentavos = Math.max(0, targetCentavos - balanceCentavos);
  const progressPercent = targetCentavos > 0 ? Math.min(100, Math.max(0, Math.round((balanceCentavos / targetCentavos) * 100))) : 0;
  if (remainingCentavos === 0) return { saved: fromCentavos(balanceCentavos), target: fromCentavos(targetCentavos), remaining: 0, progressPercent, monthsToGoal: 0, historyMonths: 0, averageMonthlyNet: 0, status: "reached" };

  const lastCompleteMonth = monthIndex(today.getFullYear(), today.getMonth());
  const transactions = Array.isArray(goal.transactions) ? goal.transactions : [];
  const historical = transactions.filter((entry) => typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date));
  const firstMonth = historical.reduce((earliest, entry) => {
    const [year, month] = entry.date.split("-").map(Number);
    return Math.min(earliest, monthIndex(year, month));
  }, Infinity);
  const availableMonths = Number.isFinite(firstMonth) ? Math.max(0, lastCompleteMonth - firstMonth + 1) : 0;
  const historyMonths = Math.min(windowMonths, availableMonths);
  const base = { saved: fromCentavos(balanceCentavos), target: fromCentavos(targetCentavos), remaining: fromCentavos(remainingCentavos), progressPercent, historyMonths };
  if (historyMonths < 3) return { ...base, monthsToGoal: null, averageMonthlyNet: null, status: "insufficient-history" };

  const windowStart = lastCompleteMonth - historyMonths + 1;
  const netCentavos = historical.reduce((total, entry) => {
    const [year, month] = entry.date.split("-").map(Number);
    const index = monthIndex(year, month);
    return index >= windowStart && index <= lastCompleteMonth ? total + getSavingsTransactionDeltaCentavos(entry) : total;
  }, 0);
  const averageMonthlyNetCentavos = Math.round(netCentavos / historyMonths);
  if (averageMonthlyNetCentavos <= 0) return { ...base, monthsToGoal: null, averageMonthlyNet: fromCentavos(averageMonthlyNetCentavos), status: "no-positive-pace" };
  return { ...base, monthsToGoal: Math.ceil(remainingCentavos / averageMonthlyNetCentavos), averageMonthlyNet: fromCentavos(averageMonthlyNetCentavos), status: "estimated" };
}
