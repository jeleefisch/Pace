import { roundMoney } from "./pace-calculations.mjs";
import { getInitialPayRateHistory } from "./pay-rate-history.mjs";
import { isValidPayRateHistory, addPayRateHistoryEntry } from "./pay-rate-history.mjs";
import { toCentavos } from "./payroll-periods.mjs";
import {
  getDefaultPayrollShiftIds,
  getPayrollPeriodFinancials,
  hasPayrollPayments,
  isValidPeriodDate,
  isValidPayrollPayment,
  validatePayrollPeriods,
} from "./payroll-periods.mjs";
import {
  getPondoBalanceCentavos,
  getSavingsGoalBalanceCentavos,
  validatePondoTransactions,
  validateSavingsGoals,
} from "./savings-ledger.mjs";
import {
  getIPhoneFinancingObligations,
  getIPhoneObligationOutstandingCentavos,
  validateIPhoneFinancingPayment,
  validateIPhoneFinancingPlan,
} from "./iphone-financing.mjs";
import { previewShiftRecalculation } from "./shift-recalculation.mjs";
import { validateAchievementRecords } from "./achievement-engine.mjs";
import { validateActivityEvents } from "./activity-timeline.mjs";

const MAX_STORED_AMOUNT = 100_000_000;

export const initialPaceState = {
  payRateHistory: getInitialPayRateHistory(),
  shifts: [],
  payrollPeriods: [],
  nextPayday: "",
  pondoTransactions: [],
  savingsGoals: [],
  iphoneFinancingPlan: null,
  thirteenthMonthPriorPay: 0,
  thirteenthMonthPriorPayYear: null,
  thirteenthMonthPriorPayByYear: {},
  achievements: [],
  activityEvents: [],
  preferences: { soundEffects: true, celebrations: true, animations: true, theme: "light" },
  storageStatus: "loading",
  storageReason: "",
  celebrationEvent: null,
};

function isValidDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function hasValidShiftTypeAndOvertime(shift) {
  const overtimeHours = shift?.overtimeHours;
  const appliedOvertimeRate = shift?.appliedOvertimeRate;
  return Boolean(
    shift &&
    ["day", "night"].includes(shift.shiftType) &&
    (overtimeHours == null ||
      Number.isFinite(overtimeHours) && overtimeHours >= 0 && overtimeHours <= 24) &&
    (appliedOvertimeRate == null ||
      Number.isFinite(appliedOvertimeRate) && appliedOvertimeRate >= 0) &&
    !(overtimeHours > 0 &&
      (!Number.isFinite(appliedOvertimeRate) || appliedOvertimeRate <= 0))
  );
}

function isValidGoal(goal) {
  return Boolean(
    goal &&
    typeof goal.id === "string" &&
    goal.id.trim() &&
    typeof goal.name === "string" &&
    Array.isArray(goal.transactions) &&
    goal.name.trim() &&
    goal.name.trim().length <= 80 &&
    Number.isFinite(goal.target) &&
    roundMoney(goal.target) > 0 &&
    roundMoney(goal.target) <= MAX_STORED_AMOUNT &&
    ["standard", "iphone"].includes(goal.kind) &&
    goal.transactions.every((item) =>
      item &&
      typeof item.id === "string" &&
      item.id.trim() &&
      isValidDateKey(item.date) &&
      ["contribution", "withdrawal", "transfer-in", "transfer-out", "financing-payment"].includes(item.type) &&
      Number.isFinite(item.amount) &&
      roundMoney(item.amount) > 0 &&
      roundMoney(item.amount) <= MAX_STORED_AMOUNT &&
      (item.note == null || typeof item.note === "string" && item.note.length <= 160) &&
      (item.type !== "financing-payment" ||
        typeof item.financingPlanId === "string" &&
        typeof item.financingPaymentId === "string") &&
      (item.createdAt == null || Number.isFinite(item.createdAt))
    )
  );
}

