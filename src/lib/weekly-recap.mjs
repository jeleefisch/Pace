import { SHIFT_HOURS } from "../config/pay-rates.js";
import { calculatePayrollPeriodPayBreakdown, roundMoney } from "./pace-calculations.mjs";
import { fromCentavos, toCentavos } from "./payroll-periods.mjs";

const DAY_MS = 86_400_000;

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function atNoon(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
}

export function getWeekRange(date = new Date()) {
  const start = atNoon(date);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start, end, startKey: dateKey(start), endKey: dateKey(end) };
}

export function shiftWeek(date, amount) {
  const next = atNoon(date);
  next.setDate(next.getDate() + amount * 7);
  return next;
}

function addMoney(left, right) {
  return fromCentavos(toCentavos(left) + toCentavos(right));
}

function summarizeShiftGroup(group) {
  const validShifts = group.filter((shift) => typeof shift?.id === "string" && Number.isFinite(shift.amount));
  const breakdown = calculatePayrollPeriodPayBreakdown(
    { shiftIds: validShifts.map((shift) => shift.id) },
    validShifts,
  );
  const regularEarnings = addMoney(breakdown.basicPay, breakdown.nightDifferential);
  const totalHours = validShifts.reduce((total, shift) => total + (Number.isFinite(shift.hours) ? shift.hours : SHIFT_HOURS), 0);
  const overtimeHours = validShifts.reduce((total, shift) => total + (Number.isFinite(shift.overtimeHours) ? shift.overtimeHours : 0), 0);
  return {
    shifts: validShifts.length,
    totalHours,
    overtimeHours,
    regularEarnings,
    overtimeEarnings: breakdown.overtimePay,
    otherEarnings: breakdown.otherEarnings,
    totalEarnings: breakdown.expected,
  };
}

function isInRange(shift, range) {
  return typeof shift?.date === "string" && shift.date >= range.startKey && shift.date <= range.endKey;
}

export function summarizeWeeklyRecap(shifts, weekDate = new Date(), today = new Date()) {
  const range = getWeekRange(weekDate);
  const weekShifts = shifts.filter((shift) => isInRange(shift, range));
  const summary = summarizeShiftGroup(weekShifts);
  const daily = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(range.start);
    date.setDate(date.getDate() + index);
    const key = dateKey(date);
    const day = summarizeShiftGroup(weekShifts.filter((shift) => shift.date === key));
    return {
      date,
      dateKey: key,
      label: new Intl.DateTimeFormat("en-PH", { weekday: "short" }).format(date),
      ...day,
    };
  });
  const currentRange = getWeekRange(today);
  const isCurrentWeek = range.startKey === currentRange.startKey;
  const daysElapsed = isCurrentWeek
    ? Math.min(7, Math.max(0, Math.floor((atNoon(today).getTime() - range.start.getTime()) / DAY_MS) + 1))
    : range.end < atNoon(today) ? 7 : 0;
  return {
    ...range,
    ...summary,
    averageEarningsPerShift: summary.shifts ? roundMoney(summary.totalEarnings / summary.shifts) : 0,
    activeWorkingDays: new Set(weekShifts.map((shift) => shift.date)).size,
    daily,
    isCurrentWeek,
    isComplete: !isCurrentWeek && range.end < atNoon(today),
    daysElapsed,
    hasData: summary.shifts > 0,
  };
}

export function compareWeeklyRecaps(current, previous) {
  const earningsDifference = roundMoney(current.totalEarnings - previous.totalEarnings);
  return {
    earningsDifference,
    earningsPercent: previous.totalEarnings > 0 ? (earningsDifference / previous.totalEarnings) * 100 : null,
    shiftsDifference: current.shifts - previous.shifts,
    hoursDifference: current.totalHours - previous.totalHours,
    previousAvailable: previous.hasData,
  };
}

export function getWeeklyProgressMessage(current, previous) {
  if (!current.hasData) return null;
  if (previous.hasData && current.totalEarnings > previous.totalEarnings) return "You recorded more earnings than last week.";
  if (previous.hasData && current.totalEarnings < previous.totalEarnings) return "Your recorded earnings were lighter than last week; every logged shift still counts.";
  if (previous.hasData && current.shifts === previous.shifts && current.shifts > 0) return "You maintained consistent work activity this week.";
  return `Your work added up to ${current.shifts} completed ${current.shifts === 1 ? "shift" : "shifts"} this week.`;
}

export function formatWeekRange(recap) {
  const start = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(recap.start);
  const end = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" }).format(recap.end);
  return `${start} – ${end}`;
}
