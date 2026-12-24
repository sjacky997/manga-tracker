/* ==========================================================================
   dom.js
   DOM 工具：查詢、建立元素、安全文字輸出、事件綁定／委派、
   顯示隱藏、class 操作、ready、debounce／throttle
   純 DOM 模組，不依賴其他應用模組
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. 查詢
   -------------------------------------------------------------------------- */

/**
 * 查詢單一元素。
 * - 若傳入 Element 或 DocumentFragment，直接回傳。
 * - 若 selector 為字串，於 root 範圍內 querySelector。
 * - 找不到或參數無效時回傳 null。
 *
 * @param {string | Element | DocumentFragment | null | undefined} selector
 * @param {ParentNode} [root=document]
 * @returns {Element | DocumentFragment | null}
 */
export function $(selector, root = document) {
  if (selector == null) {
    return null;
  }

  if (isElement(selector) || isFragment(selector)) {
    return selector;
  }

  if (typeof selector !== "string") {
    return null;
  }

  const scope = root && typeof root.querySelector === "function" ? root : document;
  return scope.querySelector(selector);
}

/**
 * 查詢多個元素，回傳真正的陣列。
 *
 * @param {string} selector
 * @param {ParentNode} [root=document]
 * @returns {Array<Element>}
 */
export function $$(selector, root = document) {
  if (typeof selector !== "string") {
    return [];
  }

  const scope = root && typeof root.querySelectorAll === "function" ? root : document;
  return Array.from(scope.querySelectorAll(selector));
}

/** 別名：querySelector */
export const qs = $;

/** 別名：querySelectorAll */
export const qsa = $$;

/**
 * 判斷是否為 Element。
 * @param {unknown} value
 * @returns {boolean}
 */
export function isElement(value) {
  return (
    typeof Element !== "undefined" &&
    value instanceof Element
  );
}

/**
 * 判斷是否為 DocumentFragment。
 * @param {unknown} value
 * @returns {boolean}
 */
export function isFragment(value) {
  return (
    typeof DocumentFragment !== "undefined" &&
    value instanceof DocumentFragment
  );
}

/* --------------------------------------------------------------------------
   2. 建立與插入
   -------------------------------------------------------------------------- */

/**
 * 建立元素。
 *
 * 選項：
 *   className  string | string[]   設定 class
 *   id         string              設定 id
 *   text       string              設定 textContent（安全，不使用 innerHTML）
 *   attrs      object              一般屬性；true 設為空字串，false／null 略過
 *   dataset    object              設定 data-* 屬性
 *   style      string | object     CSS 文字或屬性物件
 *   children   Node | string | Array  子節點；字串會轉為文字節點
 *   on         object              事件監聽；值為函式或 { handler, options }
 *   hidden     boolean             設定 hidden
 *   disabled   boolean             設定 disabled
 *
 * @param {string} tag
 * @param {object} [options]
 * @returns {HTMLElement}
 */
export function createElement(tag, options = {}) {
  const el = document.createElement(tag);
  const {
    className,
    id,
    text,
    attrs,
    dataset,
    style,
    children,
    on,
    hidden,
    disabled,
  } = options || {};

  if (className != null) {
    if (Array.isArray(className)) {
      const classes = className.filter(Boolean);
      if (classes.length > 0) {
        el.classList.add(...classes);
      }
    } else if (typeof className === "string" && className) {
      el.className = className;
    }
  }

  if (id != null && id !== "") {
    el.id = String(id);
  }

  if (attrs && typeof attrs === "object") {
    for (const [name, value] of Object.entries(attrs)) {
      if (value === false || value == null) {
        continue;
      }
      if (value === true) {
        el.setAttribute(name, "");
      } else {
        el.setAttribute(name, String(value));
      }
    }
  }

  if (dataset && typeof dataset === "object") {
    for (const [key, value] of Object.entries(dataset)) {
      if (value == null) {
        continue;
      }
      el.dataset[key] = String(value);
    }
  }

  if (style) {
    if (typeof style === "string") {
      el.style.cssText = style;
    } else if (typeof style === "object") {
      for (const [prop, value] of Object.entries(style)) {
        if (value == null) {
          continue;
        }
        if (prop.startsWith("--") || prop.includes("-")) {
          el.style.setProperty(prop, String(value));
        } else {
          el.style[prop] = String(value);
        }
      }
    }
  }

  if (hidden === true) {
    el.hidden = true;
  }

  if (disabled === true) {
    el.disabled = true;
  }

  if (text != null) {
    el.textContent = String(text);
  }

  if (children != null) {
    appendChildren(el, children);
  }

  if (on && typeof on === "object") {
    for (const [eventName, handler] of Object.entries(on)) {
      if (typeof handler === "function") {
        el.addEventListener(eventName, handler);
      } else if (handler && typeof handler === "object") {
        el.addEventListener(eventName, handler.handler, handler.options);
      }
    }
  }

  return el;
}

