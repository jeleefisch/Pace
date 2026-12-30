import {
  calculateDailyShiftEarnings,
  calculatePayoutEstimate,
  getNextPayday,
  roundMoney,
  sumShiftEarnings,
} from "./pace-calculations.mjs";
import { fromCentavos, toCentavos } from "./payroll-periods.mjs";

const NICE_INTERVAL_STEPS = [1, 2, 2.5, 5, 10];

const dateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatDateKey = dateKey;

export function getDeviceDateKey(date = new Date()) {
  return dateKey(date);
}

const validAmount = (amount) =>
  typeof amount === "number" && Number.isFinite(amount) ? amount : 0;

function niceChartInterval(total) {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  if (safeTotal === 0) return 1000;

  const scale = 10 ** Math.floor(Math.log10(Math.max(safeTotal, 1) / 3));
  const step = NICE_INTERVAL_STEPS.find((value) => value * scale * 3 >= safeTotal) ?? 10;
  const interval = step * scale;

  return Number.isFinite(interval) && interval > 0 ? interval : 1000;
}

export function deriveDashboardData(shifts, today, payrollPeriods = [], nextPayday = "") {
  const todayKey = dateKey(today);
  const monthPrefix = todayKey.slice(0, 7);
  const monthShifts = shifts.filter(
    (shift) => typeof shift.date === "string" && shift.date.startsWith(monthPrefix),
  );
  const pendingShifts = shifts.filter((shift) => !shift.paid);
  const periodShiftIdsWithPayments = new Set(
    payrollPeriods
      .filter((period) => period.payments.length > 0)
      .flatMap((period) => period.shiftIds),
  );
  const legacyPaidShifts = monthShifts.filter(
    (shift) => shift.paid && !periodShiftIdsWithPayments.has(shift.id),
  );
  const receivedPaymentCentavos = payrollPeriods.reduce(
    (total, period) => total + period.payments.reduce(
      (periodTotal, payment) => periodTotal + (
        typeof payment.date === "string" && payment.date.startsWith(monthPrefix)
          ? toCentavos(payment.amount)
          : 0
      ),
      0,
    ),
    0,
  );
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekStartKey = dateKey(weekStart);
  const weeklyShiftCount = shifts.filter(
    (shift) =>
      typeof shift.date === "string" && shift.date >= weekStartKey && shift.date <= todayKey,
  ).length;
  const monthDays = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const dailyAmounts = calculateDailyShiftEarnings(monthShifts, monthDays);
  let runningTotal = 0;
  const cumulativeEarnings = dailyAmounts.map((amount) => {
    runningTotal = roundMoney(runningTotal + amount);
    return runningTotal;
  });
  const monthlyEarnings = sumShiftEarnings(monthShifts);
  return {
    monthlyEarnings,
    pendingSalary: calculatePayoutEstimate(shifts, payrollPeriods),
    pendingShiftCount: pendingShifts.length,
    receivedSalary: fromCentavos(receivedPaymentCentavos),
    receivedPaymentCount: payrollPeriods.reduce(
      (total, period) => total + period.payments.filter(
        (payment) => typeof payment.date === "string" && payment.date.startsWith(monthPrefix),
      ).length,
      0,
    ),
    legacyPaidShiftCount: legacyPaidShifts.length,
    legacyPaidShiftSalary: sumShiftEarnings(legacyPaidShifts),
    totalShiftCount: monthShifts.length,
    weeklyShiftCount,
    weeklyEarnings: deriveWeeklyEarnings(shifts, today),
    hasPaydayDisagreement: getPaydayDisagreement(payrollPeriods, today, nextPayday),
    chart: {
      dailyAmounts,
      cumulativeEarnings,
      interval: niceChartInterval(monthlyEarnings),
      monthDays,
    },
    recentShifts: [...shifts]
      .filter((shift) => typeof shift.date === "string")
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3),
  };
}

function getMonday(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/**
 * Groups all recorded shifts into local Monday-Sunday cut-off periods.
 * The current period is always included so the dashboard can show it before
 * any shifts have been logged, while older periods remain available below it.
 */
export function deriveWeeklyEarnings(shifts, today) {
  const currentStart = getMonday(today);
  const periods = new Map();

  for (const shift of shifts) {
    if (typeof shift.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(shift.date)) continue;
    const shiftDate = parseLocalDate(shift.date);
    if (Number.isNaN(shiftDate.getTime())) continue;
    const start = getMonday(shiftDate);
    const key = dateKey(start);
    const existing = periods.get(key) ?? { start, total: 0, shiftCount: 0 };
    existing.total = roundMoney(existing.total + (Number.isFinite(shift.amount) ? shift.amount : 0));
    existing.shiftCount += 1;
    periods.set(key, existing);
  }

  const currentKey = dateKey(currentStart);
  if (!periods.has(currentKey)) periods.set(currentKey, { start: currentStart, total: 0, shiftCount: 0 });

  return [...periods.values()]
    .map(({ start, total, shiftCount }) => {
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 12);
      return {
        startDate: dateKey(start),
        endDate: dateKey(end),
        total,
        shiftCount,
        isCurrent: dateKey(start) === currentKey,
      };
    })
    .sort((left, right) => right.startDate.localeCompare(left.startDate));
}

export { getNextPayday };

function dayNumber(dateKeyValue) {
  const [year, month, day] = dateKeyValue.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

export function getPaydayDisagreement(payrollPeriods, today, anchorDate) {
  if (!anchorDate) return false;
  const expectedDate = getNextPayday(anchorDate, today);
  if (!expectedDate) return false;
  const anchorKey = dateKey(parseLocalDate(anchorDate));
  const anchorDay = dayNumber(anchorKey);
  return payrollPeriods.some((period) =>
    typeof period.payday === "string" &&
    (dayNumber(period.payday) - anchorDay) % 14 !== 0,
  );
}

export function formatMoney(amount) {
  const safeAmount = validAmount(amount);
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

export function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function formatShiftDate(value) {
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parseLocalDate(value));
}

export function formatShiftWeekday(value) {
  return new Intl.DateTimeFormat("en-PH", { weekday: "long" }).format(parseLocalDate(value));
}

export function formatLongDate(value) {
  return new Intl.DateTimeFormat("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

export function formatAxisAmount(amount) {
  const safeAmount = validAmount(amount);
  return new Intl.NumberFormat("en-PH", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(safeAmount);
}
