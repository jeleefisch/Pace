import test from "node:test";
import assert from "node:assert/strict";
import {
  CURRENT_VERSION,
  DEFAULT_PACE_DATA,
  PACE_STORAGE_KEY,
  migratePaceData,
  readPaceData,
  readRawPaceData,
  replacePaceData,
  writePaceData,
} from "../src/lib/pace-storage.js";

function createStorage(initialValue = null, { throwOnWrite = false } = {}) {
  let value = initialValue;
  let writes = 0;
  return {
    getItem(key) {
      assert.equal(key, PACE_STORAGE_KEY);
      return value;
    },
    setItem(key, nextValue) {
      assert.equal(key, PACE_STORAGE_KEY);
      writes += 1;
      if (throwOnWrite) throw new Error("storage write failed");
      value = nextValue;
    },
    get value() {
      return value;
    },
    get writes() {
      return writes;
    },
  };
}

const validData = {
  ...DEFAULT_PACE_DATA,
  shifts: [{
    id: "shift-1",
    date: "2026-12-20",
    shiftType: "day",
    amount: 600,
    paid: false,
  }],
  pondoTransactions: [{
    id: "pondo-1",
    date: "2026-12-21",
    type: "in",
    amount: 50,
    note: "deposit",
  }],
  savingsGoals: [{
    id: "goal-1",
    name: "Emergency fund",
    target: 1000,
    kind: "standard",
    transactions: [{
      id: "contribution-1",
      date: "2026-12-21",
      type: "contribution",
      amount: 100,
    }],
  }],
  thirteenthMonthPriorPay: 1200,
  thirteenthMonthPriorPayYear: 2025,
  preferences: { soundEffects: false, celebrations: true, animations: false },
};

test('"{}" loads as valid empty data', () => {
  const storage = createStorage("{}");
  assert.deepEqual(readPaceData({ storage }), { status: "ready", ...DEFAULT_PACE_DATA });
  assert.equal(storage.writes, 0);
});

test("stored malformed, invalid, and newer data is rejected without writes", () => {
  const invalidCases = [
    { raw: "[]", reason: "malformed" },
    { raw: "{", reason: "malformed" },
    { raw: JSON.stringify({ version: CURRENT_VERSION, shifts: "not-an-array" }), reason: "malformed" },
    { raw: JSON.stringify({ ...validData, shifts: [{ ...validData.shifts[0], amount: 0 }] }), reason: "malformed" },
    { raw: JSON.stringify({ ...validData, version: CURRENT_VERSION + 1 }), reason: "newer-version" },
  ];

  for (const { raw, reason } of invalidCases) {
    const storage = createStorage(raw);
    assert.deepEqual(readPaceData({ storage }), { status: "corrupt", reason });
    assert.equal(storage.writes, 0);
    assert.equal(writePaceData({ shifts: [] }, { storage }), false);
    assert.equal(storage.value, raw);
    assert.equal(storage.writes, 0);
  }
});

test("full valid data round-trips through storage", () => {
  const storage = createStorage();
  assert.equal(writePaceData(validData, { storage }), true);
  assert.deepEqual(readPaceData({ storage }), { status: "ready", ...validData });
});

test("loading valid data never writes", () => {
  const storage = createStorage(JSON.stringify(validData));
  assert.deepEqual(readPaceData({ storage }), { status: "ready", ...validData });
  assert.equal(storage.writes, 0);
});

test("exported raw data imports and round-trips identically", () => {
  const source = createStorage(JSON.stringify(validData));
  const exported = readRawPaceData({ storage: source });
  assert.equal(exported.status, "ready");

  const destination = createStorage();
  assert.equal(replacePaceData(JSON.parse(exported.raw), { storage: destination }), true);
  assert.deepEqual(readPaceData({ storage: destination }), { status: "ready", ...validData });
});

test("invalid import leaves existing data unchanged", () => {
  const original = JSON.stringify(validData);
  const storage = createStorage(original);
  assert.equal(replacePaceData({ ...validData, shifts: "invalid" }, { storage }), false);
  assert.equal(storage.value, original);
  assert.equal(storage.writes, 0);
});

test("a failed storage write reports failure", () => {
  const storage = createStorage(null, { throwOnWrite: true });
  assert.equal(writePaceData(validData, { storage }), false);
  assert.equal(storage.writes, 1);
});

test("read applies injected v0-to-v2 migrations to a copy without writing", () => {
  const versionZeroData = { ...validData, version: 0 };
  const storage = createStorage(JSON.stringify(versionZeroData));
  const migrations = {
    0: (data) => ({ ...data, version: 1 }),
    1: (data) => ({ ...data, version: 2, payrollPeriods: data.payrollPeriods ?? [] }),
  };

  assert.deepEqual(readPaceData({ storage, migrations }), { status: "ready", ...validData });
  assert.deepEqual(migratePaceData(versionZeroData, migrations), validData);
  assert.equal(versionZeroData.version, 0);
  assert.equal(storage.writes, 0);
});
