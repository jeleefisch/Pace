import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PACE_DATA, PACE_STORAGE_KEY, CURRENT_VERSION, parsePaceBackup, readPaceData, readRawPaceData, replacePaceData, writePaceData, clearPaceData } from "../src/lib/pace-storage.js";
import { PAY_RATES, SHIFT_HOURS } from "../src/config/pay-rates.js";
import { addPayRateHistoryEntry, getAppliedRates, getPayRatesForDate } from "../src/lib/pay-rate-history.mjs";
import { calculateThirteenthMonthBasicPay, calculateShiftPay } from "../src/lib/pace-calculations.mjs";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";

function createStorage(initialValue = null) {
  let value = initialValue;
  return {
    getItem(key) {
      assert.equal(key, PACE_STORAGE_KEY);
      return value;
    },
    setItem(key, nextValue) {
      assert.equal(key, PACE_STORAGE_KEY);
      value = nextValue;
    },
    removeItem(key) {
      assert.equal(key, PACE_STORAGE_KEY);
      value = null;
    },
    get value() {
      return value;
    },
  };
}

function makeCompleteBackup() {
  const shift = {
    id: "shift-1",
    date: "2026-12-22",
    shiftType: "day",
    hours: SHIFT_HOURS,
    appliedRate: 600,
    appliedBasicRate: 600,
    overtimeHours: 0,
    appliedOvertimeRate: PAY_RATES.dayOvertime,
    amount: 600,
    paid: false,
  };
  const financingPayment = {
    id: "iphone-payment-1",
    type: "down-payment",
    installmentNumber: null,
    date: "2026-12-22",
    amount: 20,
    note: "partial",
    savingsTransactionId: "iphone-financing-link",
  };
  return {
    ...DEFAULT_PACE_DATA,
    version: CURRENT_VERSION,
    payRateHistory: [
      ...DEFAULT_PACE_DATA.payRateHistory,
      { effectiveDate: "2027-01-01", day: 710, night: 755, dayOvertime: 94, nightOvertime: 95 },
    ],
    shifts: [shift],
    payrollPeriods: [{
      id: "period-1",
      startDate: "2026-12-22",
      endDate: "2026-12-22",
      payday: "2027-01-05",
      shiftIds: [shift.id],
      payments: [{
        id: "payroll-payment-1",
        date: "2026-12-22",
        amount: 100,
        deductions: [{ id: "deduction-1", label: "Manual", amount: 10 }],
      }],
      shiftPaidStatusSnapshot: null,
    }],
    nextPayday: "2026-12-22",
    pondoTransactions: [
      { id: "pondo-in", date: "2026-12-20", type: "in", amount: 50, note: "fund" },
      { id: "pondo-out", date: "2026-12-21", type: "out", amount: 5, note: "use" },
    ],
    savingsGoals: [
      {
        id: "goal-1",
        name: "Travel",
        target: 500,
        kind: "standard",
        openingBalance: 0,
        archived: false,
        transactions: [
          { id: "travel-fund", date: "2026-12-20", type: "contribution", amount: 50 },
          {
            id: "transfer-out",
            transferId: "transfer-1",
            linkedGoalId: "iphone-goal",
            date: "2026-12-21",
            type: "transfer-out",
            amount: 10,
          },
        ],
      },
      {
        id: "iphone-goal",
        name: "iPhone",
        target: 1200,
        kind: "iphone",
        openingBalance: 0,
        archived: false,
        transactions: [
          { id: "iphone-fund", date: "2026-12-20", type: "contribution", amount: 100 },
          {
            id: "transfer-in",
            transferId: "transfer-1",
            linkedGoalId: "goal-1",
            date: "2026-12-21",
            type: "transfer-in",
            amount: 10,
          },
          {
            id: "iphone-financing-link",
            date: "2026-12-22",
            type: "financing-payment",
            amount: 20,
            financingPlanId: "plan-1",
            financingPaymentId: financingPayment.id,
          },
        ],
      },
    ],
    iphoneFinancingPlan: {
      id: "plan-1",
      devicePrice: 1200,
      downPayment: 200,
      months: 3,
      firstDueDate: "2027-01-31",
      interestMode: "zero-interest",
      quotedInstallment: null,
      fees: [{ id: "fee-1", label: "Setup", amount: 5 }],
      payments: [financingPayment],
      savingsBufferAmount: 50,
      incomeOverride: 900,
    },
    thirteenthMonthPriorPay: 25,
    thirteenthMonthPriorPayYear: 2025,
    thirteenthMonthPriorPayByYear: { "2025": 25 },
    preferences: { ...DEFAULT_PACE_DATA.preferences, soundEffects: false, theme: "dark" },
  };
}

