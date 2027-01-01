import { deriveDashboardData, formatDateKey, getNextPayday, parseLocalDate } from "./dashboard-data.js";
import { getSavingsGoalBalance } from "./savings-ledger.mjs";
import { SHIFT_HOURS } from "../config/pay-rates.js";
import { getWeeklyProgressMessage, getWeekRange, summarizeWeeklyRecap, shiftWeek } from "./weekly-recap.mjs";
import { sortActivityEvents } from "./activity-timeline.mjs";

export const DEFAULT_COMPANION_PREFERENCES = Object.freeze({
  greetings: true,
  insights: true,
  greetingStyle: "friendly",
  displayName: "",
  customMessage: "",
});

const greetingStyles = new Set(["friendly", "minimal", "motivational"]);

export function normalizeCompanionPreferences(value) {
  const source = value && typeof value === "object" ? value : {};
  return {
    ...DEFAULT_COMPANION_PREFERENCES,
    ...source,
    greetings: source.greetings !== false,
    insights: source.insights !== false,
    greetingStyle: greetingStyles.has(source.greetingStyle) ? source.greetingStyle : DEFAULT_COMPANION_PREFERENCES.greetingStyle,
    displayName: typeof source.displayName === "string" ? source.displayName.trim().slice(0, 40) : "",
    customMessage: typeof source.customMessage === "string" ? source.customMessage.trim().slice(0, 120) : "",
  };
}

function dayPeriod(hour) {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "late";
}

function dateKey(date) {
  return formatDateKey(date);
}

function differenceInDays(left, right) {
  const leftUtc = Date.UTC(left.getFullYear(), left.getMonth(), left.getDate());
  const rightUtc = Date.UTC(right.getFullYear(), right.getMonth(), right.getDate());
  return Math.round((leftUtc - rightUtc) / 86_400_000);
}

function formatCount(value, singular, plural = `${singular}s`) {
  return `${value} ${value === 1 ? singular : plural}`;
}

function getActiveGoals(savingsGoals) {
  return savingsGoals.filter((goal) => !goal.archived && Number.isFinite(goal.target) && goal.target > 0);
}

function getGoalProgress(goal) {
  const balance = Math.max(0, getSavingsGoalBalance(goal));
  return { balance, percentage: Math.min(100, Math.round((balance / goal.target) * 100)) };
}

export function getPaceGreeting({ today = new Date(), shifts = [], nextPayday = "", savingsGoals = [], preferences = {} } = {}) {
  const companion = normalizeCompanionPreferences(preferences);
  const name = companion.displayName ? `, ${companion.displayName}` : "";
  const todayKey = dateKey(today);
  const todaysShifts = shifts.filter((shift) => shift.date === todayKey);
  const payday = getNextPayday(nextPayday, today);
  const paydayIsToday = payday && dateKey(payday) === todayKey;
  const recentShift = [...shifts]
    .filter((shift) => typeof shift.date === "string")
    .sort((left, right) => right.date.localeCompare(left.date))[0];
  const daysSinceShift = recentShift ? differenceInDays(today, parseLocalDate(recentShift.date)) : null;
  const completedMilestone = getActiveGoals(savingsGoals).some((goal) => getGoalProgress(goal).percentage >= 100);
  const period = dayPeriod(today.getHours());
  const greeting = paydayIsToday
    ? `Payday is here${name}!`
    : todaysShifts.length
      ? `Nice work today${name}.`
      : completedMilestone
        ? `You reached a savings goal${name}!`
        : period === "late"
          ? `Working late tonight${name}?`
          : `Good ${period}${name}!`;

  const secondary = companion.customMessage || (
    paydayIsToday
      ? "Take a moment to see what your hard work has made possible."
      : todaysShifts.length
        ? "Your hard work is adding up."
        : completedMilestone
          ? "That steady progress deserves a little celebration."
          : daysSinceShift != null && daysSinceShift >= 7
            ? "Whenever you’re ready, a small step can get your momentum going again."
            : period === "morning"
              ? "Ready for another productive day?"
              : period === "afternoon"
                ? "Welcome back! Let’s see how you’re doing."
                : period === "evening"
                  ? "Another day, another opportunity to make progress."
                  : "Let’s check your progress this week."
  );

  if (companion.greetingStyle === "minimal") {
    return { title: greeting.replace(/[.!?]$/, ""), message: secondary.split(".")[0] + "." };
  }
  if (companion.greetingStyle === "motivational" && !paydayIsToday && !todaysShifts.length) {
    return { title: `Keep your pace${name}.`, message: secondary };
  }
  return { title: greeting, message: secondary };
}

