import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { DEFAULT_PACE_DATA, PACE_STORAGE_KEY, readPaceData, writePaceData } from "../src/lib/pace-storage.js";

const projectFile = (path) => fileURLToPath(new URL(path, import.meta.url));
const manifest = JSON.parse(readFileSync(projectFile("../public/pace.webmanifest"), "utf8"));
const workerSource = readFileSync(projectFile("../public/sw.js"), "utf8");

test("Pace manifest has install identity, standalone display, colors, and existing icon sizes", () => {
  assert.equal(manifest.name, "Pace");
  assert.equal(manifest.short_name, "Pace");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  for (const size of ["192x192", "512x512"]) {
    const icon = manifest.icons.find((item) => item.sizes === size && item.type === "image/png");
    assert.ok(icon, `missing ${size} app icon`);
    assert.ok(existsSync(projectFile(`../public${icon.src}`)));
  }
});

function createWorkerHarness() {
  const listeners = new Map();
  const cacheData = new Map();
  let offline = false;
  let skipWaitingCount = 0;
  let claimCount = 0;
  const getKey = (request) => typeof request === "string" ? request : request.url;
  const caches = {
    async open(name) {
      if (!cacheData.has(name)) cacheData.set(name, new Map());
      const entries = cacheData.get(name);
      return {
        async put(request, response) { entries.set(getKey(request), response.clone()); },
        async match(request) { return entries.get(getKey(request))?.clone(); },
      };
    },
    async keys() { return [...cacheData.keys()]; },
    async delete(name) { return cacheData.delete(name); },
  };
  const self = {
    location: { origin: "https://pace.test" },
    registration: { scope: "https://pace.test/" },
    clients: { async claim() { claimCount += 1; } },
    addEventListener(type, listener) { listeners.set(type, listener); },
    async skipWaiting() { skipWaitingCount += 1; },
  };
  const fetch = async (input) => {
    if (offline) throw new Error("network unavailable");
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.pathname === "/offline.html") return new Response("<h1>You're offline</h1>", { headers: { "content-type": "text/html" } });
    if (url.pathname.endsWith(".html")) {
      return new Response('<html><head><link rel="stylesheet" href="/_next/static/css/app.css"></head><body><script src="/_next/static/chunks/app.js"></script><img src="/pace-icon-192.png"></body></html>', { headers: { "content-type": "text/html" } });
    }
    return new Response(`asset:${url.pathname}`, { headers: { "content-type": url.pathname.endsWith(".css") ? "text/css" : "application/octet-stream" } });
  };
  vm.runInNewContext(workerSource, { self, caches, fetch, URL, Response });
  return {
    listeners,
    cacheData,
    setOffline(value) { offline = value; },
    async dispatch(type, event) { await listeners.get(type)(event); },
    get skipWaitingCount() { return skipWaitingCount; },
    get claimCount() { return claimCount; },
  };
}

test("service worker installation caches exported shell pages and their referenced static assets", async () => {
  const harness = createWorkerHarness();
  let installPromise;
  await harness.dispatch("install", { waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  const cache = harness.cacheData.get("pace-app-shell-v1");
  assert.ok(cache.has("https://pace.test/index.html"));
  assert.ok(cache.has("https://pace.test/work-log.html"));
  assert.ok(cache.has("https://pace.test/work-log"));
  assert.ok(cache.has("https://pace.test/offline.html"));
  assert.ok(cache.has("https://pace.test/_next/static/chunks/app.js"));
  assert.ok(cache.has("https://pace.test/_next/static/css/app.css"));
  assert.equal(harness.skipWaitingCount, 0, "updates must wait for an explicit user action");
});

test("a previously cached exported route reopens when network navigation fails", async () => {
  const harness = createWorkerHarness();
  let installPromise;
  await harness.dispatch("install", { waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  harness.setOffline(true);
  let responsePromise;
  await harness.dispatch("fetch", {
    request: { method: "GET", mode: "navigate", url: "https://pace.test/work-log" },
    respondWith(promise) { responsePromise = promise; },
  });
  const response = await responsePromise;
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<html>/);
});

test("an uncached offline route receives the dedicated offline fallback", async () => {
  const harness = createWorkerHarness();
  let installPromise;
  await harness.dispatch("install", { waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  harness.setOffline(true);
  let responsePromise;
  await harness.dispatch("fetch", {
    request: { method: "GET", mode: "navigate", url: "https://pace.test/not-cached" },
    respondWith(promise) { responsePromise = promise; },
  });
  assert.match(await (await responsePromise).text(), /You're offline/);
});

test("offline navigation handling leaves Pace local storage readable and unchanged", async () => {
  let stored = null;
  const localStorage = {
    getItem: (key) => key === PACE_STORAGE_KEY ? stored : null,
    setItem: (key, value) => { if (key === PACE_STORAGE_KEY) stored = value; },
  };
  const localData = { ...DEFAULT_PACE_DATA, nextPayday: "2027-02-01" };
  assert.equal(writePaceData(localData, { storage: localStorage }), true);
  const before = stored;
  const harness = createWorkerHarness();
  let installPromise;
  await harness.dispatch("install", { waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  harness.setOffline(true);
  let responsePromise;
  await harness.dispatch("fetch", {
    request: { method: "GET", mode: "navigate", url: "https://pace.test/" },
    respondWith(promise) { responsePromise = promise; },
  });
  await responsePromise;
  assert.equal(stored, before);
  assert.deepEqual(readPaceData({ storage: localStorage }).nextPayday, "2027-02-01");
});

test("service worker waits for user-approved updates and removes only old Pace caches", async () => {
  const harness = createWorkerHarness();
  let messagePromise;
  await harness.dispatch("message", { data: { type: "PACE_SKIP_WAITING" }, waitUntil(promise) { messagePromise = promise; } });
  await messagePromise;
  assert.equal(harness.skipWaitingCount, 1);
  harness.cacheData.set("pace-app-shell-v0", new Map());
  harness.cacheData.set("unrelated-cache", new Map());
  let activatePromise;
  await harness.dispatch("activate", { waitUntil(promise) { activatePromise = promise; } });
  await activatePromise;
  assert.equal(harness.cacheData.has("pace-app-shell-v0"), false);
  assert.equal(harness.cacheData.has("unrelated-cache"), true);
  assert.equal(harness.claimCount, 1);
});

test("registration is browser-only and leaves Capacitor to its existing native asset flow", () => {
  const component = readFileSync(projectFile("../src/components/pwa/PwaControls.js"), "utf8");
  const capacitor = readFileSync(projectFile("../capacitor.config.ts"), "utf8");
  assert.match(component, /Capacitor\.isNativePlatform\(\)/);
  assert.match(component, /navigator\.serviceWorker\.register\("\/sw\.js"/);
  assert.match(component, /updateViaCache: "none"/);
  assert.match(component, /beforeinstallprompt/);
  assert.match(component, /appinstalled/);
  assert.match(component, /pace-pwa-install-dismissed-v1/);
  assert.match(capacitor, /webDir: 'out'/);
  assert.doesNotMatch(workerSource, /localStorage|PACE_STORAGE_KEY/);
});
