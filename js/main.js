/* ==========================================================================
   main.js
   程式啟動入口：等待 DOM、註冊 PWA、初始化 app、處理啟動錯誤
   不直接操作列表或表單（交由 app.js 與 ui/* 模組）
   ========================================================================== */

import { init as initApp } from "./app.js";
import { initPWA } from "./pwa.js";
import { showToast } from "./ui/toast.js";
import { $ } from "./utils/dom.js";
import { applyI18n, t } from "./i18n.js";
import { APP_BUILD } from "./constants.js";

/* --------------------------------------------------------------------------
   1. 啟動狀態
   -------------------------------------------------------------------------- */

let started = false;

/* --------------------------------------------------------------------------
   2. 啟動流程
   -------------------------------------------------------------------------- */

async function bootstrap() {
  if (started) {
    return;
  }
  started = true;

  // 先把實際執行的版本寫到頁首，任何時候截圖都能確認新舊
  stampVersion();

  // 建置標記：DevTools Console 第一行就能確認目前載入的是哪一版
  const buildMeta = document.querySelector('meta[name="app-build"]');
  const pageBuild = buildMeta ? buildMeta.getAttribute("content") : "";
  console.info("[main] build", APP_BUILD, "| page", pageBuild || "(未標記)");

  // 新舊檔案混搭偵測：HTML 是新的、js 是舊的（或反之）時直接講清楚
  if (pageBuild && pageBuild !== APP_BUILD) {
    renderFatalError(
      t("main.versionMismatch") +
        `（HTML ${pageBuild} / JS ${APP_BUILD}）` +
        t("main.versionMismatchHint")
    );
    return;
  }

  // 先套用介面語言，避免以錯誤語言閃一下
  applyI18n();

  // PWA 註冊不阻塞應用啟動；失敗只記錄，不影響核心功能
  try {
    initPWA();
  } catch (err) {
    console.warn("[main] PWA 初始化失敗：", err);
  }

  // 檢查 IndexedDB 可用性，避免在舊瀏覽器或私密模式下直接崩潰
  if (typeof indexedDB === "undefined") {
    renderFatalError(t("main.noIdb"));
    return;
  }

  try {
    await initApp();
  } catch (err) {
    console.error("[main] 應用初始化失敗：", err);
    renderFatalError(t("main.initFailed"));
    return;
  }

  // 啟動完成後移除載入中狀態（若有）
  hideBootLoading();
  window.__mangaBootOk = true;
}

/* --------------------------------------------------------------------------
   3. 啟動失敗的降級顯示
   -------------------------------------------------------------------------- */

/**
 * 把實際執行的 JS 版本寫到頁首標記，方便一眼判斷新舊檔是否混搭。
 */
function stampVersion() {
  const el = $("#app-version");
  if (!el) {
    return;
  }
  const meta = document.querySelector('meta[name="app-build"]');
  const pageBuild = meta ? meta.getAttribute("content") : "";
  el.textContent = `v${APP_BUILD}`;
  el.title = `JS 建置版本 ${APP_BUILD}｜HTML ${pageBuild || "未標記"}`;
}

function renderFatalError(message) {
  // 已由應用自己處理錯誤，關掉看門狗的保底橫幅，避免重複提示
  window.__mangaBootOk = true;
  hideBootLoading();

  // 同時顯示頁面上的紅框，讓訊息顯眼且不會被空狀態文字蓋掉
  const fatalBox = $("#app-fatal");
  let shownInBanner = false;
  if (fatalBox) {
    shownInBanner = true;
    fatalBox.hidden = false;
    const detail = fatalBox.querySelector("[data-fatal-detail]");
    if (detail) {
      detail.textContent = message;
    }
  }

  const listEl = $("#manga-list");
  const emptyEl = $("#empty-state");

  if (listEl) {
    listEl.innerHTML = "";
  }

  if (emptyEl && !shownInBanner) {
    emptyEl.hidden = false;
    emptyEl.textContent = message;
    emptyEl.setAttribute("role", "alert");
  } else if (!emptyEl) {
    // 極端情況：連空狀態容器都沒有，直接以 Toast 提示
    try {
      showToast(message, "error");
    } catch (err) {
      console.error("[main] 無法顯示錯誤訊息：", err);
    }
  }

  // 停用主要操作按鈕，避免使用者誤觸
  ["#btn-add", "#btn-export", "#btn-import"].forEach((selector) => {
    const el = $(selector);
    if (el) {
      el.disabled = true;
    }
  });
}

/* --------------------------------------------------------------------------
   4. 載入中狀態（若 index.html 有對應元素才生效）
   -------------------------------------------------------------------------- */

function hideBootLoading() {
  const loader = $("#boot-loading");
  if (loader) {
    loader.hidden = true;
  }

  const listEl = $("#manga-list");
  if (listEl) {
    listEl.removeAttribute("aria-busy");
  }
}

function showBootLoading() {
  const loader = $("#boot-loading");
  if (loader) {
    loader.hidden = false;
  }

  const listEl = $("#manga-list");
  if (listEl) {
    listEl.setAttribute("aria-busy", "true");
  }
}

/* --------------------------------------------------------------------------
   5. 進入點
   -------------------------------------------------------------------------- */

function onReady() {
  showBootLoading();
  bootstrap().catch((err) => {
    console.error("[main] 未預期的啟動錯誤：", err);
    renderFatalError(t("main.unexpected"));
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", onReady, { once: true });
} else {
  // module script 預設為 defer，通常此時 DOM 已就緒
  onReady();
}

/* --------------------------------------------------------------------------
   6. 全域錯誤監聽（僅記錄，避免未捕捉錯誤中斷）
   -------------------------------------------------------------------------- */

window.addEventListener("error", (event) => {
  console.error("[main] 全域錯誤：", event.error || event.message);
});

window.addEventListener("unhandledrejection", (event) => {
  console.error("[main] 未處理的 Promise 拒絕：", event.reason);
});
