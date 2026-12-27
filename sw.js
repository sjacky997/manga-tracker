/* ==========================================================================
   sw.js
   Service Worker：預先快取靜態資源、離線導航回退、靜態資源背景更新、舊快取清理
   注意：Service Worker 必須透過 http(s) 或 localhost 提供，file:// 無法註冊
   ========================================================================== */

"use strict";

/* --------------------------------------------------------------------------
   1. 快取設定
   -------------------------------------------------------------------------- */

const CACHE_PREFIX = "manga-tracker";
const CACHE_VERSION = "v13";
const CACHE_NAME = `${CACHE_PREFIX}-${CACHE_VERSION}`;

/** 應用註冊範圍，例如 https://example.com/ 或 https://example.com/repo/ */
const SCOPE_URL = self.registration.scope;

const INDEX_URL = new URL("index.html", SCOPE_URL).href;
const OFFLINE_URL = new URL("offline.html", SCOPE_URL).href;

/**
 * 預先快取清單（相對於 scope 的路徑）。
 * 新增 js/css 檔案時，請同步加入此清單，否則離線時可能缺少資源。
 */
const PRECACHE_PATHS = [
  "index.html",
  "offline.html",
  "manifest.webmanifest",

  "assets/favicon.svg",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",

  "css/reset.css",
  "css/variables.css",
  "css/layout.css",
  "css/components.css",
  "css/responsive.css",

  "js/main.js",
  "js/app.js",
  "js/constants.js",
  "js/i18n.js",
  "js/db.js",
  "js/models.js",
  "js/validation.js",
  "js/kana.js",
  "js/sort.js",
  "js/filters.js",
  "js/pwa.js",

  "js/ui/renderList.js",
  "js/ui/form.js",
  "js/ui/filtersUI.js",
  "js/ui/toast.js",
  "js/ui/confirmDialog.js",

  "js/io/exportJson.js",
  "js/io/importJson.js",
  "js/io/backupReminder.js",

  "js/utils/dom.js",
  "js/utils/date.js",
  "js/utils/file.js",
];

const PRECACHE_URLS = PRECACHE_PATHS.map(
  (path) => new URL(path, SCOPE_URL).href
);

/**
 * 是否在安裝完成後自動 skipWaiting。
 * 預設 false：由 pwa.js 顯示更新提示，使用者確認後透過 message 觸發。
 * 若想自動更新，改為 true。
 */
const AUTO_SKIP_WAITING = false;

/* --------------------------------------------------------------------------
   2. 本機自我拆除：localhost 不需要也不該有 SW
   舊版註冊的 SW 會由瀏覽器自動更新到這份檔案，安裝後立即清快取並註銷自己，
   之後頁面一律走網路，避免「HTML 是新的、js 還是舊的」這種版本混搭。
   -------------------------------------------------------------------------- */

const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|::1)$/i;

function isLocalHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return LOCAL_HOST_RE.test(host) || host.endsWith(".localhost");
}

const IS_LOCAL_HOST = isLocalHost(self.location.hostname);

if (IS_LOCAL_HOST) {
  self.addEventListener("install", (event) => {
    event.waitUntil(self.skipWaiting());
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        try {
          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));
        } catch (err) {
          // 清快取失敗不影響註銷
        }

        try {
          await self.registration.unregister();
        } catch (err) {
          // 已註銷或環境不支援時忽略
        }

        try {
          const clientList = await self.clients.matchAll({ type: "window" });
          clientList.forEach((client) => {
            client.navigate(client.url).catch(() => {});
          });
        } catch (err) {
          // 沒有可重整的頁面時忽略
        }
      })()
    );
  });
}

/* --------------------------------------------------------------------------
   2. 安裝：預先快取
   -------------------------------------------------------------------------- */

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      try {
        await cache.addAll(PRECACHE_URLS);
      } catch (err) {
        console.warn("[SW] 預先快取部分失敗，改為逐筆快取：", err);

        await Promise.all(
          PRECACHE_URLS.map(async (url) => {
            try {
              const existing = await cache.match(url, { ignoreVary: true });
              if (!existing) {
                await cache.add(url);
              }
            } catch (innerErr) {
              console.warn("[SW] 快取失敗：", url, innerErr);
            }
          })
        );
      }

      if (AUTO_SKIP_WAITING) {
        await self.skipWaiting();
      }
    })()
  );
});

/* --------------------------------------------------------------------------
   3. 啟用：清理舊版快取並接管頁面
   -------------------------------------------------------------------------- */

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      const oldKeys = keys.filter(
        (key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME
      );

      await Promise.all(oldKeys.map((key) => caches.delete(key)));

      // 讓新 SW 立即控制目前頁面；pwa.js 可監聽 controllerchange 後重新載入
      await self.clients.claim();
    })()
  );
});

/* --------------------------------------------------------------------------
   4. 訊息：與 pwa.js 溝通
   -------------------------------------------------------------------------- */

