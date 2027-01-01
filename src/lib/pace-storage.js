/*
 * Schema: version, payRateHistory, shifts, payrollPeriods, nextPayday,
 * pondoTransactions, savingsGoals, iphoneFinancingPlan,
 * thirteenthMonthPriorPayByYear, and preferences.
 * Financing withdrawals link atomically to the iPhone savings ledger. Loads
 * never write; invalid or newer stored data is preserved rather than overwritten.
 */
import {
  INITIAL_PAY_RATE_HISTORY,
  LEGACY_PAY_RATE_HISTORY_START_DATE,
  PAY_RATES,
  PAY_RATE_HISTORY_START_DATE,
  SHIFT_HOURS,
} from "../config/pay-rates.js";
import { validateIPhoneFinancingPlan } from "./iphone-financing.mjs";
import { validateAchievementRecords } from "./achievement-engine.mjs";
import { validateActivityEvents } from "./activity-timeline.mjs";
import { isValidPayRateHistory } from "./pay-rate-history.mjs";
import { fromCentavos, toCentavos, validatePayrollPeriods } from "./payroll-periods.mjs";
import { validatePondoTransactions, validateSavingsGoals } from "./savings-ledger.mjs";

export const PACE_STORAGE_KEY = "pace-local-data-v1";
export const PACE_SAFETY_BACKUP_KEY = "pace-safety-backup-v1";
export const PACE_LAST_BACKUP_KEY = "pace-last-backup-v1";
export const CURRENT_VERSION = 9;
export const PACE_STORAGE_VERSION = CURRENT_VERSION;

export const DEFAULT_PACE_DATA = {
  version: CURRENT_VERSION,
  payRateHistory: INITIAL_PAY_RATE_HISTORY.map((entry) => ({ ...entry })),
  shifts: [],
  payrollPeriods: [],
  nextPayday: "",
  pondoTransactions: [],
  savingsGoals: [],
  iphoneFinancingPlan: null,
  thirteenthMonthPriorPay: 0,
  thirteenthMonthPriorPayYear: null,
  thirteenthMonthPriorPayByYear: {},
  achievements: [],
  activityEvents: [],
  preferences: { soundEffects: true, celebrations: true, animations: true, theme: "light" },
};

