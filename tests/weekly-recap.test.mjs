import test from "node:test";
import assert from "node:assert/strict";
import { compareWeeklyRecaps, getWeekRange, getWeeklyProgressMessage, summarizeWeeklyRecap } from "../src/lib/weekly-recap.mjs";

const shift = (id, date, amount, overtimeHours = 0, appliedRate = 645, appliedOvertimeRate = 93.75, extra = {}) => ({ id, date, amount, shiftType: "day", hours: 8, overtimeHours, appliedRate, appliedBasicRate: appliedRate, appliedOvertimeRate, paid: false, ...extra });

test("weekly recap uses local Monday-Sunday boundaries across week transitions", () => {
  const range = getWeekRange(new Date(2027, 0, 3, 23));
  assert.equal(range.startKey, "2026-12-28");
  assert.equal(range.endKey, "2027-01-03");
  const recap = summarizeWeeklyRecap([
    shift("sun", "2027-01-03", 645),
    shift("mon", "2027-01-04", 645),
  ], new Date(2027, 0, 3), new Date(2027, 0, 4));
  assert.equal(recap.shifts, 1);
  assert.equal(recap.startKey, "2026-12-28");
});

test("weekly earnings breakdown reuses saved regular and overtime pay details", () => {
  const recap = summarizeWeeklyRecap([
    shift("day", "2027-01-04", 832.5, 2),
    shift("night", "2027-01-05", 783.75, 1, 690, 93.75, { appliedBasicRate: 645, shiftType: "night" }),
    shift("legacy", "2027-01-06", 50, 0, null, null, { appliedRate: null, appliedBasicRate: null, appliedOvertimeRate: null }),
  ], new Date(2027, 0, 4), new Date(2027, 0, 8));
  assert.equal(recap.regularEarnings, 1335);
  assert.equal(recap.overtimeEarnings, 281.25);
  assert.equal(recap.otherEarnings, 50);
  assert.equal(recap.totalEarnings, 1666.25);
  assert.equal(recap.totalHours, 24);
  assert.equal(recap.activeWorkingDays, 3);
});

test("previous-week comparison handles increases, decreases, and zero baselines", () => {
  const current = summarizeWeeklyRecap([shift("current", "2027-01-11", 645)], new Date(2027, 0, 11), new Date(2027, 0, 12));
  const previous = summarizeWeeklyRecap([], new Date(2027, 0, 4), new Date(2027, 0, 12));
  const comparison = compareWeeklyRecaps(current, previous);
  assert.equal(comparison.earningsDifference, 645);
  assert.equal(comparison.earningsPercent, null);
  assert.equal(comparison.shiftsDifference, 1);
  assert.match(getWeeklyProgressMessage(current, previous), /1 completed shift/);
});

test("empty and incomplete weeks stay truthful", () => {
  const current = summarizeWeeklyRecap([], new Date(2027, 0, 11), new Date(2027, 0, 13));
  assert.equal(current.hasData, false);
  assert.equal(current.isCurrentWeek, true);
  assert.equal(current.daysElapsed, 3);
  assert.equal(getWeeklyProgressMessage(current, current), null);
});