self.addEventListener("message", (event) => {
  const data = event.data;

  if (!data || typeof data !== "object") {
    return;
  }

  switch (data.type) {
    case "SKIP_WAITING":
      // 使用者確認更新後，讓等待中的新 SW 立即啟用
      self.skipWaiting();
      break;

    case "CLEAR_CACHE":
      // 除錯用：清除所有本應用快取
      event.waitUntil(
        (async () => {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter((key) => key.startsWith(CACHE_PREFIX))
              .map((key) => caches.delete(key))
          );
        })()
      );
      break;

    case "GET_VERSION":
      if (event.source && typeof event.source.postMessage === "function") {
        event.source.postMessage({
          type: "SW_VERSION",
          version: CACHE_VERSION,
          cacheName: CACHE_NAME,
        });
      }
      break;

    default:
      break;
  }
});

/* --------------------------------------------------------------------------
   5. fetch 攔截
   -------------------------------------------------------------------------- */

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  let url;

  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return;
  }

  // 跨域請求不攔截，交由瀏覽器處理
  if (url.origin !== self.location.origin) {
    return;
  }

  // Chrome 的 only-if-cached 限制
  if (request.cache === "only-if-cached" && request.mode !== "same-origin") {
    return;
  }

  // Range 請求（影音）不攔截
  if (request.headers.get("range")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigate(event, request));
    return;
  }

  event.respondWith(handleAsset(event, request));
});

/* --------------------------------------------------------------------------
   6. 導航請求：network-first，失敗回退 index.html / offline.html
   -------------------------------------------------------------------------- */

async function handleNavigate(event, request) {
  const cache = await caches.open(CACHE_NAME);

  try {
    const networkResponse = await fetch(request);

    if (isCacheable(networkResponse) && isIndexNavigation(request.url)) {
      const copy = networkResponse.clone();

      event.waitUntil(
        cache.put(INDEX_URL, copy).catch((err) => {
          console.warn("[SW] 更新 index 快取失敗：", err);
        })
      );
    }

    return networkResponse;
  } catch (err) {
    const cachedIndex = await cache.match(INDEX_URL, { ignoreVary: true });

    if (cachedIndex) {
      return cachedIndex;
    }

    const cachedOffline = await cache.match(OFFLINE_URL, {
      ignoreVary: true,
    });

    if (cachedOffline) {
      return cachedOffline;
    }

    return new Response(
      '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        "<title>離線中</title></head><body>" +
        "<h1>目前處於離線狀態</h1>" +
        "<p>無法載入頁面，請檢查網路連線後重試。</p>" +
        "</body></html>",
      {
        status: 503,
        statusText: "Service Unavailable",
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }
    );
  }
}

/**
 * 判斷導航是否為應用首頁（根路徑或 index.html）。
 * 只有這種導航才更新 index.html 快取，避免把其他頁面存成首頁。
 */
function isIndexNavigation(requestUrl) {
  let requested;
  let scope;
  let index;

  try {
    requested = new URL(requestUrl);
    scope = new URL(SCOPE_URL);
    index = new URL(INDEX_URL);
  } catch (err) {
    return false;
  }

  const scopePath = scope.pathname;
  const scopePathNoSlash = scopePath.endsWith("/")
    ? scopePath.slice(0, -1)
    : scopePath;

  return (
    requested.pathname === scopePath ||
    requested.pathname === scopePathNoSlash ||
    requested.pathname === index.pathname
  );
}

/* --------------------------------------------------------------------------
   7. 靜態資源：cache-first + 背景更新（stale-while-revalidate）
   -------------------------------------------------------------------------- */

async function handleAsset(event, request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreVary: true });

  if (cached) {
    // 先回傳快取，背景更新；不阻塞畫面
    event.waitUntil(refreshAsset(request, cache));
    return cached;
  }

  try {
    const networkResponse = await fetch(request);

    if (isCacheable(networkResponse)) {
      const copy = networkResponse.clone();

      event.waitUntil(
        cache.put(request, copy).catch((err) => {
          console.warn("[SW] 快取資源失敗：", request.url, err);
        })
      );
    }

    return networkResponse;
  } catch (err) {
    const cachedOffline = await cache.match(OFFLINE_URL, {
      ignoreVary: true,
    });

    if (cachedOffline && request.destination === "document") {
      return cachedOffline;
    }

    return new Response("", {
      status: 504,
      statusText: "Gateway Timeout",
    });
  }
}

async function refreshAsset(request, cache) {
  try {
    const response = await fetch(request);

    if (isCacheable(response)) {
      await cache.put(request, response.clone());
    }
  } catch (err) {
    // 背景更新失敗不影響已回傳的快取回應
  }
}

/* --------------------------------------------------------------------------
   8. 快取條件
   -------------------------------------------------------------------------- */

function isCacheable(response) {
  if (!response) {
    return false;
  }

  if (!response.ok) {
    return false;
  }

  if (response.status === 206) {
    return false;
  }

  // 重導向回應不可直接 cache.put，部分瀏覽器會拋錯
  if (response.redirected) {
    return false;
  }

  if (response.type !== "basic" && response.type !== "default") {
    return false;
  }

  return true;
}