function canReplaceData(data) {
  return Boolean(
    isValidPayRateHistory(data.payRateHistory) &&
    data &&
    Array.isArray(data.shifts) &&
    new Set(data.shifts.map((shift) => shift?.id)).size === data.shifts.length &&
    data.shifts.every(hasValidShiftTypeAndOvertime) &&
    Array.isArray(data.payrollPeriods) &&
    validatePayrollPeriods(data.payrollPeriods, data.shifts) &&
    validatePondoTransactions(data.pondoTransactions) &&
    data.savingsGoals &&
    Array.isArray(data.savingsGoals) &&
    data.savingsGoals.every(isValidGoal) &&
    validateSavingsGoals(data.savingsGoals) &&
    validateIPhoneFinancingPlan(data.iphoneFinancingPlan, data.savingsGoals) &&
    data.thirteenthMonthPriorPayByYear &&
    typeof data.thirteenthMonthPriorPayByYear === "object" &&
    !Array.isArray(data.thirteenthMonthPriorPayByYear) &&
    Object.entries(data.thirteenthMonthPriorPayByYear).every(([year, amount]) =>
      /^(0|[1-9]\d{0,3})$/.test(year) &&
      Number.isFinite(amount) &&
      amount >= 0 &&
      amount <= MAX_STORED_AMOUNT
    ) &&
    Number.isFinite(data.thirteenthMonthPriorPay) &&
    data.thirteenthMonthPriorPay >= 0 &&
    data.thirteenthMonthPriorPay <= MAX_STORED_AMOUNT &&
    (data.thirteenthMonthPriorPayYear === null
      ? Object.keys(data.thirteenthMonthPriorPayByYear).length === 0
      : Number.isInteger(data.thirteenthMonthPriorPayYear) &&
        data.thirteenthMonthPriorPayByYear[String(data.thirteenthMonthPriorPayYear)] === data.thirteenthMonthPriorPay) &&
    validateAchievementRecords(data.achievements ?? []) &&
    validateActivityEvents(data.activityEvents ?? []) &&
    data.preferences &&
    typeof data.preferences.soundEffects === "boolean" &&
    typeof data.preferences.celebrations === "boolean" &&
    typeof data.preferences.animations === "boolean" &&
    ["light", "dark", "system"].includes(data.preferences.theme)
  );
}

