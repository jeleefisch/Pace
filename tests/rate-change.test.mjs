import test from "node:test";
import assert from "node:assert/strict";
import { PAY_RATES, PAY_RATE_HISTORY_START_DATE } from "../src/config/pay-rates.js";
import {
  calculateShiftPay,
  calculateThirteenthMonth,
} from "../src/lib/pace-calculations.mjs";
import {
  getPayRatesForDate,
  getAppliedRates,
} from "../src/lib/pay-rate-history.mjs";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";
import { previewShiftRecalculation } from "../src/lib/shift-recalculation.mjs";
import {
  CURRENT_VERSION,
  DEFAULT_PACE_DATA,
  PACE_STORAGE_KEY,
  parsePaceBackup,
  readPaceData,
} from "../src/lib/pace-storage.js";

function createStorage(raw) {
  let value = raw;
  let writes = 0;
  return {
    getItem(key) {
      assert.equal(key, PACE_STORAGE_KEY);
      return value;
    },
    setItem() {
      writes += 1;
      throw new Error("load must not write");
    },
    get writes() {
      return writes;
    },
    get value() {
      return value;
    },
  };
}

function makeShift(id, date, shiftType, overrides = {}) {
  const appliedRate = overrides.appliedRate ?? (shiftType === "night" ? 645 : 600);
  const overtimeHours = overrides.overtimeHours ?? 0;
  const appliedOvertimeRate = overrides.appliedOvertimeRate ?? (overtimeHours > 0 ? 93.75 : null);
  const rates = {
    ...PAY_RATES,
    day: appliedRate,
    night: appliedRate,
    dayOvertime: appliedOvertimeRate ?? 0,
    nightOvertime: appliedOvertimeRate ?? 0,
  };
  return {
    id,
    date,
    shiftType,
    hours: 8,
    appliedRate,
    appliedBasicRate: shiftType === "night" ? appliedRate - 45 : appliedRate,
    overtimeHours,
    appliedOvertimeRate,
    amount: calculateShiftPay(shiftType, overtimeHours, rates),
    paid: false,
    ...overrides,
  };
}

test("rate history changes on Dec 1 inclusive and preserves the prior effective rate", () => {
  const history = [
    { effectiveDate: "2026-01-01", day: 600, night: 645, dayOvertime: 93.75, nightOvertime: null },
    ...DEFAULT_PACE_DATA.payRateHistory,
  ];
  assert.equal(getPayRatesForDate(history, "2026-11-30").day, 600);
  assert.deepEqual(getPayRatesForDate(history, PAY_RATE_HISTORY_START_DATE), {
    effectiveDate: "2026-12-01",
    day: 645,
    night: 690,
    dayOvertime: 93.75,
    nightOvertime: 93.75,
  });
  assert.equal(getPayRatesForDate(history, "2026-12-02").night, 690);
  assert.deepEqual(getAppliedRates(getPayRatesForDate(history, "2026-12-01"), "night"), {
    appliedRate: 690,
    appliedBasicRate: 645,
    appliedOvertimeRate: 93.75,
  });
});

test("13th month uses 600 before Dec 1 and 645 on and after Dec 1, excluding OT and differential", () => {
  const shifts = [
    makeShift("before", "2026-11-30", "day", { overtimeHours: 3 }),
    makeShift("on", "2026-12-01", "night", { overtimeHours: 2 }),
    makeShift("after", "2026-12-02", "day", { overtimeHours: 1 }),
  ];
  assert.equal(calculateThirteenthMonth(shifts, 2026, 0), 157.5);
});

test("v6 data migrates to the Dec 1 rate set without changing saved shift amounts or writing", () => {
  const shift = makeShift("legacy-shift", "2026-12-10", "day", {
    amount: 600,
    appliedRate: 600,
    appliedBasicRate: 600,
  });
  const oldData = {
    ...DEFAULT_PACE_DATA,
    version: 6,
    payRateHistory: [{
      effectiveDate: "2026-12-22",
      day: 600,
      night: 645,
      dayOvertime: 93.75,
    }],
    shifts: [shift],
  };
  const storage = createStorage(JSON.stringify(oldData));
  const loaded = readPaceData({ storage });

  assert.equal(loaded.status, "ready");
  assert.equal(loaded.version, CURRENT_VERSION);
  assert.deepEqual(loaded.payRateHistory[0], DEFAULT_PACE_DATA.payRateHistory[0]);
  assert.equal(loaded.shifts[0].amount, 600);
  assert.equal(loaded.shifts[0].appliedRate, 600);
  assert.equal(storage.value, JSON.stringify(oldData));
  assert.equal(storage.writes, 0);
  const imported = parsePaceBackup(oldData);
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.data.payRateHistory[0], DEFAULT_PACE_DATA.payRateHistory[0]);
  assert.equal(imported.data.shifts[0].amount, 600);
});

test("recalculation previews and updates only eligible unpaid shifts, with exact undo snapshots", () => {
  const shifts = [
    makeShift("before-cutoff", "2026-11-30", "day"),
    makeShift("on-cutoff", "2026-12-01", "day"),
    makeShift("after-cutoff", "2026-12-02", "night", { overtimeHours: 1 }),
    makeShift("paid", "2026-12-02", "day", { paid: true }),
    makeShift("in-paid-period", "2026-12-02", "day"),
    {
      ...makeShift("incomplete", "2026-12-02", "night"),
      overtimeHours: undefined,
    },
  ];
  const payrollPeriods = [{
    id: "paid-period",
    shiftIds: ["in-paid-period"],
    payments: [{ id: "payment", date: "2026-12-03", amount: 100, deductions: [] }],
  }];
  const preview = previewShiftRecalculation(
    shifts,
    payrollPeriods,
    DEFAULT_PACE_DATA.payRateHistory,
  );

  assert.equal(preview.count, 2);
  assert.equal(preview.skippedCount, 1);
  assert.equal(preview.oldTotal, 1338.75);
  assert.equal(preview.newTotal, 1428.75);

  const original = {
    ...initialPaceState,
    shifts,
    payrollPeriods,
    payRateHistory: DEFAULT_PACE_DATA.payRateHistory,
  };
  const recalculated = paceReducer(original, {
    type: "shifts/recalculate",
    effectiveDate: PAY_RATE_HISTORY_START_DATE,
  });
  assert.equal(recalculated.shifts.find((shift) => shift.id === "before-cutoff").amount, 600);
  assert.equal(recalculated.shifts.find((shift) => shift.id === "on-cutoff").amount, 645);
  assert.equal(recalculated.shifts.find((shift) => shift.id === "after-cutoff").amount, 783.75);
  assert.equal(recalculated.shifts.find((shift) => shift.id === "paid").amount, 600);
  assert.equal(recalculated.shifts.find((shift) => shift.id === "in-paid-period").amount, 600);
  assert.deepEqual(original.shifts, shifts);

  const restored = paceReducer(recalculated, {
    type: "shifts/recalculate-undo",
    changes: preview.changes,
  });
  assert.deepEqual(restored.shifts, original.shifts);
});

test("a night shift may use only its saved Night OT rate", () => {
  assert.equal(calculateShiftPay("night", 1, PAY_RATES), 783.75);
  assert.throws(() => calculateShiftPay("night", 1, { ...PAY_RATES, nightOvertime: null }), /confirmed night overtime rate/);
});
