import test from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENT_DEFINITIONS, getAchievementMetrics, getAchievementProgress, syncAchievements } from "../src/lib/achievement-engine.mjs";
import { DEFAULT_PACE_DATA, parsePaceBackup } from "../src/lib/pace-storage.js";

const shift = (id, amount = 645) => ({
  id,
  date: "2027-01-02",
  amount,
  shiftType: "day",
  hours: 8,
  overtimeHours: 0,
  appliedRate: 645,
  appliedBasicRate: 645,
  appliedOvertimeRate: 93.75,
  paid: false,
});

const savingsGoal = (balance, target = 1000) => ({
  id: "goal-1",
  name: "Emergency fund",
  target,
  openingBalance: 0,
  archived: false,
  kind: "standard",
  transactions: [{ id: "transaction-1", date: "2027-01-02", type: "contribution", amount: balance }],
});

test("achievement definitions cover work, recorded earnings, and savings milestones", () => {
  assert.equal(ACHIEVEMENT_DEFINITIONS.filter((item) => item.category === "work").length, 10);
  assert.equal(ACHIEVEMENT_DEFINITIONS.filter((item) => item.category === "earnings").length, 6);
  assert.equal(ACHIEVEMENT_DEFINITIONS.filter((item) => item.category === "savings").length, 8);
});

test("work and earnings milestones use recorded shift data", () => {
  const shifts = Array.from({ length: 10 }, (_, index) => shift(`shift-${index}`, 1000));
  const metrics = getAchievementMetrics({ shifts, savingsGoals: [] });
  assert.equal(metrics.shifts, 10);
  assert.equal(metrics.hours, 80);
  assert.equal(metrics.earnings, 10000 * 100);
  const result = syncAchievements({ shifts, savingsGoals: [] }, Date.parse("2027-01-03T10:00:00.000Z"), "earned");
  assert.deepEqual(result.newlyUnlocked.map(({ definition }) => definition.id), ["first-shift", "shifts-10", "hours-10", "hours-50", "earnings-1000", "earnings-5000", "earnings-10000"]);
  assert.equal(result.newlyUnlocked[0].record.source, "earned");
});

test("savings contribution, balance, and goal progress milestones use the savings ledger", () => {
  const data = { shifts: [], savingsGoals: [savingsGoal(1000)] };
  const metrics = getAchievementMetrics(data);
  assert.equal(metrics.contribution, 1);
  assert.equal(metrics.savings, 1000 * 100);
  assert.equal(metrics.goalProgress, 100);
  assert.equal(getAchievementProgress(ACHIEVEMENT_DEFINITIONS.find((item) => item.id === "savings-50-percent"), metrics).percent, 100);
  const ids = syncAchievements(data, Date.parse("2027-01-03T10:00:00.000Z"), "earned").newlyUnlocked.map(({ definition }) => definition.id);
  assert.deepEqual(ids, ["savings-first", "savings-500", "savings-1000", "savings-25-percent", "savings-50-percent", "savings-75-percent", "savings-100-percent"]);
});

test("historical backfill records today as the unlock date and prevents duplicate unlocks", () => {
  const data = { shifts: [shift("shift-1")], savingsGoals: [] };
  const now = Date.parse("2027-01-03T10:00:00.000Z");
  const first = syncAchievements(data, now, "backfill");
  assert.equal(first.achievements[0].source, "backfill");
  assert.equal(first.achievements[0].unlockedAt, "2027-01-03T10:00:00.000Z");
  const second = syncAchievements({ ...data, achievements: first.achievements }, now + 1000, "earned");
  assert.equal(second.newlyUnlocked.length, 0);
  assert.equal(second.achievements[0].unlockedAt, first.achievements[0].unlockedAt);
});

test("edited or deleted records do not create duplicate history or new celebrations", () => {
  const unlocked = syncAchievements({ shifts: [shift("shift-1")], savingsGoals: [] }, Date.parse("2027-01-03T10:00:00.000Z"), "earned");
  const afterDelete = syncAchievements({ shifts: [], savingsGoals: [], achievements: unlocked.achievements }, Date.parse("2027-01-04T10:00:00.000Z"), "earned");
  assert.equal(afterDelete.newlyUnlocked.length, 0);
  assert.equal(afterDelete.achievements.some((item) => item.id === "first-shift"), true);
  const afterRestore = syncAchievements({ shifts: [shift("shift-1")], savingsGoals: [], achievements: afterDelete.achievements }, Date.parse("2027-01-05T10:00:00.000Z"), "earned");
  assert.equal(afterRestore.newlyUnlocked.length, 0);
});

test("version 7 backups migrate with empty achievement and activity history", () => {
  const parsed = parsePaceBackup({ ...DEFAULT_PACE_DATA, version: 7, achievements: undefined });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.version, 9);
  assert.deepEqual(JSON.parse(JSON.stringify(parsed.data)).achievements, []);
  assert.deepEqual(parsed.data.activityEvents, []);
});
