export const PACE_STORAGE_KEY = "pace-local-data-v1";

function isDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

export function readPaceData() {
  if (typeof window === "undefined") return { status: "unavailable" };

  try {
    const raw = window.localStorage.getItem(PACE_STORAGE_KEY);
    if (raw === null) return { status: "missing", shifts: [], nextPayday: "" };
    const parsed = JSON.parse(raw);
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
    return {
      status: "ready",
      shifts: Array.isArray(parsed.shifts) ? parsed.shifts : [],
      nextPayday: typeof parsed.nextPayday === "string" ? parsed.nextPayday : "",
    };
  } catch {
    return { status: "corrupt" };
  }
}

export function writePaceData({ shifts, nextPayday }) {
  if (typeof window === "undefined") return false;
  try {
    const current = readPaceData();
    if (current.status !== "missing" && current.status !== "ready") return false;
    window.localStorage.setItem(PACE_STORAGE_KEY, JSON.stringify({ shifts, nextPayday }));
    return true;
  } catch {
    return false;
  }
}
