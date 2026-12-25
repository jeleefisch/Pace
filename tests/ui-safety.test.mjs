import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PACE_DATA, PACE_STORAGE_KEY, readPaceData, writePaceData } from "../src/lib/pace-storage.js";
import { initialPaceState, paceReducer } from "../src/lib/pace-reducer.mjs";
import { PAY_RATE_CHANGE_WARNING, savePayRateEntryAfterConfirmation } from "../src/lib/pay-rate-change.mjs";

function storage() {
  let value = null;
  return {
    getItem: (key) => key === PACE_STORAGE_KEY ? value : null,
    setItem: (key, next) => { if (key === PACE_STORAGE_KEY) value = next; },
  };
}

test("Pondo deletion can restore the exact original record and rejects a duplicate restore", () => {
  const original = { id: "pondo-entry", date: "2026-06-10", type: "in", amount: 25.5, note: "Original note", createdAt: 1234, source: "legacy metadata" };
  const state = { ...initialPaceState, pondoTransactions: [original] };
  const deleted = paceReducer(state, { type: "pondo/delete", id: original.id });
  assert.equal(deleted.pondoTransactions.length, 0);
  const restored = paceReducer(deleted, { type: "pondo/restore", item: original });
  assert.deepEqual(restored.pondoTransactions, [original]);
  assert.equal(paceReducer(restored, { type: "pondo/restore", item: original }), restored);
});

test("multiple Pondo deletions can be independently restored without losing metadata", () => {
  const first = { id: "in-1", date: "2026-01-01", type: "in", amount: 50, note: "one", createdAt: 10 };
  const second = { id: "in-2", date: "2026-01-02", type: "in", amount: 70, note: "two", createdAt: 20 };
  const base = { id: "base", date: "2025-12-30", type: "in", amount: 100, note: "keep" };
  const spent = { id: "out", date: "2026-01-03", type: "out", amount: 90, note: "spend" };
  let state = { ...initialPaceState, pondoTransactions: [first, second, base, spent] };
  state = paceReducer(state, { type: "pondo/delete", id: first.id });
  state = paceReducer(state, { type: "pondo/delete", id: second.id });
  state = paceReducer(state, { type: "pondo/restore", item: first });
  state = paceReducer(state, { type: "pondo/restore", item: second });
  assert.deepEqual(state.pondoTransactions, [base, spent, first, second]);
});

test("restored Pondo data persists after reading storage again", () => {
  const record = { id: "persisted-entry", date: "2026-06-10", type: "in", amount: 25.5, note: "keep id", createdAt: 1234 };
  let restored = paceReducer({ ...initialPaceState, pondoTransactions: [record] }, { type: "pondo/delete", id: record.id });
  restored = paceReducer(restored, { type: "pondo/restore", item: record });
  const store = storage();
  assert.equal(writePaceData({ ...DEFAULT_PACE_DATA, pondoTransactions: restored.pondoTransactions }, { storage: store }), true);
  assert.deepEqual(readPaceData({ storage: store }).pondoTransactions, [record]);
});

test("undoing savings-goal archive restores original ID, history, and metadata; duplicate restore is rejected", () => {
  const original = { id: "goal-original", kind: "standard", name: "Buffer", target: 400, openingBalance: 0, archived: false, transactions: [], note: "original metadata" };
  const saved = paceReducer(initialPaceState, { type: "savings-goals/save", goal: original });
  const archived = paceReducer(saved, { type: "savings-goals/delete", id: original.id });
  assert.equal(archived.savingsGoals[0].archived, true);
  const restored = paceReducer(archived, { type: "savings-goals/restore", id: original.id });
  assert.deepEqual(restored.savingsGoals[0], original);
  assert.equal(paceReducer(restored, { type: "savings-goals/restore", id: original.id }), restored);
});

test("multiple savings-goal archives retain separate original IDs and can be restored", () => {
  const first = { id: "goal-a", kind: "standard", name: "A", target: 100, openingBalance: 0, archived: false, transactions: [] };
  const second = { id: "goal-b", kind: "standard", name: "B", target: 200, openingBalance: 0, archived: false, transactions: [] };
  let state = paceReducer(initialPaceState, { type: "savings-goals/save", goal: first });
  state = paceReducer(state, { type: "savings-goals/save", goal: second });
  state = paceReducer(state, { type: "savings-goals/delete", id: first.id });
  state = paceReducer(state, { type: "savings-goals/delete", id: second.id });
  state = paceReducer(state, { type: "savings-goals/restore", id: first.id });
  state = paceReducer(state, { type: "savings-goals/restore", id: second.id });
  assert.deepEqual(state.savingsGoals, [first, second]);
});

test("restored savings goals persist through local storage reload", () => {
  const goal = { id: "goal-persist", kind: "standard", name: "Trip", target: 500, openingBalance: 0, archived: false, transactions: [] };
  let restored = paceReducer({ ...initialPaceState, savingsGoals: [goal] }, { type: "savings-goals/delete", id: goal.id });
  restored = paceReducer(restored, { type: "savings-goals/restore", id: goal.id });
  const store = storage();
  assert.equal(writePaceData({ ...DEFAULT_PACE_DATA, savingsGoals: restored.savingsGoals }, { storage: store }), true);
  assert.deepEqual(readPaceData({ storage: store }).savingsGoals, [goal]);
});

test("canceling a payroll rate confirmation does not save the new configuration", async () => {
  const entry = { effectiveDate: "2027-01-01", day: 700, night: 745, dayOvertime: 100, nightOvertime: 100 };
  let saveCalled = false;
  let confirmation;
  const result = await savePayRateEntryAfterConfirmation(entry, {
    confirm: async (options) => { confirmation = options; return false; },
    saveEntry: async () => { saveCalled = true; return true; },
  });
  assert.equal(result.cancelled, true);
  assert.equal(saveCalled, false);
  assert.equal(confirmation.title, "Confirm payroll rate change");
  assert.match(confirmation.message, /Previously saved shifts retain their original saved rates/);
  assert.match(confirmation.message, /separate, explicit operation/);
  assert.match(PAY_RATE_CHANGE_WARNING, /historical payroll records will not change automatically/i);
});

test("saving a new rate set does not mutate historical shift records", () => {
  const shift = { id: "history", date: "2026-12-01", shiftType: "day", hours: 8, appliedRate: 600, appliedBasicRate: 600, appliedOvertimeRate: 93.75, overtimeHours: 0, amount: 600, paid: true };
  const originalShifts = structuredClone([shift]);
  const state = { ...initialPaceState, shifts: [shift] };
  const saved = paceReducer(state, { type: "pay-rates/save", entry: { effectiveDate: "2027-01-01", day: 700, night: 745, dayOvertime: 100, nightOvertime: 100 } });
  assert.notEqual(saved, state);
  assert.deepEqual(saved.shifts, originalShifts);
  assert.equal(saved.shifts[0], shift);
  assert.equal(saved.payRateHistory.at(-1).day, 700);
});
