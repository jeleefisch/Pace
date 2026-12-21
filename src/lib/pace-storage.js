/*
 * Schema: version, shifts, payrollPeriods, nextPayday, pondoTransactions,
 * savingsGoals, thirteenthMonthPriorPay/year, and preferences. Periods own
 * payment history but never create Pondo or savings entries. Loads never write;
 * invalid or newer stored data is preserved rather than overwritten.
 */
import { SHIFT_HOURS } from "../config/pay-rates.js";
import { validatePayrollPeriods } from "./payroll-periods.mjs";

export const PACE_STORAGE_KEY = "pace-local-data-v1";
export const CURRENT_VERSION = 2;
export const PACE_STORAGE_VERSION = CURRENT_VERSION;

export const DEFAULT_PACE_DATA = {
  version: CURRENT_VERSION,
  shifts: [],
  payrollPeriods: [],
  nextPayday: "",
  pondoTransactions: [],
  savingsGoals: [],
  thirteenthMonthPriorPay: 0,
  thirteenthMonthPriorPayYear: null,
  preferences: { soundEffects: true, celebrations: true, animations: true },
};

const MIGRATIONS = Object.freeze({
  1: (data) => ({ ...data, version: 2, payrollPeriods: data.payrollPeriods ?? [] }),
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
      (shift.overtimeHours != null && (!Number.isFinite(shift.overtimeHours) || shift.overtimeHours < 0 || shift.overtimeHours > 24 || (shift.shiftType === "night" && shift.overtimeHours !== 0))) ||
      (shift.appliedOvertimeRate != null && (!Number.isFinite(shift.appliedOvertimeRate) || shift.appliedOvertimeRate < 0 || shift.shiftType === "night" && shift.appliedOvertimeRate !== 0)),
    ) ||
    !validatePayrollPeriods(data.payrollPeriods, data.shifts) ||
    typeof data.nextPayday !== "string" || (data.nextPayday !== "" && !isDateKey(data.nextPayday)) ||
    !Array.isArray(data.pondoTransactions) ||
    data.pondoTransactions.some((item) =>
      !item || typeof item !== "object" || Array.isArray(item) || typeof item.id !== "string" || !item.id.trim() ||
      !isDateKey(item.date) || !["in", "out"].includes(item.type) ||
      !Number.isFinite(item.amount) || item.amount <= 0 || item.amount > MAX_STORED_AMOUNT || (item.note != null && (typeof item.note !== "string" || item.note.length > 160)),
    ) ||
    !Array.isArray(data.savingsGoals) ||
    data.savingsGoals.some((goal) =>
      !goal || typeof goal !== "object" || Array.isArray(goal) || typeof goal.id !== "string" || !goal.id.trim() ||
      typeof goal.name !== "string" || !goal.name.trim() || goal.name.trim().length > 80 || !Number.isFinite(goal.target) || goal.target <= 0 || goal.target > MAX_STORED_AMOUNT ||
      !["standard", "iphone"].includes(goal.kind) || !Array.isArray(goal.transactions) ||
      goal.transactions.some((item) =>
        !item || typeof item !== "object" || Array.isArray(item) || typeof item.id !== "string" || !item.id.trim() ||
        !isDateKey(item.date) || !["contribution", "withdrawal"].includes(item.type) ||
        !Number.isFinite(item.amount) || item.amount <= 0 || item.amount > MAX_STORED_AMOUNT || (item.note != null && (typeof item.note !== "string" || item.note.length > 160)),
      ),
    ) ||
    data.savingsGoals.filter((goal) => goal.kind === "iphone").length > 1 ||
    !Number.isFinite(data.thirteenthMonthPriorPay) || data.thirteenthMonthPriorPay < 0 || data.thirteenthMonthPriorPay > MAX_STORED_AMOUNT ||
    (data.thirteenthMonthPriorPayYear !== null && !Number.isInteger(data.thirteenthMonthPriorPayYear)) ||
    !isPlainObject(data.preferences) ||
    typeof data.preferences.soundEffects !== "boolean" ||
    typeof data.preferences.celebrations !== "boolean" ||
    typeof data.preferences.animations !== "boolean"
  ) return false;

  const pondoBalance = data.pondoTransactions.reduce((balance, item) => balance + (item.type === "in" ? item.amount : -item.amount), 0);
  const hasNegativeGoal = data.savingsGoals.some((goal) => goal.transactions.reduce(
    (balance, item) => balance + (item.type === "contribution" ? item.amount : -item.amount),
    0,
  ) < 0);
  return pondoBalance >= 0 && !hasNegativeGoal;
}

export function normalizePaceData(value) {
  if (!isPlainObject(value)) return null;
  if (Object.hasOwn(value, "preferences") && !isPlainObject(value.preferences)) return null;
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
