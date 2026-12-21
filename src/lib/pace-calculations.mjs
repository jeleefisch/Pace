export function roundMoney(amount) {
  if (!Number.isFinite(amount)) return 0;
  const centavos = amount * 100;
  return Math.round(centavos + Number.EPSILON * Math.max(1, Math.abs(centavos))) / 100;
}

export function calculateShiftPay(shiftType, overtimeHours, rates) {
  // Pay rules: day base + day OT; night base only until a night OT rate is confirmed.
  const base = shiftType === "night" ? rates.night : rates.day;
  const overtime = shiftType === "day" && Number.isFinite(overtimeHours) && overtimeHours > 0
    ? overtimeHours * rates.dayOvertime
    : 0;
  return roundMoney(base + overtime);
}

export function calculatePayoutEstimate(shifts) {
  // The payout estimate has no assumed pay-period cutoff: sum every unpaid shift.
  return roundMoney(shifts.filter((shift) => !shift.paid).reduce((sum, shift) => sum + shift.amount, 0));
}

export function calculateThirteenthMonth(shifts, year, priorBasicPay = 0, basicPayPerShift = 600) {
  // A shift is dated once on its saved start date; count paid and unpaid shifts equally.
  const thisYearCount = shifts.filter((shift) => shift.date.startsWith(String(year) + "-")).length;
  return roundMoney((thisYearCount * basicPayPerShift + priorBasicPay) / 12);
}

export function calculateSavingsTotals(goals) {
  // Savings goals are summed from one collection, so the iPhone goal is counted once.
  return goals.reduce((totals, goal) => {
    const balance = roundMoney(goal.transactions.reduce((sum, item) => sum + (item.type === "contribution" ? item.amount : -item.amount), 0));
    return { saved: roundMoney(totals.saved + balance), target: roundMoney(totals.target + goal.target) };
  }, { saved: 0, target: 0 });
}

export function getNextPayday(anchorDate, today) {
  // Payday recurs every 14 days from the user's chosen anchor date.
  if (!anchorDate || !today) return null;
  const [year, month, day] = anchorDate.split("-").map(Number);
  const nextDate = new Date(year, month - 1, day, 12);
  if (Number.isNaN(nextDate.getTime())) return null;
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (nextDate < todayStart) {
    const days = Math.round((Date.UTC(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate()) - Date.UTC(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate())) / 86400000);
    nextDate.setDate(nextDate.getDate() + Math.ceil(days / 14) * 14);
  }
  return nextDate;
}
