/* ==========================================================================
   statusLine.js
   操作回饋：在頁首下方顯示「一行」狀態訊息
   設計原則：整頁只有這一個元素，新訊息直接覆蓋舊訊息，
   結構上不可能堆疊（不再建立浮動提示節點）
   依賴：constants.js、utils/dom.js
   ========================================================================== */

import { TOAST_TYPES, TOAST_DURATION } from "../constants.js";
import { $ } from "../utils/dom.js";

/* --------------------------------------------------------------------------
   1. 常數與狀態
   -------------------------------------------------------------------------- */

/** 狀態列元素選擇器 */
const STATUS_SELECTOR = "#status-line";

/** 自動清除目前這則訊息的計時器 */
let timer = null;

/* --------------------------------------------------------------------------
   2. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 顯示一則狀態訊息（覆蓋上一則，不堆疊）。
 *
 * @param {string} message 提示文字
 * @param {string} [type] TOAST_TYPES 的一種；預設 info
 * @param {number} [duration] 顯示毫秒數；預設 TOAST_DURATION
 * @returns {HTMLElement|null} 狀態列元素
 */
export function showToast(message, type = TOAST_TYPES.INFO, duration = TOAST_DURATION) {
  const text = message == null ? "" : String(message);
  if (!text) {
    return null;
  }

  const el = $(STATUS_SELECTOR);
  if (!el) {
    return null;
  }

  el.textContent = text;
  el.dataset.type = type;
  el.hidden = false;

  if (timer) {
    window.clearTimeout(timer);
  }
  timer = window.setTimeout(() => {
    el.hidden = true;
    el.textContent = "";
    timer = null;
  }, duration);

  return el;
}

/** 立即清除目前訊息（可選，供其他模組使用） */
export function clearToast() {
  const el = $(STATUS_SELECTOR);
  if (timer) {
    window.clearTimeout(timer);
    timer = null;
  }
  if (el) {
    el.hidden = true;
    el.textContent = "";
  }
}

export default { showToast };
