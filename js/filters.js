/* ==========================================================================
   filters.js
   篩選與搜尋：假名行、狀態、類別、類型、形式、地區、收藏、標題/作畫/原作關鍵字
   純函式模組，不依賴 DOM 或 IndexedDB
   ========================================================================== */

import { getKanaRow } from "./kana.js";

/* --------------------------------------------------------------------------
   1. 預設篩選條件
   -------------------------------------------------------------------------- */

/**
 * 建立預設篩選物件。所有條件皆為空，收藏篩選為 false。
 * 欄位命名與 index.html 的篩選控制項 id 對應：
 *   #filter-search   → search
 *   #filter-status   → status
 *   #filter-category → category
 *   #filter-genre    → genre
 *   #filter-format   → format
 *   #filter-region   → region
 *   #filter-row      → row（五十音分組，例如 あ行）
 *   #filter-favorite → favorite
 *
 * @returns {{
 *   search: string,
 *   status: string,
 *   category: string,
 *   genre: string,
 *   format: string,
 *   region: string,
 *   row: string,
 *   favorite: boolean
 * }}
 */
export function createDefaultFilters() {
  return {
    search: "",
    status: "",
    category: "",
    genre: "",
    format: "",
    region: "",
    row: "",
    favorite: false,
  };
}

/* --------------------------------------------------------------------------
   2. 正規化輔助
   -------------------------------------------------------------------------- */

/**
 * 將搜尋字串正規化：去除前後空白、轉小寫、壓縮連續空白。
 * @param {string} value
 * @returns {string}
 */
function normalizeSearch(value) {
  if (value == null) {
    return "";
  }
  return String(value).trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * 將任意值轉為可比較的字串（去除前後空白）。
 * @param {unknown} value
 * @returns {string}
 */
function asString(value) {
  if (value == null) {
    return "";
  }
  return String(value).trim();
}

/**
 * 判斷陣列欄位（genres）是否包含指定值。
 * 支援 item.genres 為陣列或字串（以逗號分隔）兩種情況。
 * @param {unknown} genres
 * @param {string} target
 * @returns {boolean}
 */
function genresInclude(genres, target) {
  if (!target) {
    return true;
  }

  if (Array.isArray(genres)) {
    return genres.some((g) => asString(g) === target);
  }

  if (typeof genres === "string") {
    return genres
      .split(/[,，、]/)
      .map((g) => g.trim())
      .some((g) => g === target);
  }

  return false;
}

/* --------------------------------------------------------------------------
   3. 單一項目的篩選判定
   -------------------------------------------------------------------------- */

/**
 * 判斷單筆漫畫是否符合搜尋關鍵字。
 * 搜尋範圍：標題、作畫、原作、出版社、假名排序鍵。
 * 多個關鍵字以空白分隔時，必須全部命中（AND）。
 *
 * @param {object} item
 * @param {string} search
 * @returns {boolean}
 */
function matchesSearch(item, search) {
  const query = normalizeSearch(search);
  if (!query) {
    return true;
  }

  const haystack = [
    asString(item.title),
    asString(item.author),
    asString(item.writer),
    asString(item.publisher),
    asString(item.kana),
  ]
    .join(" ")
    .toLowerCase();

  return query.split(" ").every((token) => haystack.includes(token));
}

/**
 * 判斷單筆漫畫是否符合所有篩選條件。
 * 空字串代表不限制；favorite 為 true 時只保留收藏項目。
 *
 * @param {object} item
 * @param {object} filters
 * @returns {boolean}
 */
function matchesFilters(item, filters) {
  if (!item || typeof item !== "object") {
    return false;
  }

  if (!matchesSearch(item, filters.search)) {
    return false;
  }

  if (filters.status && asString(item.status) !== filters.status) {
    return false;
  }

  if (filters.category && asString(item.category) !== filters.category) {
    return false;
  }

  if (filters.genre && !genresInclude(item.genres, filters.genre)) {
    return false;
  }

  if (filters.format && asString(item.format) !== filters.format) {
    return false;
  }

  if (filters.region && asString(item.region) !== filters.region) {
    return false;
  }

  if (filters.row && getKanaRow(item.kana) !== filters.row) {
    return false;
  }

  if (filters.favorite && !item.favorite) {
    return false;
  }

  return true;
}

/* --------------------------------------------------------------------------
   4. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 對漫畫陣列套用篩選條件，回傳新陣列（不修改原陣列）。
 * 若 filters 缺少欄位，會以預設值補齊。
 *
 * @param {Array<object>} items
 * @param {object} [filters]
 * @returns {Array<object>}
 */
export function applyFilters(items, filters) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const merged = { ...createDefaultFilters(), ...(filters || {}) };

  return items.filter((item) => matchesFilters(item, merged));
}

/**
 * 判斷目前是否有任何篩選條件啟用。
 * 搜尋字串去除空白後為空、其他欄位為空字串、favorite 為 false 時視為未啟用。
 *
 * @param {object} [filters]
 * @returns {boolean}
 */
export function hasActiveFilters(filters) {
  if (!filters || typeof filters !== "object") {
    return false;
  }

  if (normalizeSearch(filters.search) !== "") {
    return true;
  }

  if (asString(filters.status) !== "") {
    return true;
  }

  if (asString(filters.category) !== "") {
    return true;
  }

  if (asString(filters.genre) !== "") {
    return true;
  }

  if (asString(filters.format) !== "") {
    return true;
  }

  if (asString(filters.region) !== "") {
    return true;
  }

  if (asString(filters.row) !== "") {
    return true;
  }

  if (filters.favorite === true) {
    return true;
  }

  return false;
}

/**
 * 取得目前啟用的篩選條件摘要，供 UI 顯示。
 * 回傳陣列，每項為 { key, label }；未啟用時回傳空陣列。
 *
 * @param {object} [filters]
 * @returns {Array<{ key: string, label: string }>}
 */
export function getActiveFilterLabels(filters) {
  const merged = { ...createDefaultFilters(), ...(filters || {}) };
  const active = [];

  const search = normalizeSearch(merged.search);
  if (search) {
    active.push({ key: "search", label: `搜尋：${search}` });
  }
  if (merged.status) {
    active.push({ key: "status", label: `狀態：${merged.status}` });
  }
  if (merged.category) {
    active.push({ key: "category", label: `類別：${merged.category}` });
  }
  if (merged.genre) {
    active.push({ key: "genre", label: `類型：${merged.genre}` });
  }
  if (merged.format) {
    active.push({ key: "format", label: `形式：${merged.format}` });
  }
  if (merged.region) {
    active.push({ key: "region", label: `地區：${merged.region}` });
  }
  if (merged.row) {
    active.push({ key: "row", label: `假名行：${merged.row}` });
  }
  if (merged.favorite === true) {
    active.push({ key: "favorite", label: "只看收藏" });
  }

  return active;
}
