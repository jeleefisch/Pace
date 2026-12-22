import test from "node:test";
import assert from "node:assert/strict";
import { createPaceRepository } from "../src/lib/pace-repository.js";
import { DEFAULT_PACE_DATA, PACE_STORAGE_KEY } from "../src/lib/pace-storage.js";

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
    paid: false,
  }],
};

test("repository methods return promises and support successful persistence and backup", async () => {
  const sourceStorage = createStorage();
  const repository = createPaceRepository({ storage: sourceStorage });

  const loadPromise = repository.load();
  assert.equal(loadPromise instanceof Promise, true);
  assert.deepEqual(await loadPromise, { ok: true, data: { status: "missing", ...DEFAULT_PACE_DATA } });
  const savePromise = repository.save(validData);
  assert.equal(savePromise instanceof Promise, true);
  assert.deepEqual(await savePromise, { ok: true });
  const statusPromise = repository.getStatus();
  assert.equal(statusPromise instanceof Promise, true);
  assert.deepEqual(await statusPromise, { ok: true, status: "ready", reason: "" });

  const exportPromise = repository.exportBackup();
  assert.equal(exportPromise instanceof Promise, true);
  const exported = await exportPromise;
  assert.equal(exported.ok, true);
  assert.deepEqual(JSON.parse(exported.data), validData);

  const destinationStorage = createStorage();
  const destination = createPaceRepository({ storage: destinationStorage });
  const importPromise = destination.importBackup(JSON.parse(exported.data));
  assert.equal(importPromise instanceof Promise, true);
  assert.deepEqual(await importPromise, { ok: true, data: validData });
  assert.equal((await destination.load()).ok, true);
});

test("repository reports failed writes without rejecting", async () => {
  const repository = createPaceRepository({ storage: createStorage(null, { throwOnWrite: true }) });
  assert.deepEqual(await repository.save(validData), { ok: false, reason: "write-blocked" });
});

test("invalid repository import changes nothing", async () => {
  const original = JSON.stringify(validData);
  const storage = createStorage(original);
  const repository = createPaceRepository({ storage });
  const result = await repository.importBackup({ ...validData, shifts: "invalid" });

  assert.equal(result.ok, false);
  assert.equal(typeof result.reason, "string");
  assert.equal(storage.value, original);
  assert.equal(storage.writes, 0);
});

test("repository clear removes only its Pace key and reports failures", async () => {
  const storage = createStorage(JSON.stringify(validData));
  const repository = createPaceRepository({ storage });
  assert.deepEqual(await repository.clear(), { ok: true });
  assert.deepEqual(await repository.getStatus(), { ok: true, status: "missing", reason: "" });

  const blockedStorage = createStorage(JSON.stringify(validData));
  blockedStorage.removeItem = () => { throw new Error("blocked"); };
  const blockedRepository = createPaceRepository({ storage: blockedStorage });
  assert.deepEqual(await blockedRepository.clear(), { ok: false, reason: "clear-blocked" });
});