/**
 * 將值轉為 Node。
 * - Node 原樣回傳。
 * - null／undefined／false 轉為空文字節點。
 * - 其他值轉為文字節點。
 *
 * @param {unknown} value
 * @returns {Node}
 */
export function toNode(value) {
  if (value == null || value === false) {
    return document.createTextNode("");
  }
  if (typeof Node !== "undefined" && value instanceof Node) {
    return value;
  }
  return document.createTextNode(String(value));
}

/**
 * 將子節點附加到父節點。
 * 支援單一值、陣列與嵌套陣列；字串會轉為文字節點。
 *
 * @param {Node} parent
 * @param {Node | string | Array<unknown>} children
 * @returns {Node} parent
 */
export function appendChildren(parent, children) {
  if (!parent) {
    return parent;
  }

  const list = Array.isArray(children) ? children.flat(Infinity) : [children];

  for (const child of list) {
    if (child == null || child === false) {
      continue;
    }
    if (typeof Node !== "undefined" && child instanceof Node) {
      parent.appendChild(child);
    } else {
      parent.appendChild(document.createTextNode(String(child)));
    }
  }

  return parent;
}

/**
 * 建立 DocumentFragment。
 *
 * @param {Node | string | Array<unknown>} children
 * @returns {DocumentFragment}
 */
export function createFragment(children) {
  const fragment = document.createDocumentFragment();
  appendChildren(fragment, children);
  return fragment;
}

/* --------------------------------------------------------------------------
   3. 內容操作
   -------------------------------------------------------------------------- */

/**
 * 安全設定元素文字（使用 textContent，不使用 innerHTML）。
 *
 * @param {Element | null | undefined} el
 * @param {unknown} text
 */
export function setText(el, text) {
  if (!el) {
    return;
  }
  el.textContent = text == null ? "" : String(text);
}

/**
 * 清空元素的所有子節點。
 *
 * @param {Element | null | undefined} el
 */
