import { DEFAULT_PACE_DATA, validatePaceData } from "./pace-storage.js";

export function filterWorkLogShifts(shifts, { month = "all", paymentStatus = "all" } = {}) {
  return shifts
    .filter((shift) =>
      (month === "all" || (typeof shift.date === "string" && shift.date.startsWith(`${month}-`))) &&
      (paymentStatus === "all" || (paymentStatus === "paid" ? shift.paid : !shift.paid))
    )
    .sort((left, right) =>
      (typeof right.date === "string" ? right.date : "").localeCompare(typeof left.date === "string" ? left.date : "")
    );
}

function formatDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function getPreviousDateKey(today = new Date()) {
  if (!(today instanceof Date) || Number.isNaN(today.getTime())) return "";
  return formatDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12));
}

export function createShiftCopyPreset(shifts, mode, today = new Date()) {
  if (!Array.isArray(shifts) || !shifts.length || !(today instanceof Date) || Number.isNaN(today.getTime())) return null;
  const todayKey = formatDateKey(today);
  const source = mode === "yesterday"
    ? shifts.find((shift) => shift.date === getPreviousDateKey(today))
    : mode === "last"
      ? shifts[0]
      : null;
  if (!source || !["day", "night"].includes(source.shiftType)) return null;

  return {
    date: todayKey,
    shiftType: source.shiftType,
    overtimeHours: Number.isFinite(source.overtimeHours) ? source.overtimeHours : 0,
  };
}

export function detectShiftDateConflicts(shifts, candidate) {
  const sameDate = shifts.filter((shift) =>
    shift.id !== candidate.id && shift.date === candidate.date
  );
  return {
    sameType: sameDate.some((shift) => shift.shiftType === candidate.shiftType),
    oppositeType: sameDate.some((shift) => shift.shiftType !== candidate.shiftType),
  };
}

export function restoreDeletedShift(shifts, deletedShift) {
  if (!deletedShift || typeof deletedShift.id !== "string" || shifts.some((shift) => shift.id === deletedShift.id)) {
    return null;
  }
  return [deletedShift, ...shifts];
}

export function resolveSwipeReveal(start, end, { threshold = 48, dominance = 1.2 } = {}) {
  if (![start?.x, start?.y, end?.x, end?.y].every(Number.isFinite)) return false;
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  return Math.abs(deltaX) >= threshold && Math.abs(deltaX) > Math.abs(deltaY) * dominance;
}

export function nextOpenSwipeRow(openId, rowId) {
  return openId === rowId ? null : rowId;
}

export function getShiftRowWarnings(shift) {
  const missingRates = Boolean(
    shift &&
    (
      !Number.isFinite(shift.appliedRate) ||
      (shift.shiftType === "day" && (!Number.isFinite(shift.overtimeHours) || !Number.isFinite(shift.appliedOvertimeRate)))
    )
  );
  const invalidFields = !validatePaceData({ ...DEFAULT_PACE_DATA, shifts: [shift] });
  const warnings = [];
  if (missingRates) warnings.push({ id: "rates", label: "Rate details missing", detail: "Saved rate details are incomplete; the recorded total is preserved." });
  if (invalidFields) warnings.push({ id: "fields", label: "Shift data issue", detail: "One or more saved shift fields are invalid." });
  return warnings;
}
