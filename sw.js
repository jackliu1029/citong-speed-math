// Offline app-shell cache for the static GitHub Pages deployment.
// Bump VERSION whenever the deployed shell changes so clients receive the new build.
const VERSION = "build-c90aa60dbc59";
const CACHE_NAME = `citong-speed-math-${VERSION}`;
const scopeUrl = new URL(self.registration.scope);

const absolute = (path) => new URL(path, scopeUrl).href;
const CORE = [
  absolute("./index.html"),
  absolute("./favicon.svg"),
  absolute("./apple-touch-icon.png"),
  absolute("./icon-192.png"),
  absolute("./icon-512.png"),
  absolute("./manifest.webmanifest"),
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const response = await fetch(absolute("./index.html"), { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to fetch app shell");
      const html = await response.text();
      const assets = Array.from(html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)).map((match) =>
        absolute(`./${match[1]}`),
      );
      const urls = Array.from(new Set([...CORE, ...assets]));
      await Promise.all(
        urls.map(async (url) => {
          const assetResponse = await fetch(url, { cache: "reload" });
          if (!assetResponse.ok) throw new Error(`Unable to cache ${url}`);
          await cache.put(url, assetResponse.clone());
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("citong-speed-math-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  // App navigation always resolves to the cached single-page shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        // 临时置顶页（2027-01-04 下掉时连同此分支一起还原）：闯关页是独立页面，
        // 不能被下面的单页外壳逻辑拦回首页。
        if (url.pathname.endsWith("/yuandan-2027.html")) {
          const cachedPage = await cache.match(request, { ignoreSearch: true });
          if (cachedPage) return cachedPage;
          try {
            return await fetch(request);
          } catch {
            return new Response("当前处于离线状态，请连网后再打开一次。", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            });
          }
        }
        const cached = await cache.match(absolute("./index.html"));
        if (cached) return cached;
        try {
          return await fetch(request);
        } catch {
          return new Response("当前处于离线状态，请连网后再打开一次。", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) {
          const type = response.headers.get("content-type") || "";
          const cacheable =
            url.pathname.includes("/assets/") ||
            type.includes("pdf") ||
            /\.(svg|png|webmanifest)$/.test(url.pathname);
          if (cacheable) await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (
          cached ||
          new Response("这个内容还没有离线缓存，请先连网打开一次。", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      }
    })(),
  );
});

