/* ==========================================================================
   toast.js
   提示訊息：在畫面右上方顯示短暫通知（成功／錯誤／警告／資訊）
   不操作資料庫，只負責 DOM 提示
   依賴：constants.js、utils/dom.js
   ========================================================================== */

import { TOAST_TYPES, TOAST_DURATION } from "../constants.js";
import { $, createElement, removeClass } from "../utils/dom.js";

/* --------------------------------------------------------------------------
   1. 常數
   -------------------------------------------------------------------------- */

/** 容器選擇器 */
const CONTAINER_SELECTOR = "#toast-container";

/** 離場動畫 class */
const LEAVING_CLASS = "toast--leaving";

/**
 * 同時最多顯示幾則提示。
 * 設為 1：新訊息直接取代舊訊息，不在右上角堆疊，
 * 避免連續點擊收藏／取消收藏時一次冒出好幾條。
 */
const MAX_VISIBLE = 1;

/** 每則提示的自動關閉計時器；用於重複訊息時重置倒數 */
const timers = new WeakMap();

/** 合法類型對照（預設退回資訊） */
const TYPE_CLASS = Object.freeze({
  [TOAST_TYPES.SUCCESS]: "toast--success",
  [TOAST_TYPES.ERROR]: "toast--error",
  [TOAST_TYPES.WARNING]: "toast--warning",
  [TOAST_TYPES.INFO]: "toast--info",
});

/* --------------------------------------------------------------------------
   2. 內部輔助
   -------------------------------------------------------------------------- */

/**
 * 取得（或建立）Toast 容器。
 * @returns {HTMLElement}
 */
function getContainer() {
  let container = $(CONTAINER_SELECTOR);
  if (!container) {
    container = createElement("div", {
      id: "toast-container",
      className: "toast-container",
      attrs: { "aria-live": "polite", "aria-atomic": "true" },
    });
    document.body.appendChild(container);
  }
  return container;
}

/**
 * 移除指定提示元素（先播放離場動畫）。
 * @param {HTMLElement} el
 */
function dismiss(el) {
  if (!el || el.isConnected === false) {
    return;
  }
  removeClass(el, LEAVING_CLASS);
  // 強制回流後加上離場 class，確保動畫觸發
  void el.offsetWidth;
  el.classList.add(LEAVING_CLASS);

  const remove = () => {
    if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
  };

  if (typeof el.animate === "function") {
    el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 160,
      easing: "ease",
    }).onfinish = remove;
    window.setTimeout(remove, 200);
  } else {
    window.setTimeout(remove, 160);
  }
}

/**
 * 立即移除容器內所有可見提示（不播離場動畫，用於被新訊息取代）。
 * @param {HTMLElement} container
 */
function clearVisible(container) {
  const nodes = Array.from(container.querySelectorAll(".toast:not(.toast--leaving)"));
  for (const node of nodes) {
    const timer = timers.get(node);
    if (timer) {
      window.clearTimeout(timer);
      timers.delete(node);
    }
    node.remove();
  }
}

/* --------------------------------------------------------------------------
   3. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 顯示一則 Toast 提示。
 *
 * @param {string} message 提示文字
 * @param {string} [type] 其中 TOAST_TYPES 的一種；預設 info
 * @param {number} [duration] 顯示毫秒數；預設 TOAST_DURATION
 * @returns {HTMLElement|null} 建立的提示元素
 */
export function showToast(message, type = TOAST_TYPES.INFO, duration = TOAST_DURATION) {
  const text = message == null ? "" : String(message);
  if (!text) {
    return null;
  }

  const container = getContainer();
  const typeClass = TYPE_CLASS[type] || TYPE_CLASS[TOAST_TYPES.INFO];

  // 同一句話還在畫面上：不新增，只把倒數重新計時
  const same = Array.from(container.querySelectorAll(".toast:not(.toast--leaving)")).find(
    (node) => node.textContent === text
  );
  if (same) {
    const running = timers.get(same);
    if (running) {
      window.clearTimeout(running);
    }
    timers.set(same, window.setTimeout(() => dismiss(same), duration));
    return same;
  }

  // 超過上限：先把舊的清掉，保持只有一則
  const visible = container.querySelectorAll(".toast:not(.toast--leaving)");
  if (visible.length >= MAX_VISIBLE) {
    clearVisible(container);
  }

  const toastEl = createElement("div", {
    className: ["toast", typeClass],
    attrs: { role: "status" },
  });
  toastEl.textContent = text;

  container.appendChild(toastEl);

  timers.set(
    toastEl,
    window.setTimeout(() => dismiss(toastEl), duration)
  );

  return toastEl;
}

export default { showToast };
