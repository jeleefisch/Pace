import test from "node:test";
import assert from "node:assert/strict";
import { filterWorkLogShifts, detectShiftDateConflicts, restoreDeletedShift, getShiftRowWarnings, nextOpenSwipeRow, resolveSwipeReveal } from "../src/lib/work-log.mjs";
import { DEFAULT_PACE_DATA, PACE_STORAGE_KEY, readPaceData, writePaceData } from "../src/lib/pace-storage.js";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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

const paidShift = (id, paid = false) => ({ id, date: "2026-12-20", shiftType: "day", amount: 600, appliedRate: 600, appliedBasicRate: 600, overtimeHours: 0, appliedOvertimeRate: 93.75, paid });

test("paid and unpaid actions update only the selected shift", () => {
  const state = { ...initialPaceState, shifts: [paidShift("a"), paidShift("b", true)] };
  const paid = paceReducer(state, { type: "shifts/set-paid", id: "a", paid: true });
  assert.deepEqual(paid.shifts.map(({ id, paid: value }) => [id, value]), [["a", true], ["b", true]]);
  const unpaid = paceReducer(paid, { type: "shifts/set-paid", id: "b", paid: false });
  assert.deepEqual(unpaid.shifts.map(({ id, paid: value }) => [id, value]), [["a", true], ["b", false]]);
});

test("swipe reveal accepts horizontal intent, rejects vertical scrolling, and maintains one open row", () => {
  assert.equal(resolveSwipeReveal({ x: 160, y: 20 }, { x: 95, y: 26 }), true);
  assert.equal(resolveSwipeReveal({ x: 160, y: 20 }, { x: 154, y: 88 }), false);
  assert.equal(resolveSwipeReveal({ x: 160, y: 20 }, { x: 122, y: 21 }), false);
  assert.equal(nextOpenSwipeRow(null, "a"), "a");
  assert.equal(nextOpenSwipeRow("a", "b"), "b");
  assert.equal(nextOpenSwipeRow("b", "b"), null);
});

test("period-assigned shifts remain protected by the reducer", () => {
  const shift = paidShift("locked");
  const state = { ...initialPaceState, shifts: [shift], payrollPeriods: [{ id: "period", shiftIds: [shift.id], payments: [{ id: "payment", amount: 600 }] }] };
  assert.equal(paceReducer(state, { type: "shifts/set-paid", id: shift.id, paid: true }), state);
});

test("paid state persists through a local storage reload", () => {
  let raw = null;
  const storage = { getItem: (key) => key === PACE_STORAGE_KEY ? raw : null, setItem: (key, value) => { if (key === PACE_STORAGE_KEY) raw = value; } };
  assert.equal(writePaceData({ ...DEFAULT_PACE_DATA, shifts: [paidShift("persisted", true)] }, { storage }), true);
  assert.equal(readPaceData({ storage }).shifts[0].paid, true);
});

test("desktop payment actions remain visibly labelled alternatives", () => {
  const source = readFileSync(fileURLToPath(new URL("../src/components/work-log/WorkLog.js", import.meta.url)), "utf8");
  assert.match(source, /Mark paid<\/button>[\s\S]*?sm:inline-flex/);
  assert.match(source, /Mark unpaid<\/button>[\s\S]*?sm:inline-flex/);
  assert.match(source, /sm:hidden[^>]*>[^<]*<Check[^>]*\/>Mark \{shift\.paid \? "unpaid" : "paid"\}/);
});
