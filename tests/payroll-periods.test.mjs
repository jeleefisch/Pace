import test from "node:test";
import assert from "node:assert/strict";
import { calculatePayoutEstimate } from "../src/lib/pace-calculations.mjs";
import { deriveDashboardData } from "../src/lib/dashboard-data.js";
import {
  getDefaultPayrollShiftIds,
  getPayrollPeriodFinancials,
  toCentavos,
} from "../src/lib/payroll-periods.mjs";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";
import {
  CURRENT_VERSION,
  DEFAULT_PACE_DATA,
  PACE_STORAGE_KEY,
  parsePaceBackup,
  readPaceData,
  readRawPaceData,
  replacePaceData,
} from "../src/lib/pace-storage.js";

function makeShift(id, amount, date = "2026-12-10", paid = false) {
  return { id, date, shiftType: "day", amount, paid };
}

function makePeriod(id, shiftIds, overrides = {}) {
  return {
    id,
    startDate: "2026-12-01",
    endDate: "2026-12-15",
    payday: "2026-12-20",
    shiftIds,
    payments: [],
    shiftPaidStatusSnapshot: null,
    ...overrides,
  };
}

function createStorage(value) {
  let stored = value;
  let writes = 0;
  return {
    getItem(key) {
      assert.equal(key, PACE_STORAGE_KEY);
      return stored;
    },
    setItem(key, next) {
      assert.equal(key, PACE_STORAGE_KEY);
      stored = next;
      writes += 1;
    },
    get value() {
      return stored;
    },
    get writes() {
      return writes;
    },
  };
}

test("period assignment defaults to in-range unpaid shifts not already assigned", () => {
  const shifts = [
    makeShift("in-range", 600, "2026-12-01"),
    makeShift("paid", 600, "2026-12-10", true),
    makeShift("outside", 600, "2026-12-16"),
    makeShift("assigned", 600, "2026-12-10"),
  ];
  assert.deepEqual(
    getDefaultPayrollShiftIds(shifts, [makePeriod("existing", ["assigned"])], "2026-12-01", "2026-12-15"),
    ["in-range"],
  );

  const existingPeriod = makePeriod("existing", ["assigned"]);
  const state = { ...initialPaceState, shifts, payrollPeriods: [existingPeriod] };
  const created = paceReducer(state, {
    type: "payroll-periods/create",
    period: {
      id: "created",
      startDate: "2026-12-01",
      endDate: "2026-12-15",
      payday: "2026-12-20",
    },
  });
  assert.deepEqual(created.payrollPeriods[0].shiftIds, ["in-range"]);
  const updated = paceReducer(created, {
    type: "payroll-periods/add-shift",
    periodId: "created",
    shiftId: "outside",
  });
  assert.deepEqual(updated.payrollPeriods[0].shiftIds, ["in-range", "outside"]);
  assert.equal(paceReducer(updated, {
    type: "payroll-periods/add-shift",
    periodId: "created",
    shiftId: "assigned",
  }), updated);
});

test("unpaid payroll periods can be edited and deleted", () => {
  const shift = makeShift("editable-shift", 600, "2026-12-10");
  const created = paceReducer(
    { ...initialPaceState, shifts: [shift] },
    {
      type: "payroll-periods/create",
      period: {
        id: "editable-period",
        startDate: "2026-12-01",
        endDate: "2026-12-15",
        payday: "2026-12-20",
      },
    },
  );
  const updated = paceReducer(created, {
    type: "payroll-periods/update",
    period: {
      id: "editable-period",
      startDate: "2026-12-01",
      endDate: "2026-12-16",
      payday: "2026-12-22",
    },
  });
  assert.equal(updated.payrollPeriods[0].endDate, "2026-12-16");
  assert.equal(updated.payrollPeriods[0].payday, "2026-12-22");
  assert.deepEqual(updated.payrollPeriods[0].shiftIds, [shift.id]);

  const deleted = paceReducer(updated, { type: "payroll-periods/delete", id: "editable-period" });
  assert.deepEqual(deleted.payrollPeriods, []);
  assert.deepEqual(deleted.shifts, [shift]);
});

