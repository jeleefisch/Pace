import { INITIAL_PAY_RATE_HISTORY, PAY_RATES } from "../config/pay-rates.js";

function isDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function isCentavoAmount(value) {
  return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 0.00001;
}

export function isValidPayRateHistory(history) {
  if (!Array.isArray(history) || history.length === 0) return false;
  let previousDate = "";
  return history.every((entry) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry) ||
      !isDateKey(entry.effectiveDate) ||
      entry.effectiveDate <= previousDate ||
      !Number.isFinite(entry.day) ||
      !isCentavoAmount(entry.day) ||
      entry.day <= 0 ||
      entry.day > 100_000_000 ||
      !Number.isFinite(entry.night) ||
      !isCentavoAmount(entry.night) ||
      entry.night <= PAY_RATES.nightDifferential ||
      entry.night > 100_000_000 ||
      !Number.isFinite(entry.dayOvertime) ||
      !isCentavoAmount(entry.dayOvertime) ||
      entry.dayOvertime <= 0 ||
      entry.dayOvertime > 100_000_000 ||
      !Object.hasOwn(entry, "nightOvertime") ||
      (entry.nightOvertime !== null &&
        (!Number.isFinite(entry.nightOvertime) ||
          !isCentavoAmount(entry.nightOvertime) ||
          entry.nightOvertime <= 0 ||
          entry.nightOvertime > 100_000_000))
    ) return false;
    previousDate = entry.effectiveDate;
    return true;
  });
}

export function getPayRatesForDate(history, date) {
  if (!isDateKey(date) || !isValidPayRateHistory(history)) return null;
  let result = null;
  for (const entry of history) {
    if (entry.effectiveDate > date) break;
    result = entry;
  }
  return result;
}

export function getAppliedRates(historyEntry, shiftType) {
  if (!historyEntry || !["day", "night"].includes(shiftType)) return null;
  const appliedRate = historyEntry[shiftType];
  return {
    appliedRate,
    appliedBasicRate: shiftType === "night"
      ? appliedRate - PAY_RATES.nightDifferential
      : appliedRate,
    appliedOvertimeRate: shiftType === "day"
      ? historyEntry.dayOvertime
      : historyEntry.nightOvertime,
  };
}

export function addPayRateHistoryEntry(history, entry) {
  if (
    !isValidPayRateHistory(history) ||
    !entry ||
    !isDateKey(entry.effectiveDate) ||
    !Number.isFinite(entry.day) ||
    !Number.isFinite(entry.night) ||
    !Number.isFinite(entry.dayOvertime) ||
    (Object.hasOwn(entry, "nightOvertime") &&
      entry.nightOvertime !== null &&
      !Number.isFinite(entry.nightOvertime))
  ) return null;
  const previousRates = getPayRatesForDate(history, entry.effectiveDate);
  const next = history.filter((item) => item.effectiveDate !== entry.effectiveDate)
    .concat({
      effectiveDate: entry.effectiveDate,
      day: entry.day,
      night: entry.night,
      dayOvertime: entry.dayOvertime,
      nightOvertime: Object.hasOwn(entry, "nightOvertime")
        ? entry.nightOvertime
        : previousRates?.nightOvertime ?? null,
    })
    .sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
  return isValidPayRateHistory(next) ? next : null;
}

export function getInitialPayRateHistory() {
  return INITIAL_PAY_RATE_HISTORY.map((entry) => ({ ...entry }));
}
