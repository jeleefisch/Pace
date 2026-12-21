const SAMPLE_AMOUNTS = [
  1200,
  1125,
  1200,
  1625,
  1625,
  1625,
  ...Array(11).fill(1375),
  1325,
];

const SAMPLE_DAY_OFFSETS = [0, 2, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const NICE_INTERVAL_STEPS = [1, 2, 2.5, 5, 10];

export const savingsGoals = [
  {
    title: "Savings Progress",
    saved: 12500,
    goal: 30000,
    icon: "savings",
    tone: "purple",
  },
  {
    title: "iPhone Savings Progress",
    saved: 28000,
    goal: 55000,
    icon: "phone",
    tone: "blue",
  },
];

const dateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatDateKey = dateKey;

const validAmount = (amount) =>
  typeof amount === "number" && Number.isFinite(amount) ? amount : 0;

const sumAmounts = (items) =>
  items.reduce((sum, item) => sum + validAmount(item.amount), 0);

function niceChartInterval(total) {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;

  const scale = 10 ** Math.floor(Math.log10(Math.max(safeTotal, 1) / 3));
  const step = NICE_INTERVAL_STEPS.find((value) => value * scale * 3 >= safeTotal) ?? 10;
  const interval = step * scale;

  return Number.isFinite(interval) && interval > 0 ? interval : total / 3;
}

export function createSampleShifts(today = new Date()) {
  const currentDay = Math.min(today.getDate(), 18);

  return SAMPLE_AMOUNTS.map((amount, index) => {
    const day = Math.max(1, currentDay - SAMPLE_DAY_OFFSETS[index]);
    const date = new Date(today.getFullYear(), today.getMonth(), day);

    return {
      id: `sample-${index}`,
      date: dateKey(date),
      hours: index === 1 ? 7.5 : 8,
      amount,
      paid: index >= 6,
    };
  });
}

export function deriveDashboardData(shifts, today) {
  const todayKey = dateKey(today);
  const monthPrefix = todayKey.slice(0, 7);
  const monthShifts = shifts.filter(
    (shift) => typeof shift.date === "string" && shift.date.startsWith(monthPrefix),
  );
  const pendingShifts = shifts.filter((shift) => !shift.paid);
  const receivedShifts = monthShifts.filter((shift) => shift.paid);
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekStartKey = dateKey(weekStart);
  const weeklyShiftCount = shifts.filter(
    (shift) =>
      typeof shift.date === "string" && shift.date >= weekStartKey && shift.date <= todayKey,
  ).length;
  const dailyAmounts = Array(today.getDate()).fill(0);

  for (const shift of monthShifts) {
    const day = Number(shift.date.slice(8, 10));
    if (Number.isInteger(day) && day >= 1 && day <= dailyAmounts.length) {
      dailyAmounts[day - 1] += validAmount(shift.amount);
    }
  }

  let runningTotal = 0;
  const cumulativeEarnings = dailyAmounts.map((amount) => {
    runningTotal += amount;
    return runningTotal;
  });
  const monthlyEarnings = sumAmounts(monthShifts);
  const payoutDate = new Date(today.getFullYear(), today.getMonth() + 1, -1);
  if (dateKey(payoutDate) <= todayKey) {
    payoutDate.setMonth(today.getMonth() + 2, -1);
  }

  return {
    monthlyEarnings,
    pendingSalary: sumAmounts(pendingShifts),
    pendingShiftCount: pendingShifts.length,
    receivedSalary: sumAmounts(receivedShifts),
    totalShiftCount: shifts.length,
    weeklyShiftCount,
    payoutDate,
    chart: {
      dailyAmounts,
      cumulativeEarnings,
      interval: niceChartInterval(monthlyEarnings),
      monthDays: today.getDate(),
    },
    recentShifts: [...shifts]
      .filter((shift) => typeof shift.date === "string")
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3),
  };
}

export function formatMoney(amount) {
  const safeAmount = validAmount(amount);
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

export function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function formatShiftDate(value) {
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parseLocalDate(value));
}

export function formatShiftWeekday(value) {
  return new Intl.DateTimeFormat("en-PH", { weekday: "long" }).format(parseLocalDate(value));
}

export function formatLongDate(value) {
  return new Intl.DateTimeFormat("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

export function formatAxisAmount(amount) {
  const safeAmount = validAmount(amount);
  return new Intl.NumberFormat("en-PH", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(safeAmount);
}
