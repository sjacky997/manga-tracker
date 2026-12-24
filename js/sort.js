/* ==========================================================================
   sort.js
   排序模組：先按五十音行分組，再按假名排序鍵排序，支援收藏置頂選項
   依賴 kana.js（getKanaRow、getRowOrderIndex、compareKana、ROW_ORDER、OTHER_ROW）
   純函式模組，不直接操作 DOM 或 IndexedDB
   ========================================================================== */

import {
  ROW_ORDER,
  OTHER_ROW,
  getKanaRow,
  getRowOrderIndex,
  compareKana,
} from "./kana.js";

/* --------------------------------------------------------------------------
   1. 排序選項
   -------------------------------------------------------------------------- */

/**
 * 預設排序選項。
 * favoriteFirst: 是否將收藏項目置頂（組內排序時生效）。
 * favoriteRowsFirst: 是否將含收藏項目的分組提前（目前保留，預設 false）。
 *
 * @type {{ favoriteFirst: boolean, favoriteRowsFirst: boolean }}
 */
export const DEFAULT_SORT_OPTIONS = Object.freeze({
  favoriteFirst: false,
  favoriteRowsFirst: false,
});

/* --------------------------------------------------------------------------
   2. 單筆項目比較
   -------------------------------------------------------------------------- */

/**
 * 比較兩筆漫畫：行順序 → 假名排序鍵 → 標題。
 * 可選 favoriteFirst 將收藏項目置頂。
 *
 * @param {object} a
 * @param {object} b
 * @param {{ favoriteFirst?: boolean }} [options]
 * @returns {number}
 */
export function compareManga(a, b, options = {}) {
  const { favoriteFirst = false } = options;

  if (favoriteFirst) {
    const fa = a && a.favorite ? 1 : 0;
    const fb = b && b.favorite ? 1 : 0;
    if (fa !== fb) {
      return fb - fa; // true 在前
    }
  }

  const rowA = getKanaRow(a && a.kana);
  const rowB = getKanaRow(b && b.kana);

  const rowDiff = getRowOrderIndex(rowA) - getRowOrderIndex(rowB);
  if (rowDiff !== 0) {
    return rowDiff;
  }

  const kanaDiff = compareKana(a && a.kana, b && b.kana);
  if (kanaDiff !== 0) {
    return kanaDiff;
  }

  const titleA = (a && a.title) || "";
  const titleB = (b && b.title) || "";

  // 以繁體中文語系比較標題，作為同假名時的最終排序依據
  return titleA.localeCompare(titleB, "zh-Hant");
}

/**
 * 比較兩筆漫畫（不含行順序，只用於同一分組內）。
 * 當呼叫端已知兩者屬於同一行時，可避免重複判定行。
 *
 * @param {object} a
 * @param {object} b
 * @param {{ favoriteFirst?: boolean }} [options]
 * @returns {number}
 */
export function compareWithinRow(a, b, options = {}) {
  const { favoriteFirst = false } = options;

  if (favoriteFirst) {
    const fa = a && a.favorite ? 1 : 0;
    const fb = b && b.favorite ? 1 : 0;
    if (fa !== fb) {
      return fb - fa;
    }
  }

  const kanaDiff = compareKana(a && a.kana, b && b.kana);
  if (kanaDiff !== 0) {
    return kanaDiff;
  }

  const titleA = (a && a.title) || "";
  const titleB = (b && b.title) || "";
  return titleA.localeCompare(titleB, "zh-Hant");
}

/* --------------------------------------------------------------------------
   3. 分組
   -------------------------------------------------------------------------- */

/**
 * 取得分組顯示順序。回傳 ROW_ORDER 的複本，避免外部修改常數。
 * @returns {Array<string>}
 */
export function getGroupOrder() {
  return ROW_ORDER.slice();
}

/**
 * 依五十音行將漫畫分組，並回傳已排序的分組陣列。
 *
 * 回傳結構：
 *   [
 *     { row: "あ行", items: [ ...依假名排序... ], count: n },
 *     { row: "か行", items: [...], count: n },
 *     ...
 *   ]
 *
 * 只包含有項目的分組；空分組不會出現在結果中。
 * 若 items 為空或非陣列，回傳空陣列。
 *
 * @param {Array<object>} items
 * @param {{ favoriteFirst?: boolean }} [options]
 * @returns {Array<{ row: string, items: Array<object>, count: number }>}
 */
export function groupByKanaRow(items, options = {}) {
  const { favoriteFirst = false } = options;

  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  /** @type {Map<string, Array<object>>} */
  const buckets = new Map();

  for (const item of items) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const row = getKanaRow(item.kana);
    if (!buckets.has(row)) {
      buckets.set(row, []);
    }
    buckets.get(row).push(item);
  }

  const groups = [];

  for (const row of ROW_ORDER) {
    const list = buckets.get(row);
    if (!list || list.length === 0) {
      continue;
    }

    const sorted = list.slice().sort((a, b) => {
      // 已確認屬於同一行，使用 compareWithinRow 避免重複判定
      return compareWithinRow(a, b, { favoriteFirst });
    });

    groups.push({
      row,
      items: sorted,
      count: sorted.length,
    });
  }

  // 理論上所有項目都會被 ROW_ORDER 涵蓋（OTHER_ROW 在最後）；
  // 若未來 ROW_ORDER 調整而出現未涵蓋的行，這裡補上，避免資料遺失。
  for (const [row, list] of buckets.entries()) {
    if (ROW_ORDER.includes(row)) {
      continue;
    }
    if (!list || list.length === 0) {
      continue;
    }
    const sorted = list.slice().sort((a, b) => {
      return compareWithinRow(a, b, { favoriteFirst });
    });
    groups.push({
      row,
      items: sorted,
      count: sorted.length,
    });
  }

  return groups;
}

/* --------------------------------------------------------------------------
   4. 平坦排序（不分組）
   -------------------------------------------------------------------------- */

/**
 * 直接將項目排序為單一陣列（不分組），依行順序 → 假名 → 標題。
 * 若需要分組顯示，請使用 groupByKanaRow。
 *
 * @param {Array<object>} items
 * @param {{ favoriteFirst?: boolean }} [options]
 * @returns {Array<object>}
 */
export function sortManga(items, options = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const { favoriteFirst = false } = options;
  return items
    .slice()
    .sort((a, b) => compareManga(a, b, { favoriteFirst }));
}

/* --------------------------------------------------------------------------
   5. 分組輔助
   -------------------------------------------------------------------------- */

/**
 * 取得分組中「其他」組的索引；若不存在回傳 -1。
 * @param {Array<{ row: string }>} groups
 * @returns {number}
 */
export function getOtherGroupIndex(groups) {
  if (!Array.isArray(groups)) {
    return -1;
  }
  return groups.findIndex((g) => g && g.row === OTHER_ROW);
}

/**
 * 判斷分組中是否有任何項目。
 * @param {{ items?: Array<object> }} group
 * @returns {boolean}
 */
export function isGroupEmpty(group) {
  return !group || !Array.isArray(group.items) || group.items.length === 0;
}

/**
 * 統計分組總筆數。
 * @param {Array<{ count?: number, items?: Array<object> }>} groups
 * @returns {number}
 */
export function countGroupedItems(groups) {
  if (!Array.isArray(groups)) {
    return 0;
  }
  return groups.reduce((sum, group) => {
    if (!group) {
      return sum;
    }
    if (typeof group.count === "number") {
      return sum + group.count;
    }
    return sum + (Array.isArray(group.items) ? group.items.length : 0);
  }, 0);
}