function getWeekStart(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

function getWeeklyActivity(shifts, today, weeks = 4) {
  const currentWeek = getWeekStart(today);
  return Array.from({ length: weeks }, (_, index) => {
    const start = new Date(currentWeek);
    start.setDate(start.getDate() - index * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const startKey = dateKey(start);
    const endKey = dateKey(end);
    return shifts.filter((shift) => shift.date >= startKey && shift.date <= endKey).length;
  });
}

export function createPaceInsights({ today = new Date(), shifts = [], payrollPeriods = [], nextPayday = "", savingsGoals = [], activityEvents = [] } = {}) {
  const current = deriveDashboardData(shifts, today, payrollPeriods, nextPayday);
  const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1, 12);
  const previous = deriveDashboardData(shifts, previousMonth, payrollPeriods, nextPayday);
  const insights = [];
  const weekly = summarizeWeeklyRecap(shifts, getWeekRange(today).start, today);
  const previousWeekly = summarizeWeeklyRecap(shifts, shiftWeek(weekly.start, -1), today);
  const weeklyMessage = getWeeklyProgressMessage(weekly, previousWeekly);
  if (weeklyMessage) {
    insights.push({ id: "weekly-recap", icon: "calendar", title: "This week at a glance", description: weeklyMessage });
  }
  const recentActivity = sortActivityEvents(activityEvents).find((event) => ["work", "savings", "achievements", "installments", "payroll"].includes(event.category));
  if (recentActivity) {
    const description = recentActivity.category === "work"
      ? "You recorded a new work shift recently."
      : recentActivity.category === "savings"
        ? "You recently added to your savings progress."
        : recentActivity.category === "achievements"
          ? "You recently unlocked a new achievement."
          : recentActivity.category === "installments"
            ? "You recently recorded an installment payment."
            : "You recently recorded a payroll activity.";
    insights.push({ id: "recent-activity", icon: recentActivity.category === "achievements" ? "sparkles" : recentActivity.category === "savings" ? "savings" : "trend", title: recentActivity.title, description });
  }

  if (current.totalShiftCount > 0) {
    const hours = shifts
      .filter((shift) => shift.date?.startsWith(formatDateKey(today).slice(0, 7)))
      .reduce((total, shift) => total + (Number.isFinite(shift.hours) ? shift.hours : SHIFT_HOURS), 0);
    insights.push({ id: "monthly-work", icon: "work", title: "Your month in motion", description: `You’ve logged ${formatCount(current.totalShiftCount, "shift")} this month${hours > 0 ? ` · ${hours} hours worked` : ""}.` });
  }

  if (current.monthlyEarnings > 0 && previous.monthlyEarnings > 0 && current.monthlyEarnings > previous.monthlyEarnings) {
    insights.push({ id: "earnings-up", icon: "trend", title: "Your earnings are moving up", description: "Recorded earnings are higher than last month." });
  }

  const currentMonthOvertime = shifts
    .filter((shift) => shift.date?.startsWith(formatDateKey(today).slice(0, 7)))
    .reduce((total, shift) => total + (Number.isFinite(shift.overtimeHours) ? shift.overtimeHours : 0), 0);
  if (currentMonthOvertime > 0) {
    insights.push({ id: "overtime", icon: "clock", title: "Extra effort, noticed", description: `${currentMonthOvertime} overtime ${currentMonthOvertime === 1 ? "hour" : "hours"} is included in this month’s records.` });
  }

  const activity = getWeeklyActivity(shifts, today);
  const consistentWeeks = activity.filter((count) => count > 0).length;
  if (consistentWeeks >= 3) {
    insights.push({ id: "consistency", icon: "sparkles", title: "You’re finding your rhythm", description: `You’ve logged work in ${consistentWeeks} of the last ${activity.length} weeks.` });
  }

  const activeGoals = getActiveGoals(savingsGoals);
  const bestGoal = activeGoals
    .map((goal) => ({ goal, ...getGoalProgress(goal) }))
    .sort((left, right) => right.percentage - left.percentage)[0];
  if (bestGoal && bestGoal.percentage > 0) {
    insights.push({ id: `savings-${bestGoal.goal.id}`, icon: "savings", title: `${bestGoal.goal.name} is making progress`, description: `You’ve reached ${bestGoal.percentage}% of this savings goal.` });
  }
  if (activeGoals.length && activeGoals.every((goal) => getGoalProgress(goal).percentage >= 100)) {
    insights.unshift({ id: "savings-complete", icon: "sparkles", title: "Goals complete", description: "You’ve reached every active savings goal. That’s a meaningful milestone." });
  }

  const payday = getNextPayday(nextPayday, today);
  if (payday) {
    const days = differenceInDays(payday, today);
    if (days >= 0 && days <= 7) {
      insights.push({ id: "payday-soon", icon: "calendar", title: days === 0 ? "Payday is today" : "Payday is coming up", description: days === 0 ? "Your next scheduled payday is today." : `Your next scheduled payday is in ${formatCount(days, "day")}.` });
    }
  }

  if (!insights.length && !shifts.length && !activeGoals.length) {
    insights.push({ id: "start-here", icon: "sparkles", title: "Your pace starts here", description: "Log a shift or create a savings goal to see personalized progress here." });
  }
  return insights;
}
