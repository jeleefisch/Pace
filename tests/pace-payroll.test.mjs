import test from "node:test";
import assert from "node:assert/strict";
import { PAY_RATES, SHIFT_HOURS } from "../src/config/pay-rates.js";
import {
  calculatePayoutEstimate,
  calculateShiftPay,
  calculateShiftPayBreakdown,
  calculateThirteenthMonth,
  calculateThirteenthMonthBreakdown,
  calculateThirteenthMonthBasicPay,
  getThirteenthMonthYears,
  getNextPayday,
  roundMoney,
} from "../src/lib/pace-calculations.mjs";
import { deriveDashboardData, deriveWeeklyEarnings, getPaydayDisagreement } from "../src/lib/dashboard-data.js";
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
  const appliedRate = overrides.appliedRate ?? (shiftType === "day" ? 600 : 645);
  const overtimeHours = overrides.overtimeHours ?? 0;
  const appliedOvertimeRate = overrides.appliedOvertimeRate ?? PAY_RATES[shiftType === "day" ? "dayOvertime" : "nightOvertime"];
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
      dayOvertime: shiftType === "day" ? appliedOvertimeRate ?? 0 : 0,
      nightOvertime: shiftType === "night" ? appliedOvertimeRate ?? 0 : 0,
    }),
    paid: false,
    ...overrides,
  };
}

test("configured shift pay covers new rates, fractional overtime, and centavo rounding", () => {
  assert.equal(calculateShiftPay("day", 0, PAY_RATES), 645);
  assert.equal(calculateShiftPay("night", 0, PAY_RATES), 690);
  assert.equal(calculateShiftPay("day", 0.25, PAY_RATES), 668.44);
  assert.equal(calculateShiftPay("day", 0.1, PAY_RATES), 654.38);
  assert.equal(roundMoney(645 + 93.75 * 0.1), 654.38);
});

test("salary breakdown separates night differential and prices both confirmed overtime rates", () => {
  assert.deepEqual(calculateShiftPayBreakdown("day", 0.5, PAY_RATES), {
    basePay: 645,
    nightDifferential: 0,
    overtimePay: 46.88,
    total: 691.88,
  });
  assert.deepEqual(calculateShiftPayBreakdown("night", 1, PAY_RATES), {
    basePay: 645,
    nightDifferential: 45,
    overtimePay: 93.75,
    total: 783.75,
  });
});

test("night overtime uses its saved confirmed rate in calculation, validation, import, and reducer", () => {
  const nightOvertime = makeShift({
    shiftType: "night",
    date: "2026-12-01",
    appliedRate: PAY_RATES.night,
    appliedBasicRate: PAY_RATES.thirteenthMonthBasicPerShift,
    overtimeHours: 1,
    appliedOvertimeRate: PAY_RATES.nightOvertime,
    amount: 783.75,
  });
  const data = { ...DEFAULT_PACE_DATA, shifts: [nightOvertime] };
  assert.equal(calculateShiftPay("night", 1, PAY_RATES), 783.75);
  assert.equal(validatePaceData(data), true);
  assert.equal(parsePaceBackup(data).ok, true);
  assert.equal(paceReducer(initialPaceState, { type: "shifts/add", shift: nightOvertime }).shifts.length, 1);
  assert.equal(paceReducer(initialPaceState, { type: "import/replace", data }).shifts.length, 1);
});

