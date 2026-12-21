import { fromCentavos, toCentavos } from "./payroll-periods.mjs";
import { getSavingsGoalBalanceCentavos } from "./savings-ledger.mjs";

export const MAX_FINANCING_AMOUNT = 100_000_000;
export const MAX_FINANCING_MONTHS = 600;
export const MAX_FINANCING_FEES = 20;

const paymentTypes = new Set(["down-payment", "installment"]);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;
}

export function isFinancingDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

function isMoneyAmount(value, { allowZero = false } = {}) {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    (allowZero || value > 0) &&
    value <= MAX_FINANCING_AMOUNT &&
    Math.abs(value * 100 - toCentavos(value)) < 0.00001;
}

function addMonthsClamped(dateKey, offset) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const targetMonthIndex = year * 12 + month - 1 + offset;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const finalDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const dueDay = Math.min(day, finalDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;
}

export function getIPhoneInstallmentSchedule(plan) {
  if (
    !plan ||
    !Number.isInteger(plan.months) ||
    plan.months < 1 ||
    plan.months > MAX_FINANCING_MONTHS ||
    !isFinancingDateKey(plan.firstDueDate) ||
    !isMoneyAmount(plan.devicePrice) ||
    !isMoneyAmount(plan.downPayment, { allowZero: true }) ||
    plan.downPayment > plan.devicePrice ||
    !["quoted", "zero-interest"].includes(plan.interestMode) ||
    (plan.interestMode === "quoted" && !isMoneyAmount(plan.quotedInstallment)) ||
    (plan.interestMode === "zero-interest" && plan.quotedInstallment !== null)
  ) return [];

  const principalCentavos = toCentavos(plan.devicePrice) - toCentavos(plan.downPayment);
  const quotedCentavos = plan.interestMode === "quoted" ? toCentavos(plan.quotedInstallment) : null;
  const regularCentavos = plan.interestMode === "zero-interest"
    ? Math.floor(principalCentavos / plan.months)
    : quotedCentavos;

  return Array.from({ length: plan.months }, (_, index) => {
    const amountCentavos = plan.interestMode === "zero-interest" && index === plan.months - 1
      ? principalCentavos - regularCentavos * (plan.months - 1)
      : regularCentavos;
    return {
      installmentNumber: index + 1,
      dueDate: addMonthsClamped(plan.firstDueDate, index),
      amount: fromCentavos(amountCentavos),
    };
  });
}

export function getIPhoneFinancingObligations(plan) {
  const obligations = [];
  if (toCentavos(plan.downPayment) > 0) {
    obligations.push({
      type: "down-payment",
      installmentNumber: null,
      dueDate: null,
      amount: plan.downPayment,
    });
  }
  for (const installment of getIPhoneInstallmentSchedule(plan)) {
    obligations.push({ type: "installment", ...installment });
  }
  return obligations;
}

export function getIPhoneObligationPaidCentavos(plan, type, installmentNumber = null) {
  return plan.payments.reduce((total, payment) =>
    total + (payment.type === type && payment.installmentNumber === installmentNumber
      ? toCentavos(payment.amount)
      : 0), 0);
}

export function getIPhoneObligationOutstandingCentavos(plan, obligation) {
  return Math.max(
    0,
    toCentavos(obligation.amount) -
      getIPhoneObligationPaidCentavos(plan, obligation.type, obligation.installmentNumber),
  );
}

export function getNextIPhonePayment(plan) {
  return getIPhoneFinancingObligations(plan).find((obligation) =>
    getIPhoneObligationOutstandingCentavos(plan, obligation) > 0,
  ) ?? null;
}

export function getOverdueIPhoneInstallments(plan, today) {
  if (!isFinancingDateKey(today)) return [];
  return getIPhoneInstallmentSchedule(plan)
    .map((obligation) => ({
      ...obligation,
      type: "installment",
      outstandingCentavos: getIPhoneObligationOutstandingCentavos(plan, {
        ...obligation,
        type: "installment",
      }),
    }))
    .filter((obligation) => obligation.dueDate < today && obligation.outstandingCentavos > 0);
}

