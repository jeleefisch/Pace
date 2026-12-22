export const PAY_RATES = Object.freeze({
  day: 645,
  night: 690,
  nightDifferential: 45,
  dayOvertime: 93.75,
  nightOvertime: 93.75,
  thirteenthMonthBasicPerShift: 645,
  thirteenthMonthBasicBeforeEffectiveDate: 600,
});

export const PAY_RATE_HISTORY_START_DATE = "2026-12-01";
export const LEGACY_PAY_RATE_HISTORY_START_DATE = "2026-12-22";
export const INITIAL_PAY_RATE_HISTORY = Object.freeze([
  Object.freeze({
    effectiveDate: PAY_RATE_HISTORY_START_DATE,
    day: PAY_RATES.day,
    night: PAY_RATES.night,
    dayOvertime: PAY_RATES.dayOvertime,
    nightOvertime: PAY_RATES.nightOvertime,
  }),
]);

export const SHIFT_HOURS = 8;
