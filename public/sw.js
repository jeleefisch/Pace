const CACHE_PREFIX = "pace-app-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const OFFLINE_PAGE = "/offline.html";
const SHELL_PAGES = [
  "/index.html",
  "/insights.html",
  "/work-log.html",
  "/payroll.html",
  "/payroll-periods.html",
  "/savings.html",
  "/installments.html",
  "/thirteenth-month.html",
  "/settings.html",
  OFFLINE_PAGE,
];
const STATIC_FILES = [
  "/pace.webmanifest",
  "/pace-icon-192.png",
  "/pace-icon-512.png",
  "/pace-icon-180.png",
  "/pace-favicon.png",
  "/pace-mark.svg",
];
const PAGE_PATHS = new Set(SHELL_PAGES.filter((path) => path.endsWith(".html")).map((path) =>
  path === "/index.html" ? "/" : path.slice(0, -5),
));

function pageFileForPath(pathname) {
  if (pathname === "/") return "/index.html";
  const normalized = pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return PAGE_PATHS.has(normalized) ? `${normalized}.html` : null;
}

function isCacheableAsset(url) {
  return url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/fonts/") ||
    /\.(?:png|svg|ico|webmanifest|woff2?|css)$/i.test(url.pathname);
}

async function cacheStaticAsset(cache, url, discovered) {
  if (url.origin !== self.location.origin || !isCacheableAsset(url) || discovered.has(url.href)) return;
  discovered.add(url.href);
  try {
    const response = await fetch(url.href, { cache: "reload" });
    if (!response.ok) return;
    await cache.put(url.href, response.clone());
    if (url.pathname.endsWith(".css")) {
      const css = await response.text();
      const urls = [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((match) => match[1]);
      for (const asset of urls) await cacheStaticAsset(cache, new URL(asset, url), discovered);
    }
  } catch {
    // Optional static assets must not prevent the shell from installing.
  }
}

async function cachePage(cache, path, discovered) {
  const url = new URL(path, self.registration.scope);
  try {
    const response = await fetch(url.href, { cache: "reload" });
    if (!response.ok) return;
    await cache.put(url.href, response.clone());
    if (path !== OFFLINE_PAGE && path.endsWith(".html")) {
      const route = path === "/index.html" ? "/" : path.slice(0, -5);
      await cache.put(new URL(route, self.registration.scope).href, response.clone());
    }
    const html = await response.text();
    const references = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((match) => match[1]);
    for (const reference of references) {
      try {
        await cacheStaticAsset(cache, new URL(reference, url), discovered);
      } catch {
        // Ignore malformed or external references.
      }
    }
  } catch {
    // Keep installation resilient; runtime navigations can still cache pages later.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const discovered = new Set();
    for (const path of [...STATIC_FILES, ...SHELL_PAGES]) {
      if (path.endsWith(".html")) await cachePage(cache, path, discovered);
      else await cacheStaticAsset(cache, new URL(path, self.registration.scope), discovered);
    }
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "PACE_SKIP_WAITING") event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.search) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && pageFileForPath(url.pathname)) {
          await cache.put(request.url, response.clone());
          const pageFile = new URL(pageFileForPath(url.pathname), self.registration.scope).href;
          await cache.put(pageFile, response.clone());
        }
        return response;
      } catch {
        const cached = await cache.match(request) || await cache.match(new URL(pageFileForPath(url.pathname) || OFFLINE_PAGE, self.registration.scope).href);
        return cached || await cache.match(new URL(OFFLINE_PAGE, self.registration.scope).href) || Response.error();
      }
    })());
    return;
  }

  if (isCacheableAsset(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return await cache.match(request) || Response.error();
      }
    })());
  }
});
