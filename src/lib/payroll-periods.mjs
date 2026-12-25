export function isValidPeriodDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function getPaydaySuggestions(anchorDate, today = new Date(), count = 3) {
  if (!isValidPeriodDate(anchorDate) || !Number.isInteger(count) || count < 1 || count > 12 ||
    !(today instanceof Date) || Number.isNaN(today.getTime())) return [];

  const [anchorYear, anchorMonth, anchorDay] = anchorDate.split("-").map(Number);
  const anchor = Date.UTC(anchorYear, anchorMonth - 1, anchorDay);
  const reference = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const elapsedDays = Math.floor((reference - anchor) / 86_400_000);
  const cycleOffset = elapsedDays > 0 ? Math.ceil(elapsedDays / 14) : 0;
  const firstPayday = anchor + cycleOffset * 14 * 86_400_000;

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(firstPayday + index * 14 * 86_400_000);
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  });
}

export function toCentavos(amount) {
  if (!Number.isFinite(amount)) return 0;
  const centavos = amount * 100;
  return Math.round(centavos + Number.EPSILON * Math.max(1, Math.abs(centavos)));
}

export function fromCentavos(centavos) {
  return centavos / 100;
}

function isMoneyAmount(value, { allowZero = false } = {}) {
  if (!Number.isFinite(value) || value < 0 || (!allowZero && value === 0) || value > 100_000_000) return false;
  return Math.abs(value * 100 - toCentavos(value)) < 0.00001;
}

function isNonEmptyId(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function getPayrollPeriodFinancials(period, shifts) {
  const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));
  const expectedCentavos = period.shiftIds.reduce((total, id) => {
    const shift = shiftById.get(id);
    return total + (shift ? toCentavos(shift.amount) : 0);
  }, 0);
  const receivedCentavos = period.payments.reduce((total, payment) => total + toCentavos(payment.amount), 0);
  const deductionsCentavos = period.payments.reduce((total, payment) =>
    total + payment.deductions.reduce((sum, deduction) => sum + toCentavos(deduction.amount), 0), 0);
  const outstandingCentavos = expectedCentavos - receivedCentavos - deductionsCentavos;
  const differenceCentavos = receivedCentavos - expectedCentavos;
  const status = period.payments.length === 0
    ? "not-received"
    : outstandingCentavos > 0
      ? "partly-received"
      : "received";
  return {
    expectedCentavos,
    receivedCentavos,
    deductionsCentavos,
    outstandingCentavos,
    overpaymentCentavos: Math.max(0, -outstandingCentavos),
    differenceCentavos,
    expected: fromCentavos(expectedCentavos),
    received: fromCentavos(receivedCentavos),
    deductions: fromCentavos(deductionsCentavos),
    outstanding: fromCentavos(outstandingCentavos),
    overpayment: fromCentavos(Math.max(0, -outstandingCentavos)),
    difference: fromCentavos(differenceCentavos),
    status,
  };
}

export function getDefaultPayrollShiftIds(shifts, periods, startDate, endDate) {
  const assignedShiftIds = new Set(periods.flatMap((period) => period.shiftIds));
  return shifts
    .filter((shift) =>
      !shift.paid &&
      !assignedShiftIds.has(shift.id) &&
      typeof shift.date === "string" &&
      shift.date >= startDate &&
      shift.date <= endDate
    )
    .map((shift) => shift.id);
}

export function getPayrollPeriodForShift(periods, shiftId) {
  return periods.find((period) => period.shiftIds.includes(shiftId)) ?? null;
}

export function hasPayrollPayments(period) {
  return Boolean(period?.payments?.length);
}

export function isValidPayrollPayment(payment) {
  return Boolean(
    payment &&
    isNonEmptyId(payment.id) &&
    isValidPeriodDate(payment.date) &&
    isMoneyAmount(payment.amount) &&
    Array.isArray(payment.deductions) &&
    payment.deductions.every((deduction) =>
      deduction &&
      isNonEmptyId(deduction.id) &&
      typeof deduction.label === "string" &&
      Boolean(deduction.label.trim()) &&
      deduction.label.trim().length <= 80 &&
      isMoneyAmount(deduction.amount)
    ) &&
    new Set(payment.deductions.map((deduction) => deduction.id)).size === payment.deductions.length
  );
}

export function validatePayrollPeriods(periods, shifts) {
  if (!Array.isArray(periods)) return false;
  const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
  const periodIds = new Set();
  const assignedShiftIds = new Set();
  const paymentIds = new Set();

  for (const period of periods) {
    if (
      !period ||
      typeof period !== "object" ||
      Array.isArray(period) ||
      !isNonEmptyId(period.id) ||
      periodIds.has(period.id) ||
      !isValidPeriodDate(period.startDate) ||
      !isValidPeriodDate(period.endDate) ||
      period.endDate < period.startDate ||
      !isValidPeriodDate(period.payday) ||
      !Array.isArray(period.shiftIds) ||
      !Array.isArray(period.payments) ||
      (period.shiftPaidStatusSnapshot !== null && !Array.isArray(period.shiftPaidStatusSnapshot))
    ) return false;

    periodIds.add(period.id);
    if (new Set(period.shiftIds).size !== period.shiftIds.length) return false;
    for (const id of period.shiftIds) {
      if (!isNonEmptyId(id) || !shiftsById.has(id) || assignedShiftIds.has(id)) return false;
      assignedShiftIds.add(id);
    }

    for (const payment of period.payments) {
      if (!isValidPayrollPayment(payment) || paymentIds.has(payment.id)) return false;
      paymentIds.add(payment.id);
    }

    const financials = getPayrollPeriodFinancials(period, shifts);
    if (financials.status === "received") {
      const snapshot = period.shiftPaidStatusSnapshot;
      if (
        !Array.isArray(snapshot) ||
        snapshot.length !== period.shiftIds.length ||
        new Set(snapshot.map((entry) => entry?.shiftId)).size !== snapshot.length ||
        snapshot.some((entry) =>
          !entry ||
          !period.shiftIds.includes(entry.shiftId) ||
          typeof entry.paid !== "boolean"
        ) ||
        period.shiftIds.some((id) => !shiftsById.get(id).paid)
      ) return false;
    } else if (period.shiftPaidStatusSnapshot !== null) {
      return false;
    }
  }
  return true;
}
