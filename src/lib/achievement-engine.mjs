import { SHIFT_HOURS } from "../config/pay-rates.js";
import { sumShiftEarnings } from "./pace-calculations.mjs";
import { calculateSavingsTotals } from "./pace-calculations.mjs";
import { getSavingsGoalBalanceCentavos } from "./savings-ledger.mjs";
import { fromCentavos, toCentavos } from "./payroll-periods.mjs";

const MAX_ACHIEVEMENT_DATE = 253402300799999;

const workMilestones = [
  ["first-shift", "First shift", "You recorded your first shift.", "Record 1 shift", "shifts", 1],
  ["shifts-10", "10 shifts", "You completed 10 recorded shifts.", "Complete 10 shifts", "shifts", 10],
  ["shifts-25", "25 shifts", "You completed 25 recorded shifts.", "Complete 25 shifts", "shifts", 25],
  ["shifts-50", "50 shifts", "You completed 50 recorded shifts.", "Complete 50 shifts", "shifts", 50],
  ["shifts-100", "100 shifts", "You completed 100 recorded shifts.", "Complete 100 shifts", "shifts", 100],
  ["hours-10", "First 10 hours", "Your recorded work has reached 10 hours.", "Record 10 working hours", "hours", 10],
  ["hours-50", "50 working hours", "Your recorded work has reached 50 hours.", "Record 50 working hours", "hours", 50],
  ["hours-100", "100 working hours", "Your recorded work has reached 100 hours.", "Record 100 working hours", "hours", 100],
  ["hours-250", "250 working hours", "Your recorded work has reached 250 hours.", "Record 250 working hours", "hours", 250],
  ["hours-500", "500 working hours", "Your recorded work has reached 500 hours.", "Record 500 working hours", "hours", 500],
].map(([id, title, description, condition, metric, threshold]) => ({
  id, category: "work", icon: "briefcase", title, description, condition, metric, threshold,
}));

const earningsMilestones = [1000, 5000, 10000, 25000, 50000, 100000].map((threshold) => ({
  id: `earnings-${threshold}`,
  category: "earnings",
  icon: "wallet",
  title: `₱${threshold.toLocaleString("en-PH")} earned`,
  description: `You reached ₱${threshold.toLocaleString("en-PH")} in recorded shift earnings.`,
  condition: `Reach ₱${threshold.toLocaleString("en-PH")} in recorded shift earnings`,
  metric: "earnings",
  threshold: threshold * 100,
}));

const savingsAmountMilestones = [500, 1000, 5000].map((threshold) => ({
  id: `savings-${threshold}`,
  category: "savings",
  icon: "piggy-bank",
  title: `₱${threshold.toLocaleString("en-PH")} saved`,
  description: `Your current savings balance reached ₱${threshold.toLocaleString("en-PH")}.`,
  condition: `Reach ₱${threshold.toLocaleString("en-PH")} in current savings balance`,
  metric: "savings",
  threshold: threshold * 100,
}));

export const ACHIEVEMENT_DEFINITIONS = Object.freeze([
  { id: "savings-first", category: "savings", icon: "piggy-bank", title: "First contribution", description: "You made your first recorded savings contribution.", condition: "Record a savings contribution", metric: "contribution", threshold: 1 },
  ...workMilestones,
  ...earningsMilestones,
  ...savingsAmountMilestones,
  { id: "savings-25-percent", category: "savings", icon: "target", title: "Quarter of the way", description: "You reached 25% progress across active savings goals.", condition: "Reach 25% of active savings goal targets", metric: "goalProgress", threshold: 25 },
  { id: "savings-50-percent", category: "savings", icon: "target", title: "Halfway there", description: "You reached 50% progress across active savings goals.", condition: "Reach 50% of active savings goal targets", metric: "goalProgress", threshold: 50 },
  { id: "savings-75-percent", category: "savings", icon: "target", title: "Almost there", description: "You reached 75% progress across active savings goals.", condition: "Reach 75% of active savings goal targets", metric: "goalProgress", threshold: 75 },
  { id: "savings-100-percent", category: "savings", icon: "target", title: "Goal complete", description: "Your active savings goals are fully funded.", condition: "Reach 100% of active savings goal targets", metric: "goalProgress", threshold: 100 },
]);

const definitionsById = new Map(ACHIEVEMENT_DEFINITIONS.map((definition) => [definition.id, definition]));

function isValidDate(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) && Date.parse(value) <= MAX_ACHIEVEMENT_DATE;
}

export function validateAchievementRecords(records) {
  if (!Array.isArray(records)) return false;
  const ids = new Set();
  return records.every((record) => {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
      typeof record.id !== "string" || !definitionsById.has(record.id) || ids.has(record.id) ||
      !isValidDate(record.unlockedAt) || !["earned", "backfill"].includes(record.source)) return false;
    ids.add(record.id);
    return true;
  });
}

function getValidShifts(shifts) {
  return (Array.isArray(shifts) ? shifts : []).filter((shift) =>
    shift && typeof shift.id === "string" && Number.isFinite(shift.amount) && typeof shift.date === "string"
  );
}

export function getAchievementMetrics({ shifts = [], savingsGoals = [] } = {}) {
  const validShifts = getValidShifts(shifts);
  const totalHours = validShifts.reduce((total, shift) => total + (Number.isFinite(shift.hours) ? shift.hours : SHIFT_HOURS), 0);
  const savings = Array.isArray(savingsGoals) ? savingsGoals : [];
  const savingsTotals = calculateSavingsTotals(savings);
  const goalProgress = toCentavos(savingsTotals.target) > 0
    ? Math.min(100, Math.max(0, toCentavos(savingsTotals.saved) * 100 / toCentavos(savingsTotals.target)))
    : 0;
  const contributionCount = savings.reduce((count, goal) => count + (Array.isArray(goal?.transactions)
    ? goal.transactions.filter((item) => item.type === "contribution").length
    : 0), 0);
  return {
    shifts: validShifts.length,
    hours: totalHours,
    earnings: toCentavos(sumShiftEarnings(validShifts)),
    savings: toCentavos(savingsTotals.saved),
    contribution: contributionCount,
    goalProgress,
  };
}

function reached(definition, metrics) {
  return metrics[definition.metric] >= definition.threshold;
}

export function getAchievementProgress(definition, metrics) {
  const value = metrics[definition.metric] ?? 0;
  if (definition.metric === "goalProgress") return { value: Math.min(100, value), percent: Math.min(100, value) };
  const displayValue = definition.metric === "earnings" || definition.metric === "savings" ? fromCentavos(value) : value;
  return { value: displayValue, percent: definition.threshold ? Math.min(100, displayValue / (definition.threshold / (definition.metric === "earnings" || definition.metric === "savings" ? 100 : 1)) * 100) : 0 };
}

export function syncAchievements(data, now = Date.now(), source = "earned") {
  const current = validateAchievementRecords(data?.achievements) ? data.achievements : [];
  const metrics = getAchievementMetrics(data);
  const currentIds = new Set(current.map((record) => record.id));
  const unlocked = [];
  const newlyUnlocked = [];
  for (const definition of ACHIEVEMENT_DEFINITIONS) {
    if (currentIds.has(definition.id)) {
      unlocked.push(current.find((record) => record.id === definition.id));
    } else if (reached(definition, metrics)) {
      const record = { id: definition.id, unlockedAt: new Date(now).toISOString(), source };
      unlocked.push(record);
      newlyUnlocked.push({ definition, record });
    }
  }
  return { achievements: unlocked, newlyUnlocked, metrics };
}

export function getAchievementDefinition(id) {
  return definitionsById.get(id) ?? null;
}
