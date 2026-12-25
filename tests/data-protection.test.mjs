import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PACE_DATA,
  PACE_LAST_BACKUP_KEY,
  PACE_SAFETY_BACKUP_KEY,
  PACE_STORAGE_KEY,
  createSafetySnapshot,
  isBackupReminderDue,
  readLastSuccessfulBackup,
  readPaceData,
  recordSuccessfulBackup,
  replacePaceData,
  restoreSafetySnapshot,
} from "../src/lib/pace-storage.js";

function createStorage(initialEntries = [], { failWriteFor = null } = {}) {
  const values = new Map(initialEntries);
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (key === failWriteFor) throw new Error("storage write failed");
      values.set(key, value);
    },
    removeItem(key) {
      values.delete(key);
    },
    value(key) {
      return values.get(key) ?? null;
    },
  };
}

const savedData = {
  ...DEFAULT_PACE_DATA,
  shifts: [{ id: "shift-1", date: "2026-12-20", shiftType: "day", amount: 645, paid: false }],
};

test("first-time users have no backup date; a successful backup records and reads its timestamp", () => {
  const storage = createStorage();
  assert.equal(readLastSuccessfulBackup({ storage }), null);

  const timestamp = Date.UTC(2026, 11, 25);
  assert.equal(recordSuccessfulBackup(timestamp, { storage }), true);
  assert.equal(readLastSuccessfulBackup({ storage }), timestamp);
  assert.equal(storage.value(PACE_LAST_BACKUP_KEY), String(timestamp));
});

test("failed backup timestamp writes leave the reminder date unchanged", () => {
  const previousTimestamp = Date.UTC(2026, 11, 1);
  const storage = createStorage([[PACE_LAST_BACKUP_KEY, String(previousTimestamp)]], {
    failWriteFor: PACE_LAST_BACKUP_KEY,
  });
  assert.equal(recordSuccessfulBackup(Date.UTC(2026, 11, 25), { storage }), false);
  assert.equal(readLastSuccessfulBackup({ storage }), previousTimestamp);
});

test("backup reminder becomes due only after 14 full days", () => {
  const timestamp = Date.UTC(2026, 11, 1);
  const fourteenDays = 14 * 24 * 60 * 60 * 1000;
  assert.equal(isBackupReminderDue(null, timestamp), true);
  assert.equal(isBackupReminderDue(timestamp, timestamp + fourteenDays), false);
  assert.equal(isBackupReminderDue(timestamp, timestamp + fourteenDays + 1), true);
});

test("safety snapshot is complete, recoverable, and created before import or reset", () => {
  const storage = createStorage([[PACE_STORAGE_KEY, JSON.stringify(savedData)]]);
  assert.equal(createSafetySnapshot({ storage }), true);
  assert.deepEqual(JSON.parse(storage.value(PACE_SAFETY_BACKUP_KEY)), savedData);

  const replacement = { ...DEFAULT_PACE_DATA, nextPayday: "2027-01-05" };
  assert.equal(replacePaceData(replacement, { storage }), true);
  assert.equal(readPaceData({ storage }).nextPayday, "2027-01-05");
  assert.equal(restoreSafetySnapshot({ storage }), true);
  assert.deepEqual(readPaceData({ storage }), { status: "ready", ...savedData });

  assert.equal(createSafetySnapshot({ storage }), true);
  storage.removeItem(PACE_STORAGE_KEY);
  assert.equal(restoreSafetySnapshot({ storage }), true);
  assert.deepEqual(readPaceData({ storage }), { status: "ready", ...savedData });
});

test("failed safety snapshot creation blocks callers and preserves the prior snapshot", () => {
  const previousSnapshot = JSON.stringify(DEFAULT_PACE_DATA);
  const storage = createStorage([
    [PACE_STORAGE_KEY, JSON.stringify(savedData)],
    [PACE_SAFETY_BACKUP_KEY, previousSnapshot],
  ], { failWriteFor: PACE_SAFETY_BACKUP_KEY });

  assert.equal(createSafetySnapshot({ storage }), false);
  assert.equal(storage.value(PACE_SAFETY_BACKUP_KEY), previousSnapshot);
  assert.equal(readPaceData({ storage }).shifts[0].id, "shift-1");
});
