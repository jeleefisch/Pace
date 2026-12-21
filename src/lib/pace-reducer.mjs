import { roundMoney } from "./pace-calculations.mjs";
import {
  getDefaultPayrollShiftIds,
  getPayrollPeriodFinancials,
  hasPayrollPayments,
  isValidPeriodDate,
  isValidPayrollPayment,
  validatePayrollPeriods,
} from "./payroll-periods.mjs";

const MAX_STORED_AMOUNT = 100_000_000;

export const initialPaceState = {
  shifts: [],
  payrollPeriods: [],
  nextPayday: "",
  pondoTransactions: [],
  savingsGoals: [],
  thirteenthMonthPriorPay: 0,
  thirteenthMonthPriorPayYear: null,
  preferences: { soundEffects: true, celebrations: true, animations: true },
  storageStatus: "loading",
  storageReason: "",
  celebrationEvent: null,
};

const signedPondoAmount = (item) => item.type === "in" ? item.amount : -item.amount;
const transactionDelta = (item) => item.type === "contribution" ? item.amount : -item.amount;
const goalBalance = (goal) => roundMoney(goal.transactions.reduce((total, item) => total + transactionDelta(item), 0));

function isValidDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function hasValidShiftTypeAndOvertime(shift) {
  return Boolean(
    shift &&
    ["day", "night"].includes(shift.shiftType) &&
    !(shift.shiftType === "night" && shift.overtimeHours != null && shift.overtimeHours !== 0) &&
    !(shift.shiftType === "night" && shift.appliedOvertimeRate != null && shift.appliedOvertimeRate !== 0)
  );
}

function isValidGoal(goal) {
  return Boolean(
    goal &&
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
      ["contribution", "withdrawal"].includes(item.type) &&
      Number.isFinite(item.amount) &&
      roundMoney(item.amount) > 0 &&
      roundMoney(item.amount) <= MAX_STORED_AMOUNT
    )
  );
}

function canReplaceData(data) {
  return Boolean(
    data &&
    Array.isArray(data.shifts) &&
    new Set(data.shifts.map((shift) => shift?.id)).size === data.shifts.length &&
    data.shifts.every(hasValidShiftTypeAndOvertime) &&
    Array.isArray(data.payrollPeriods) &&
    validatePayrollPeriods(data.payrollPeriods, data.shifts) &&
    Array.isArray(data.pondoTransactions) &&
    Array.isArray(data.savingsGoals) &&
    data.pondoTransactions.every((item) =>
      item &&
      Number.isFinite(item.amount) &&
      item.amount > 0 &&
      ["in", "out"].includes(item.type)
    ) &&
    data.pondoTransactions.reduce((balance, item) => balance + signedPondoAmount(item), 0) >= 0 &&
    data.savingsGoals.every((goal) => isValidGoal(goal) && goalBalance(goal) >= 0) &&
    data.savingsGoals.filter((goal) => goal.kind === "iphone").length <= 1 &&
    data.preferences &&
    typeof data.preferences.soundEffects === "boolean" &&
    typeof data.preferences.celebrations === "boolean" &&
    typeof data.preferences.animations === "boolean"
  );
}

export function paceReducer(state, action) {
  switch (action.type) {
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
    case "pondo/upsert": {
      if (!action.item || !Number.isFinite(action.item.amount) || action.item.amount > MAX_STORED_AMOUNT || !["in", "out"].includes(action.item.type)) return state;
      const item = { ...action.item, amount: roundMoney(action.item.amount) };
      if (item.amount <= 0) return state;
      const base = state.pondoTransactions
        .filter((entry) => entry.id !== item.id)
        .reduce((balance, entry) => balance + signedPondoAmount(entry), 0);
      if (roundMoney(roundMoney(base) + signedPondoAmount(item)) < 0) return state;
      const exists = state.pondoTransactions.some((entry) => entry.id === item.id);
      return {
        ...state,
        pondoTransactions: exists
          ? state.pondoTransactions.map((entry) => entry.id === item.id ? item : entry)
          : [item, ...state.pondoTransactions],
      };
    }
    case "pondo/delete": {
      if (!state.pondoTransactions.some((item) => item.id === action.id)) return state;
      const pondoTransactions = state.pondoTransactions.filter((item) => item.id !== action.id);
      if (pondoTransactions.reduce((balance, item) => balance + signedPondoAmount(item), 0) < 0) return state;
      return { ...state, pondoTransactions };
    }
    case "savings-goals/save": {
      if (!isValidGoal(action.goal)) return state;
      const goal = {
        ...action.goal,
        name: action.goal.name.trim(),
        target: roundMoney(action.goal.target),
        transactions: action.goal.transactions.map((item) => ({ ...item, amount: roundMoney(item.amount) })),
      };
      if (goalBalance(goal) < 0) return state;
      const exists = state.savingsGoals.some((item) => item.id === goal.id);
      if (goal.kind === "iphone" && state.savingsGoals.some((item) => item.kind === "iphone" && item.id !== goal.id)) return state;
      return {
        ...state,
        savingsGoals: exists
          ? state.savingsGoals.map((item) => item.id === goal.id ? goal : item)
          : [...state.savingsGoals, goal],
      };
    }
    case "savings-goals/delete":
      return { ...state, savingsGoals: state.savingsGoals.filter((goal) => goal.id !== action.id) };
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
    case "preferences/save":
      return action.preferences &&
        typeof action.preferences.soundEffects === "boolean" &&
        typeof action.preferences.celebrations === "boolean" &&
        typeof action.preferences.animations === "boolean"
        ? { ...state, preferences: { ...action.preferences } }
        : state;
    case "thirteenth-month/save":
      return Number.isFinite(action.amount) &&
        action.amount >= 0 &&
        action.amount <= MAX_STORED_AMOUNT &&
        Number.isInteger(action.year)
        ? { ...state, thirteenthMonthPriorPay: roundMoney(action.amount), thirteenthMonthPriorPayYear: action.year }
        : state;
    case "import/replace":
      return canReplaceData(action.data)
        ? { ...state, ...action.data, preferences: { ...action.data.preferences }, storageStatus: "ready", storageReason: "" }
        : state;
    case "celebration/set":
      return { ...state, celebrationEvent: action.event };
    case "celebration/clear":
      return state.celebrationEvent?.id === action.id ? { ...state, celebrationEvent: null } : state;
    default:
      return state;
  }
}
