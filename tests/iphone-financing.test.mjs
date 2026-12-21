import test from "node:test";
import assert from "node:assert/strict";
import {
  getIPhoneFinancingSummary,
  getIPhoneInstallmentSchedule,
  getIPhoneObligationOutstandingCentavos,
  getOverdueIPhoneInstallments,
  getIPhoneFinancingObligations,
  getLastThreeCompleteMonthAverage,
  getNextIPhonePayment,
  getSavingsAfterNextIPhonePaymentCentavos,
  MAX_FINANCING_MONTHS,
  validateIPhoneFinancingPlan,
} from "../src/lib/iphone-financing.mjs";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";

function makePlan(overrides = {}) {
  return {
    id: "plan-1",
    devicePrice: 100,
    downPayment: 0,
    months: 3,
    firstDueDate: "2026-01-31",
    interestMode: "zero-interest",
    quotedInstallment: null,
    fees: [],
    payments: [],
    savingsBufferAmount: null,
    incomeOverride: null,
    ...overrides,
  };
}

function makeIPhoneGoal(balance = 0) {
  return {
    id: "iphone-goal",
    name: "iPhone",
    target: 1000,
    kind: "iphone",
    openingBalance: 0,
    archived: false,
    transactions: balance > 0
      ? [{ id: "funding", date: "2026-01-01", type: "contribution", amount: balance, createdAt: 1 }]
      : [],
  };
}

test("zero-interest schedules split centavo remainder into final payment and clamp month ends", () => {
  const plan = makePlan({ devicePrice: 100.01 });
  const schedule = getIPhoneInstallmentSchedule(plan);
  assert.deepEqual(schedule, [
    { installmentNumber: 1, dueDate: "2026-01-31", amount: 33.33 },
    { installmentNumber: 2, dueDate: "2026-02-28", amount: 33.33 },
    { installmentNumber: 3, dueDate: "2026-03-31", amount: 33.35 },
  ]);
  assert.equal(schedule.reduce((total, item) => total + Math.round(item.amount * 100), 0), 10001);
  assert.equal(getIPhoneInstallmentSchedule(makePlan({
    months: 4,
    devicePrice: 40,
    firstDueDate: "2026-01-31",
  })).map((item) => item.dueDate).join(","), "2026-01-31,2026-02-28,2026-03-31,2026-04-30");
});

test("quoted installments remain exactly user-entered and financing cost includes fees", () => {
  const plan = makePlan({
    devicePrice: 1000,
    downPayment: 200,
    months: 4,
    interestMode: "quoted",
    quotedInstallment: 225.25,
    fees: [{ id: "fee", label: "Processing", amount: 15.5 }],
  });
  assert.deepEqual(getIPhoneInstallmentSchedule(plan).map((item) => item.amount), [225.25, 225.25, 225.25, 225.25]);
  assert.equal(getIPhoneFinancingSummary(plan).totalFinancingCost, 116.5);
  assert.equal(validateIPhoneFinancingPlan(plan, []), true);
});

test("plan limits reject guessed, malformed, out-of-range, and overpayment data", () => {
  assert.equal(getIPhoneInstallmentSchedule(makePlan({ interestMode: "" })).length, 0);
  assert.equal(getIPhoneInstallmentSchedule(makePlan({ months: MAX_FINANCING_MONTHS + 1 })).length, 0);
  assert.equal(validateIPhoneFinancingPlan(makePlan({ devicePrice: 0 }), []), false);
  assert.equal(validateIPhoneFinancingPlan(makePlan({ downPayment: 101 }), []), false);
  assert.equal(validateIPhoneFinancingPlan(makePlan({
    interestMode: "quoted",
    quotedInstallment: null,
  }), []), false);
  assert.equal(validateIPhoneFinancingPlan(makePlan({
    fees: Array.from({ length: 21 }, (_, index) => ({ id: `fee-${index}`, label: "Fee", amount: 1 })),
  }), []), false);
  assert.equal(validateIPhoneFinancingPlan(makePlan({
    payments: [
      { id: "p1", type: "installment", installmentNumber: 1, date: "2026-01-31", amount: 33.34 },
    ],
  }), []), false);
});

test("partial payments report outstanding and overdue installment portions", () => {
  const plan = makePlan({
    payments: [{
      id: "partial",
      type: "installment",
      installmentNumber: 1,
      date: "2026-02-01",
      amount: 10,
    }],
  });
  const first = getIPhoneFinancingObligations(plan).find((item) => item.installmentNumber === 1);
  assert.equal(getIPhoneObligationOutstandingCentavos(plan, first), 2333);
  assert.deepEqual(getOverdueIPhoneInstallments(plan, "2026-03-01").map((item) => ({
    number: item.installmentNumber,
    outstanding: item.outstandingCentavos,
  })), [
    { number: 1, outstanding: 2333 },
    { number: 2, outstanding: 3333 },
  ]);
  assert.equal(getNextIPhonePayment(plan).installmentNumber, 1);
});