export function getIPhoneFinancingSummary(plan) {
  const obligations = getIPhoneFinancingObligations(plan);
  const installmentCentavos = getIPhoneInstallmentSchedule(plan)
    .reduce((total, item) => total + toCentavos(item.amount), 0);
  const scheduledCentavos = obligations.reduce((total, item) => total + toCentavos(item.amount), 0);
  const paidCentavos = plan.payments.reduce((total, payment) => total + toCentavos(payment.amount), 0);
  const feesCentavos = plan.fees.reduce((total, fee) => total + toCentavos(fee.amount), 0);
  const outstandingCentavos = obligations.reduce(
    (total, item) => total + getIPhoneObligationOutstandingCentavos(plan, item),
    0,
  );
  const downPaymentPaidCentavos = getIPhoneObligationPaidCentavos(plan, "down-payment");
  return {
    totalPaid: fromCentavos(paidCentavos),
    outstanding: fromCentavos(outstandingCentavos),
    downPaymentPaid: fromCentavos(downPaymentPaidCentavos),
    downPaymentOutstanding: fromCentavos(Math.max(0, toCentavos(plan.downPayment) - downPaymentPaidCentavos)),
    totalFinancingCost: fromCentavos(
      toCentavos(plan.downPayment) +
        getIPhoneInstallmentSchedule(plan).reduce((total, item) => total + toCentavos(item.amount), 0) +
        feesCentavos -
        toCentavos(plan.devicePrice),
    ),
    totalScheduledPayments: fromCentavos(scheduledCentavos),
    totalInstallments: fromCentavos(installmentCentavos),
    fees: fromCentavos(feesCentavos),
  };
}

export function validateIPhoneFinancingPayment(payment) {
  return Boolean(
    isPlainObject(payment) &&
    typeof payment.id === "string" &&
    payment.id.trim() &&
    paymentTypes.has(payment.type) &&
    (payment.type === "down-payment"
      ? payment.installmentNumber === null
      : Number.isInteger(payment.installmentNumber) && payment.installmentNumber > 0) &&
    isFinancingDateKey(payment.date) &&
    isMoneyAmount(payment.amount) &&
    (payment.note == null || typeof payment.note === "string" && payment.note.length <= 160) &&
    (payment.createdAt == null || Number.isFinite(payment.createdAt)) &&
    (payment.savingsTransactionId == null ||
      typeof payment.savingsTransactionId === "string" && payment.savingsTransactionId.trim()),
  );
}

