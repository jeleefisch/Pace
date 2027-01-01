import test from "node:test";
import assert from "node:assert/strict";
import { createPaceInsights, getPaceGreeting, normalizeCompanionPreferences } from "../src/lib/pace-companion.mjs";

const today = new Date(2027, 0, 15, 9, 30);

test("Pace Companion uses local time and acknowledges today's shift", () => {
  const greeting = getPaceGreeting({ today, shifts: [{ id: "s1", date: "2027-01-15", shiftType: "day" }] });
  assert.equal(greeting.title, "Nice work today.");
});

test("Pace Companion does not invent insights from empty records", () => {
  const insights = createPaceInsights({ today });
  assert.deepEqual(insights, [{ id: "start-here", icon: "sparkles", title: "Your pace starts here", description: "Log a shift or create a savings goal to see personalized progress here." }]);
});

test("Pace Companion references a recent persisted activity event", () => {
  const insights = createPaceInsights({
    today,
    activityEvents: [{
      id: "event-1",
      category: "savings",
      type: "savings-contribution",
      title: "Savings contribution recorded",
      description: "Added to Emergency fund",
      occurrenceDate: "2027-01-14",
      occurredAt: "2027-01-14T10:00:00.000Z",
      createdAt: "2027-01-14T10:00:00.000Z",
      amount: 500,
      recordId: "transaction-1",
      details: {},
      source: "recorded",
    }],
  });
  assert.equal(insights.some((item) => item.id === "recent-activity"), true);
});

test("Companion preferences normalize safely and preserve custom choices", () => {
  assert.deepEqual(normalizeCompanionPreferences({ greetingStyle: "minimal", displayName: "  Sam  ", greetings: false }), {
    greetings: false,
    insights: true,
    greetingStyle: "minimal",
    displayName: "Sam",
    customMessage: "",
  });
});
