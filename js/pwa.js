/* ==========================================================================
   pwa.js
   PWA 前端邏輯：註冊 Service Worker、更新提示、離線狀態提示、安裝提示
   訊息協議對應 sw.js：
     頁面 → SW：SKIP_WAITING、GET_VERSION、CLEAR_CACHE
     SW → 頁面：SW_VERSION
   不阻塞應用啟動；所有失敗只記錄，不拋出未捕捉錯誤
   ========================================================================== */

import { showToast } from "./ui/statusLine.js";
import { confirmDialog } from "./ui/confirmDialog.js";
import { TOAST_TYPES } from "./constants.js";
import { t } from "./i18n.js";

/* --------------------------------------------------------------------------
   1. 狀態
   -------------------------------------------------------------------------- */

let initialized = false;

/** @type {ServiceWorkerRegistration | null} */
let registration = null;

/** 是否已顯示過更新提示，避免重複彈出 */
let updatePromptShown = false;

/** 是否正在重新載入，避免 controllerchange 重複觸發 */
let reloading = false;

/** @type {BeforeInstallPromptEvent | null} */
let deferredInstallPrompt = null;

/** 目前是否離線 */
let isOffline = false;

/* --------------------------------------------------------------------------
   2. 初始化
   -------------------------------------------------------------------------- */

/**
 * 初始化 PWA 功能。可安全重複呼叫，內部以旗標防止重複綁定。
 * 不回傳 Promise；註冊為非阻塞，失敗僅記錄。
 */
export function initPWA() {
  if (initialized) {
    return;
  }
  initialized = true;

  bindOnlineOffline();
  bindInstallPrompt();
  registerServiceWorker();
}

/* --------------------------------------------------------------------------
   3. Service Worker 註冊
   -------------------------------------------------------------------------- */

/**
 * 本機開發環境（localhost / 127.0.0.1 / [::1]）不註冊 SW，
 * 並主動註銷舊的註冊與快取，避免覆蓋檔案後仍被舊版模組黏住。
 * 正式部署（https 網域）才啟用離線快取。
 * @returns {boolean}
 */
function isLocalDevHost() {
  const host = String(location.hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "[::1]" ||
    host === "::1" ||
    host.endsWith(".localhost")
  );
}

/** 註銷本機既有的 SW 並清掉本應用快取（不動 IndexedDB）。 */
async function purgeLocalServiceWorker() {
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
      if (regs.length) {
        console.info("[pwa] 本機環境：已註銷舊的 Service Worker。");
      }
    }
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      const mine = keys.filter((key) => key.startsWith("manga-tracker"));
      await Promise.all(mine.map((key) => caches.delete(key)));
      if (mine.length) {
        console.info("[pwa] 本機環境：已清除舊快取", mine.join(", "));
      }
    }
  } catch (err) {
    console.warn("[pwa] 本機環境清理 Service Worker 失敗：", err);
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    console.info("[pwa] 此瀏覽器不支援 Service Worker，略過註冊。");
    return;
  }

  // 本機開發：完全不使用 SW，並把舊的註冊／快取清掉
  if (isLocalDevHost()) {
    console.info("[pwa] 本機環境（localhost）不啟用 Service Worker，直接走網路。");
    purgeLocalServiceWorker();
    return;
  }

  // 僅在 http(s) 下註冊；file:// 會失敗
  if (location.protocol !== "http:" && location.protocol !== "https:") {
    console.info("[pwa] 非 http(s) 環境，略過 Service Worker 註冊。");
    return;
  }

  navigator.serviceWorker
    .register("./sw.js", { scope: "./" })
    .then((reg) => {
      registration = reg;

      // 已有 waiting 的 SW（例如上次更新後未啟用）
      if (reg.waiting) {
        handleUpdateAvailable(reg);
      }

      // 監聽新 SW 安裝
      reg.addEventListener("updatefound", () => {
        const installing = reg.installing;
        if (!installing) {
          return;
        }

        installing.addEventListener("statechange", () => {
          if (
            installing.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            // 有 controller 代表不是首次安裝，而是更新
            handleUpdateAvailable(reg);
          } else if (installing.state === "installed") {
            console.info("[pwa] Service Worker 首次安裝完成。");
          }
        });
      });

      // 定期檢查更新（每 60 分鐘）
      startUpdatePolling(reg);
    })
    .catch((err) => {
      console.warn("[pwa] Service Worker 註冊失敗：", err);
    });

  // 監聽 controllerchange：新 SW 接管後重新載入頁面
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) {
      return;
    }
    reloading = true;
    console.info("[pwa] Service Worker 已接管，重新載入頁面。");
    window.location.reload();
  });
}

/* --------------------------------------------------------------------------
   4. 更新提示
   -------------------------------------------------------------------------- */

function handleUpdateAvailable(reg) {
  if (updatePromptShown) {
    return;
  }
  updatePromptShown = true;

  // 以非同步方式提示，避免在 statechange 事件中阻塞
  window.setTimeout(() => {
    promptUpdate(reg);
  }, 0);
}

async function promptUpdate(reg) {
  try {
    const ok = await confirmDialog({
      title: t("pwa.updateTitle"),
      message: t("pwa.updateMessage"),
      confirmText: t("pwa.updateNow"),
      cancelText: t("pwa.later"),
    });

    if (ok) {
      applyUpdate(reg);
    } else {
      // 允許下次再提示
      updatePromptShown = false;
      showToast(t("pwa.updateSkipped"), TOAST_TYPES.INFO);
    }
  } catch (err) {
    console.warn("[pwa] 更新提示失敗：", err);
    updatePromptShown = false;
  }
}