export function validateIPhoneFinancingPlan(plan, savingsGoals = []) {
  if (plan === null) {
    return Array.isArray(savingsGoals) && savingsGoals.every((goal) =>
      goal.transactions.every((transaction) => transaction.type !== "financing-payment"),
    );
  }
  if (
    !Array.isArray(savingsGoals) ||
    !isPlainObject(plan) ||
    typeof plan.id !== "string" ||
    !plan.id.trim() ||
    !isMoneyAmount(plan.devicePrice) ||
    !isMoneyAmount(plan.downPayment, { allowZero: true }) ||
    plan.downPayment > plan.devicePrice ||
    !Number.isInteger(plan.months) ||
    plan.months < 1 ||
    plan.months > MAX_FINANCING_MONTHS ||
    !isFinancingDateKey(plan.firstDueDate) ||
    !["quoted", "zero-interest"].includes(plan.interestMode) ||
    (plan.interestMode === "quoted" && !isMoneyAmount(plan.quotedInstallment)) ||
    (plan.interestMode === "zero-interest" && plan.quotedInstallment !== null) ||
    !Array.isArray(plan.fees) ||
    plan.fees.length > MAX_FINANCING_FEES ||
    !Array.isArray(plan.payments) ||
    !(plan.savingsBufferAmount === null || isMoneyAmount(plan.savingsBufferAmount, { allowZero: true })) ||
    !(plan.incomeOverride === null || isMoneyAmount(plan.incomeOverride, { allowZero: true }))
  ) return false;

  const feeIds = new Set();
  for (const fee of plan.fees) {
    if (
      !isPlainObject(fee) ||
      typeof fee.id !== "string" ||
      !fee.id.trim() ||
      feeIds.has(fee.id) ||
      typeof fee.label !== "string" ||
      !fee.label.trim() ||
      fee.label.trim().length > 80 ||
      !isMoneyAmount(fee.amount)
    ) return false;
    feeIds.add(fee.id);
  }

  const schedule = getIPhoneInstallmentSchedule(plan);
  const obligations = getIPhoneFinancingObligations(plan);
  const obligationAmounts = new Map(obligations.map((obligation) => [
    `${obligation.type}:${obligation.installmentNumber ?? ""}`,
    toCentavos(obligation.amount),
  ]));
  const paymentIds = new Set();
  const linkedPaymentIds = new Set();
  const financeTransactions = savingsGoals.flatMap((goal) =>
    goal.transactions
      .filter((transaction) => transaction.type === "financing-payment")
      .map((transaction) => ({ goal, transaction })),
  );

  for (const payment of plan.payments) {
    if (!validateIPhoneFinancingPayment(payment) || paymentIds.has(payment.id)) return false;
    paymentIds.add(payment.id);
    if (payment.type === "installment" && payment.installmentNumber > schedule.length) return false;
    const key = `${payment.type}:${payment.installmentNumber ?? ""}`;
    if (!obligationAmounts.has(key)) return false;
    const linkedId = payment.savingsTransactionId;
    if (linkedId == null) continue;
    if (linkedPaymentIds.has(linkedId)) return false;
    linkedPaymentIds.add(linkedId);
    const match = financeTransactions.find(({ transaction }) => transaction.id === linkedId);
    if (
      !match ||
      match.goal.kind !== "iphone" ||
      match.transaction.financingPlanId !== plan.id ||
      match.transaction.financingPaymentId !== payment.id ||
      match.transaction.date !== payment.date ||
      toCentavos(match.transaction.amount) !== toCentavos(payment.amount)
    ) return false;
  }

  for (const obligation of obligations) {
    if (getIPhoneObligationPaidCentavos(plan, obligation.type, obligation.installmentNumber) >
      toCentavos(obligation.amount)) return false;
  }

  return financeTransactions.every(({ transaction }) =>
    transaction.financingPlanId === plan.id &&
    linkedPaymentIds.has(transaction.id),
  );
}

function monthKey(year, monthIndex) {
  const normalizedYear = year + Math.floor(monthIndex / 12);
  const normalizedMonth = ((monthIndex % 12) + 12) % 12 + 1;
  return `${normalizedYear}-${String(normalizedMonth).padStart(2, "0")}`;
}

export function getLastThreeCompleteMonthAverage(shifts, today) {
  const date = today instanceof Date
    ? today
    : typeof today === "string" && isFinancingDateKey(today)
      ? new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)), 12)
      : null;
  if (!date || Number.isNaN(date.getTime())) {
    return { available: false, monthKeys: [], monthlyTotals: [], average: null };
  }
  const monthKeys = [3, 2, 1].map((offset) => monthKey(date.getFullYear(), date.getMonth() - offset));
  const monthlyTotals = monthKeys.map((key) => {
    const monthShifts = shifts.filter((shift) =>
      typeof shift.date === "string" && shift.date.startsWith(`${key}-`),
    );
    return {
      month: key,
      shiftCount: monthShifts.length,
      earningsCentavos: monthShifts.reduce((total, shift) =>
        total + (Number.isFinite(shift.amount) ? toCentavos(shift.amount) : 0), 0),
    };
  });
  const available = monthlyTotals.every((month) => month.shiftCount > 0);
  const totalCentavos = monthlyTotals.reduce((total, month) => total + month.earningsCentavos, 0);
  return {
    available,
    monthKeys,
    monthlyTotals: monthlyTotals.map((month) => ({
      ...month,
      earnings: fromCentavos(month.earningsCentavos),
    })),
    average: available ? fromCentavos(Math.round(totalCentavos / 3)) : null,
  };
}

export function getSavingsAfterNextIPhonePaymentCentavos(goals, plan) {
  const savingsCentavos = goals.reduce((total, goal) =>
    total + (goal.archived ? 0 : getSavingsGoalBalanceCentavos(goal)), 0);
  const nextPayment = getNextIPhonePayment(plan);
  return {
    nextPayment,
    savingsCentavos,
    remainingCentavos: savingsCentavos - (nextPayment
      ? getIPhoneObligationOutstandingCentavos(plan, nextPayment)
      : 0),
  };
}
