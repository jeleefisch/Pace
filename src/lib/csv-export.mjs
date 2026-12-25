const WORK_LOG_HEADERS = [
  "Date",
  "Shift type",
  "Regular hours",
  "Overtime hours",
  "Earnings (PHP)",
  "Payment status",
  "Payroll period start",
  "Payroll period end",
  "Payday",
];

const PONDO_HEADERS = ["Transaction date", "Description", "Transaction type", "Amount (PHP)"];

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export function createCsv(headers, rows) {
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function createWorkLogCsv(shifts, payrollPeriods = []) {
  const periodByShift = new Map();
  for (const period of payrollPeriods) {
    for (const shiftId of period.shiftIds) periodByShift.set(shiftId, period);
  }
  return createCsv(WORK_LOG_HEADERS, shifts.map((shift) => {
    const period = periodByShift.get(shift.id);
    return [
      shift.date,
      shift.shiftType,
      Number.isFinite(shift.hours) ? shift.hours : "",
      Number.isFinite(shift.overtimeHours) ? shift.overtimeHours : "",
      Number.isFinite(shift.amount) ? shift.amount.toFixed(2) : "",
      shift.paid ? "Paid" : "Unpaid",
      period?.startDate ?? "",
      period?.endDate ?? "",
      period?.payday ?? "",
    ];
  }));
}

export function createPondoCsv(transactions) {
  return createCsv(PONDO_HEADERS, transactions.map((transaction) => [
    transaction.date,
    transaction.note ?? "",
    transaction.type === "in" ? "Money in" : "Money out",
    Number.isFinite(transaction.amount) ? transaction.amount.toFixed(2) : "",
  ]));
}

export function filterRecordsByDateRange(records, { startDate = "", endDate = "", dateKey = "date" } = {}) {
  return records.filter((record) => {
    const date = record[dateKey];
    return typeof date === "string" && (!startDate || date >= startDate) && (!endDate || date <= endDate);
  });
}

export function getCsvFilename(kind, { records = [], month = "", year = new Date().getFullYear() } = {}) {
  if (kind !== "work-log" && kind !== "pondo") throw new RangeError("CSV export kind must be work-log or pondo.");
  const prefix = `pace-${kind}`;
  if (/^\d{4}-\d{2}$/.test(month)) return `${prefix}-${month}.csv`;
  const years = new Set(records.map((record) => record.date?.slice(0, 4)).filter((value) => /^\d{4}$/.test(value ?? "")));
  if (years.size === 1) return `${prefix}-${years.values().next().value}.csv`;
  if (years.size > 1) return `${prefix}-all-years.csv`;
  return `${prefix}-${year}.csv`;
}
