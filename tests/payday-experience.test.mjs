import test from "node:test";
import assert from "node:assert/strict";
import { calculatePayrollPeriodPayBreakdown } from "../src/lib/pace-calculations.mjs";
import { getPaydaySuggestions, getPayrollPeriodFinancials } from "../src/lib/payroll-periods.mjs";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";

function makePeriod(overrides = {}) {
  return {
    id: "period-1",
    startDate: "2026-12-01",
    endDate: "2026-12-14",
    payday: "2026-12-15",
    shiftIds: ["day", "night"],
    payments: [],
    shiftPaidStatusSnapshot: null,
    ...overrides,
  };
}

test("14-day payday suggestions honor the configured cycle and do not infer period cutoffs", () => {
  assert.deepEqual(
    getPaydaySuggestions("2026-12-01", new Date(2026, 11, 10, 12), 3),
    ["2026-12-15", "2026-12-29", "2027-01-12"],
  );
  assert.deepEqual(
    getPaydaySuggestions("2026-12-01", new Date(2026, 11, 15, 12), 2),
    ["2026-12-15", "2026-12-29"],
  );
  assert.deepEqual(getPaydaySuggestions("", new Date(2026, 11, 10), 3), []);
});

test("payslip breakdown uses saved rates, reconciles to saved shift totals, and flags untracked night OT differential", () => {
  const shifts = [
    {
      id: "day",
      shiftType: "day",
      amount: 832.5,
      appliedRate: 645,
      appliedBasicRate: 645,
      overtimeHours: 2,
      appliedOvertimeRate: 93.75,
    },
    {
      id: "night",
      shiftType: "night",
      amount: 790,
      appliedRate: 690,
      appliedBasicRate: 645,
      overtimeHours: 1,
      appliedOvertimeRate: 100,
    },
    { id: "legacy", amount: 600 },
  ];
  const breakdown = calculatePayrollPeriodPayBreakdown(
    makePeriod({ shiftIds: ["day", "night", "legacy"] }),
    shifts,
  );
  assert.equal(breakdown.basicPay, 1290);
  assert.equal(breakdown.overtimePay, 287.5);
  assert.equal(breakdown.nightDifferential, 45);
  assert.equal(breakdown.nightDifferentialOvertime, null);
  assert.equal(breakdown.otherEarnings, 600);
  assert.equal(breakdown.expected, 2222.5);
});

test("actual payments can be edited without duplicates and period status and shift paid state stay synchronized", () => {
  const shift = { id: "shift-1", date: "2026-12-12", shiftType: "day", amount: 1000, paid: false };
  const period = makePeriod({ shiftIds: [shift.id] });
  const original = { ...initialPaceState, shifts: [shift], payrollPeriods: [period] };
  const received = paceReducer(original, {
    type: "payroll-periods/payment-add",
    periodId: period.id,
    payment: { id: "payment-1", date: "2026-12-15", amount: 900, deductions: [] },
  });
  assert.equal(getPayrollPeriodFinancials(received.payrollPeriods[0], received.shifts).status, "partly-received");
  assert.equal(getPayrollPeriodFinancials(received.payrollPeriods[0], received.shifts).difference, -100);
  assert.equal(received.shifts[0].paid, false);

  const edited = paceReducer(received, {
    type: "payroll-periods/payment-update",
    periodId: period.id,
    payment: { id: "payment-1", date: "2026-12-15", amount: 1000, deductions: [] },
  });
  assert.equal(edited.payrollPeriods[0].payments.length, 1);
  assert.equal(edited.payrollPeriods[0].payments[0].amount, 1000);
  assert.equal(getPayrollPeriodFinancials(edited.payrollPeriods[0], edited.shifts).difference, 0);
  assert.equal(getPayrollPeriodFinancials(edited.payrollPeriods[0], edited.shifts).status, "received");
  assert.equal(edited.shifts[0].paid, true);

  const lowered = paceReducer(edited, {
    type: "payroll-periods/payment-update",
    periodId: period.id,
    payment: { id: "payment-1", date: "2026-12-15", amount: 800, deductions: [] },
  });
  assert.equal(getPayrollPeriodFinancials(lowered.payrollPeriods[0], lowered.shifts).difference, -200);
  assert.equal(getPayrollPeriodFinancials(lowered.payrollPeriods[0], lowered.shifts).status, "partly-received");
  assert.equal(lowered.shifts[0].paid, false);
});