test("period expected totals use integer centavos and report each payment status", () => {
  const shifts = [makeShift("a", 0.1), makeShift("b", 0.2)];
  const base = makePeriod("period", ["a", "b"]);
  const notReceived = getPayrollPeriodFinancials(base, shifts);
  assert.equal(notReceived.expectedCentavos, 30);
  assert.equal(notReceived.status, "not-received");

  const partial = getPayrollPeriodFinancials({
    ...base,
    payments: [{ id: "p1", date: "2026-12-10", amount: 0.1, deductions: [] }],
  }, shifts);
  assert.equal(partial.outstandingCentavos, 20);
  assert.equal(partial.status, "partly-received");

  const received = getPayrollPeriodFinancials({
    ...base,
    payments: [{ id: "p1", date: "2026-12-10", amount: 0.3, deductions: [] }],
  }, shifts);
  assert.equal(received.outstandingCentavos, 0);
  assert.equal(received.status, "received");

  const overpaid = getPayrollPeriodFinancials({
    ...base,
    payments: [{ id: "p1", date: "2026-12-10", amount: 0.4, deductions: [] }],
  }, shifts);
  assert.equal(overpaid.status, "received");
  assert.equal(overpaid.overpaymentCentavos, 10);
  assert.equal(toCentavos(overpaid.received), 40);
});

test("undoing the payment that completed a period restores prior shift Paid states", () => {
  const shift = makeShift("shift-1", 1000);
  const period = makePeriod("period-1", [shift.id], {
    payments: [{ id: "partial", date: "2026-12-10", amount: 600, deductions: [] }],
  });
  const state = { ...initialPaceState, shifts: [shift], payrollPeriods: [period] };
  const received = paceReducer(state, {
    type: "payroll-periods/payment-add",
    periodId: period.id,
    payment: { id: "final", date: "2026-12-11", amount: 400, deductions: [] },
  });
  assert.equal(received.shifts[0].paid, true);
  assert.deepEqual(received.pondoTransactions, state.pondoTransactions);
  assert.deepEqual(received.savingsGoals, state.savingsGoals);
  assert.equal(getPayrollPeriodFinancials(received.payrollPeriods[0], received.shifts).status, "received");

  const undone = paceReducer(received, {
    type: "payroll-periods/payment-delete",
    periodId: period.id,
    paymentId: "final",
  });
  assert.equal(undone.shifts[0].paid, false);
  assert.equal(undone.payrollPeriods[0].shiftPaidStatusSnapshot, null);
  assert.equal(getPayrollPeriodFinancials(undone.payrollPeriods[0], undone.shifts).status, "partly-received");
});

test("payout estimate subtracts partial-period payments and deductions without double-counting", () => {
  const shifts = [makeShift("period-shift", 600), makeShift("other-shift", 645, "2026-12-16")];
  const period = makePeriod("partial", ["period-shift"], {
    payments: [{
      id: "payment-1",
      date: "2026-12-12",
      amount: 100,
      deductions: [{ id: "deduction-1", label: "Manual deduction", amount: 25 }],
    }],
  });
  assert.equal(calculatePayoutEstimate(shifts, [period]), 1120);
  assert.equal(deriveDashboardData(shifts, new Date(2026, 11, 12, 12), [period]).pendingSalary, 1120);
  assert.equal(calculatePayoutEstimate(shifts, []), 1245);

  const completed = paceReducer(
    { ...initialPaceState, shifts, payrollPeriods: [makePeriod("complete", ["period-shift"])] },
    {
      type: "payroll-periods/payment-add",
      periodId: "complete",
      payment: { id: "full", date: "2026-12-12", amount: 600, deductions: [] },
    },
  );
  assert.equal(completed.shifts.find((shift) => shift.id === "period-shift").paid, true);
  assert.equal(calculatePayoutEstimate(completed.shifts, completed.payrollPeriods), 645);
});