const MIGRATIONS = Object.freeze({
  // Example for a future schema: 6: (data) => ({ ...data, version: 7, newField: defaultValue }),
  1: (data) => ({ ...data, version: 2, payrollPeriods: data.payrollPeriods ?? [] }),
  2: (data) => {
    const year = Number.isInteger(data.thirteenthMonthPriorPayYear)
      ? data.thirteenthMonthPriorPayYear
      : data.thirteenthMonthPriorPayYear == null
        ? 2026
        : data.thirteenthMonthPriorPayYear;
    const amount = Object.hasOwn(data, "thirteenthMonthPriorPay")
      ? data.thirteenthMonthPriorPay
      : 0;
    const previousByYear = Object.hasOwn(data, "thirteenthMonthPriorPayByYear")
      ? data.thirteenthMonthPriorPayByYear
      : {};
    const migratedByYear = isPlainObject(previousByYear)
      ? { ...previousByYear, [String(year)]: amount }
      : previousByYear;
    return {
      ...data,
      version: 3,
      thirteenthMonthPriorPay: amount,
      thirteenthMonthPriorPayYear: year,
      thirteenthMonthPriorPayByYear: migratedByYear,
    };
  },
  3: (data) => {
    const normalizeAmount = (amount) => Number.isFinite(amount)
      ? fromCentavos(toCentavos(amount))
      : amount;
    const pondoTransactions = Array.isArray(data.pondoTransactions)
      ? data.pondoTransactions.map((transaction) => transaction && typeof transaction === "object"
        ? { ...transaction, amount: normalizeAmount(transaction.amount) }
        : transaction)
      : data.pondoTransactions;
    const savingsGoals = Array.isArray(data.savingsGoals)
      ? data.savingsGoals.map((goal) => {
        if (!goal || typeof goal !== "object" || Array.isArray(goal)) return goal;
        const transactions = Array.isArray(goal.transactions)
          ? goal.transactions.map((transaction) => transaction && typeof transaction === "object"
            ? { ...transaction, amount: normalizeAmount(transaction.amount) }
            : transaction)
          : goal.transactions;
        const transactionNet = Array.isArray(transactions)
          ? transactions.reduce((balance, transaction) => {
            if (!transaction || !Number.isFinite(transaction.amount)) return balance;
            return balance + (transaction.type === "contribution"
              ? toCentavos(transaction.amount)
              : transaction.type === "withdrawal"
                ? -toCentavos(transaction.amount)
                : 0);
          }, 0)
          : 0;
        const openingBalance = Object.hasOwn(goal, "openingBalance")
          ? normalizeAmount(goal.openingBalance)
          : Object.hasOwn(goal, "balance") && Number.isFinite(goal.balance)
            ? fromCentavos(toCentavos(goal.balance) - transactionNet)
            : Object.hasOwn(goal, "balance")
              ? goal.balance
              : 0;
        return {
          ...goal,
          target: normalizeAmount(goal.target),
          openingBalance,
          archived: Object.hasOwn(goal, "archived") ? goal.archived : false,
          transactions,
        };
      })
      : data.savingsGoals;
    return {
      ...data,
      version: 4,
      pondoTransactions,
      savingsGoals,
    };
  },
  4: (data) => ({
    ...data,
    version: 5,
    iphoneFinancingPlan: data.iphoneFinancingPlan ?? null,
  }),
  5: (data) => ({
    ...data,
    version: 6,
    payRateHistory: data.payRateHistory ?? INITIAL_PAY_RATE_HISTORY.map((entry) => ({ ...entry })),
    shifts: Array.isArray(data.shifts) ? data.shifts.map((shift) => {
      if (!shift || typeof shift !== "object" || Array.isArray(shift) ||
        Object.hasOwn(shift, "appliedBasicRate")) return shift;
      const appliedBasicRate = Number.isFinite(shift.appliedRate)
        ? shift.shiftType === "night"
          ? shift.appliedRate - PAY_RATES.nightDifferential
          : shift.appliedRate
        : shift.date >= PAY_RATE_HISTORY_START_DATE
          ? PAY_RATES.thirteenthMonthBasicPerShift
          : PAY_RATES.thirteenthMonthBasicBeforeEffectiveDate;
      return { ...shift, appliedBasicRate };
    }) : data.shifts,
    preferences: isPlainObject(data.preferences)
      ? { ...data.preferences, theme: data.preferences.theme ?? "light" }
      : data.preferences,
  }),
  6: (data) => {
    if (!Array.isArray(data.payRateHistory)) return { ...data, version: 7 };
    const originalHistory = data.payRateHistory;
    const hasLegacyDefault = originalHistory.some((entry) =>
      entry?.effectiveDate === LEGACY_PAY_RATE_HISTORY_START_DATE &&
      entry.day === 600 &&
      entry.night === 645 &&
      entry.dayOvertime === 93.75,
    );
    const payRateHistory = originalHistory
      .filter((entry) => !(
        hasLegacyDefault &&
        entry?.effectiveDate === LEGACY_PAY_RATE_HISTORY_START_DATE &&
        entry.day === 600 &&
        entry.night === 645 &&
        entry.dayOvertime === 93.75
      ))
      .map((entry) => !entry || typeof entry !== "object" || Array.isArray(entry)
        ? entry
        : ({
          ...entry,
          nightOvertime: Object.hasOwn(entry, "nightOvertime")
            ? entry.nightOvertime
            : entry.effectiveDate >= PAY_RATE_HISTORY_START_DATE
              ? PAY_RATES.nightOvertime
              : null,
        }))
      .filter((entry) => entry?.effectiveDate !== PAY_RATE_HISTORY_START_DATE)
      .concat(INITIAL_PAY_RATE_HISTORY.map((entry) => ({ ...entry })))
      .sort((left, right) =>
        (left?.effectiveDate ?? "").localeCompare(right?.effectiveDate ?? ""),
      );
    return { ...data, version: 7, payRateHistory };
  },
  7: (data) => ({
    ...data,
    version: 8,
    achievements: Array.isArray(data.achievements) ? data.achievements : [],
  }),
  8: (data) => ({
    ...data,
    version: 9,
    activityEvents: Array.isArray(data.activityEvents) ? data.activityEvents : [],
  }),
});