test("savings buffer projection counts each active goal once and excludes archived balances", () => {
  const plan = makePlan({
    downPayment: 20,
    payments: [{
      id: "down-part",
      type: "down-payment",
      installmentNumber: null,
      date: "2026-01-02",
      amount: 5,
    }],
  });
  const goals = [
    makeIPhoneGoal(100),
    {
      id: "standard",
      name: "Trip",
      target: 500,
      kind: "standard",
      openingBalance: 50,
      archived: false,
      transactions: [],
    },
    {
      id: "archived",
      name: "Closed",
      target: 50,
      kind: "standard",
      openingBalance: 0,
      archived: true,
      transactions: [],
    },
  ];
  const projection = getSavingsAfterNextIPhonePaymentCentavos(goals, plan);
  assert.equal(projection.savingsCentavos, 15000);
  assert.equal(projection.remainingCentavos, 13500);
  assert.equal(projection.nextPayment.type, "down-payment");
});

test("three-month income average uses complete months and reports missing data", () => {
  const shifts = [
    { date: "2026-09-01", amount: 600 },
    { date: "2026-10-12", amount: 645 },
    { date: "2026-11-30", amount: 600.01 },
    { date: "2026-12-01", amount: 1000 },
  ];
  const average = getLastThreeCompleteMonthAverage(shifts, "2026-12-22");
  assert.deepEqual(average.monthKeys, ["2026-09", "2026-10", "2026-11"]);
  assert.equal(average.available, true);
  assert.equal(average.average, 615);
  assert.equal(getLastThreeCompleteMonthAverage(shifts.slice(1), "2026-12-22").available, false);
  assert.equal(getLastThreeCompleteMonthAverage(shifts, "2026-01-15").monthKeys.join(","), "2025-10,2025-11,2025-12");
});

test("linked savings payment and financing record save and undo atomically", () => {
  let state = paceReducer(initialPaceState, {
    type: "savings-goals/save",
    goal: makeIPhoneGoal(100),
  });
  const plan = makePlan({
    downPayment: 40,
    payments: [],
  });
  state = paceReducer(state, { type: "iphone-financing/save-plan", plan });
  assert.notEqual(state.iphoneFinancingPlan, null);

  const payment = {
    id: "payment-1",
    type: "down-payment",
    installmentNumber: null,
    date: "2026-01-02",
    amount: 25,
    note: "deposit",
    createdAt: 2,
  };
  const added = paceReducer(state, {
    type: "iphone-financing/payment-add",
    payment,
    fromSavings: true,
  });
  assert.equal(added.iphoneFinancingPlan.payments.length, 1);
  assert.equal(added.savingsGoals[0].transactions.length, 2);
  assert.equal(added.savingsGoals[0].transactions[0].type, "financing-payment");
  assert.equal(added.savingsGoals[0].transactions[0].amount, 25);

  const editedPlan = paceReducer(added, {
    type: "iphone-financing/save-plan",
    plan: { ...added.iphoneFinancingPlan, devicePrice: 200 },
  });
  assert.equal(editedPlan, added);
  const settings = paceReducer(added, {
    type: "iphone-financing/save-settings",
    savingsBufferAmount: 50,
    incomeOverride: 700,
  });
  assert.equal(settings.iphoneFinancingPlan.payments.length, 1);
  assert.equal(settings.iphoneFinancingPlan.savingsBufferAmount, 50);
  assert.equal(settings.iphoneFinancingPlan.incomeOverride, 700);

  const undone = paceReducer(added, {
    type: "iphone-financing/payment-undo",
    paymentId: "payment-1",
  });
  assert.equal(undone.iphoneFinancingPlan.payments.length, 0);
  assert.equal(undone.savingsGoals[0].transactions.length, 1);
});

test("linked payment fails without sufficient iPhone savings and leaves both records unchanged", () => {
  let state = paceReducer(initialPaceState, {
    type: "savings-goals/save",
    goal: makeIPhoneGoal(10),
  });
  state = paceReducer(state, { type: "iphone-financing/save-plan", plan: makePlan({ downPayment: 20 }) });
  const rejected = paceReducer(state, {
    type: "iphone-financing/payment-add",
    payment: {
      id: "too-large",
      type: "down-payment",
      installmentNumber: null,
      date: "2026-01-02",
      amount: 20,
      createdAt: 2,
    },
    fromSavings: true,
  });
  assert.equal(rejected, state);
  assert.equal(rejected.iphoneFinancingPlan.payments.length, 0);
  assert.equal(rejected.savingsGoals[0].transactions.length, 1);
});