test("saved applied rates preserve historical earnings when configured rates change", () => {
  const savedShift = makeShift({ overtimeHours: 0.5 });
  const laterRates = { ...PAY_RATES, day: 900, dayOvertime: 125 };
  const storage = createStorage();

  assert.equal(writePaceData({ ...DEFAULT_PACE_DATA, shifts: [savedShift] }, { storage }), true);
  const persistedShift = readPaceData({ storage }).shifts[0];

  assert.equal(persistedShift.appliedRate, 600);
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
  const nightShift = makeShift({ shiftType: "night", amount: 645 });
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

test("dashboard monthly earnings and shift count follow current-month dates across boundaries", () => {
  const shifts = [
    makeShift({ id: "feb", date: "2026-02-28", amount: 645 }),
    makeShift({ id: "mar-first", date: "2026-03-01", amount: 600 }),
    makeShift({ id: "mar-last", date: "2026-03-31", amount: 645 }),
    makeShift({ id: "apr", date: "2026-04-01", amount: 600 }),
  ];
  const dashboard = deriveDashboardData(shifts, new Date(2026, 2, 1, 12));

  assert.equal(dashboard.monthlyEarnings, 1245);
  assert.equal(dashboard.totalShiftCount, 2);
  assert.equal(dashboard.chart.dailyAmounts.length, 31);
  assert.equal(dashboard.chart.dailyAmounts[30], 645);
  assert.equal(dashboard.chart.cumulativeEarnings.at(-1), 1245);
});

test("weekly earnings are limited to current-month shifts while retaining Monday-Sunday labels", () => {
  const weeks = deriveWeeklyEarnings([
    makeShift({ id: "sunday", date: "2026-03-08", amount: 600 }),
    makeShift({ id: "monday", date: "2026-03-09", amount: 645 }),
    makeShift({ id: "sunday-current", date: "2026-03-15", amount: 690 }),
    makeShift({ id: "next-month", date: "2026-04-01", amount: 900 }),
  ], new Date(2026, 2, 18, 12));

  assert.deepEqual(weeks.map((week) => [week.startDate, week.endDate, week.total]), [
    ["2026-03-09", "2026-03-15", 1335],
    ["2026-03-02", "2026-03-08", 600],
  ]);
  assert.equal(weeks[0].isCurrent, false);
});

test("weekly earnings crossing a month boundary include only the selected month's shifts", () => {
  const shifts = [
    makeShift({ id: "march-end", date: "2026-03-30", amount: 600 }),
    makeShift({ id: "april-start", date: "2026-04-01", amount: 645 }),
    makeShift({ id: "april-weekend", date: "2026-04-05", amount: 690 }),
  ];

  const aprilWeeks = deriveWeeklyEarnings(shifts, new Date(2026, 3, 15, 12));
  assert.deepEqual(aprilWeeks.map((week) => [week.startDate, week.endDate, week.total]), [
    ["2026-03-30", "2026-04-05", 1335],
  ]);

  const marchWeeks = deriveWeeklyEarnings(shifts, new Date(2026, 2, 31, 12));
  assert.deepEqual(marchWeeks.map((week) => [week.startDate, week.endDate, week.total]), [
    ["2026-03-30", "2026-04-05", 600],
  ]);
});

test("dashboard received salary uses payment dates and keeps legacy paid shifts separate", () => {
  const shifts = [
    makeShift({ id: "period-paid", date: "2026-03-02", paid: true }),
    makeShift({ id: "legacy-paid", date: "2026-03-03", shiftType: "night", paid: true, amount: 645 }),
  ];
  const payrollPeriods = [{
    shiftIds: ["period-paid"],
    payments: [
      { date: "2026-03-10", amount: 100.01, deductions: [{ amount: 15 }] },
      { date: "2026-02-28", amount: 500, deductions: [] },
    ],
  }];
  const dashboard = deriveDashboardData(shifts, new Date(2026, 2, 12, 12), payrollPeriods);

  assert.equal(dashboard.receivedSalary, 100.01);
  assert.equal(dashboard.receivedPaymentCount, 1);
  assert.equal(dashboard.legacyPaidShiftCount, 1);
  assert.equal(dashboard.legacyPaidShiftSalary, 645);
});

test("13th-month breakdown assigns year-boundary shifts once and reconciles rounded contributions", () => {
  const shifts = [
    makeShift({ id: "prior-year", date: "2025-12-31" }),
    makeShift({ id: "jan", date: "2026-01-01", shiftType: "night", amount: 645 }),
    makeShift({ id: "dec", date: "2026-12-31", overtimeHours: 4 }),
    makeShift({ id: "next-year", date: "2027-01-01" }),
  ];
  const breakdown = calculateThirteenthMonthBreakdown(shifts, 2026, 1200.01);

  assert.equal(breakdown.monthlyContributions.length, 12);
  assert.equal(breakdown.monthlyContributions[0].shiftCount, 1);
  assert.equal(breakdown.monthlyContributions[0].contribution, 50);
  assert.equal(breakdown.monthlyContributions[11].shiftCount, 1);
  assert.equal(breakdown.monthlyContributions[11].contribution, 53.75);
  assert.equal(breakdown.prePaceContribution, 100);
  assert.equal(breakdown.estimate, 203.75);
  assert.equal(breakdown.contributionTotal, breakdown.estimate);
  assert.deepEqual(getThirteenthMonthYears(shifts, { "2024": 20 }, 2026), [2027, 2026, 2025, 2024]);
});

test("payday disagreement is reported without replacing the 14-day setting", () => {
  const today = new Date(2026, 2, 12, 12);
  assert.equal(getPaydayDisagreement([{ payday: "2026-03-15" }], today, "2026-03-01"), false);
  assert.equal(getPaydayDisagreement([{ payday: "2026-03-16" }], today, "2026-03-01"), true);
  assert.equal(getPaydayDisagreement([{ payday: "2026-03-16" }], today, ""), false);
});
