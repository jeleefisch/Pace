import test from "node:test";
import assert from "node:assert/strict";
import { PAY_RATES, SHIFT_HOURS } from "../src/config/pay-rates.js";
import {
  calculatePayoutEstimate,
  calculateShiftPay,
  calculateShiftPayBreakdown,
  calculateThirteenthMonth,
  calculateThirteenthMonthBasicPay,
  getNextPayday,
  roundMoney,
} from "../src/lib/pace-calculations.mjs";
import { deriveDashboardData } from "../src/lib/dashboard-data.js";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";
import {
  DEFAULT_PACE_DATA,
  PACE_STORAGE_KEY,
  parsePaceBackup,
  readPaceData,
  validatePaceData,
  writePaceData,
} from "../src/lib/pace-storage.js";

function createStorage() {
  let value = null;
  return {
    getItem(key) {
      assert.equal(key, PACE_STORAGE_KEY);
      return value;
    },
    setItem(key, nextValue) {
      assert.equal(key, PACE_STORAGE_KEY);
      value = nextValue;
    },
  };
}

function makeShift(overrides = {}) {
  const shiftType = overrides.shiftType ?? "day";
  const appliedRate = overrides.appliedRate ?? PAY_RATES[shiftType];
  const overtimeHours = overrides.overtimeHours ?? 0;
  const appliedOvertimeRate = overrides.appliedOvertimeRate ?? (shiftType === "day" ? PAY_RATES.dayOvertime : null);
  return {
    id: "shift-1",
    date: "2026-03-31",
    shiftType,
    hours: SHIFT_HOURS,
    appliedRate,
    overtimeHours,
    appliedOvertimeRate,
    amount: calculateShiftPay(shiftType, overtimeHours, {
      ...PAY_RATES,
      day: appliedRate,
      night: appliedRate,
      dayOvertime: appliedOvertimeRate ?? 0,
    }),
    paid: false,
    ...overrides,
  };
}

test("configured shift pay covers day, night, fractional overtime, and centavo rounding", () => {
  assert.equal(calculateShiftPay("day", 0, PAY_RATES), 600);
  assert.equal(calculateShiftPay("night", 0, PAY_RATES), 645);
  assert.equal(calculateShiftPay("day", 0.25, PAY_RATES), 623.44);
  assert.equal(calculateShiftPay("day", 0.1, PAY_RATES), 609.38);
  assert.equal(roundMoney(600 + 93.75 * 0.1), 609.38);
});

test("salary breakdown separates night differential and prices day overtime only", () => {
  assert.deepEqual(calculateShiftPayBreakdown("day", 0.5, PAY_RATES), {
    basePay: 600,
    nightDifferential: 0,
    overtimePay: 46.88,
    total: 646.88,
  });
  assert.deepEqual(calculateShiftPayBreakdown("night", 8, PAY_RATES), {
    basePay: 600,
    nightDifferential: 45,
    overtimePay: 0,
    total: 645,
  });
});

test("night overtime is ignored by calculation and rejected by validation, import, and reducer", () => {
  const nightShift = makeShift({ shiftType: "night" });
  assert.equal(calculateShiftPay("night", 8, PAY_RATES), PAY_RATES.night);

  const nightOvertime = { ...nightShift, overtimeHours: 2, appliedOvertimeRate: PAY_RATES.dayOvertime };
  const invalidData = { ...DEFAULT_PACE_DATA, shifts: [nightOvertime] };
  assert.equal(validatePaceData(invalidData), false);
  assert.equal(parsePaceBackup(invalidData).ok, false);
  assert.equal(paceReducer(initialPaceState, { type: "shifts/add", shift: nightOvertime }), initialPaceState);
  assert.equal(paceReducer(initialPaceState, { type: "import/replace", data: invalidData }), initialPaceState);
});

test("saved applied rates preserve historical earnings when configured rates change", () => {
  const savedShift = makeShift({ overtimeHours: 0.5 });
  const laterRates = { ...PAY_RATES, day: 900, dayOvertime: 125 };
  const storage = createStorage();

  assert.equal(writePaceData({ ...DEFAULT_PACE_DATA, shifts: [savedShift] }, { storage }), true);
  const persistedShift = readPaceData({ storage }).shifts[0];

  assert.equal(persistedShift.appliedRate, PAY_RATES.day);
  assert.equal(persistedShift.appliedOvertimeRate, PAY_RATES.dayOvertime);
  assert.equal(persistedShift.overtimeHours, 0.5);
  assert.notEqual(calculateShiftPay("day", persistedShift.overtimeHours, laterRates), persistedShift.amount);
  assert.equal(calculatePayoutEstimate([persistedShift]), persistedShift.amount);
  assert.equal(
    deriveDashboardData([persistedShift], new Date(2026, 2, 31, 12)).monthlyEarnings,
    persistedShift.amount,
  );
});

test("overnight shift is counted once from its start date in chart, payout, payday anchor, and 13th month", () => {
  const nightShift = makeShift({ shiftType: "night", amount: PAY_RATES.night });
  const dashboard = deriveDashboardData([nightShift], new Date(2026, 2, 31, 12));

  assert.equal(dashboard.monthlyEarnings, 645);
  assert.equal(dashboard.chart.dailyAmounts[30], 645);
  assert.equal(dashboard.chart.dailyAmounts.reduce((sum, amount) => sum + amount, 0), 645);
  assert.equal(dashboard.pendingSalary, 645);
  assert.equal(getNextPayday("2026-03-31", new Date(2026, 2, 31, 12)).toISOString().slice(0, 10), "2026-03-31");
  assert.equal(calculateThirteenthMonth([nightShift], 2026, 0), 50);
});

test("13th month uses configured basic pay per day or night shift and excludes differential and overtime", () => {
  const shifts = [
    makeShift({ id: "day-ot", shiftType: "day", overtimeHours: 4 }),
    makeShift({ id: "night", shiftType: "night", date: "2026-04-01" }),
  ];

  assert.equal(calculateThirteenthMonthBasicPay(shifts), 1200);
  assert.equal(calculateThirteenthMonth(shifts, 2026, 0), 100);
  assert.throws(() => calculateThirteenthMonth(shifts, 2026), /Prior basic pay must be provided/);
});

test("zero, one, and many shift totals remain exact and include unpaid shifts only", () => {
  assert.equal(calculatePayoutEstimate([]), 0);

  const oneShift = makeShift({ amount: 0.01 });
  assert.equal(calculatePayoutEstimate([oneShift]), 0.01);
  assert.equal(calculatePayoutEstimate([{ ...oneShift, paid: true }]), 0);

  const manyShifts = Array.from({ length: 10_000 }, (_, index) => ({
    ...oneShift,
    id: `shift-${index}`,
    amount: 0.01,
    paid: false,
  }));
  assert.equal(calculatePayoutEstimate(manyShifts), 100);
  assert.equal(deriveDashboardData(manyShifts, new Date(2026, 2, 31, 12)).monthlyEarnings, 100);
  assert.equal(calculateThirteenthMonth(manyShifts, 2026, 0), 500_000);
});

test("legacy shifts without rate snapshots retain their recorded amount", () => {
  const legacyShift = { ...makeShift(), appliedRate: undefined, appliedOvertimeRate: undefined };
  const normalized = { ...DEFAULT_PACE_DATA, shifts: [legacyShift] };

  assert.equal(validatePaceData(normalized), true);
  assert.equal(legacyShift.amount, 600);
});
