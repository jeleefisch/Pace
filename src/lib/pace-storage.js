export const PACE_STORAGE_KEY = "pace-local-data-v1";
export const PACE_STORAGE_VERSION = 1;

export const DEFAULT_PACE_DATA = {
  version: PACE_STORAGE_VERSION,
  shifts: [],
  nextPayday: "",
  pondoTransactions: [],
  savingsGoals: [],
  thirteenthMonthPriorPay: 0,
  thirteenthMonthPriorPayYear: null,
  preferences: { soundEffects: true, celebrations: true, animations: true },
};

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

export function validatePaceData(data) {
  if (
    !Number.isInteger(data.version) || data.version < 1 || data.version > PACE_STORAGE_VERSION ||
    !Array.isArray(data.shifts) ||
    data.shifts.some((shift) =>
      !shift || typeof shift !== "object" || Array.isArray(shift) ||
      typeof shift.id !== "string" || !shift.id.trim() || !isDateKey(shift.date) ||
      !["day", "night"].includes(shift.shiftType) || !Number.isFinite(shift.amount) || shift.amount <= 0 || shift.amount > MAX_STORED_AMOUNT ||
      typeof shift.paid !== "boolean" ||
      (shift.hours != null && shift.hours !== 8) ||
      (shift.appliedRate != null && (!Number.isFinite(shift.appliedRate) || shift.appliedRate <= 0)) ||
      (shift.overtimeHours != null && (!Number.isFinite(shift.overtimeHours) || shift.overtimeHours < 0 || shift.overtimeHours > 24 || (shift.shiftType === "night" && shift.overtimeHours !== 0))) ||
      (shift.appliedOvertimeRate != null && (!Number.isFinite(shift.appliedOvertimeRate) || shift.appliedOvertimeRate < 0 || shift.shiftType === "night" && shift.appliedOvertimeRate !== 0)),
    ) ||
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
  if (value.version > PACE_STORAGE_VERSION) return { ok: false, reason: "This backup was created by a newer Pace version." };
  const normalized = normalizePaceData(value);
  if (!normalized) return { ok: false, reason: "The backup contains invalid fields, entries, or a negative balance." };
  return { ok: true, data: normalized };
}

function withoutReadMetadata(value) {
  const { status, reason, ...data } = value;
  return data;
}

export function readPaceData() {
  if (typeof window === "undefined") return { status: "unavailable" };

  let raw;
  try {
    raw = window.localStorage.getItem(PACE_STORAGE_KEY);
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
  if (parsed.version != null && Number.isInteger(parsed.version) && parsed.version > PACE_STORAGE_VERSION) {
    return { status: "corrupt", reason: "newer-version" };
  }

  const data = normalizePaceData(parsed);
  return data ? { status: "ready", ...data } : { status: "corrupt", reason: "malformed" };
}

export function readRawPaceData() {
  if (typeof window === "undefined") return { status: "unavailable" };
  try {
    const raw = window.localStorage.getItem(PACE_STORAGE_KEY);
    return raw === null ? { status: "missing" } : { status: "ready", raw };
  } catch {
    return { status: "unavailable" };
  }
}

export function writePaceData(data) {
  if (typeof window === "undefined" || !isPlainObject(data)) return false;
  try {
    const current = readPaceData();
    if (current.status !== "missing" && current.status !== "ready") return false;
    const existingData = current.status === "ready" ? withoutReadMetadata(current) : DEFAULT_PACE_DATA;
    const normalized = normalizePaceData({ ...existingData, ...data, version: PACE_STORAGE_VERSION });
    if (!normalized) return false;
    window.localStorage.setItem(PACE_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function replacePaceData(data) {
  if (typeof window === "undefined") return false;
  const result = parsePaceBackup(data);
  if (!result.ok) return false;
  try {
    window.localStorage.setItem(PACE_STORAGE_KEY, JSON.stringify(result.data));
    return true;
  } catch {
    return false;
  }
}
