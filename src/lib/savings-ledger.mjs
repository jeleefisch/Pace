import { fromCentavos, toCentavos } from "./payroll-periods.mjs";

const MAX_AMOUNT = 100_000_000;
const SAVINGS_TYPES = new Set([
  "contribution",
  "withdrawal",
  "transfer-in",
  "transfer-out",
  "financing-payment",
]);

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function validAmount(value, { allowZero = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 ||
    (!allowZero && value === 0) || value > MAX_AMOUNT) return false;
  return Math.abs(value * 100 - toCentavos(value)) < 0.00001;
}

function validTransactionBase(transaction) {
  return Boolean(
    transaction &&
    typeof transaction === "object" &&
    !Array.isArray(transaction) &&
    typeof transaction.id === "string" &&
    transaction.id.trim() &&
    validDate(transaction.date) &&
    validAmount(transaction.amount) &&
    (transaction.note == null || typeof transaction.note === "string" && transaction.note.length <= 160) &&
    (transaction.createdAt == null || Number.isFinite(transaction.createdAt))
  );
}

function chronologicalTransactions(transactions) {
  return transactions
    .map((transaction, index) => ({ transaction, index }))
    .sort((left, right) =>
      left.transaction.date.localeCompare(right.transaction.date) ||
      (left.transaction.createdAt ?? 0) - (right.transaction.createdAt ?? 0) ||
      right.index - left.index,
    )
    .map(({ transaction }) => transaction);
}

export function getSavingsTransactionDeltaCentavos(transaction) {
  const amount = toCentavos(transaction.amount);
  return transaction.type === "contribution" || transaction.type === "transfer-in"
    ? amount
    : -amount;
}

export function getSavingsGoalBalanceCentavos(goal, transactions = goal.transactions) {
  return toCentavos(goal.openingBalance ?? 0) + transactions.reduce(
    (balance, transaction) => balance + getSavingsTransactionDeltaCentavos(transaction),
    0,
  );
}

export function getSavingsGoalBalance(goal) {
  return fromCentavos(getSavingsGoalBalanceCentavos(goal));
}

export function getSavingsGoalHistory(goal) {
  const ordered = chronologicalTransactions(goal.transactions);
  let balance = toCentavos(goal.openingBalance ?? 0);
  const entries = ordered.map((transaction) => {
    balance += getSavingsTransactionDeltaCentavos(transaction);
    return { ...transaction, runningBalance: fromCentavos(balance) };
  }).reverse();
  if (toCentavos(goal.openingBalance ?? 0) > 0) {
    entries.push({
      id: `opening-${goal.id}`,
      type: "opening",
      date: null,
      amount: fromCentavos(toCentavos(goal.openingBalance)),
      runningBalance: fromCentavos(toCentavos(goal.openingBalance)),
    });
  }
  return entries;
}

export function validateSavingsGoals(goals) {
  if (!Array.isArray(goals)) return false;
  const goalById = new Map();
  const transactionIds = new Set();
  const transfers = new Map();

  for (const goal of goals) {
    if (
      !goal ||
      typeof goal !== "object" ||
      Array.isArray(goal) ||
      typeof goal.id !== "string" ||
      !goal.id.trim() ||
      goalById.has(goal.id) ||
      typeof goal.name !== "string" ||
      !goal.name.trim() ||
      goal.name.trim().length > 80 ||
      !validAmount(goal.target) ||
      !validAmount(goal.openingBalance, { allowZero: true }) ||
      typeof goal.archived !== "boolean" ||
      !["standard", "iphone"].includes(goal.kind) ||
      !Array.isArray(goal.transactions)
    ) return false;
    goalById.set(goal.id, goal);

    for (const transaction of goal.transactions) {
      if (!validTransactionBase(transaction) ||
        !SAVINGS_TYPES.has(transaction.type) ||
        transactionIds.has(transaction.id)) return false;
      transactionIds.add(transaction.id);

      const isTransfer = transaction.type === "transfer-in" || transaction.type === "transfer-out";
      const isFinancingPayment = transaction.type === "financing-payment";
      if (isTransfer) {
        if (
          typeof transaction.transferId !== "string" ||
          !transaction.transferId.trim() ||
          typeof transaction.linkedGoalId !== "string" ||
          !transaction.linkedGoalId.trim() ||
          transaction.linkedGoalId === goal.id
        ) return false;
        const pair = transfers.get(transaction.transferId) ?? [];
        pair.push({ goalId: goal.id, transaction });
        transfers.set(transaction.transferId, pair);
      } else if (isFinancingPayment) {
        if (
          typeof transaction.financingPlanId !== "string" ||
          !transaction.financingPlanId.trim() ||
          typeof transaction.financingPaymentId !== "string" ||
          !transaction.financingPaymentId.trim() ||
          transaction.transferId != null ||
          transaction.linkedGoalId != null
        ) return false;
      } else if (
        transaction.transferId != null ||
        transaction.linkedGoalId != null ||
        transaction.financingPlanId != null ||
        transaction.financingPaymentId != null
      ) {
        return false;
      }
    }

    let balance = toCentavos(goal.openingBalance);
    for (const transaction of chronologicalTransactions(goal.transactions)) {
      balance += getSavingsTransactionDeltaCentavos(transaction);
      if (balance < 0) return false;
    }
    if (goal.archived && balance !== 0) return false;
  }

  for (const pair of transfers.values()) {
    if (pair.length !== 2) return false;
    const outgoing = pair.find(({ transaction }) => transaction.type === "transfer-out");
    const incoming = pair.find(({ transaction }) => transaction.type === "transfer-in");
    if (
      !outgoing ||
      !incoming ||
      outgoing.goalId !== incoming.transaction.linkedGoalId ||
      incoming.goalId !== outgoing.transaction.linkedGoalId ||
      outgoing.transaction.date !== incoming.transaction.date ||
      toCentavos(outgoing.transaction.amount) !== toCentavos(incoming.transaction.amount)
    ) return false;
  }

  return goals.filter((goal) => goal.kind === "iphone").length <= 1;
}

export function getPondoBalanceCentavos(transactions) {
  return transactions.reduce(
    (balance, transaction) => balance + (transaction.type === "in" ? toCentavos(transaction.amount) : -toCentavos(transaction.amount)),
    0,
  );
}

export function getPondoHistory(transactions) {
  let balance = 0;
  return chronologicalTransactions(transactions).map((transaction) => {
    balance += transaction.type === "in" ? toCentavos(transaction.amount) : -toCentavos(transaction.amount);
    return { ...transaction, runningBalance: fromCentavos(balance) };
  }).reverse();
}

export function calculatePondoTotals(transactions) {
  const totals = transactions.reduce((result, transaction) => {
    if (transaction.type === "in") result.moneyIn += toCentavos(transaction.amount);
    else result.moneyOut += toCentavos(transaction.amount);
    return result;
  }, { moneyIn: 0, moneyOut: 0 });
  return {
    moneyIn: fromCentavos(totals.moneyIn),
    moneyOut: fromCentavos(totals.moneyOut),
  };
}

export function validatePondoTransactions(transactions) {
  if (!Array.isArray(transactions)) return false;
  const ids = new Set();
  for (const transaction of transactions) {
    if (
      !validTransactionBase(transaction) ||
      !["in", "out"].includes(transaction.type) ||
      ids.has(transaction.id)
    ) return false;
    ids.add(transaction.id);
  }
  let balance = 0;
  for (const transaction of chronologicalTransactions(transactions)) {
    balance += transaction.type === "in" ? toCentavos(transaction.amount) : -toCentavos(transaction.amount);
    if (balance < 0) return false;
  }
  return true;
}
