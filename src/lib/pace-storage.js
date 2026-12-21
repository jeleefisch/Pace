export const PACE_STORAGE_KEY = "pace-local-data-v1";

function isDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

export function readPaceData() {
  if (typeof window === "undefined") return { status: "unavailable" };

  let raw;
  try {
    raw = window.localStorage.getItem(PACE_STORAGE_KEY);
  } catch {
    return { status: "unavailable" };
  }
  if (raw === null) return { status: "missing", shifts: [], nextPayday: "" };

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt" };
  }

  try {
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.shifts) ||
      parsed.shifts.some((shift) =>
        !shift ||
        typeof shift !== "object" ||
        typeof shift.id !== "string" ||
        !isDateKey(shift.date) ||
        !["day", "night"].includes(shift.shiftType) ||
        !Number.isFinite(shift.amount) ||
        typeof shift.paid !== "boolean" ||
        (shift.appliedRate != null && !Number.isFinite(shift.appliedRate)) ||
        (shift.overtimeHours != null && (!Number.isFinite(shift.overtimeHours) || shift.overtimeHours < 0)) ||
        (shift.appliedOvertimeRate != null && !Number.isFinite(shift.appliedOvertimeRate)),
      ) ||
      (parsed.nextPayday != null && parsed.nextPayday !== "" && !isDateKey(parsed.nextPayday))
    ) return { status: "corrupt" };
    const pondoTransactions = parsed.pondoTransactions ?? [];
    const savingsGoals = parsed.savingsGoals ?? [];
    const thirteenthMonthPriorPay = parsed.thirteenthMonthPriorPay ?? 0;
    const thirteenthMonthPriorPayYear = parsed.thirteenthMonthPriorPayYear ?? null;
    if (
      !Array.isArray(pondoTransactions) ||
      pondoTransactions.some((item) =>
        !item || typeof item !== "object" || typeof item.id !== "string" || !isDateKey(item.date) ||
        !["in", "out"].includes(item.type) || !Number.isFinite(item.amount) || item.amount <= 0 ||
        (item.note != null && typeof item.note !== "string"),
      ) ||
      !Array.isArray(savingsGoals) ||
      savingsGoals.some((goal) =>
        !goal || typeof goal !== "object" || typeof goal.id !== "string" ||
        typeof goal.name !== "string" || !goal.name.trim() || !Number.isFinite(goal.target) || goal.target <= 0 ||
        !["standard", "iphone"].includes(goal.kind) || !Array.isArray(goal.transactions) ||
        goal.transactions.some((item) =>
          !item || typeof item !== "object" || typeof item.id !== "string" || !isDateKey(item.date) ||
          !["contribution", "withdrawal"].includes(item.type) || !Number.isFinite(item.amount) || item.amount <= 0 ||
          (item.note != null && typeof item.note !== "string"),
        ),
      ) ||
      savingsGoals.filter((goal) => goal.kind === "iphone").length > 1 ||
      !Number.isFinite(thirteenthMonthPriorPay) || thirteenthMonthPriorPay < 0 ||
      (thirteenthMonthPriorPayYear !== null && !Number.isInteger(thirteenthMonthPriorPayYear))
    ) return { status: "corrupt" };
    const pondoBalance = pondoTransactions.reduce((balance, item) => balance + (item.type === "in" ? item.amount : -item.amount), 0);
    const hasNegativeGoal = savingsGoals.some((goal) => goal.transactions.reduce(
      (balance, item) => balance + (item.type === "contribution" ? item.amount : -item.amount),
      0,
    ) < 0);
    if (pondoBalance < 0 || hasNegativeGoal) return { status: "corrupt" };
    return {
      status: "ready",
      shifts: Array.isArray(parsed.shifts) ? parsed.shifts : [],
      nextPayday: typeof parsed.nextPayday === "string" ? parsed.nextPayday : "",
      pondoTransactions,
      savingsGoals,
      thirteenthMonthPriorPay,
      thirteenthMonthPriorPayYear,
    };
  } catch {
    return { status: "corrupt" };
  }
}

export function writePaceData(data) {
  if (typeof window === "undefined") return false;
  try {
    const current = readPaceData();
    if (current.status !== "missing" && current.status !== "ready") return false;
    const defaults = { shifts: [], nextPayday: "", pondoTransactions: [], savingsGoals: [], thirteenthMonthPriorPay: 0, thirteenthMonthPriorPayYear: null };
    const existingData = current.status === "ready" ? current : defaults;
    window.localStorage.setItem(PACE_STORAGE_KEY, JSON.stringify({ ...defaults, ...existingData, ...data }));
    return true;
  } catch {
    return false;
  }
}