function isPlainObject(value) {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function isDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

const MAX_STORED_AMOUNT = 100_000_000;

function isPriorPayByYear(value) {
  return isPlainObject(value) && Object.entries(value).every(([year, amount]) =>
    /^(0|[1-9]\d{0,3})$/.test(year) &&
    Number(year) <= 9999 &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    amount <= MAX_STORED_AMOUNT,
  );
}

export function migratePaceData(value, migrations = MIGRATIONS) {
  if (!isPlainObject(value) || !Number.isInteger(value.version) || value.version < 0 || value.version > CURRENT_VERSION) {
    return null;
  }

  let migrated = JSON.parse(JSON.stringify(value));
  while (migrated.version < CURRENT_VERSION) {
    const migration = migrations[migrated.version];
    if (typeof migration !== "function") return null;
    const next = migration(migrated);
    if (!isPlainObject(next) || next.version !== migrated.version + 1) return null;
    migrated = next;
  }
  return migrated;
}

export function validatePaceData(data) {
  if (
    !Number.isInteger(data.version) || data.version < 1 || data.version > CURRENT_VERSION ||
    !Array.isArray(data.shifts) ||
    new Set(data.shifts.map((shift) => shift?.id)).size !== data.shifts.length ||
    data.shifts.some((shift) =>
      !shift || typeof shift !== "object" || Array.isArray(shift) ||
      typeof shift.id !== "string" || !shift.id.trim() || !isDateKey(shift.date) ||
      !["day", "night"].includes(shift.shiftType) || !Number.isFinite(shift.amount) || shift.amount <= 0 || shift.amount > MAX_STORED_AMOUNT ||
      typeof shift.paid !== "boolean" ||
      (shift.hours != null && shift.hours !== SHIFT_HOURS) ||
      (shift.appliedRate != null && (!Number.isFinite(shift.appliedRate) || shift.appliedRate <= 0)) ||
      (shift.appliedBasicRate != null && (!Number.isFinite(shift.appliedBasicRate) || shift.appliedBasicRate <= 0 || shift.appliedBasicRate > MAX_STORED_AMOUNT)) ||
      (shift.overtimeHours != null && (!Number.isFinite(shift.overtimeHours) || shift.overtimeHours < 0 || shift.overtimeHours > 24)) ||
      (shift.appliedOvertimeRate != null && (!Number.isFinite(shift.appliedOvertimeRate) || shift.appliedOvertimeRate < 0)) ||
      (shift.overtimeHours > 0 && (!Number.isFinite(shift.appliedOvertimeRate) || shift.appliedOvertimeRate <= 0)),
    ) ||
    !validatePayrollPeriods(data.payrollPeriods, data.shifts) ||
    !isValidPayRateHistory(data.payRateHistory) ||
    typeof data.nextPayday !== "string" || (data.nextPayday !== "" && !isDateKey(data.nextPayday)) ||
    !validatePondoTransactions(data.pondoTransactions) ||
    !validateSavingsGoals(data.savingsGoals) ||
    !validateIPhoneFinancingPlan(data.iphoneFinancingPlan, data.savingsGoals) ||
    !Number.isFinite(data.thirteenthMonthPriorPay) || data.thirteenthMonthPriorPay < 0 || data.thirteenthMonthPriorPay > MAX_STORED_AMOUNT ||
    (data.thirteenthMonthPriorPayYear !== null && !Number.isInteger(data.thirteenthMonthPriorPayYear)) ||
    !isPriorPayByYear(data.thirteenthMonthPriorPayByYear) ||
    (data.thirteenthMonthPriorPayYear !== null &&
      data.thirteenthMonthPriorPayByYear[String(data.thirteenthMonthPriorPayYear)] !== data.thirteenthMonthPriorPay) ||
    (data.thirteenthMonthPriorPayYear === null && Object.keys(data.thirteenthMonthPriorPayByYear).length > 0) ||
    !validateAchievementRecords(data.achievements) ||
    !validateActivityEvents(data.activityEvents) ||
    !isPlainObject(data.preferences) ||
    typeof data.preferences.soundEffects !== "boolean" ||
    typeof data.preferences.celebrations !== "boolean" ||
    typeof data.preferences.animations !== "boolean" ||
    !["light", "dark", "system"].includes(data.preferences.theme)
  ) return false;

  return true;
}

export function normalizePaceData(value) {
  if (!isPlainObject(value)) return null;
  if (Object.hasOwn(value, "preferences") && !isPlainObject(value.preferences)) return null;
  if (value.version === CURRENT_VERSION && !Object.hasOwn(value, "thirteenthMonthPriorPayByYear")) return null;
  if (value.version === CURRENT_VERSION && !Object.hasOwn(value, "iphoneFinancingPlan")) return null;
  if (value.version === CURRENT_VERSION && !Object.hasOwn(value, "payRateHistory")) return null;
  const normalized = {
    ...DEFAULT_PACE_DATA,
    ...value,
    preferences: { ...DEFAULT_PACE_DATA.preferences, ...(value.preferences ?? {}) },
  };
  return validatePaceData(normalized) ? normalized : null;
}

export function parsePaceBackup(value) {
  if (!isPlainObject(value)) return { ok: false, reason: "The backup must contain a JSON object." };
  if (!Number.isInteger(value.version)) return { ok: false, reason: "The backup is missing a valid version number." };
  if (value.version > CURRENT_VERSION) return { ok: false, reason: "This backup was created by a newer Pace version." };
  const migrated = value.version < CURRENT_VERSION ? migratePaceData(value) : value;
  if (!migrated) return { ok: false, reason: "This backup uses an unsupported older Pace version." };
  const normalized = normalizePaceData(migrated);
  if (!normalized) return { ok: false, reason: "The backup contains invalid fields, entries, or a negative balance." };
  return { ok: true, data: normalized };
}

function getStorage(storage) {
  if (storage !== undefined) return storage;
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

function withoutReadMetadata(value) {
  const { status, reason, ...data } = value;
  return data;
}

export function readPaceData({ storage, migrations = MIGRATIONS } = {}) {
  let raw;
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return { status: "unavailable" };
    raw = targetStorage.getItem(PACE_STORAGE_KEY);
  } catch {
    return { status: "unavailable" };
  }
  if (raw === null) return { status: "missing", ...DEFAULT_PACE_DATA };

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt", reason: "malformed" };
  }
  if (!isPlainObject(parsed)) return { status: "corrupt", reason: "malformed" };
  if (parsed.version != null && Number.isInteger(parsed.version) && parsed.version > CURRENT_VERSION) {
    return { status: "corrupt", reason: "newer-version" };
  }

  const dataToValidate = Number.isInteger(parsed.version) && parsed.version < CURRENT_VERSION
    ? migratePaceData(parsed, migrations)
    : parsed;
  if (!dataToValidate) return { status: "corrupt", reason: "malformed" };
  const data = normalizePaceData(dataToValidate);
  return data ? { status: "ready", ...data } : { status: "corrupt", reason: "malformed" };
}

