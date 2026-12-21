import {
  calculateDailyShiftEarnings,
  calculatePayoutEstimate,
  getNextPayday,
  roundMoney,
  sumShiftEarnings,
} from "./pace-calculations.mjs";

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

export function deriveDashboardData(shifts, today, payrollPeriods = []) {
  const todayKey = dateKey(today);
  const monthPrefix = todayKey.slice(0, 7);
  const monthShifts = shifts.filter(
    (shift) => typeof shift.date === "string" && shift.date.startsWith(monthPrefix),
  );
  const pendingShifts = shifts.filter((shift) => !shift.paid);
  const receivedShifts = monthShifts.filter((shift) => shift.paid);
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekStartKey = dateKey(weekStart);
  const weeklyShiftCount = shifts.filter(
    (shift) =>
      typeof shift.date === "string" && shift.date >= weekStartKey && shift.date <= todayKey,
  ).length;
  const dailyAmounts = calculateDailyShiftEarnings(monthShifts, today.getDate());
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
    receivedSalary: sumShiftEarnings(receivedShifts),
    totalShiftCount: shifts.length,
    weeklyShiftCount,
    chart: {
      dailyAmounts,
      cumulativeEarnings,
      interval: niceChartInterval(monthlyEarnings),
      monthDays: today.getDate(),
    },
    recentShifts: [...shifts]
      .filter((shift) => typeof shift.date === "string")
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3),
  };
}

export { getNextPayday };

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