test("effective pay rates are selected by shift date and saved basic pay stays with the shift", () => {
  const history = DEFAULT_PACE_DATA.payRateHistory;
  assert.equal(getPayRatesForDate(history, "2026-11-30"), null);
  assert.equal(getPayRatesForDate(history, "2026-12-01").day, 645);
  assert.equal(getPayRatesForDate(history, "2026-12-22").day, 645);
  const withNextRates = addPayRateHistoryEntry(history, {
    effectiveDate: "2027-01-01",
    day: 700,
    night: 745,
    dayOvertime: 100,
  });
  assert.equal(getPayRatesForDate(withNextRates, "2026-12-31").day, 645);
  const nextRates = getPayRatesForDate(withNextRates, "2027-01-01");
  assert.deepEqual(getAppliedRates(nextRates, "day"), {
    appliedRate: 700,
    appliedBasicRate: 700,
    appliedOvertimeRate: 100,
  });
  assert.deepEqual(getAppliedRates(nextRates, "night"), {
    appliedRate: 745,
    appliedBasicRate: 700,
    appliedOvertimeRate: 93.75,
  });

  const shift = {
    shiftType: "night",
    appliedRate: 690,
    appliedBasicRate: 600,
    amount: 690,
  };
  const changedHistoryState = paceReducer(
    { ...initialPaceState, shifts: [shift], payRateHistory: history },
    { type: "pay-rates/save", entry: { effectiveDate: "2027-01-01", day: 700, night: 745, dayOvertime: 100, nightOvertime: 100 } },
  );
  assert.equal(changedHistoryState.shifts[0].amount, 690);
  assert.equal(calculateThirteenthMonthBasicPay([shift]), 600);
  assert.equal(calculateShiftPay("night", 8, { ...PAY_RATES, night: 745 }), 1495);
});

test("v5 migration seeds rate history and theme without changing saved earnings", () => {
  const old = {
    ...DEFAULT_PACE_DATA,
    version: 5,
    shifts: [{
      id: "old-night",
      date: "2026-11-01",
      shiftType: "night",
      amount: 645,
      appliedRate: 645,
      overtimeHours: 0,
      paid: false,
    }],
    preferences: { soundEffects: true, celebrations: true, animations: true },
  };
  delete old.payRateHistory;
  const storage = createStorage(JSON.stringify(old));
  const migrated = readPaceData({ storage });
  assert.equal(migrated.status, "ready");
  assert.equal(migrated.version, CURRENT_VERSION);
  assert.equal(migrated.shifts[0].amount, 645);
  assert.equal(migrated.shifts[0].appliedBasicRate, 600);
  assert.equal(migrated.preferences.theme, "light");
  assert.equal(migrated.payRateHistory[0].day, 645);
  assert.equal(storage.value, JSON.stringify(old));
});

test("full backup exports, resets only Pace data, restores every record type, and rejects invalid imports", () => {
  const fullBackup = makeCompleteBackup();
  const source = createStorage();
  assert.equal(writePaceData(fullBackup, { storage: source }), true);
  const exported = readRawPaceData({ storage: source });
  assert.equal(exported.status, "ready");
  assert.deepEqual(parsePaceBackup(JSON.parse(exported.raw)), { ok: true, data: fullBackup });

  const invalid = { ...fullBackup, preferences: { ...fullBackup.preferences, theme: "sepia" } };
  assert.equal(parsePaceBackup(invalid).ok, false);
  const beforeInvalidImport = source.value;
  assert.equal(replacePaceData(invalid, { storage: source }), false);
  assert.equal(source.value, beforeInvalidImport);

  const anotherApp = "keep-this-value";
  assert.equal(clearPaceData({ storage: source }), true);
  assert.equal(readPaceData({ storage: source }).status, "missing");
  assert.equal(anotherApp, "keep-this-value");
  assert.equal(replacePaceData(JSON.parse(exported.raw), { storage: source }), true);
  assert.deepEqual(readPaceData({ storage: source }), { status: "ready", ...fullBackup });
});

test("older backups migrate and invalid file shapes remain rejected", () => {
  const old = { ...DEFAULT_PACE_DATA, version: 5, preferences: { soundEffects: true, celebrations: true, animations: true } };
  delete old.payRateHistory;
  const migrated = parsePaceBackup(old);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.data.version, CURRENT_VERSION);
  assert.equal(parsePaceBackup([]).ok, false);
});
