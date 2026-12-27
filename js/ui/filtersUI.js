/* ==========================================================================
   filtersUI.js
   篩選列 UI：讀取／重設篩選條件、綁定變更事件、更新結果摘要
   不操作資料庫；條件經 getFiltersFromUI() 交還 app.js
   依賴：utils/dom.js
   ========================================================================== */

import { $, on, debounce } from "../utils/dom.js";
import { t } from "../i18n.js";

/* --------------------------------------------------------------------------
   1. 元素選擇器
   -------------------------------------------------------------------------- */

const SELECTORS = Object.freeze({
  search: "#filter-search",
  status: "#filter-status",
  category: "#filter-category",
  genre: "#filter-genre",
  format: "#filter-format",
  region: "#filter-region",
  row: "#filter-row",
  favorite: "#filter-favorite",
  reset: "#btn-reset-filters",
  summary: "#filter-summary",
});

/** 搜尋框 debounce 毫秒數 */
const SEARCH_DEBOUNCE_MS = 200;

/* --------------------------------------------------------------------------
   2. 內部狀態
   -------------------------------------------------------------------------- */

/** @type {boolean} 是否已綁定事件 */
let bound = false;

/** @type {Function | null} */
let onChange = null;

/** @type {Function | null} */
let onReset = null;

/* --------------------------------------------------------------------------
   3. 內部輔助
   -------------------------------------------------------------------------- */

/** 讀取單一 select／input 的字串值。 */
function valueOf(selector) {
  const el = $(selector);
  return el && typeof el.value === "string" ? el.value.trim() : "";
}

/** 讀取 checkbox 是否勾選。 */
function checkedOf(selector) {
  const el = $(selector);
  return el ? Boolean(el.checked) : false;
}

/* --------------------------------------------------------------------------
   4. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 綁定篩選列事件。重複呼叫只會綁定一次。
 *
 * @param {{ onChange?: Function, onReset?: Function }} callbacks
 */
export function initFiltersUI({ onChange: changeCb, onReset: resetCb } = {}) {
  onChange = typeof changeCb === "function" ? changeCb : null;
  onReset = typeof resetCb === "function" ? resetCb : null;

  if (bound) {
    return;
  }

  const changeSelectors = [
    SELECTORS.status,
    SELECTORS.category,
    SELECTORS.genre,
    SELECTORS.format,
    SELECTORS.region,
    SELECTORS.row,
  ];

  for (const selector of changeSelectors) {
    const el = $(selector);
    if (el) {
      on(el, "change", () => onChange && onChange());
    }
  }

  const favoriteEl = $(SELECTORS.favorite);
  if (favoriteEl) {
    on(favoriteEl, "change", () => onChange && onChange());
  }

  const searchEl = $(SELECTORS.search);
  if (searchEl) {
    const debounced = debounce(() => onChange && onChange(), SEARCH_DEBOUNCE_MS);
    on(searchEl, "input", debounced);
    on(searchEl, "change", () => onChange && onChange());
  }

  const resetEl = $(SELECTORS.reset);
  if (resetEl) {
    on(resetEl, "click", () => {
      resetFiltersUI();
      if (onReset) {
        onReset();
      } else {
        onChange && onChange();
      }
    });
  }

  bound = true;
}

/**
 * 讀取目前 UI 上的篩選條件。
 * @returns {{ search: string, status: string, category: string, genre: string,
 *   format: string, region: string, row: string, favorite: boolean }}
 */
export function getFiltersFromUI() {
  return {
    search: valueOf(SELECTORS.search),
    status: valueOf(SELECTORS.status),
    category: valueOf(SELECTORS.category),
    genre: valueOf(SELECTORS.genre),
    format: valueOf(SELECTORS.format),
    region: valueOf(SELECTORS.region),
    row: valueOf(SELECTORS.row),
    favorite: checkedOf(SELECTORS.favorite),
  };
}

/** 清空所有篩選輸入與勾選。 */
export function resetFiltersUI() {
  const searchEl = $(SELECTORS.search);
  if (searchEl) {
    searchEl.value = "";
  }

  for (const selector of [
    SELECTORS.status,
    SELECTORS.category,
    SELECTORS.genre,
    SELECTORS.format,
    SELECTORS.region,
    SELECTORS.row,
  ]) {
    const el = $(selector);
    if (el) {
      el.value = "";
    }
  }

  const favoriteEl = $(SELECTORS.favorite);
  if (favoriteEl) {
    favoriteEl.checked = false;
  }
}

/**
 * 更新篩選結果摘要列。
 *
 * @param {{ filteredCount: number, totalCount: number, active: boolean }} summary
 */
export function setFilterSummary({ filteredCount, totalCount, active } = {}) {
  const summaryEl = $(SELECTORS.summary);
  if (!summaryEl) {
    return;
  }

  const filtered = Number.isFinite(filteredCount) ? filteredCount : 0;
  const total = Number.isFinite(totalCount) ? totalCount : 0;

  if (total === 0) {
    summaryEl.hidden = true;
    summaryEl.textContent = "";
    return;
  }

  const text = active
    ? t("summary.filtered", { filtered, total })
    : t("summary.all", { total });

  summaryEl.textContent = text;
  summaryEl.hidden = false;
}

export default {
  initFiltersUI,
  getFiltersFromUI,
  resetFiltersUI,
  setFilterSummary,
};
