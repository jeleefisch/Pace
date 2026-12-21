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
