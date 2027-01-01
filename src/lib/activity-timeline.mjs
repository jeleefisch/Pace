import { calculatePayrollPeriodPayBreakdown } from "./pace-calculations.mjs";
import { getSavingsGoalBalance } from "./savings-ledger.mjs";

const CATEGORIES = new Set(["work", "payroll", "savings", "installments", "achievements"]);
const TYPES = new Set([
  "shift-recorded", "shift-updated", "shift-deleted", "payroll-created", "payroll-updated", "payday-reached",
  "payment-received", "payment-updated", "savings-contribution", "savings-contribution-updated",
  "savings-goal-created", "savings-goal-completed", "installment-payment", "installment-updated",
  "installment-completed", "achievement-unlocked", "personal-milestone",
]);

function iso(now) {
  const date = new Date(now);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function safeDetails(details = {}) {
  return Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined));
}

function makeEvent({ id, category, type, title, description, occurrenceDate = null, occurredAt = null, amount = null, recordId = null, details = {}, source = "recorded", createdAt }) {
  return { id, category, type, title, description, occurrenceDate, occurredAt, amount, recordId, details: safeDetails(details), source, createdAt: createdAt == null ? null : iso(createdAt) };
}

function shiftDetails(shift) {
  const breakdown = calculatePayrollPeriodPayBreakdown({ shiftIds: [shift.id] }, [shift]);
  return { shiftDate: shift.date, shiftType: shift.shiftType, hours: shift.hours ?? 8, regularEarnings: breakdown.basicPay + breakdown.nightDifferential, overtimeEarnings: breakdown.overtimePay, totalEarnings: breakdown.expected };
}

function goalName(goals, id) {
  return goals.find((goal) => goal.id === id)?.name ?? "Savings goal";
}

export function validateActivityEvents(events) {
  if (!Array.isArray(events)) return false;
  const ids = new Set();
  return events.every((event) => {
    if (!event || typeof event !== "object" || Array.isArray(event) || ids.has(event.id) ||
      typeof event.id !== "string" || !event.id.trim() || !CATEGORIES.has(event.category) || !TYPES.has(event.type) ||
      typeof event.title !== "string" || typeof event.description !== "string" ||
      (event.occurrenceDate != null && !/^\d{4}-\d{2}-\d{2}$/.test(event.occurrenceDate)) ||
      (event.occurredAt != null && !Number.isFinite(Date.parse(event.occurredAt))) ||
      (event.createdAt != null && !Number.isFinite(Date.parse(event.createdAt))) ||
      (event.amount != null && (!Number.isFinite(event.amount) || event.amount < 0)) ||
      !event.details || typeof event.details !== "object" || Array.isArray(event.details) ||
      !["recorded", "derived"].includes(event.source)) return false;
    ids.add(event.id);
    return true;
  });
}

export function sortActivityEvents(events) {
  return [...events].sort((left, right) =>
    (right.occurrenceDate ?? "").localeCompare(left.occurrenceDate ?? "") ||
    (right.occurredAt ?? right.createdAt ?? "").localeCompare(left.occurredAt ?? left.createdAt ?? "") ||
    right.id.localeCompare(left.id),
  );
}

export function groupActivityEvents(events, today = new Date()) {
  const todayKey = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString().slice(0, 10);
  return sortActivityEvents(events).reduce((groups, event) => {
    const key = event.occurrenceDate ?? event.createdAt?.slice(0, 10) ?? "unknown";
    const label = key === todayKey ? "Today" : key === "unknown" ? "Date unavailable" : key;
    const current = groups.at(-1);
    if (current?.key === key) current.events.push(event);
    else groups.push({ key, label, events: [event] });
    return groups;
  }, []);
}

export function filterActivityEvents(events, category = "all") {
  return category === "all" ? events : events.filter((event) => event.category === category);
}

