/* ==========================================================================
   confirmDialog.js
   通用確認對話框：刪除、匯入覆蓋／合併等動作前的二次確認
   回傳 Promise<boolean>：按確認為 true，取消或關閉為 false
   不操作資料庫，只負責 DOM 對話框
   依賴：constants.js、utils/dom.js
   ========================================================================== */

import { CONFIRM_DEFAULTS } from "../constants.js";
import { $, on } from "../utils/dom.js";
import { t } from "../i18n.js";

/* --------------------------------------------------------------------------
   1. 狀態
   -------------------------------------------------------------------------- */

/** @type {HTMLDialogElement | null} */
let dialogEl = null;

/** @type {((value: boolean) => void) | null} */
let resolver = null;

/** 本次對話掛載的 cancel 監聽器（結束時移除） */
let closeHandlers = [];

/** 對話階段權杖：避免上一次的事件取消下一次對話 */
let session = 0;

/** 目前生效的階段權杖（供一次性按鈕監聽器讀取） */
let currentToken = 0;

/** 按鈕是否已綁定 */
let buttonsBound = false;

/** 對話框元素選擇器 */
const DIALOG_SELECTOR = "#confirm-dialog";

/* --------------------------------------------------------------------------
   2. 內部輔助
   -------------------------------------------------------------------------- */

/** 取得對話框與內部控件，找不到時回傳 null。 */
function getRefs() {
  const dialog = $(DIALOG_SELECTOR);
  if (!dialog) {
    return null;
  }
  return {
    dialog,
    title: $("#confirm-title"),
    message: $("#confirm-message"),
    ok: $("#btn-confirm-ok"),
    cancel: $("#btn-confirm-cancel"),
  };
}

/** 移除本次掛載的監聽器。 */
function detachHandlers(dialog) {
  for (const handler of closeHandlers) {
    dialog.removeEventListener("cancel", handler);
  }
  closeHandlers = [];
}

/**
 * 結束本次對話並回傳結果。
 * 帶有階段權杖：舊階段殘留的事件不會取消新對話。
 *
 * @param {boolean} result
 * @param {number} token
 */
function settle(result, token) {
  if (token !== session) {
    return;
  }

  // 先清空 resolver，避免事件再次進入重複解析
  const resolve = resolver;
  resolver = null;

  if (dialogEl) {
    detachHandlers(dialogEl);
    if (typeof dialogEl.close === "function") {
      try {
        dialogEl.close();
      } catch (err) {
        // 已關閉時忽略
      }
    }
  }

  if (resolve) {
    resolve(result);
  }
}

/** 綁定確認／取消按鈕（只綁一次，讀取目前階段權杖）。 */
function bindButtons(refs) {
  if (buttonsBound) {
    return;
  }
  const { ok, cancel } = refs;
  if (ok) {
    on(ok, "click", () => settle(true, currentToken));
  }
  if (cancel) {
    on(cancel, "click", () => settle(false, currentToken));
  }
  buttonsBound = true;
}

/* --------------------------------------------------------------------------
   3. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 顯示確認對話框。
 *
 * @param {{
 *   title?: string,
 *   message?: string,
 *   confirmText?: string,
 *   cancelText?: string,
 *   danger?: boolean
 * }} [options]
 * @returns {Promise<boolean>} 使用者按確認回 true，否則 false
 */
export function confirmDialog(options = {}) {
  const opts = options || {};
  const refs = getRefs();

  if (!refs) {
    // 沒有對話框元素時，保守地視為取消，避免誤刪除／覆蓋
    return Promise.resolve(false);
  }

  const { dialog, title, message, ok, cancel } = refs;
  dialogEl = dialog;
  bindButtons(refs);

  const fallbackTitle = t("common.confirm") || CONFIRM_DEFAULTS.TITLE;
  if (title) {
    title.textContent = opts.title || fallbackTitle;
  }

  message.textContent = opts.message || "";

  if (ok) {
    ok.textContent = opts.confirmText || fallbackTitle;
    ok.classList.toggle("btn-danger", Boolean(opts.danger));
  }
  if (cancel) {
    cancel.textContent = opts.cancelText || t("common.cancel");
  }

  // 若上一次的 Promise 尚未結束，先結束它（視為取消）
  if (resolver) {
    const prev = resolver;
    resolver = null;
    prev(false);
  }

  const token = ++session;
  currentToken = token;

  return new Promise(async (resolve) => {
    resolver = resolve;

    // Esc 觸發 cancel 事件時視為取消；不监听通用 close 事件，
    // 避免上一次對話殘留的 close 事件把新對話誤判為取消。
    const onCancel = () => settle(false, token);
    on(dialog, "cancel", onCancel);
    closeHandlers = [onCancel];

    // 若前一次對話框尚未完全退出頂層，先關閉並等到下一個工作佇列，
    // 避免連續彈出時 showModal 拋出 InvalidStateError。
    if (dialog.open) {
      try {
        dialog.close();
      } catch (err) {
        // ignore
      }
      await new Promise((r) => window.setTimeout(r, 0));
    }

    try {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    } catch (err) {
      console.warn("[confirmDialog] showModal 失敗：", err);
      detachHandlers(dialog);
      resolver = null;
      resolve(false);
    }
  });
}

export default { confirmDialog };