export function readRawPaceData({ storage } = {}) {
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return { status: "unavailable" };
    const raw = targetStorage.getItem(PACE_STORAGE_KEY);
    return raw === null ? { status: "missing" } : { status: "ready", raw };
  } catch {
    return { status: "unavailable" };
  }
}

export function writePaceData(data, { storage } = {}) {
  if (!isPlainObject(data)) return false;
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return false;
    const current = readPaceData({ storage: targetStorage });
    if (current.status !== "missing" && current.status !== "ready") return false;
    const existingData = current.status === "ready" ? withoutReadMetadata(current) : DEFAULT_PACE_DATA;
    const normalized = normalizePaceData({ ...existingData, ...data, version: CURRENT_VERSION });
    if (!normalized) return false;
    targetStorage.setItem(PACE_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function replacePaceData(data, { storage } = {}) {
  const result = parsePaceBackup(data);
  if (!result.ok) return false;
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return false;
    targetStorage.setItem(PACE_STORAGE_KEY, JSON.stringify(result.data));
    return true;
  } catch {
    return false;
  }
}

export function clearPaceData({ storage } = {}) {
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return false;
    targetStorage.removeItem(PACE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function createSafetySnapshot({ storage } = {}) {
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return false;
    const current = readPaceData({ storage: targetStorage });
    if (current.status !== "ready" && current.status !== "missing") return false;
    const data = current.status === "missing" ? DEFAULT_PACE_DATA : withoutReadMetadata(current);
    if (!validatePaceData(data)) return false;
    const serialized = JSON.stringify(data);
    targetStorage.setItem(PACE_SAFETY_BACKUP_KEY, serialized);
    return targetStorage.getItem(PACE_SAFETY_BACKUP_KEY) === serialized;
  } catch { return false; }
}

export function restoreSafetySnapshot({ storage } = {}) {
  try {
    const targetStorage = getStorage(storage);
    if (!targetStorage) return false;
    const raw = targetStorage.getItem(PACE_SAFETY_BACKUP_KEY);
    if (raw === null) return false;
    const parsed = JSON.parse(raw);
    return replacePaceData(parsed, { storage: targetStorage });
  } catch { return false; }
}

export function recordSuccessfulBackup(timestamp = Date.now(), { storage } = {}) {
  try {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
    const targetStorage = getStorage(storage);
    if (!targetStorage) return false;
    targetStorage.setItem(PACE_LAST_BACKUP_KEY, String(timestamp));
    return targetStorage.getItem(PACE_LAST_BACKUP_KEY) === String(timestamp);
  } catch { return false; }
}

export function readLastSuccessfulBackup({ storage } = {}) {
  try {
    const value = getStorage(storage)?.getItem(PACE_LAST_BACKUP_KEY);
    const timestamp = Number(value);
    return value && Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
  } catch { return null; }
}

export function isBackupReminderDue(lastSuccessfulBackup, now = Date.now()) {
  return !Number.isFinite(lastSuccessfulBackup) ||
    lastSuccessfulBackup <= 0 ||
    now - lastSuccessfulBackup > 14 * 24 * 60 * 60 * 1000;
}
