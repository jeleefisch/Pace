import test from "node:test";
import assert from "node:assert/strict";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";
import { calculateShiftPay } from "../src/lib/pace-calculations.mjs";
import { PAY_RATES } from "../src/config/pay-rates.js";
import { getPayrollPeriodFinancials } from "../src/lib/payroll-periods.mjs";
import { createShiftCopyPreset, detectShiftDateConflicts, getPreviousDateKey } from "../src/lib/work-log.mjs";

const today = new Date(2026, 2, 1, 12);

test("Same as Yesterday copies only shift type and overtime and assigns today's date", () => {
  const shifts = [
    { id: "today-old", date: "2026-02-28", shiftType: "night", overtimeHours: 1.5, paid: true, amount: 1035, appliedRate: 690 },
    { id: "older", date: "2026-02-27", shiftType: "day", overtimeHours: 0 },
  ];
  assert.deepEqual(createShiftCopyPreset(shifts, "yesterday", today), {
    date: "2026-03-01",
    shiftType: "night",
    overtimeHours: 1.5,
  });
});

test("Repeat Last Shift uses the most recently saved shift configuration, not its historical data", () => {
  const shifts = [
    { id: "newest", date: "2026-02-10", shiftType: "day", overtimeHours: 2, amount: 832.5, paid: true, appliedRate: 645 },
    { id: "older", date: "2026-02-25", shiftType: "night", overtimeHours: 0 },
  ];
  const preset = createShiftCopyPreset(shifts, "last", today);
  assert.deepEqual(preset, { date: "2026-03-01", shiftType: "day", overtimeHours: 2 });
  assert.equal("id" in preset, false);
  assert.equal("paid" in preset, false);
  assert.equal("amount" in preset, false);
  assert.equal("appliedRate" in preset, false);
});

test("missing yesterday and an empty Work Log return no copy preset", () => {
  assert.equal(createShiftCopyPreset([{ id: "old", date: "2026-02-20", shiftType: "day" }], "yesterday", today), null);
  assert.equal(createShiftCopyPreset([], "last", today), null);
  assert.equal(createShiftCopyPreset([], "yesterday", today), null);
});

test("previous-day lookup handles month, year, and leap-day boundaries", () => {
  assert.equal(getPreviousDateKey(new Date(2026, 2, 1, 12)), "2026-02-28");
  assert.equal(getPreviousDateKey(new Date(2024, 2, 1, 12)), "2024-02-29");
  assert.equal(getPreviousDateKey(new Date(2027, 0, 1, 12)), "2026-12-31");
  assert.equal(getPreviousDateKey(new Date(Number.NaN)), "");
});

test("quick-copy duplicate guard detects an existing same-type shift for today", () => {
  const todayShift = { id: "existing", date: "2026-03-01", shiftType: "night" };
  assert.equal(detectShiftDateConflicts([todayShift], {
    id: undefined,
    date: "2026-03-01",
    shiftType: "night",
  }).sameType, true);
  assert.equal(detectShiftDateConflicts([todayShift], {
    id: undefined,
    date: "2026-03-01",
    shiftType: "day",
  }).sameType, false);
});

test("Dashboard shift editing recalculates period earnings and deletion updates period assignment", () => {
  const originalShift = {
    id: "shift-1",
    date: "2026-02-28",
    shiftType: "day",
    amount: 645,
    appliedRate: 645,
    appliedBasicRate: 645,
    overtimeHours: 0,
    appliedOvertimeRate: 93.75,
    paid: false,
  };
  const period = {
    id: "period-1",
    startDate: "2026-02-15",
    endDate: "2026-02-28",
    payday: "2026-03-01",
    shiftIds: [originalShift.id],
    payments: [],
    shiftPaidStatusSnapshot: null,
  };
  const initial = { ...initialPaceState, shifts: [originalShift], payrollPeriods: [period] };
  const editedShift = {
    ...originalShift,
    overtimeHours: 2,
    amount: calculateShiftPay("day", 2, PAY_RATES),
  };
  const edited = paceReducer(initial, { type: "shifts/update", shift: editedShift });
  assert.equal(edited.shifts[0].amount, 832.5);
  assert.equal(getPayrollPeriodFinancials(edited.payrollPeriods[0], edited.shifts).expected, 832.5);

  const deleted = paceReducer(edited, { type: "shifts/delete", id: editedShift.id });
  assert.equal(deleted.shifts.length, 0);
  assert.deepEqual(deleted.payrollPeriods[0].shiftIds, []);
  assert.equal(getPayrollPeriodFinancials(deleted.payrollPeriods[0], deleted.shifts).expected, 0);
});
