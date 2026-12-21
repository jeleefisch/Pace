import test from "node:test";
import assert from "node:assert/strict";
import {
  calculatePondoTotals,
  getPondoHistory,
  getSavingsGoalBalance,
  getSavingsGoalHistory,
  validatePondoTransactions,
  validateSavingsGoals,
} from "../src/lib/savings-ledger.mjs";
import { calculateSavingsTotals } from "../src/lib/pace-calculations.mjs";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";

function goal(id, {
  kind = "standard",
  openingBalance = 0,
  archived = false,
  transactions = [],
} = {}) {
  return { id, kind, name: id, target: 1000, openingBalance, archived, transactions };
}

function transaction(id, date, type, amount, createdAt = 0) {
  return { id, date, type, amount, createdAt };
}

test("savings balances use centavos and reject invalid limits and precision", () => {
  const cents = goal("cents", {
    transactions: [
      transaction("deposit-1", "2026-01-01", "contribution", 0.1, 1),
      transaction("deposit-2", "2026-01-02", "contribution", 0.2, 2),
    ],
  });
  assert.equal(getSavingsGoalBalance(cents), 0.3);
  assert.equal(validateSavingsGoals([cents]), true);
  assert.equal(validateSavingsGoals([goal("large", {
    transactions: [transaction("large-deposit", "2026-01-01", "contribution", 100_000_000)],
  })]), true);
  assert.equal(validateSavingsGoals([goal("too-large", {
    transactions: [transaction("large-deposit", "2026-01-01", "contribution", 100_000_000.01)],
  })]), false);
  assert.equal(validateSavingsGoals([goal("fractional-cent", {
    transactions: [transaction("deposit", "2026-01-01", "contribution", 1.001)],
  })]), false);
});

test("chronological edits and imports cannot create a negative intermediate balance", () => {
  const outOfOrder = goal("out-of-order", {
    transactions: [
      transaction("withdrawal", "2026-01-01", "withdrawal", 50, 1),
      transaction("contribution", "2026-01-02", "contribution", 100, 2),
    ],
  });
  assert.equal(getSavingsGoalBalance(outOfOrder), 50);
  assert.equal(validateSavingsGoals([outOfOrder]), false);

  const state = paceReducer(initialPaceState, {
    type: "savings-goals/save",
    goal: goal("funded", {
      transactions: [
        transaction("funding", "2026-01-01", "contribution", 100, 1),
        transaction("withdrawal", "2026-01-02", "withdrawal", 80, 2),
      ],
    }),
  });
  assert.equal(paceReducer(state, {
    type: "savings-transactions/upsert",
    goalId: "funded",
    transaction: transaction("funding", "2026-01-01", "contribution", 50, 1),
  }), state);
  assert.equal(paceReducer(state, {
    type: "savings-transactions/delete",
    goalId: "funded",
    id: "funding",
  }), state);
  const invalidEdit = paceReducer(state, {
    type: "savings-transactions/upsert",
    goalId: "funded",
    transaction: transaction("withdrawal", "2025-12-31", "withdrawal", 1),
  });
  assert.equal(invalidEdit, state);

  let pondoState = paceReducer(initialPaceState, {
    type: "pondo/upsert",
    item: { id: "pondo-in", date: "2026-01-01", type: "in", amount: 100 },
  });
  pondoState = paceReducer(pondoState, {
    type: "pondo/upsert",
    item: { id: "pondo-out", date: "2026-01-02", type: "out", amount: 80 },
  });
  assert.equal(paceReducer(pondoState, {
    type: "pondo/upsert",
    item: { id: "pondo-in", date: "2026-01-01", type: "in", amount: 50 },
  }), pondoState);
});

test("goal history includes opening balances and centavo running totals", () => {
  const funded = goal("funded", {
    openingBalance: 0.1,
    transactions: [
      transaction("deposit", "2026-01-02", "contribution", 0.2, 2),
      transaction("withdrawal", "2026-01-03", "withdrawal", 0.05, 3),
    ],
  });
  assert.deepEqual(getSavingsGoalHistory(funded).map(({ type, amount, runningBalance }) => ({
    type,
    amount,
    runningBalance,
  })), [
    { type: "withdrawal", amount: 0.05, runningBalance: 0.25 },
    { type: "contribution", amount: 0.2, runningBalance: 0.3 },
    { type: "opening", amount: 0.1, runningBalance: 0.1 },
  ]);
  assert.deepEqual(calculateSavingsTotals([
    goal("iphone", { kind: "iphone", openingBalance: 0.1, transactions: [transaction("deposit", "2026-01-01", "contribution", 0.2)] }),
  ]), { saved: 0.3, target: 1000 });
});

