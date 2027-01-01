import test from "node:test";
import assert from "node:assert/strict";
import { backfillActivityEvents, createActivityEvents, filterActivityEvents, groupActivityEvents, sortActivityEvents, validateActivityEvents } from "../src/lib/activity-timeline.mjs";

const shift = (id, date = "2027-01-02", amount = 645) => ({
  id, date, amount, shiftType: "day", hours: 8, overtimeHours: 0, appliedRate: 645, appliedBasicRate: 645, appliedOvertimeRate: 93.75, paid: false,
});

const base = { shifts: [], payrollPeriods: [], savingsGoals: [], achievements: [], activityEvents: [] };

test("creates categorized work, payroll, savings, and achievement events from real actions", () => {
  const previous = { ...base };
  const next = { ...base, shifts: [shift("shift-1")], achievements: [{ id: "first-shift", unlockedAt: "2027-01-02T10:00:00.000Z", source: "earned" }] };
  const events = createActivityEvents(previous, next, { type: "shifts/add", shift: next.shifts[0] }, Date.parse("2027-01-02T10:00:00.000Z"), [{ definition: { id: "first-shift", title: "First shift", description: "You recorded your first shift." } }]);
  assert.deepEqual(new Set(events.map((event) => event.category)), new Set(["achievements", "work"]));
  assert.equal(events.find((event) => event.type === "shift-recorded").details.totalEarnings, 645);
  assert.equal(validateActivityEvents(events), true);
});

test("backfill uses actual stored records without inventing creation timestamps", () => {
  const events = backfillActivityEvents({ shifts: [shift("shift-1")], payrollPeriods: [], savingsGoals: [] });
  assert.equal(events.length, 1);
  assert.equal(events[0].source, "derived");
  assert.equal(events[0].createdAt, null);
  assert.equal(events[0].occurrenceDate, "2027-01-02");
});

test("sorting, grouping, and filtering are chronological and duplicate-safe", () => {
  const first = { id: "a", category: "work", type: "shift-recorded", title: "Shift", description: "Shift", occurrenceDate: "2027-01-03", occurredAt: null, createdAt: null, amount: null, recordId: null, details: {}, source: "derived" };
  const second = { ...first, id: "b", category: "savings", occurrenceDate: "2027-01-02" };
  const sorted = sortActivityEvents([first, second]);
  assert.deepEqual(sorted.map((event) => event.id), ["a", "b"]);
  assert.equal(groupActivityEvents(sorted, new Date(2027, 0, 3))[0].events.length, 1);
  assert.equal(filterActivityEvents(sorted, "savings")[0].id, "b");
  assert.equal(createActivityEvents({ ...base, activityEvents: [first] }, { ...base, activityEvents: [first] }, { type: "unknown" }, Date.parse("2027-01-03T10:00:00.000Z")).length, 1);
});

test("edited and deleted shifts preserve event history with separate occurrence and creation dates", () => {
  const previous = { ...base, shifts: [shift("shift-1", "2027-01-02")] };
  const updatedShift = shift("shift-1", "2027-01-03", 700);
  const updated = { ...base, shifts: [updatedShift], activityEvents: [] };
  const updatedEvents = createActivityEvents(previous, updated, { type: "shifts/update", shift: updatedShift }, Date.parse("2027-01-04T10:00:00.000Z"));
  assert.equal(updatedEvents[0].type, "shift-updated");
  assert.equal(updatedEvents[0].occurrenceDate, "2027-01-03");
  assert.equal(updatedEvents[0].createdAt, "2027-01-04T10:00:00.000Z");
  const deleted = createActivityEvents(previous, { ...base, shifts: [] }, { type: "shifts/delete", id: "shift-1" }, Date.parse("2027-01-05T10:00:00.000Z"));
  assert.equal(deleted[0].type, "shift-deleted");
  assert.equal(deleted[0].occurrenceDate, "2027-01-02");
});
