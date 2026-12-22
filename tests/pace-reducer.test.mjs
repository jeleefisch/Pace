import test from "node:test";
import assert from "node:assert/strict";
import { calculateSavingsTotals } from "../src/lib/pace-calculations.mjs";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";

const contribution = (id, amount) => ({
  id,
  date: "2026-12-21",
  type: "contribution",
  amount,
});

function makeGoal(id, kind = "standard", transactions = [contribution(`${id}-contribution`, 100)]) {
  return { id, kind, name: id, target: 1000, openingBalance: 0, archived: false, transactions };
}

test("reducer handles load, storage status, and shift actions without mutating prior state", () => {
  const original = {
    ...initialPaceState,
    shifts: [{ id: "shift-1", shiftType: "day", overtimeHours: 0, paid: false }],
  };
  const snapshot = structuredClone(original);
  const loaded = paceReducer(original, {
    type: "load/complete",
    data: { shifts: original.shifts },
    status: "ready",
  });
  assert.equal(loaded.storageStatus, "ready");
  assert.deepEqual(original, snapshot);

  const added = paceReducer(loaded, {
    type: "shifts/add",
    shift: { id: "shift-2", shiftType: "day", overtimeHours: 0, paid: false },
  });
  const updated = paceReducer(added, {
    type: "shifts/update",
    shift: { id: "shift-2", shiftType: "day", overtimeHours: 0, paid: true },
  });
  const paid = paceReducer(updated, { type: "shifts/set-paid", id: "shift-1", paid: true });
  const deleted = paceReducer(paid, { type: "shifts/delete", id: "shift-2" });
  assert.deepEqual(deleted.shifts, [{ id: "shift-1", shiftType: "day", overtimeHours: 0, paid: true }]);
  assert.notEqual(deleted.shifts, original.shifts);

  const status = paceReducer(deleted, { type: "storage/status", status: "unavailable", reason: "write-blocked" });
  assert.equal(status.storageReason, "write-blocked");
});

test("undoing a deleted shift restores its unpaid payroll-period assignment", () => {
  const shift = {
    id: "shift-1",
    date: "2026-12-10",
    shiftType: "day",
    amount: 600,
    appliedRate: 600,
    appliedBasicRate: 600,
    overtimeHours: 0,
    appliedOvertimeRate: 93.75,
    paid: false,
  };
  const period = {
    id: "period-1",
    startDate: "2026-12-01",
    endDate: "2026-12-15",
    payday: "2026-12-20",
    shiftIds: [shift.id],
    payments: [],
    shiftPaidStatusSnapshot: null,
  };
  const original = { ...initialPaceState, shifts: [shift], payrollPeriods: [period] };
  const deleted = paceReducer(original, { type: "shifts/delete", id: shift.id });
  assert.deepEqual(deleted.payrollPeriods[0].shiftIds, []);

  const restored = paceReducer(deleted, {
    type: "shifts/restore",
    shift,
    periodId: period.id,
  });
  assert.deepEqual(restored.shifts[0], shift);
  assert.deepEqual(restored.payrollPeriods[0].shiftIds, [shift.id]);
  assert.deepEqual(original.payrollPeriods[0].shiftIds, [shift.id]);
});

test("reducer saves valid paydays and preferences and rejects invalid values", () => {
  const payday = paceReducer(initialPaceState, { type: "payday/save", value: "2026-12-21" });
  assert.equal(payday.nextPayday, "2026-12-21");
  assert.equal(paceReducer(payday, { type: "payday/save", value: "2026-02-30" }), payday);

  const preferences = { soundEffects: false, celebrations: true, animations: false, theme: "dark" };
  const updated = paceReducer(payday, { type: "preferences/save", preferences });
  assert.deepEqual(updated.preferences, preferences);
  assert.notEqual(updated.preferences, preferences);
  assert.equal(paceReducer(updated, { type: "preferences/save", preferences: { soundEffects: 1 } }), updated);
  const saved2025 = paceReducer(updated, { type: "thirteenth-month/save", amount: 1200, year: 2025 });
  const saved2026 = paceReducer(saved2025, { type: "thirteenth-month/save", amount: 500, year: 2026 });
  assert.equal(saved2025.thirteenthMonthPriorPayByYear["2025"], 1200);
  assert.deepEqual(saved2026.thirteenthMonthPriorPayByYear, { "2025": 1200, "2026": 500 });
  assert.deepEqual(initialPaceState.thirteenthMonthPriorPayByYear, {});
  assert.equal(paceReducer(updated, { type: "thirteenth-month/save", amount: 1200, year: 2025 }).thirteenthMonthPriorPay, 1200);
  assert.equal(paceReducer(updated, { type: "thirteenth-month/save", amount: -1, year: 2025 }), updated);
});