test("period dates, assignments, and included shifts cannot be changed while payments exist", () => {
  const shift = makeShift("shift-1", 600);
  const period = makePeriod("period-1", [shift.id], {
    payments: [{ id: "payment-1", date: "2026-12-10", amount: 100, deductions: [] }],
  });
  const state = { ...initialPaceState, shifts: [shift], payrollPeriods: [period] };
  assert.equal(paceReducer(state, { type: "payroll-periods/delete", id: period.id }), state);
  assert.equal(paceReducer(state, { type: "payroll-periods/remove-shift", periodId: period.id, shiftId: shift.id }), state);
  assert.equal(paceReducer(state, { type: "shifts/delete", id: shift.id }), state);
  assert.equal(paceReducer(state, { type: "shifts/update", shift: { ...shift, amount: 700 } }), state);
  assert.equal(paceReducer(state, {
    type: "payroll-periods/update",
    period: { ...period, endDate: "2026-12-18" },
  }), state);
});

test("v1 migration preserves existing records and older backups import with empty periods", () => {
  const legacyData = {
    ...DEFAULT_PACE_DATA,
    version: 1,
    shifts: [makeShift("legacy", 600)],
  };
  delete legacyData.payrollPeriods;
  const storage = createStorage(JSON.stringify(legacyData));
  const loaded = readPaceData({ storage });
  assert.equal(loaded.status, "ready");
  assert.equal(loaded.version, CURRENT_VERSION);
  assert.equal(loaded.shifts[0].amount, legacyData.shifts[0].amount);
  assert.equal(loaded.shifts[0].appliedBasicRate, 645);
  assert.deepEqual(loaded.payrollPeriods, []);
  assert.equal(storage.writes, 0);

  const imported = parsePaceBackup(legacyData);
  assert.equal(imported.ok, true);
  assert.equal(imported.data.version, CURRENT_VERSION);
  assert.deepEqual(imported.data.payrollPeriods, []);
  assert.equal(imported.data.shifts[0].amount, legacyData.shifts[0].amount);
  assert.equal(imported.data.shifts[0].appliedBasicRate, 645);

  const legacyDestination = createStorage(null);
  assert.equal(replacePaceData(legacyData, { storage: legacyDestination }), true);
  assert.deepEqual(readPaceData({ storage: legacyDestination }).payrollPeriods, []);
});

test("backup import and export preserve payroll periods and payment history", () => {
  const shift = makeShift("period-shift", 600);
  const period = makePeriod("period-1", [shift.id], {
    payments: [{
      id: "payment-1",
      date: "2026-12-12",
      amount: 250,
      deductions: [{ id: "deduction-1", label: "Manual item", amount: 25 }],
    }],
  });
  const data = { ...DEFAULT_PACE_DATA, shifts: [shift], payrollPeriods: [period] };
  const source = createStorage(null);
  assert.equal(replacePaceData(data, { storage: source }), true);
  const rawExport = readRawPaceData({ storage: source });
  assert.equal(rawExport.status, "ready");
  assert.deepEqual(JSON.parse(rawExport.raw).payrollPeriods, [period]);

  const destination = createStorage(null);
  assert.equal(replacePaceData(JSON.parse(rawExport.raw), { storage: destination }), true);
  assert.deepEqual(readPaceData({ storage: destination }).payrollPeriods, [period]);

  const duplicateAssignment = parsePaceBackup({
    ...DEFAULT_PACE_DATA,
    shifts: [shift],
    payrollPeriods: [
      makePeriod("period-a", [shift.id]),
      makePeriod("period-b", [shift.id]),
    ],
  });
  assert.equal(duplicateAssignment.ok, false);
});