export function backfillActivityEvents(data) {
  const events = [];
  for (const shift of data.shifts ?? []) {
    events.push(makeEvent({ id: `shift-recorded:${shift.id}`, category: "work", type: "shift-recorded", title: "Work shift recorded", description: `${shift.shiftType === "night" ? "Night" : "Day"} shift · ${shift.hours ?? 8} hours`, occurrenceDate: shift.date, recordId: shift.id, details: shiftDetails(shift), source: "derived" }));
  }
  for (const period of data.payrollPeriods ?? []) {
    events.push(makeEvent({ id: `payroll-created:${period.id}`, category: "payroll", type: "payroll-created", title: "Payroll record created", description: `Pay period ${period.startDate} – ${period.endDate}`, occurrenceDate: period.startDate, recordId: period.id, details: { startDate: period.startDate, endDate: period.endDate, payday: period.payday }, source: "derived" }));
    for (const payment of period.payments ?? []) events.push(makeEvent({ id: `payment-received:${period.id}:${payment.id}`, category: "payroll", type: "payment-received", title: "Payment received", description: `Payment recorded for ${period.startDate} – ${period.endDate}`, occurrenceDate: payment.date, amount: payment.amount, recordId: payment.id, details: { paymentDate: payment.date, periodId: period.id, periodStartDate: period.startDate, periodEndDate: period.endDate }, source: "derived" }));
  }
  for (const goal of data.savingsGoals ?? []) {
    events.push(makeEvent({ id: `savings-goal-created:${goal.id}`, category: "savings", type: "savings-goal-created", title: "Savings goal created", description: goal.name, occurrenceDate: goal.transactions?.[0]?.date ?? null, recordId: goal.id, details: { goalName: goal.name, target: goal.target }, source: "derived" }));
    for (const transaction of goal.transactions ?? []) {
      if (transaction.type === "contribution") events.push(makeEvent({ id: `savings-contribution:${transaction.id}`, category: "savings", type: "savings-contribution", title: "Savings contribution recorded", description: `Added to ${goal.name}`, occurrenceDate: transaction.date, amount: transaction.amount, recordId: transaction.id, details: { goalId: goal.id, goalName: goal.name, contributionDate: transaction.date }, source: "derived" }));
      if (transaction.type === "financing-payment") events.push(makeEvent({ id: `installment-payment:${transaction.id}`, category: "installments", type: "installment-payment", title: "Installment payment recorded", description: `Payment from ${goal.name}`, occurrenceDate: transaction.date, amount: transaction.amount, recordId: transaction.id, details: { goalId: goal.id, goalName: goal.name, paymentDate: transaction.date }, source: "derived" }));
    }
  }
  const today = new Date();
  const todayKey = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
  if (data.nextPayday && data.nextPayday === todayKey) events.push(makeEvent({ id: `payday-reached:${todayKey}`, category: "payroll", type: "payday-reached", title: "Payday reached", description: "Your configured payday is today.", occurrenceDate: todayKey, occurredAt: today.toISOString(), details: { payday: todayKey }, source: "recorded", createdAt: Date.now() }));
  return sortActivityEvents(events);
}

function add(events, event) {
  if (event && !events.some((item) => item.id === event.id)) events.push(event);
}

