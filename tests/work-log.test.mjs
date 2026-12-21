import test from "node:test";
import assert from "node:assert/strict";
import { filterWorkLogShifts, detectShiftDateConflicts, restoreDeletedShift, getShiftRowWarnings } from "../src/lib/work-log.mjs";

const shifts = [
  { id: "older-paid", date: "2026-02-20", paid: true, amount: 645 },
  { id: "newer-unpaid", date: "2026-03-12", paid: false, amount: 600 },
  { id: "newer-paid", date: "2026-03-02", paid: true, amount: 645 },
];

test("work log filters combine month and payment status and sort newest first", () => {
  assert.deepEqual(
    filterWorkLogShifts(shifts, { month: "2026-03", paymentStatus: "unpaid" }),
    [shifts[1]],
  );
  assert.deepEqual(
    filterWorkLogShifts(shifts, { month: "2026-03", paymentStatus: "paid" }),
    [shifts[2]],
  );
  assert.deepEqual(filterWorkLogShifts(shifts, { month: "all" }), [shifts[1], shifts[2], shifts[0]]);
});

test("same-date detection distinguishes same and opposite shift types and ignores the edited shift", () => {
  const existing = [
    { id: "day-1", date: "2026-03-12", shiftType: "day" },
    { id: "night-1", date: "2026-03-12", shiftType: "night" },
  ];
  assert.deepEqual(
    detectShiftDateConflicts(existing, { id: "new", date: "2026-03-12", shiftType: "day" }),
    { sameType: true, oppositeType: true },
  );
  assert.deepEqual(
    detectShiftDateConflicts(existing, { id: "day-1", date: "2026-03-12", shiftType: "day" }),
    { sameType: false, oppositeType: true },
  );
  assert.deepEqual(
    detectShiftDateConflicts(existing, { id: "new", date: "2026-03-13", shiftType: "day" }),
    { sameType: false, oppositeType: false },
  );
});

test("undo restoration preserves the original shift snapshot and refuses duplicate IDs", () => {
  const deletedShift = {
    id: "restore-me",
    date: "2026-03-12",
    shiftType: "day",
    appliedRate: 600,
    appliedOvertimeRate: 93.75,
    overtimeHours: 1.5,
    amount: 740.63,
    paid: true,
  };
  const currentShifts = [{ id: "other", date: "2026-03-11" }];
  const restored = restoreDeletedShift(currentShifts, deletedShift);

  assert.deepEqual(restored, [deletedShift, currentShifts[0]]);
  assert.equal(restored[0], deletedShift);
  assert.deepEqual(currentShifts, [{ id: "other", date: "2026-03-11" }]);
  assert.equal(restoreDeletedShift(restored, deletedShift), null);
});

test("shift warnings identify missing saved rates and invalid saved fields", () => {
  const warnings = getShiftRowWarnings({
    id: "legacy",
    date: "2026-03-12",
    shiftType: "day",
    amount: 600,
    paid: false,
  });
  assert.deepEqual(warnings.map(({ id }) => id), ["rates"]);

  const invalidWarnings = getShiftRowWarnings({
    id: "invalid",
    date: "not-a-date",
    shiftType: "day",
    amount: 600,
    paid: false,
    appliedRate: 600,
    appliedOvertimeRate: 93.75,
    overtimeHours: 0,
  });
  assert.ok(invalidWarnings.some(({ id }) => id === "fields"));
});
