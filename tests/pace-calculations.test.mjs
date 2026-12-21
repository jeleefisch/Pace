import test from "node:test";
import assert from "node:assert/strict";
import { calculatePayoutEstimate, calculateSavingsTotals, calculateShiftPay, calculateThirteenthMonth, getNextPayday, roundMoney } from "../src/lib/pace-calculations.mjs";
import { PAY_RATES } from "../src/config/pay-rates.js";

const shifts = [
  { date: "2026-12-21", shiftType: "day", amount: 600, paid: false },
  { date: "2026-12-22", shiftType: "night", amount: 645, paid: true },
  { date: "2025-12-31", shiftType: "night", amount: 645, paid: false },
];

test("shift pay uses configured base rates and only day OT", () => {
  assert.equal(calculateShiftPay("day", 0, PAY_RATES), 600);
  assert.equal(calculateShiftPay("night", 4, PAY_RATES), 645);
  assert.equal(calculateShiftPay("day", 2, PAY_RATES), 787.5);
});

test("night shifts are represented once by their start-date record", () => {
  assert.equal(calculateThirteenthMonth(shifts, 2026, 0, PAY_RATES.thirteenthMonthBasicPerShift), 100);
});

test("payday repeats every 14 days from its anchor", () => {
  assert.equal(getNextPayday("2026-12-01", new Date(2026, 11, 21, 12)).toISOString().slice(0, 10), "2026-12-29");
});

test("payout estimate includes every unpaid shift only", () => {
  assert.equal(calculatePayoutEstimate(shifts), 1245);
});

test("13th month includes paid and unpaid current-year shifts, excludes old shifts, adds prior basic pay, then divides by 12", () => {
  assert.equal(calculateThirteenthMonth(shifts, 2026, 1200, PAY_RATES.thirteenthMonthBasicPerShift), 200);
});

test("savings totals include each goal once, including iPhone, and round to centavos", () => {
  const goals = [
    { kind: "standard", target: 100, transactions: [{ type: "contribution", amount: 40.105 }] },
    { kind: "iphone", target: 1000, transactions: [{ type: "contribution", amount: 500.104 }] },
  ];
  assert.deepEqual(calculateSavingsTotals(goals), { saved: 540.21, target: 1100 });
  assert.equal(roundMoney(1.005), 1.01);
});