export function createActivityEvents(previous, next, action, now = Date.now(), newlyUnlocked = []) {
  const events = validateActivityEvents(previous.activityEvents) ? [...previous.activityEvents] : [];
  const createdAt = iso(now);
  const previousShift = previous.shifts?.find((item) => item.id === action.shift?.id || item.id === action.id);
  const currentShift = next.shifts?.find((item) => item.id === action.shift?.id || item.id === action.id);
  if (action.type === "shifts/add" && currentShift) add(events, makeEvent({ id: `shift-recorded:${currentShift.id}`, category: "work", type: "shift-recorded", title: "Work shift recorded", description: `${currentShift.shiftType === "night" ? "Night" : "Day"} shift · ${currentShift.hours ?? 8} hours`, occurrenceDate: currentShift.date, occurredAt: createdAt, recordId: currentShift.id, details: shiftDetails(currentShift), createdAt }));
  if (action.type === "shifts/update" && previousShift && currentShift) add(events, makeEvent({ id: `shift-updated:${currentShift.id}:${createdAt}`, category: "work", type: "shift-updated", title: "Work shift updated", description: `${currentShift.shiftType === "night" ? "Night" : "Day"} shift details changed`, occurrenceDate: currentShift.date, occurredAt: createdAt, recordId: currentShift.id, details: shiftDetails(currentShift), createdAt }));
  if (action.type === "shifts/delete" && previousShift && !currentShift) add(events, makeEvent({ id: `shift-deleted:${previousShift.id}:${createdAt}`, category: "work", type: "shift-deleted", title: "Work shift deleted", description: `${previousShift.shiftType === "night" ? "Night" : "Day"} shift removed`, occurrenceDate: previousShift.date, occurredAt: createdAt, recordId: previousShift.id, details: shiftDetails(previousShift), createdAt }));
  const previousPeriod = previous.payrollPeriods?.find((item) => item.id === action.period?.id || item.id === action.periodId);
  const currentPeriod = next.payrollPeriods?.find((item) => item.id === action.period?.id || item.id === action.periodId);
  if (action.type === "payroll-periods/create" && currentPeriod) add(events, makeEvent({ id: `payroll-created:${currentPeriod.id}`, category: "payroll", type: "payroll-created", title: "Payroll record created", description: `Pay period ${currentPeriod.startDate} – ${currentPeriod.endDate}`, occurrenceDate: currentPeriod.startDate, occurredAt: createdAt, recordId: currentPeriod.id, details: { startDate: currentPeriod.startDate, endDate: currentPeriod.endDate, payday: currentPeriod.payday }, createdAt }));
  if (action.type === "payroll-periods/update" && previousPeriod && currentPeriod) add(events, makeEvent({ id: `payroll-updated:${currentPeriod.id}:${createdAt}`, category: "payroll", type: "payroll-updated", title: "Payroll record updated", description: `Pay period dates changed`, occurrenceDate: currentPeriod.startDate, occurredAt: createdAt, recordId: currentPeriod.id, details: { startDate: currentPeriod.startDate, endDate: currentPeriod.endDate, payday: currentPeriod.payday }, createdAt }));
  if (["payroll-periods/payment-add", "payroll-periods/payment-update"].includes(action.type) && currentPeriod && action.payment) add(events, makeEvent({ id: `${action.type === "payroll-periods/payment-add" ? "payment-received" : "payment-updated"}:${currentPeriod.id}:${action.payment.id}:${createdAt}`, category: "payroll", type: action.type === "payroll-periods/payment-add" ? "payment-received" : "payment-updated", title: action.type === "payroll-periods/payment-add" ? "Payment received" : "Payment record updated", description: `Payment for ${currentPeriod.startDate} – ${currentPeriod.endDate}`, occurrenceDate: action.payment.date, occurredAt: createdAt, amount: action.payment.amount, recordId: action.payment.id, details: { paymentDate: action.payment.date, periodId: currentPeriod.id, periodStartDate: currentPeriod.startDate, periodEndDate: currentPeriod.endDate }, createdAt }));
  const previousGoal = previous.savingsGoals?.find((item) => item.id === action.goal?.id);
  const currentGoal = next.savingsGoals?.find((item) => item.id === action.goal?.id);
  if (action.type === "savings-goals/save" && currentGoal) {
    if (!previousGoal) add(events, makeEvent({ id: `savings-goal-created:${currentGoal.id}`, category: "savings", type: "savings-goal-created", title: "Savings goal created", description: currentGoal.name, occurrenceDate: currentGoal.transactions?.[0]?.date ?? createdAt.slice(0, 10), occurredAt: createdAt, recordId: currentGoal.id, details: { goalName: currentGoal.name, target: currentGoal.target }, createdAt }));
    const beforeById = new Map((previousGoal?.transactions ?? []).map((item) => [item.id, item]));
    for (const transaction of currentGoal.transactions ?? []) {
      const old = beforeById.get(transaction.id);
      if (transaction.type === "contribution" && (!old || JSON.stringify(old) !== JSON.stringify(transaction))) add(events, makeEvent({ id: `savings-contribution${old ? "-updated" : ""}:${transaction.id}:${createdAt}`, category: "savings", type: old ? "savings-contribution-updated" : "savings-contribution", title: old ? "Savings contribution updated" : "Savings contribution recorded", description: `Added to ${currentGoal.name}`, occurrenceDate: transaction.date, occurredAt: createdAt, amount: transaction.amount, recordId: transaction.id, details: { goalId: currentGoal.id, goalName: currentGoal.name, contributionDate: transaction.date }, createdAt }));
    }
    if (previousGoal && getSavingsGoalBalance(previousGoal) < previousGoal.target && getSavingsGoalBalance(currentGoal) >= currentGoal.target) add(events, makeEvent({ id: `savings-goal-completed:${currentGoal.id}:${createdAt}`, category: "savings", type: "savings-goal-completed", title: "Savings goal completed", description: `${currentGoal.name} reached its target`, occurrenceDate: createdAt.slice(0, 10), occurredAt: createdAt, recordId: currentGoal.id, details: { goalName: currentGoal.name, target: currentGoal.target }, createdAt }));
  }
  if (action.type === "iphone-financing/payment-add" && action.payment && next.iphoneFinancingPlan) add(events, makeEvent({ id: `installment-payment:${action.payment.id}:${createdAt}`, category: "installments", type: "installment-payment", title: "Installment payment recorded", description: action.payment.type === "down-payment" ? "Down payment recorded" : `Installment ${action.payment.installmentNumber} recorded`, occurrenceDate: action.payment.date, occurredAt: createdAt, amount: action.payment.amount, recordId: action.payment.id, details: { paymentDate: action.payment.date, installmentNumber: action.payment.installmentNumber, paymentType: action.payment.type }, createdAt }));
  for (const item of newlyUnlocked) add(events, makeEvent({ id: `achievement-unlocked:${item.definition.id}`, category: "achievements", type: "achievement-unlocked", title: "Achievement unlocked", description: item.definition.title, occurrenceDate: createdAt.slice(0, 10), occurredAt: createdAt, recordId: item.definition.id, details: { achievementId: item.definition.id, achievementTitle: item.definition.title }, createdAt }));
  return sortActivityEvents(events);
}
