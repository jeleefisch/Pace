import test from "node:test";
import assert from "node:assert/strict";
import { getMonthlyFinancialSummary, getYearlyFinancialSummary, projectSavingsGoal, shiftMonth, shiftYear } from "../src/lib/financial-insights.mjs";

const shift = (id, date, amount, overtimeHours = 0) => ({ id, date, amount, overtimeHours, paid: false, shiftType: "day" });
const paymentPeriod = (id, payments) => ({ id, shiftIds: [], payments });
const goalWith = (transactions = [], overrides = {}) => ({ id: "goal", name: "Travel", target: 1000, openingBalance: 0, archived: false, kind: "standard", transactions, ...overrides });
const contribution = (id, date, amount, type = "contribution") => ({ id, date, amount, type });

test("monthly totals use saved shifts, eight regular hours, overtime, and separately dated received payments", () => {
  const shifts = [shift("a", "2026-04-02", 600, 1.5), shift("b", "2026-04-21", 700, 0), shift("old", "2026-03-20", 500)];
  const periods = [paymentPeriod("p", [{ id: "payment", date: "2026-04-10", amount: 450, deductions: [] }, { id: "later", date: "2026-05-01", amount: 200, deductions: [] }])];
  const summary = getMonthlyFinancialSummary(shifts, periods, 2026, 4);
  assert.deepEqual({ shifts: summary.shifts, regular: summary.regularHours, overtime: summary.overtimeHours, earnings: summary.earnings, received: summary.received }, { shifts: 2, regular: 16, overtime: 1.5, earnings: 1300, received: 450 });
  assert.equal(summary.previous.earnings, 500);
  assert.equal(summary.comparison.change, 800);
  assert.equal(summary.comparison.percent, 160);
});

test("monthly navigation crosses year boundaries and no-shift months stay zero", () => {
  assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(shiftMonth(2025, 12, 1), { year: 2026, month: 1 });
  assert.equal(shiftYear(2025, -1), 2024);
  assert.equal(shiftYear(2025, 1), 2026);
  const summary = getMonthlyFinancialSummary([], [], 2026, 2);
  assert.equal(summary.shifts, 0);
  assert.equal(summary.earnings, 0);
  assert.equal(summary.previousAvailable, false);
});

test("year summary includes totals, current-year-to-date cutoff, and prior-year comparison", () => {
  const shifts = [shift("prior", "2024-12-15", 100), shift("current", "2025-02-01", 600, 2), shift("future", "2025-12-20", 900)];
  const summary = getYearlyFinancialSummary(shifts, [], 2025, new Date(2025, 5, 15));
  assert.equal(summary.shifts, 2);
  assert.equal(summary.regularHours, 16);
  assert.equal(summary.overtimeHours, 2);
  assert.equal(summary.earnings, 1500);
  assert.equal(summary.yearToDateEarnings, 600);
  assert.equal(summary.previousEarnings, 100);
  assert.equal(summary.comparison.change, 1400);
  assert.equal(summary.previousAvailable, true);
  assert.equal(summary.months[1].earnings, 600);
});

test("earnings change avoids a misleading percentage from a zero baseline", () => {
  const summary = getMonthlyFinancialSummary([shift("new", "2026-06-01", 75)], [], 2026, 6);
  assert.equal(summary.comparison.change, 75);
  assert.equal(summary.comparison.percent, null);
});

test("savings projection averages net transactions across completed months and updates after a new record", () => {
  const goal = goalWith([
    contribution("jan", "2026-01-10", 100), contribution("feb", "2026-02-10", 100),
    contribution("mar", "2026-03-10", 100), contribution("apr", "2026-04-10", 100),
    contribution("may", "2026-05-10", 100), contribution("jun", "2026-06-10", 100),
  ]);
  const today = new Date(2026, 6, 15);
  const before = projectSavingsGoal(goal, today);
  const after = projectSavingsGoal({ ...goal, transactions: [...goal.transactions, contribution("extra", "2026-06-20", 100)] }, today);
  assert.equal(before.saved, 600);
  assert.equal(before.remaining, 400);
  assert.equal(before.historyMonths, 6);
  assert.equal(before.averageMonthlyNet, 100);
  assert.equal(before.monthsToGoal, 4);
  assert.equal(after.saved, 700);
  assert.equal(after.monthsToGoal, 3);
});

test("savings projection requires three completed months and handles net-zero or negative pace", () => {
  const today = new Date(2026, 3, 15);
  const shortHistory = projectSavingsGoal(goalWith([contribution("one", "2026-03-01", 100)]), today);
  assert.equal(shortHistory.status, "insufficient-history");
  assert.equal(shortHistory.monthsToGoal, null);
  const transactions = [
    contribution("jan-in", "2026-01-10", 10), contribution("jan-out", "2026-01-20", 20, "withdrawal"),
    contribution("feb-in", "2026-02-10", 10), contribution("feb-out", "2026-02-20", 20, "withdrawal"),
    contribution("mar-in", "2026-03-10", 10), contribution("mar-out", "2026-03-20", 20, "withdrawal"),
  ];
  const result = projectSavingsGoal(goalWith(transactions, { openingBalance: 100 }), today);
  assert.equal(result.status, "no-positive-pace");
  assert.equal(result.averageMonthlyNet, -10);
  assert.equal(result.monthsToGoal, null);
});

test("completed and over-target goals have zero remaining without a negative projection", () => {
  const result = projectSavingsGoal(goalWith([contribution("large", "2026-07-02", 1200)]), new Date(2026, 6, 15));
  assert.equal(result.remaining, 0);
  assert.equal(result.progressPercent, 100);
  assert.equal(result.monthsToGoal, 0);
  assert.equal(result.status, "reached");
});