test("Pondo history, totals, edits, and deletes preserve nonnegative chronological balances", () => {
  const transactions = [
    transaction("deposit", "2026-01-01", "in", 0.3, 1),
    transaction("spend", "2026-01-02", "out", 0.1, 2),
  ];
  assert.equal(validatePondoTransactions(transactions), true);
  assert.deepEqual(calculatePondoTotals(transactions), { moneyIn: 0.3, moneyOut: 0.1 });
  assert.equal(getPondoHistory(transactions)[0].runningBalance, 0.2);
  assert.equal(validatePondoTransactions([
    ...transactions,
    transaction("earlier-spend", "2025-12-31", "out", 0.01),
  ]), false);
});

test("transfers are linked, atomic, and conserve total savings", () => {
  const source = goal("source", {
    transactions: [transaction("source-funding", "2026-01-01", "contribution", 100, 1)],
  });
  const destination = goal("destination");
  let state = paceReducer(initialPaceState, { type: "savings-goals/save", goal: source });
  state = paceReducer(state, { type: "savings-goals/save", goal: destination });
  const before = calculateSavingsTotals(state.savingsGoals);
  state = paceReducer(state, {
    type: "savings-transfers/create",
    transfer: {
      id: "transfer-1",
      fromGoalId: "source",
      toGoalId: "destination",
      date: "2026-01-02",
      amount: 40.1,
      note: "reallocate",
    },
  });
  assert.equal(validateSavingsGoals(state.savingsGoals), true);
  assert.deepEqual(calculateSavingsTotals(state.savingsGoals), before);
  assert.equal(getSavingsGoalBalance(state.savingsGoals.find((item) => item.id === "source")), 59.9);
  assert.equal(getSavingsGoalBalance(state.savingsGoals.find((item) => item.id === "destination")), 40.1);

  const undone = paceReducer(state, { type: "savings-transfers/delete", transferId: "transfer-1" });
  assert.equal(validateSavingsGoals(undone.savingsGoals), true);
  assert.deepEqual(calculateSavingsTotals(undone.savingsGoals), before);
  assert.equal(undone.savingsGoals.find((item) => item.id === "source").transactions.length, 1);
  assert.equal(undone.savingsGoals.find((item) => item.id === "destination").transactions.length, 0);
});

test("transfer validation requires a matching pair and undo cannot make a balance negative", () => {
  const orphaned = goal("source", {
    transactions: [{
      ...transaction("transfer-out", "2026-01-02", "transfer-out", 25),
      transferId: "transfer",
      linkedGoalId: "destination",
    }],
  });
  assert.equal(validateSavingsGoals([orphaned, goal("destination")]), false);

  let state = paceReducer(initialPaceState, {
    type: "savings-goals/save",
    goal: goal("source", { transactions: [transaction("funding", "2026-01-01", "contribution", 25)] }),
  });
  state = paceReducer(state, { type: "savings-goals/save", goal: goal("destination") });
  state = paceReducer(state, {
    type: "savings-transfers/create",
    transfer: { id: "transfer", fromGoalId: "source", toGoalId: "destination", date: "2026-01-02", amount: 25 },
  });
  state = paceReducer(state, {
    type: "savings-transactions/upsert",
    goalId: "destination",
    transaction: transaction("later-withdrawal", "2026-01-03", "withdrawal", 25),
  });
  assert.equal(state.savingsGoals.find((item) => item.id === "destination").transactions.length, 2);
  assert.equal(paceReducer(state, { type: "savings-transfers/delete", transferId: "transfer" }), state);
});

test("archiving requires zero balance and retains history for restoration", () => {
  let state = paceReducer(initialPaceState, {
    type: "savings-goals/save",
    goal: goal("goal", { transactions: [transaction("deposit", "2026-01-01", "contribution", 10)] }),
  });
  assert.equal(paceReducer(state, { type: "savings-goals/delete", id: "goal" }), state);
  state = paceReducer(state, {
    type: "savings-transactions/upsert",
    goalId: "goal",
    transaction: transaction("withdrawal", "2026-01-02", "withdrawal", 10),
  });
  const archived = paceReducer(state, { type: "savings-goals/delete", id: "goal" });
  assert.equal(archived.savingsGoals[0].archived, true);
  assert.equal(archived.savingsGoals[0].transactions.length, 2);
  assert.deepEqual(calculateSavingsTotals(archived.savingsGoals), { saved: 0, target: 0 });
  const restored = paceReducer(archived, { type: "savings-goals/restore", id: "goal" });
  assert.equal(restored.savingsGoals[0].archived, false);
  assert.equal(restored.savingsGoals[0].transactions.length, 2);
});
