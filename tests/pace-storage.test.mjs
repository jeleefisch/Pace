import test from "node:test";
import assert from "node:assert/strict";
import {
  CURRENT_VERSION,
  DEFAULT_PACE_DATA,
  PACE_STORAGE_KEY,
  clearPaceData,
  migratePaceData,
  parsePaceBackup,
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
    removeItem(key) {
      assert.equal(key, PACE_STORAGE_KEY);
      value = null;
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
    appliedBasicRate: 600,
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
    openingBalance: 0,
    archived: false,
    transactions: [{
      id: "contribution-1",
      date: "2026-12-21",
      type: "contribution",
      amount: 100,
    }],
  }],
  thirteenthMonthPriorPay: 1200,
  thirteenthMonthPriorPayYear: 2025,
  thirteenthMonthPriorPayByYear: { "2025": 1200 },
  preferences: { soundEffects: false, celebrations: true, animations: false, theme: "light" },
};

test('"{}" loads as valid empty data', () => {
  const storage = createStorage("{}");
  assert.deepEqual(readPaceData({ storage }), { status: "ready", ...DEFAULT_PACE_DATA });
  assert.equal(storage.writes, 0);
});

test("reset removes only Pace's storage key", () => {
  const storage = createStorage(JSON.stringify(validData));
  const otherValues = new Map([["another-app", "keep"]]);
  assert.equal(clearPaceData({ storage }), true);
  assert.equal(storage.value, null);
  assert.equal(otherValues.get("another-app"), "keep");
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

test("read applies injected v0-to-v9 migrations to a copy without writing", () => {
  const versionZeroData = { ...validData, version: 0 };
  const storage = createStorage(JSON.stringify(versionZeroData));
  const migrations = {
    0: (data) => ({ ...data, version: 1 }),
    1: (data) => ({ ...data, version: 2, payrollPeriods: data.payrollPeriods ?? [] }),
    2: (data) => ({ ...data, version: 3 }),
    3: (data) => ({ ...data, version: 4 }),
    4: (data) => ({ ...data, version: 5 }),
    5: (data) => ({ ...data, version: 6 }),
    6: (data) => ({ ...data, version: 7 }),
    7: (data) => ({ ...data, version: 8, achievements: data.achievements ?? [] }),
    8: (data) => ({ ...data, version: 9, activityEvents: data.activityEvents ?? [] }),
  };

  assert.deepEqual(readPaceData({ storage, migrations }), { status: "ready", ...validData });
  assert.deepEqual(migratePaceData(versionZeroData, migrations), validData);
  assert.equal(versionZeroData.version, 0);
  assert.equal(storage.writes, 0);
});

test("v2 migration assigns unspecific prior pay to 2026 and old backups preserve it", () => {
  const legacyData = {
    ...DEFAULT_PACE_DATA,
    version: 2,
    thirteenthMonthPriorPay: 1200.25,
    thirteenthMonthPriorPayYear: null,
  };
  delete legacyData.thirteenthMonthPriorPayByYear;
  const source = createStorage(JSON.stringify(legacyData));
  const loaded = readPaceData({ storage: source });

  assert.equal(loaded.status, "ready");
  assert.equal(loaded.thirteenthMonthPriorPay, 1200.25);
  assert.equal(loaded.thirteenthMonthPriorPayYear, 2026);
  assert.deepEqual(loaded.thirteenthMonthPriorPayByYear, { "2026": 1200.25 });
  assert.equal(source.writes, 0);

  const imported = parsePaceBackup(legacyData);
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.data.thirteenthMonthPriorPayByYear, { "2026": 1200.25 });
  const destination = createStorage();
  assert.equal(replacePaceData(legacyData, { storage: destination }), true);
  assert.deepEqual(readPaceData({ storage: destination }).thirteenthMonthPriorPayByYear, { "2026": 1200.25 });
});

test("v3 migration preserves balances as opening balances and older backups import", () => {
  const legacyData = {
    ...validData,
    version: 3,
    pondoTransactions: [{ id: "pondo-legacy", date: "2026-01-01", type: "in", amount: 12.345 }],
    savingsGoals: [{
      id: "goal-legacy",
      name: "Legacy goal",
      target: 1000.105,
      balance: 220,
      kind: "standard",
      transactions: [{
        id: "legacy-contribution",
        date: "2026-01-02",
        type: "contribution",
        amount: 100.005,
      }],
    }],
  };
  const storage = createStorage(JSON.stringify(legacyData));
  const loaded = readPaceData({ storage });

  assert.equal(loaded.status, "ready");
  assert.equal(loaded.pondoTransactions[0].amount, 12.35);
  assert.equal(loaded.savingsGoals[0].target, 1000.11);
  assert.equal(loaded.savingsGoals[0].openingBalance, 119.99);
  assert.equal(loaded.savingsGoals[0].archived, false);
  assert.equal(loaded.savingsGoals[0].transactions[0].amount, 100.01);
  assert.equal(storage.writes, 0);

  const parsed = parsePaceBackup(legacyData);
  assert.equal(parsed.ok, true);
  const destination = createStorage();
  assert.equal(replacePaceData(legacyData, { storage: destination }), true);
  assert.equal(readPaceData({ storage: destination }).savingsGoals[0].openingBalance, 119.99);
});

test("v5 backup import accepts a complete linked savings transfer", () => {
  const data = {
    ...validData,
    savingsGoals: [
      {
        id: "source",
        name: "Source",
        target: 100,
        kind: "standard",
        openingBalance: 0,
        archived: false,
        transactions: [
          { id: "source-fund", date: "2026-01-01", type: "contribution", amount: 50 },
          {
            id: "transfer-out",
            transferId: "transfer",
            linkedGoalId: "destination",
            date: "2026-01-02",
            type: "transfer-out",
            amount: 20,
          },
        ],
      },
      {
        id: "destination",
        name: "Destination",
        target: 100,
        kind: "standard",
        openingBalance: 0,
        archived: false,
        transactions: [{
          id: "transfer-in",
          transferId: "transfer",
          linkedGoalId: "source",
          date: "2026-01-02",
          type: "transfer-in",
          amount: 20,
        }],
      },
    ],
  };
  const parsed = parsePaceBackup(data);
  assert.equal(parsed.ok, true);
  const storage = createStorage();
  assert.equal(replacePaceData(data, { storage }), true);
  assert.equal(readPaceData({ storage }).savingsGoals.length, 2);
});

test("v4 backups migrate with no plan and v5 imports preserve linked device payments", () => {
  const legacyBackup = { ...validData, version: 4 };
  delete legacyBackup.iphoneFinancingPlan;
  const legacyStorage = createStorage(JSON.stringify(legacyBackup));
  const migrated = readPaceData({ storage: legacyStorage });
  assert.equal(migrated.status, "ready");
  assert.equal(migrated.version, CURRENT_VERSION);
  assert.equal(migrated.iphoneFinancingPlan, null);
  assert.equal(legacyStorage.writes, 0);

  const importedData = {
    ...validData,
    savingsGoals: [{
      id: "iphone-goal",
      name: "iPhone",
      target: 1200,
      kind: "iphone",
      openingBalance: 0,
      archived: false,
      transactions: [
        { id: "iphone-fund", date: "2026-01-01", type: "contribution", amount: 200 },
        {
          id: "financing-link",
          date: "2026-01-02",
          type: "financing-payment",
          amount: 100,
          financingPlanId: "plan-1",
          financingPaymentId: "payment-1",
        },
      ],
    }],
    iphoneFinancingPlan: {
      id: "plan-1",
      devicePrice: 1200,
      downPayment: 200,
      months: 2,
      firstDueDate: "2026-02-28",
      interestMode: "zero-interest",
      quotedInstallment: null,
      fees: [{ id: "fee-1", label: "Setup", amount: 10 }],
      payments: [{
        id: "payment-1",
        type: "down-payment",
        installmentNumber: null,
        date: "2026-01-02",
        amount: 100,
        note: "partial",
        savingsTransactionId: "financing-link",
      }],
      savingsBufferAmount: null,
      incomeOverride: null,
    },
  };
  const parsed = parsePaceBackup(importedData);
  assert.equal(parsed.ok, true);
  const destination = createStorage();
  assert.equal(replacePaceData(importedData, { storage: destination }), true);
  const saved = readPaceData({ storage: destination });
  assert.deepEqual(saved.iphoneFinancingPlan, importedData.iphoneFinancingPlan);
  const exported = readRawPaceData({ storage: destination });
  const secondDestination = createStorage();
  assert.equal(exported.status, "ready");
  assert.equal(replacePaceData(JSON.parse(exported.raw), { storage: secondDestination }), true);
  assert.deepEqual(readPaceData({ storage: secondDestination }), saved);
});

test("backup import rejects negative historical balances without changing stored data", () => {
  const invalidBackup = {
    ...validData,
    savingsGoals: [{
      id: "invalid-history",
      name: "Invalid history",
      target: 100,
      kind: "standard",
      openingBalance: 0,
      archived: false,
      transactions: [
        { id: "early-withdrawal", date: "2026-01-01", type: "withdrawal", amount: 50, createdAt: 1 },
        { id: "later-deposit", date: "2026-01-02", type: "contribution", amount: 100, createdAt: 2 },
      ],
    }],
  };
  const original = JSON.stringify(validData);
  const storage = createStorage(original);

  assert.equal(parsePaceBackup(invalidBackup).ok, false);
  assert.equal(replacePaceData(invalidBackup, { storage }), false);
  assert.equal(storage.value, original);
  assert.equal(storage.writes, 0);
});
