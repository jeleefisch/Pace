import test from "node:test";
import assert from "node:assert/strict";
import { createPondoCsv, createWorkLogCsv, filterRecordsByDateRange, getCsvFilename } from "../src/lib/csv-export.mjs";

test("Work Log CSV includes actual saved fields and linked payroll period dates", () => {
  const csv = createWorkLogCsv([{
    id: "shift-1", date: "2026-08-12", hours: 8, overtimeHours: 1.25,
    shiftType: "night", amount: 693.75, paid: true,
  }], [{ id: "period-1", startDate: "2026-08-01", endDate: "2026-08-14", payday: "2026-08-20", shiftIds: ["shift-1"] }]);
  const [header, row] = csv.trimEnd().split("\r\n");
  assert.equal(header, '"Date","Shift type","Regular hours","Overtime hours","Earnings (PHP)","Payment status","Payroll period start","Payroll period end","Payday"');
  assert.equal(row, '"2026-08-12","night","8","1.25","693.75","Paid","2026-08-01","2026-08-14","2026-08-20"');
  assert.doesNotMatch(header, /Clock-in|Clock-out|Break|Category/);
});

test("Pondo CSV maps dates, notes, transaction types, and exact cent precision", () => {
  const csv = createPondoCsv([{ date: "2026-02-03", note: "deposit", type: "in", amount: 12.3 }]);
  assert.equal(csv, '"Transaction date","Description","Transaction type","Amount (PHP)"\r\n"2026-02-03","deposit","Money in","12.30"\r\n');
});

test("CSV quoting escapes commas, quotes, and multiline descriptions", () => {
  const csv = createPondoCsv([{ date: "2026-11-05", note: 'Books, pens and "paper"\nfor class', type: "out", amount: 25.75 }]);
  assert.ok(csv.includes('"Books, pens and ""paper""\nfor class"'));
  assert.ok(csv.endsWith('"Money out","25.75"\r\n'));
});

test("empty datasets produce valid header-only CSV files", () => {
  assert.equal(createWorkLogCsv([]), '"Date","Shift type","Regular hours","Overtime hours","Earnings (PHP)","Payment status","Payroll period start","Payroll period end","Payday"\r\n');
  assert.equal(createPondoCsv([]), '"Transaction date","Description","Transaction type","Amount (PHP)"\r\n');
});

test("date-range filtering is inclusive and leaves source records unchanged", () => {
  const records = [{ date: "2026-03-01", id: "a" }, { date: "2026-03-15", id: "b" }, { date: "2026-03-31", id: "c" }, { date: "2026-04-01", id: "d" }];
  const filtered = filterRecordsByDateRange(records, { startDate: "2026-03-15", endDate: "2026-03-31" });
  assert.deepEqual(filtered.map(({ id }) => id), ["b", "c"]);
  assert.equal(records.length, 4);
});

test("filenames include year or month, and identify multi-year exports", () => {
  assert.equal(getCsvFilename("work-log", { month: "2026-05", records: [] }), "pace-work-log-2026-05.csv");
  assert.equal(getCsvFilename("pondo", { records: [{ date: "2026-01-01" }] }), "pace-pondo-2026.csv");
  assert.equal(getCsvFilename("work-log", { records: [{ date: "2025-12-31" }, { date: "2026-01-01" }] }), "pace-work-log-all-years.csv");
  assert.equal(getCsvFilename("pondo", { records: [], year: 2026 }), "pace-pondo-2026.csv");
});
