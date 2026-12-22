import test from "node:test";
import assert from "node:assert/strict";
import { findTypeaheadOption, formatDateKey, getCalendarGrid, parseDateKey, shiftDateMonth } from "../src/components/ui/pace-control-helpers.mjs";

test("calendar grid is a six-week Monday-first grid with the full target month", () => {
  const grid = getCalendarGrid(2026, 11);
  assert.equal(grid.length, 42);
  assert.equal(parseDateKey(grid[0]).getDay(), 1);
  assert.equal(parseDateKey(grid[41]).getDay(), 0);
  assert.ok(grid.includes("2026-12-01"));
  assert.ok(grid.includes("2026-12-31"));
  assert.equal(getCalendarGrid(2024, 1).filter((key) => key.startsWith("2024-02-")).length, 29);
  assert.ok(getCalendarGrid(9, 0).includes("0009-01-01"));
});

test("date-key parsing rejects impossible dates and formatting keeps local YYYY-MM-DD values", () => {
  assert.equal(parseDateKey("2024-02-29").getDate(), 29);
  assert.equal(parseDateKey("2025-02-29"), null);
  assert.equal(parseDateKey("2025-13-01"), null);
  assert.equal(parseDateKey("2025-1-01"), null);
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(9, 0, 2);
  assert.equal(formatDateKey(date), "0009-01-02");
  assert.equal(formatDateKey(parseDateKey("2026-12-22")), "2026-12-22");
});

test("month navigation clamps month-end dates and supports keyboard type-ahead", () => {
  assert.equal(formatDateKey(shiftDateMonth(parseDateKey("2026-01-31"), 1)), "2026-02-28");
  assert.equal(formatDateKey(shiftDateMonth(parseDateKey("2024-01-31"), 1)), "2024-02-29");
  const options = [
    { label: "All months" },
    { label: "April 2026" },
    { label: "August 2026" },
    { label: "January 2026" },
  ];
  assert.equal(findTypeaheadOption(options, 0, "a"), 1);
  assert.equal(findTypeaheadOption(options, 1, "au"), 2);
  assert.equal(findTypeaheadOption(options, 1, "az", "a"), 2);
  assert.equal(findTypeaheadOption(options, 2, "z"), -1);
});