test("Pondo reducer actions preserve nonnegative balances", () => {
  const funded = paceReducer(initialPaceState, {
    type: "pondo/upsert",
    item: { id: "in", date: "2026-12-20", type: "in", amount: 100 },
  });
  const spent = paceReducer(funded, {
    type: "pondo/upsert",
    item: { id: "out", date: "2026-12-21", type: "out", amount: 60 },
  });
  assert.equal(spent.pondoTransactions.reduce((sum, item) => sum + (item.type === "in" ? item.amount : -item.amount), 0), 40);
  assert.equal(paceReducer(spent, {
    type: "pondo/upsert",
    item: { id: "too-much", type: "out", amount: 41 },
  }), spent);
  assert.equal(paceReducer(spent, { type: "pondo/delete", id: "in" }), spent);

  const edited = paceReducer(spent, {
    type: "pondo/upsert",
    item: { id: "out", date: "2026-12-21", type: "out", amount: 50 },
  });
  assert.equal(edited.pondoTransactions.find((item) => item.id === "out").amount, 50);
  assert.equal(edited.pondoTransactions.reduce((sum, item) => sum + (item.type === "in" ? item.amount : -item.amount), 0), 50);

  const deleted = paceReducer(edited, { type: "pondo/delete", id: "out" });
  assert.equal(deleted.pondoTransactions.length, 1);
  assert.equal(deleted.pondoTransactions[0].id, "in");
});

test("savings reducer actions prevent negative balances and keep one iPhone goal", () => {
  const goal = makeGoal("iphone", "iphone");
  const saved = paceReducer(initialPaceState, { type: "savings-goals/save", goal });
  const duplicate = paceReducer(saved, { type: "savings-goals/save", goal: makeGoal("iphone-2", "iphone") });
  assert.equal(duplicate, saved);
  assert.equal(saved.savingsGoals.filter((item) => item.kind === "iphone").length, 1);
  assert.deepEqual(calculateSavingsTotals(saved.savingsGoals), { saved: 100, target: 1000 });

  const editedGoal = paceReducer(saved, {
    type: "savings-goals/save",
    goal: { ...goal, name: "Updated iPhone", target: 1200 },
  });
  assert.equal(editedGoal.savingsGoals[0].name, "Updated iPhone");
  assert.equal(editedGoal.savingsGoals[0].target, 1200);

  const negative = paceReducer(saved, {
    type: "savings-goals/save",
    goal: makeGoal("iphone", "iphone", [{ ...contribution("withdrawal", 200), type: "withdrawal" }]),
  });
  assert.equal(negative, saved);
  const updated = paceReducer(saved, {
    type: "savings-transactions/upsert",
    goalId: "iphone",
    transaction: { id: "withdrawal", date: "2026-12-21", type: "withdrawal", amount: 40 },
  });
  assert.equal(updated.savingsGoals[0].transactions.length, 2);
  assert.equal(paceReducer(updated, {
    type: "savings-transactions/upsert",
    goalId: "iphone",
    transaction: { id: "too-much", date: "2026-12-21", type: "withdrawal", amount: 1000 },
  }), updated);
  const transactionDeleted = paceReducer(updated, {
    type: "savings-transactions/delete",
    goalId: "iphone",
    id: "withdrawal",
  });
  assert.equal(transactionDeleted.savingsGoals[0].transactions.length, 1);
  const deleted = paceReducer(saved, { type: "savings-goals/delete", id: "iphone" });
  assert.equal(deleted.savingsGoals.length, 1);
  assert.equal(deleted.savingsGoals[0].archived, false);
  assert.equal(deleted.savingsGoals[0].transactions.length, 1);
  assert.equal(paceReducer(deleted, { type: "savings-goals/restore", id: "iphone" }), deleted);
});

test("import replacement and celebration actions are immutable", () => {
  const importedData = {
    shifts: [{
      id: "imported-shift",
      date: "2026-12-21",
      shiftType: "day",
      amount: 600,
      paid: false,
    }],
    payrollPeriods: [],
    payRateHistory: initialPaceState.payRateHistory,
    nextPayday: "",
    pondoTransactions: [{ id: "fund", date: "2026-12-21", type: "in", amount: 50 }],
    savingsGoals: [makeGoal("standard")],
    iphoneFinancingPlan: null,
    thirteenthMonthPriorPay: 500,
    thirteenthMonthPriorPayYear: 2025,
    thirteenthMonthPriorPayByYear: { "2025": 500 },
    preferences: { soundEffects: true, celebrations: false, animations: true, theme: "light" },
  };
  const original = structuredClone(initialPaceState);
  const imported = paceReducer(initialPaceState, { type: "import/replace", data: importedData });
  assert.equal(imported.storageStatus, "ready");
  assert.deepEqual(initialPaceState, original);
  assert.equal(paceReducer(imported, {
    type: "import/replace",
    data: { ...importedData, pondoTransactions: [{ id: "out", date: "2026-12-21", type: "out", amount: 1 }] },
  }), imported);

  const celebrating = paceReducer(imported, { type: "celebration/set", event: { id: "event-1", kind: "goal" } });
  assert.notEqual(celebrating, imported);
  assert.equal(paceReducer(celebrating, { type: "celebration/clear", id: "wrong-id" }), celebrating);
  assert.equal(paceReducer(celebrating, { type: "celebration/clear", id: "event-1" }).celebrationEvent, null);
});