export function clear(el) {
  if (!el) {
    return;
  }
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

/**
 * 以新內容取代元素的所有子節點。
 *
 * @param {Element | null | undefined} el
 * @param {...unknown} children
 */
export function replaceContent(el, ...children) {
  if (!el) {
    return;
  }
  clear(el);
  appendChildren(el, children);
}

/**
 * 設定元素的可見性（使用 hidden 屬性）。
 *
 * @param {Element | null | undefined} el
 * @param {boolean} hidden
 */
export function setHidden(el, hidden) {
  if (!el) {
    return;
  }
  el.hidden = Boolean(hidden);
}

/** 顯示元素 */
export function show(el) {
  setHidden(el, false);
}

/** 隱藏元素 */
export function hide(el) {
  setHidden(el, true);
}

/**
 * 判斷元素是否被隱藏（僅檢查 hidden 屬性）。
 *
 * @param {Element | null | undefined} el
 * @returns {boolean}
 */
export function isHidden(el) {
  if (!el) {
    return true;
  }
  return Boolean(el.hidden);
}

/* --------------------------------------------------------------------------
   4. Class 操作
   -------------------------------------------------------------------------- */

/**
 * 加入 class。
 * @param {Element | null | undefined} el
 * @param {...string} classes
 */
export function addClass(el, ...classes) {
  if (!el || !el.classList) {
    return;
  }
  const list = classes.filter(Boolean);
  if (list.length > 0) {
    el.classList.add(...list);
  }
}

/**
 * 移除 class。
 * @param {Element | null | undefined} el
 * @param {...string} classes
 */
export function removeClass(el, ...classes) {
  if (!el || !el.classList) {
    return;
  }
  const list = classes.filter(Boolean);
  if (list.length > 0) {
    el.classList.remove(...list);
  }
}

/**
 * 切換 class。
 * @param {Element | null | undefined} el
 * @param {string} className
 * @param {boolean} [force] 有值時強制加入或移除
 */
export function toggleClass(el, className, force) {
  if (!el || !el.classList || !className) {
    return;
  }
  if (force === undefined) {
    el.classList.toggle(className);
  } else {
    el.classList.toggle(className, Boolean(force));
  }
}

/**
 * 判斷是否含有 class。
 * @param {Element | null | undefined} el
 * @param {string} className
 * @returns {boolean}
 */
export function hasClass(el, className) {
  if (!el || !el.classList || !className) {
    return false;
  }
  return el.classList.contains(className);
}

/* --------------------------------------------------------------------------
   5. 事件
   -------------------------------------------------------------------------- */

/**
 * 綁定事件，回傳解綁函式。
 *
 * @param {EventTarget | null | undefined} el
 * @param {string} eventName
 * @param {EventListener} handler
 * @param {boolean | AddEventListenerOptions} [options]
 * @returns {() => void}
 */
export function on(el, eventName, handler, options) {
  if (!el || typeof el.addEventListener !== "function") {
    return () => {};
  }
  el.addEventListener(eventName, handler, options);
  return () => el.removeEventListener(eventName, handler, options);
}

/**
 * 綁定一次性事件，回傳解綁函式。
 *
 * @param {EventTarget | null | undefined} el
 * @param {string} eventName
 * @param {EventListener} handler
 * @param {boolean | AddEventListenerOptions} [options]
 * @returns {() => void}
 */
export function once(el, eventName, handler, options) {
  if (!el || typeof el.addEventListener !== "function") {
    return () => {};
  }

  const wrapped = (event) => {
    el.removeEventListener(eventName, wrapped, options);
    handler(event);
  };

  el.addEventListener(eventName, wrapped, options);
  return () => el.removeEventListener(eventName, wrapped, options);
}

/**
 * 事件委派。
 * handler 簽名為 (event, matchedElement)。
 *
 * @param {EventTarget | null | undefined} root
 * @param {string} eventName
 * @param {string} selector
 * @param {(event: Event, matched: Element) => void} handler
 * @param {boolean | AddEventListenerOptions} [options]
 * @returns {() => void}
 */
export function delegate(root, eventName, selector, handler, options) {
  if (!root || typeof selector !== "string") {
    return () => {};
  }

  const listener = (event) => {
    const target = event.target;
    if (!isElement(target)) {
      return;
    }

    const matched = target.closest(selector);
    if (!matched || !root.contains(matched)) {
      return;
    }

    handler(event, matched);
  };

  root.addEventListener(eventName, listener, options);
  return () => root.removeEventListener(eventName, listener, options);
}

/**
 * 派發自訂事件（會冒泡、可取消）。
 *
 * @param {EventTarget | null | undefined} el
 * @param {string} type
 * @param {unknown} [detail]
 * @returns {boolean} 未被 preventDefault 時回傳 true
 */
export function dispatch(el, type, detail) {
  if (!el || typeof el.dispatchEvent !== "function") {
    return false;
  }
  const event = new CustomEvent(type, {
    detail,
    bubbles: true,
    cancelable: true,
  });
  return el.dispatchEvent(event);
}

/* --------------------------------------------------------------------------
   6. 查找輔助
   -------------------------------------------------------------------------- */

/**
 * 取得元素自身或祖先中第一個符合 selector 的元素。
 *
 * @param {Element | null | undefined} el
 * @param {string} selector
 * @returns {Element | null}
 */
export function closest(el, selector) {
  if (!el || typeof selector !== "string") {
    return null;
  }
  const node = el.nodeType === 1 ? el : el.parentElement;
  return node ? node.closest(selector) : null;
}

/**
 * 將焦點移至 root 範圍內第一個可聚焦元素。
 *
 * @param {ParentNode | null | undefined} root
 * @param {string} [selector]
 * @returns {Element | null} 取得焦點的元素
 */
export function focusFirst(
  root,
  selector = "a[href], button, input, select, textarea, [tabindex]"
) {
  if (!root || typeof root.querySelector !== "function") {
    return null;
  }
  const el = root.querySelector(selector);
  if (el && typeof el.focus === "function") {
    try {
      el.focus();
    } catch (err) {
      // 忽略無法聚焦的情況
    }
    return el;
  }
  return null;
}

/**
 * 等待元素出現。若已存在立即 resolve。
 *
 * @param {string} selector
 * @param {{ root?: ParentNode, timeout?: number }} [options]
 * @returns {Promise<Element>}
 */
export function waitFor(selector, options = {}) {
  const { root = document, timeout = 5000 } = options;

  return new Promise((resolve, reject) => {
    if (!root || typeof root.querySelector !== "function") {
      reject(new Error("waitFor: root 無效。"));
      return;
    }

    const existing = root.querySelector(selector);
    if (existing) {
      resolve(existing);
      return;
    }

    if (typeof MutationObserver === "undefined") {
      reject(new Error("waitFor: 此環境不支援 MutationObserver。"));
      return;
    }

    const target =
      root === document ? document.documentElement : root;

    const observer = new MutationObserver(() => {
      const el = root.querySelector(selector);
      if (el) {
        observer.disconnect();
        window.clearTimeout(timer);
        resolve(el);
      }
    });

    const timer = window.setTimeout(() => {
      observer.disconnect();
      reject(new Error(`waitFor: 逾時，找不到 ${selector}`));
    }, timeout);

    observer.observe(target, { childList: true, subtree: true });
  });
}

/* --------------------------------------------------------------------------
   7. 就緒
   -------------------------------------------------------------------------- */

/**
 * DOM 就緒時執行函式；若已就緒立即執行。
 *
 * @param {() => void} fn
 */
export function ready(fn) {
  if (typeof fn !== "function") {
    return;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fn, { once: true });
  } else {
    fn();
  }
}