function applyUpdate(reg) {
  const waiting = reg && reg.waiting;

  if (!waiting) {
    // 沒有 waiting SW，直接重新載入
    window.location.reload();
    return;
  }

  try {
    waiting.postMessage({ type: "SKIP_WAITING" });
    // 等待 controllerchange 觸發重新載入；若 3 秒內未觸發則強制重新載入
    window.setTimeout(() => {
      if (!reloading) {
        reloading = true;
        window.location.reload();
      }
    }, 3000);
  } catch (err) {
    console.warn("[pwa] 通知 SW 跳過等待失敗：", err);
    window.location.reload();
  }
}

/**
 * 定期呼叫 registration.update() 檢查是否有新 SW。
 * @param {ServiceWorkerRegistration} reg
 */
function startUpdatePolling(reg) {
  const INTERVAL_MS = 60 * 60 * 1000; // 60 分鐘

  const tick = () => {
    if (document.visibilityState !== "visible") {
      return;
    }
    reg.update().catch((err) => {
      // 離線或網路錯誤時忽略
      if (isOffline) {
        return;
      }
      console.debug("[pwa] 檢查更新失敗：", err);
    });
  };

  window.setInterval(tick, INTERVAL_MS);

  // 回到頁面時也檢查一次
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      tick();
    }
  });
}

/* --------------------------------------------------------------------------
   5. 離線／上線狀態
   -------------------------------------------------------------------------- */

function bindOnlineOffline() {
  isOffline = navigator.onLine === false;

  window.addEventListener("offline", () => {
    isOffline = true;
    showToast(t("pwa.offline"), TOAST_TYPES.WARNING);
    updateBodyClass(true);
  });

  window.addEventListener("online", () => {
    const wasOffline = isOffline;
    isOffline = false;
    updateBodyClass(false);

    if (wasOffline) {
      showToast(t("pwa.online"), TOAST_TYPES.SUCCESS);
    }
  });

  updateBodyClass(isOffline);
}

function updateBodyClass(offline) {
  if (!document.body) {
    return;
  }
  document.body.classList.toggle("is-offline", Boolean(offline));
}

/* --------------------------------------------------------------------------
   6. 安裝提示（beforeinstallprompt）
   -------------------------------------------------------------------------- */

function bindInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (event) => {
    // 阻止瀏覽器預設的迷你資訊列
    event.preventDefault();
    deferredInstallPrompt = event;
    console.info("[pwa] 已捕捉 beforeinstallprompt，可提示安裝。");

    // 若頁面有安裝按鈕（可選），顯示它
    showInstallButton();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    hideInstallButton();
    showToast(t("pwa.installed", { app: t("app.title") }), TOAST_TYPES.SUCCESS);
  });

  // 若頁面有安裝按鈕，綁定點擊
  const btn = document.getElementById("btn-install");
  if (btn) {
    btn.addEventListener("click", promptInstall);
    btn.hidden = true;
  }
}

function showInstallButton() {
  const btn = document.getElementById("btn-install");
  if (btn) {
    btn.hidden = false;
  }
}

function hideInstallButton() {
  const btn = document.getElementById("btn-install");
  if (btn) {
    btn.hidden = true;
  }
}

/**
 * 觸發安裝提示。若無可用的 beforeinstallprompt，顯示提示訊息。
 * 可由頁面的「安裝」按鈕呼叫，或外部模組匯入使用。
 */
export async function promptInstall() {
  if (!deferredInstallPrompt) {
    showToast(t("pwa.installUnavailable"), TOAST_TYPES.INFO);
    return;
  }

  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;

  try {
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;

    if (choice && choice.outcome === "accepted") {
      showToast(t("pwa.installing"), TOAST_TYPES.INFO);
    } else {
      showToast(t("pwa.installCanceled"), TOAST_TYPES.INFO);
    }
  } catch (err) {
    console.warn("[pwa] 安裝提示失敗：", err);
    showToast(t("pwa.installFailed"), TOAST_TYPES.ERROR);
  } finally {
    hideInstallButton();
  }
}

/* --------------------------------------------------------------------------
   7. 與 SW 的訊息輔助（可選，供除錯或其他模組使用）
   -------------------------------------------------------------------------- */

/**
 * 查詢目前 SW 版本。
 * @returns {Promise<{ version: string, cacheName: string } | null>}
 */
export function getServiceWorkerVersion() {
  return new Promise((resolve) => {
    if (!("serviceWorker" in navigator)) {
      resolve(null);
      return;
    }

    const controller = navigator.serviceWorker.controller;
    if (!controller) {
      resolve(null);
      return;
    }

    const timeout = window.setTimeout(() => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      resolve(null);
    }, 2000);

    function onMessage(event) {
      const data = event.data;
      if (data && data.type === "SW_VERSION") {
        window.clearTimeout(timeout);
        navigator.serviceWorker.removeEventListener("message", onMessage);
        resolve({
          version: data.version || "",
          cacheName: data.cacheName || "",
        });
      }
    }

    navigator.serviceWorker.addEventListener("message", onMessage);
    controller.postMessage({ type: "GET_VERSION" });
  });
}

/**
 * 清除所有本應用快取（除錯用）。
 * 注意：不會刪除 IndexedDB 中的漫畫資料。
 */
export function clearAppCache() {
  const controller = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (controller) {
    controller.postMessage({ type: "CLEAR_CACHE" });
  }
}

/**
 * 手動觸發檢查更新。
 * @returns {Promise<void>}
 */
export async function checkForUpdate() {
  if (!registration) {
    return;
  }
  try {
    await registration.update();
  } catch (err) {
    if (!isOffline) {
      console.debug("[pwa] 手動檢查更新失敗：", err);
    }
  }
}

/**
 * 取得目前的 Service Worker 註冊物件（除錯用）。
 * @returns {ServiceWorkerRegistration | null}
 */
export function getRegistration() {
  return registration;
}