export function paceReducer(state, action) {
  switch (action.type) {
    case "data/reset":
      return {
        ...initialPaceState,
        payRateHistory: getInitialPayRateHistory(),
        preferences: { ...initialPaceState.preferences },
        storageStatus: "missing",
        storageReason: "",
      };
    case "load/complete":
      return {
        ...state,
        ...action.data,
        storageStatus: action.status,
        storageReason: action.reason ?? "",
      };
    case "storage/status":
      return { ...state, storageStatus: action.status, storageReason: action.reason ?? "" };
    case "shifts/add":
      return hasValidShiftTypeAndOvertime(action.shift) && !state.shifts.some((shift) => shift.id === action.shift.id)
        ? { ...state, shifts: [action.shift, ...state.shifts] }
        : state;
    case "shifts/restore": {
      if (!hasValidShiftTypeAndOvertime(action.shift) || state.shifts.some((shift) => shift.id === action.shift.id)) {
        return state;
      }
      const period = typeof action.periodId === "string"
        ? state.payrollPeriods.find((item) => item.id === action.periodId)
        : null;
      if (period && hasPayrollPayments(period)) return state;
      const shifts = [action.shift, ...state.shifts];
      const payrollPeriods = period
        ? state.payrollPeriods.map((item) => item.id === period.id
          ? { ...item, shiftIds: [...item.shiftIds, action.shift.id] }
          : item)
        : state.payrollPeriods;
      return validatePayrollPeriods(payrollPeriods, shifts) ? { ...state, shifts, payrollPeriods } : state;
    }
    case "shifts/recalculate": {
      const preview = previewShiftRecalculation(
        state.shifts,
        state.payrollPeriods,
        state.payRateHistory,
        action.effectiveDate,
      );
      if (!preview.changes.length) return state;
      const updatedById = new Map(preview.changes.map(({ after }) => [after.id, after]));
      return {
        ...state,
        shifts: state.shifts.map((shift) => updatedById.get(shift.id) ?? shift),
      };
    }
    case "shifts/recalculate-undo": {
      const changes = action.changes;
      if (!Array.isArray(changes) || changes.length === 0) return state;
      const ids = new Set();
      for (const change of changes) {
        const current = state.shifts.find((shift) => shift.id === change?.after?.id);
        if (
          !change?.before ||
          !change?.after ||
          change.before.id !== change.after.id ||
          ids.has(change.after.id) ||
          !current ||
          current.paid ||
          state.payrollPeriods.some((period) =>
            period.shiftIds.includes(current.id) && hasPayrollPayments(period)
          ) ||
          JSON.stringify(current) !== JSON.stringify(change.after) ||
          !hasValidShiftTypeAndOvertime(change.before)
        ) return state;
        ids.add(change.after.id);
      }
      const previousById = new Map(changes.map(({ before }) => [before.id, before]));
      return {
        ...state,
        shifts: state.shifts.map((shift) => previousById.get(shift.id) ?? shift),
      };
    }
    case "shifts/update": {
      const current = state.shifts.find((shift) => shift.id === action.shift?.id);
      const lockedPeriod = state.payrollPeriods.find((period) =>
        period.shiftIds.includes(action.shift?.id) && hasPayrollPayments(period)
      );
      return current && !lockedPeriod && hasValidShiftTypeAndOvertime(action.shift)
        ? { ...state, shifts: state.shifts.map((shift) => shift.id === action.shift.id ? action.shift : shift) }
        : state;
    }
    case "shifts/delete": {
      const lockedPeriod = state.payrollPeriods.find((period) =>
        period.shiftIds.includes(action.id) && hasPayrollPayments(period)
      );
      if (lockedPeriod || !state.shifts.some((shift) => shift.id === action.id)) return state;
      return {
        ...state,
        shifts: state.shifts.filter((shift) => shift.id !== action.id),
        payrollPeriods: state.payrollPeriods.map((period) => ({
          ...period,
          shiftIds: period.shiftIds.filter((id) => id !== action.id),
          shiftPaidStatusSnapshot: period.shiftPaidStatusSnapshot?.filter((entry) => entry.shiftId !== action.id) ?? null,
        })),
      };
    }
    case "shifts/set-paid":
      return !state.payrollPeriods.some((period) => period.shiftIds.includes(action.id)) &&
        state.shifts.every(hasValidShiftTypeAndOvertime)
        ? { ...state, shifts: state.shifts.map((shift) => shift.id === action.id ? { ...shift, paid: action.paid } : shift) }
        : state;
    case "payroll-periods/create": {
      const period = action.period;
      if (
        !period ||
        typeof period.id !== "string" ||
        !period.id.trim() ||
        state.payrollPeriods.some((item) => item.id === period.id) ||
        !isValidPeriodDate(period.startDate) ||
        !isValidPeriodDate(period.endDate) ||
        period.endDate < period.startDate ||
        !isValidPeriodDate(period.payday)
      ) return state;
      const created = {
        ...period,
        shiftIds: getDefaultPayrollShiftIds(state.shifts, state.payrollPeriods, period.startDate, period.endDate),
        payments: [],
        shiftPaidStatusSnapshot: null,
      };
      const payrollPeriods = [created, ...state.payrollPeriods];
      return validatePayrollPeriods(payrollPeriods, state.shifts) ? { ...state, payrollPeriods } : state;
    }
    case "payroll-periods/update": {
      const period = state.payrollPeriods.find((item) => item.id === action.period?.id);
      if (!period || hasPayrollPayments(period) ||
        !isValidPeriodDate(action.period.startDate) ||
        !isValidPeriodDate(action.period.endDate) ||
        action.period.endDate < action.period.startDate ||
        !isValidPeriodDate(action.period.payday)) return state;
      const updated = {
        ...period,
        startDate: action.period.startDate,
        endDate: action.period.endDate,
        payday: action.period.payday,
      };
      const payrollPeriods = state.payrollPeriods.map((item) => item.id === period.id ? updated : item);
      return validatePayrollPeriods(payrollPeriods, state.shifts) ? { ...state, payrollPeriods } : state;
    }
    case "payroll-periods/delete": {
      const period = state.payrollPeriods.find((item) => item.id === action.id);
      if (!period || hasPayrollPayments(period)) return state;
      return { ...state, payrollPeriods: state.payrollPeriods.filter((item) => item.id !== action.id) };
    }
    case "payroll-periods/add-shift": {
      const period = state.payrollPeriods.find((item) => item.id === action.periodId);
      if (!period || hasPayrollPayments(period) ||
        !state.shifts.some((shift) => shift.id === action.shiftId) ||
        state.payrollPeriods.some((item) => item.shiftIds.includes(action.shiftId))) return state;
      const payrollPeriods = state.payrollPeriods.map((item) => item.id === period.id
        ? { ...item, shiftIds: [...item.shiftIds, action.shiftId] }
        : item);
      return validatePayrollPeriods(payrollPeriods, state.shifts) ? { ...state, payrollPeriods } : state;
    }
    case "payroll-periods/remove-shift": {
      const period = state.payrollPeriods.find((item) => item.id === action.periodId);
      if (!period || hasPayrollPayments(period) || !period.shiftIds.includes(action.shiftId)) return state;
      const payrollPeriods = state.payrollPeriods.map((item) => item.id === period.id
        ? { ...item, shiftIds: item.shiftIds.filter((id) => id !== action.shiftId) }
        : item);
      return validatePayrollPeriods(payrollPeriods, state.shifts) ? { ...state, payrollPeriods } : state;
    }
    case "payroll-periods/payment-add": {
      const period = state.payrollPeriods.find((item) => item.id === action.periodId);
      if (!period || !isValidPayrollPayment(action.payment) ||
        state.payrollPeriods.some((item) => item.payments.some((payment) => payment.id === action.payment.id))) return state;
      const before = getPayrollPeriodFinancials(period, state.shifts);
      let updated = { ...period, payments: [...period.payments, action.payment] };
      const after = getPayrollPeriodFinancials(updated, state.shifts);
      let shifts = state.shifts;
      if (before.status !== "received" && after.status === "received") {
        updated.shiftPaidStatusSnapshot = period.shiftIds.map((id) => ({
          shiftId: id,
          paid: state.shifts.find((shift) => shift.id === id).paid,
        }));
        const periodShiftIds = new Set(period.shiftIds);
        shifts = state.shifts.map((shift) => periodShiftIds.has(shift.id) ? { ...shift, paid: true } : shift);
      }
      const payrollPeriods = state.payrollPeriods.map((item) => item.id === period.id ? updated : item);
      return validatePayrollPeriods(payrollPeriods, shifts) ? { ...state, shifts, payrollPeriods } : state;
    }
    case "payroll-periods/payment-update": {
      const period = state.payrollPeriods.find((item) => item.id === action.periodId);
      const existingPayment = period?.payments.find((payment) => payment.id === action.payment?.id);
      if (!period || !existingPayment || !isValidPayrollPayment(action.payment) ||
        state.payrollPeriods.some((item) => item.id !== period.id &&
          item.payments.some((payment) => payment.id === action.payment.id))) return state;

      const before = getPayrollPeriodFinancials(period, state.shifts);
      let updated = {
        ...period,
        payments: period.payments.map((payment) => payment.id === action.payment.id ? action.payment : payment),
      };
      const after = getPayrollPeriodFinancials(updated, state.shifts);
      let shifts = state.shifts;
      if (before.status !== "received" && after.status === "received") {
        updated.shiftPaidStatusSnapshot = period.shiftIds.map((id) => ({
          shiftId: id,
          paid: state.shifts.find((shift) => shift.id === id).paid,
        }));
        const periodShiftIds = new Set(period.shiftIds);
        shifts = state.shifts.map((shift) => periodShiftIds.has(shift.id) ? { ...shift, paid: true } : shift);
      } else if (before.status === "received" && after.status !== "received") {
        const previousStatuses = new Map(period.shiftPaidStatusSnapshot.map((entry) => [entry.shiftId, entry.paid]));
        shifts = state.shifts.map((shift) => previousStatuses.has(shift.id)
          ? { ...shift, paid: previousStatuses.get(shift.id) }
          : shift);
        updated.shiftPaidStatusSnapshot = null;
      }
      const payrollPeriods = state.payrollPeriods.map((item) => item.id === period.id ? updated : item);
      return validatePayrollPeriods(payrollPeriods, shifts) ? { ...state, shifts, payrollPeriods } : state;
    }
    case "payroll-periods/payment-delete": {
      const period = state.payrollPeriods.find((item) => item.id === action.periodId);
      if (!period || !period.payments.some((payment) => payment.id === action.paymentId)) return state;
      const before = getPayrollPeriodFinancials(period, state.shifts);
      let updated = { ...period, payments: period.payments.filter((payment) => payment.id !== action.paymentId) };
      const after = getPayrollPeriodFinancials(updated, state.shifts);
      let shifts = state.shifts;
      if (before.status === "received" && after.status !== "received") {
        const previousStatuses = new Map(period.shiftPaidStatusSnapshot.map((entry) => [entry.shiftId, entry.paid]));
        shifts = state.shifts.map((shift) => previousStatuses.has(shift.id)
          ? { ...shift, paid: previousStatuses.get(shift.id) }
          : shift);
        updated.shiftPaidStatusSnapshot = null;
      }
      const payrollPeriods = state.payrollPeriods.map((item) => item.id === period.id ? updated : item);
      return validatePayrollPeriods(payrollPeriods, shifts) ? { ...state, shifts, payrollPeriods } : state;
    }
    case "payday/save":
      return typeof action.value === "string" && (action.value === "" || isValidDateKey(action.value))
        ? { ...state, nextPayday: action.value }
        : state;
    case "pay-rates/save": {
      const payRateHistory = addPayRateHistoryEntry(state.payRateHistory, action.entry);
      return payRateHistory ? { ...state, payRateHistory } : state;
    }
    case "pondo/upsert": {
      if (!action.item || !Number.isFinite(action.item.amount) || action.item.amount > MAX_STORED_AMOUNT || !["in", "out"].includes(action.item.type)) return state;
      const item = { ...action.item, amount: roundMoney(action.item.amount) };
      if (item.amount <= 0) return state;
      const exists = state.pondoTransactions.some((entry) => entry.id === item.id);
      const pondoTransactions = exists
        ? state.pondoTransactions.map((entry) => entry.id === item.id ? item : entry)
        : [item, ...state.pondoTransactions];
      return validatePondoTransactions(pondoTransactions)
        ? {
        ...state,
        pondoTransactions,
      }
        : state;
    }
    case "pondo/delete": {
      if (!state.pondoTransactions.some((item) => item.id === action.id)) return state;
      const pondoTransactions = state.pondoTransactions.filter((item) => item.id !== action.id);
      return validatePondoTransactions(pondoTransactions) ? { ...state, pondoTransactions } : state;
    }
    case "pondo/restore": {
      const item = action.item;
      if (!item || typeof item.id !== "string" || state.pondoTransactions.some((entry) => entry.id === item.id)) return state;
      const pondoTransactions = [...state.pondoTransactions, item];
      return validatePondoTransactions(pondoTransactions) ? { ...state, pondoTransactions } : state;
    }
    case "savings-goals/save": {
      if (!isValidGoal(action.goal)) return state;
      const current = state.savingsGoals.find((item) => item.id === action.goal.id);
      if (current?.archived) return state;
      const goal = {
        ...action.goal,
        name: action.goal.name.trim(),
        target: roundMoney(action.goal.target),
        openingBalance: current?.openingBalance ?? 0,
        archived: current?.archived ?? false,
        transactions: action.goal.transactions.map((item) => ({ ...item, amount: roundMoney(item.amount) })),
      };
      const exists = state.savingsGoals.some((item) => item.id === goal.id);
      if (goal.kind === "iphone" && state.savingsGoals.some((item) => item.kind === "iphone" && item.id !== goal.id)) return state;
      const getLinkedTransactions = (transactions) => transactions.filter((item) =>
        item.type === "transfer-in" ||
        item.type === "transfer-out" ||
        item.type === "financing-payment",
      );
      const hasUnchangedLinkedTransactions = !current || JSON.stringify(
        getLinkedTransactions(current.transactions),
      ) === JSON.stringify(
        getLinkedTransactions(goal.transactions),
      );
      if (!hasUnchangedLinkedTransactions) return state;
      const savingsGoals = exists
        ? state.savingsGoals.map((item) => item.id === goal.id ? goal : item)
        : [...state.savingsGoals, goal];
      return validateSavingsGoals(savingsGoals) ? { ...state, savingsGoals } : state;
    }
    case "savings-goals/delete": {
      const goal = state.savingsGoals.find((item) => item.id === action.id);
      if (!goal || goal.archived || getSavingsGoalBalanceCentavos(goal) !== 0) return state;
      const savingsGoals = state.savingsGoals.map((item) =>
        item.id === goal.id ? { ...item, archived: true } : item,
      );
      return validateSavingsGoals(savingsGoals) ? { ...state, savingsGoals } : state;
    }
    case "savings-goals/restore": {
      const goal = state.savingsGoals.find((item) => item.id === action.id);
      if (!goal?.archived) return state;
      const savingsGoals = state.savingsGoals.map((item) =>
        item.id === goal.id ? { ...item, archived: false } : item,
      );
      return validateSavingsGoals(savingsGoals) ? { ...state, savingsGoals } : state;
    }
    case "savings-transactions/upsert": {
      const goal = state.savingsGoals.find((item) => item.id === action.goalId);
      if (!goal || !action.transaction) return state;
      const transactions = goal.transactions.some((item) => item.id === action.transaction.id)
        ? goal.transactions.map((item) => item.id === action.transaction.id ? action.transaction : item)
        : [action.transaction, ...goal.transactions];
      return paceReducer(state, {
        type: "savings-goals/save",
        goal: { ...goal, transactions },
      });
    }
    case "savings-transactions/delete": {
      const goal = state.savingsGoals.find((item) => item.id === action.goalId);
      if (!goal || !goal.transactions.some((item) => item.id === action.id)) return state;
      return paceReducer(state, {
        type: "savings-goals/save",
        goal: { ...goal, transactions: goal.transactions.filter((item) => item.id !== action.id) },
      });
    }
    case "savings-transfers/create": {
      const transfer = action.transfer;
      if (
        !transfer ||
        typeof transfer.id !== "string" ||
        !transfer.id.trim() ||
        !isValidDateKey(transfer.date) ||
        !Number.isFinite(transfer.amount) ||
        transfer.amount <= 0 ||
        transfer.amount > MAX_STORED_AMOUNT ||
        (transfer.note != null && (typeof transfer.note !== "string" || transfer.note.length > 160)) ||
        (transfer.createdAt != null && !Number.isFinite(transfer.createdAt)) ||
        state.savingsGoals.some((goal) => goal.transactions.some((item) => item.transferId === transfer.id))
      ) return state;
      const fromGoal = state.savingsGoals.find((goal) => goal.id === transfer.fromGoalId);
      const toGoal = state.savingsGoals.find((goal) => goal.id === transfer.toGoalId);
      if (!fromGoal || !toGoal || fromGoal.id === toGoal.id || fromGoal.archived || toGoal.archived) return state;
      const amount = roundMoney(transfer.amount);
      if (amount <= 0) return state;
      const createdAt = transfer.createdAt ?? Date.now();
      const transferOut = {
        id: `${transfer.id}-out`,
        transferId: transfer.id,
        linkedGoalId: toGoal.id,
        date: transfer.date,
        type: "transfer-out",
        amount,
        note: transfer.note?.trim() ?? "",
        createdAt,
      };
      const transferIn = {
        id: `${transfer.id}-in`,
        transferId: transfer.id,
        linkedGoalId: fromGoal.id,
        date: transfer.date,
        type: "transfer-in",
        amount,
        note: transfer.note?.trim() ?? "",
        createdAt,
      };
      const savingsGoals = state.savingsGoals.map((goal) =>
        goal.id === fromGoal.id
          ? { ...goal, transactions: [transferOut, ...goal.transactions] }
          : goal.id === toGoal.id
            ? { ...goal, transactions: [transferIn, ...goal.transactions] }
            : goal,
      );
      return validateSavingsGoals(savingsGoals) ? { ...state, savingsGoals } : state;
    }
    case "savings-transfers/delete": {
      const transferId = action.transferId;
      const matches = state.savingsGoals.flatMap((goal) =>
        goal.transactions
          .filter((item) => item.transferId === transferId)
          .map((transaction) => ({ goal, transaction })),
      );
      if (typeof transferId !== "string" || matches.length !== 2) return state;
      const savingsGoals = state.savingsGoals.map((goal) => ({
        ...goal,
        transactions: goal.transactions.filter((item) => item.transferId !== transferId),
      }));
      return validateSavingsGoals(savingsGoals) ? { ...state, savingsGoals } : state;
    }
    case "iphone-financing/save-plan": {
      const current = state.iphoneFinancingPlan;
      if (!action.plan || current?.payments.length) return state;
      const plan = {
        ...action.plan,
        payments: current?.payments ?? [],
        savingsBufferAmount: current?.savingsBufferAmount ?? action.plan?.savingsBufferAmount ?? null,
        incomeOverride: current?.incomeOverride ?? action.plan?.incomeOverride ?? null,
      };
      return validateIPhoneFinancingPlan(plan, state.savingsGoals)
        ? { ...state, iphoneFinancingPlan: plan }
        : state;
    }
    case "iphone-financing/save-settings": {
      const current = state.iphoneFinancingPlan;
      if (!current) return state;
      const plan = {
        ...current,
        savingsBufferAmount: action.savingsBufferAmount,
        incomeOverride: action.incomeOverride,
      };
      return validateIPhoneFinancingPlan(plan, state.savingsGoals)
        ? { ...state, iphoneFinancingPlan: plan }
        : state;
    }
    case "iphone-financing/payment-add": {
      const current = state.iphoneFinancingPlan;
      const payment = action.payment;
      if (
        !current ||
        typeof action.fromSavings !== "boolean" ||
        !validateIPhoneFinancingPayment(payment) ||
        current.payments.some((item) => item.id === payment.id)
      ) return state;
      const obligation = getIPhoneFinancingObligations(current).find((item) =>
        item.type === payment.type && item.installmentNumber === payment.installmentNumber,
      );
      if (!obligation || getIPhoneObligationOutstandingCentavos(current, obligation) < toCentavos(payment.amount)) {
        return state;
      }

      let savingsGoals = state.savingsGoals;
      let savedPayment = { ...payment };
      if (action.fromSavings) {
        const goal = savingsGoals.find((item) => item.kind === "iphone" && !item.archived);
        const transactionId = `iphone-financing-${payment.id}`;
        if (!goal || goal.transactions.some((item) => item.id === transactionId)) return state;
        savedPayment.savingsTransactionId = transactionId;
        const transaction = {
          id: transactionId,
          date: payment.date,
          type: "financing-payment",
          amount: payment.amount,
          note: payment.note ?? "",
          ...(payment.createdAt == null ? {} : { createdAt: payment.createdAt }),
          financingPlanId: current.id,
          financingPaymentId: payment.id,
        };
        savingsGoals = savingsGoals.map((item) => item.id === goal.id
          ? { ...item, transactions: [transaction, ...item.transactions] }
          : item);
      } else if (payment.savingsTransactionId != null) {
        return state;
      }

      const plan = { ...current, payments: [...current.payments, savedPayment] };
      return validateSavingsGoals(savingsGoals) && validateIPhoneFinancingPlan(plan, savingsGoals)
        ? { ...state, savingsGoals, iphoneFinancingPlan: plan }
        : state;
    }
    case "iphone-financing/payment-undo": {
      const current = state.iphoneFinancingPlan;
      if (!current) return state;
      const payment = current.payments.find((item) => item.id === action.paymentId);
      if (!payment) return state;
      const plan = {
        ...current,
        payments: current.payments.filter((item) => item.id !== payment.id),
      };
      const savingsGoals = payment.savingsTransactionId == null
        ? state.savingsGoals
        : state.savingsGoals.map((goal) => ({
          ...goal,
          transactions: goal.transactions.filter((item) => item.id !== payment.savingsTransactionId),
        }));
      return validateSavingsGoals(savingsGoals) && validateIPhoneFinancingPlan(plan, savingsGoals)
        ? { ...state, savingsGoals, iphoneFinancingPlan: plan }
        : state;
    }
    case "preferences/save":
      return action.preferences &&
        typeof action.preferences.soundEffects === "boolean" &&
        typeof action.preferences.celebrations === "boolean" &&
      typeof action.preferences.animations === "boolean" &&
      ["light", "dark", "system"].includes(action.preferences.theme)
        ? { ...state, preferences: { ...action.preferences } }
        : state;
    case "thirteenth-month/save":
      return Number.isFinite(action.amount) &&
        action.amount >= 0 &&
        action.amount <= MAX_STORED_AMOUNT &&
        Number.isInteger(action.year)
        ? {
          ...state,
          thirteenthMonthPriorPay: roundMoney(action.amount),
          thirteenthMonthPriorPayYear: action.year,
          thirteenthMonthPriorPayByYear: {
            ...state.thirteenthMonthPriorPayByYear,
            [String(action.year)]: roundMoney(action.amount),
          },
        }
        : state;
    case "import/replace":
      return canReplaceData(action.data)
        ? { ...state, ...action.data, preferences: { ...action.data.preferences }, storageStatus: "ready", storageReason: "" }
        : state;
    case "achievements/sync":
      return validateAchievementRecords(action.achievements)
        ? { ...state, achievements: action.achievements }
        : state;
    case "activity/sync":
      return validateActivityEvents(action.activityEvents)
        ? { ...state, activityEvents: action.activityEvents }
        : state;
    case "celebration/set":
      return { ...state, celebrationEvent: action.event };
    case "celebration/clear":
      return state.celebrationEvent?.id === action.id ? { ...state, celebrationEvent: null } : state;
    default:
      return state;
  }
}