/* --------------------------------------------------------------------------
   8. 計時輔助
   -------------------------------------------------------------------------- */

/**
 * 防抖：停止呼叫 wait 毫秒後才執行最後一次。
 *
 * @template {(...args: any[]) => void} T
 * @param {T} fn
 * @param {number} [wait=200]
 * @returns {T}
 */
export function debounce(fn, wait = 200) {
  let timer = null;

  return function debounced(...args) {
    const ctx = this;
    if (timer) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(() => {
      timer = null;
      fn.apply(ctx, args);
    }, wait);
  };
}

/**
 * 節流：每 wait 毫秒最多執行一次；最後一次呼叫會在視窗結束時補執行。
 *
 * @template {(...args: any[]) => void} T
 * @param {T} fn
 * @param {number} [wait=200]
 * @returns {T}
 */
export function throttle(fn, wait = 200) {
  let last = 0;
  let timer = null;
  let lastArgs = null;
  let lastCtx = null;

  return function throttled(...args) {
    const now = Date.now();
    const remaining = wait - (now - last);

    lastArgs = args;
    lastCtx = this;

    if (remaining <= 0) {
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
      last = now;
      fn.apply(lastCtx, lastArgs);
    } else if (!timer) {
      timer = window.setTimeout(() => {
        timer = null;
        last = Date.now();
        fn.apply(lastCtx, lastArgs);
      }, remaining);
    }
  };
}

/* --------------------------------------------------------------------------
   9. 字串安全
   -------------------------------------------------------------------------- */

const ESCAPE_MAP = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
});

/**
 * 跳脫 HTML 特殊字元。
 * 僅在必須組合 HTML 字串時使用；一般渲染請以 textContent 或 createElement 為主。
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value == null ? "" : value).replace(
    /[&<>"']/g,
    (ch) => ESCAPE_MAP[ch] || ch
  );
}
