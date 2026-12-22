export const PAY_RATES = Object.freeze({
  day: 600,
  night: 645,
  nightDifferential: 45,
  dayOvertime: 93.75,
  thirteenthMonthBasicPerShift: 600,
});

export const PAY_RATE_HISTORY_START_DATE = "2026-12-22";
export const INITIAL_PAY_RATE_HISTORY = Object.freeze([
  Object.freeze({
    effectiveDate: PAY_RATE_HISTORY_START_DATE,
    day: PAY_RATES.day,
    night: PAY_RATES.night,
    dayOvertime: PAY_RATES.dayOvertime,
  }),
]);

export const SHIFT_HOURS = 8;
