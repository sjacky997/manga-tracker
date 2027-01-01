/* ==========================================================================
   models.js
   資料模型：漫畫紀錄預設值、欄位正規化、建立與更新時間處理
   不直接操作 DOM 或 IndexedDB
   與 db.js 約定：id 為字串、keyPath 為 "id"
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. 常數
   -------------------------------------------------------------------------- */

/** 狀態選項 */
export const STATUS_VALUES = Object.freeze(["未看", "沒完", "看完"]);

/** 類別選項 */
export const CATEGORY_VALUES = Object.freeze([
  "少年漫畫",
  "少女漫畫",
  "青年漫畫",
  "女性漫畫",
  "TL",
  "BL",
  "成人向漫畫",
]);

/** 類型選項（可多選） */
export const GENRE_VALUES = Object.freeze([
  "戀愛",
  "科幻·奇幻",
  "動作·冒險",
  "運動",
  "懸疑推理",
  "搞笑喜劇",
  "劇情·人性",
  "恐怖",
  "美食",
  "歷史",
  "職場",
  "不良·黑道",
  "賭博",
  "醫療",
  "夜生活",
]);

/** 形式選項 */
export const FORMAT_VALUES = Object.freeze(["黑白", "彩漫"]);

/** 地區選項 */
export const REGION_VALUES = Object.freeze(["日本", "中國", "韓國", "美國"]);

/** 預設狀態 */
export const DEFAULT_STATUS = "未看";

/* --------------------------------------------------------------------------
   2. 輔助函式
   -------------------------------------------------------------------------- */

/**
 * 產生唯一 id（字串）。
 * 優先使用 crypto.randomUUID；若不可用則以時間戳 + 隨機數組合。
 * @returns {string}
 */
export function generateId() {
  try {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return crypto.randomUUID();
    }
  } catch (err) {
    // 忽略，改用 fallback
  }

  const time = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `m-${time}-${rand}`;
}

/**
 * 取得目前 ISO 時間字串。
 * @returns {string}
 */
export function nowIso() {
  return new Date().toISOString();
}

/**
 * 將值轉為去除前後空白與換行的字串；null/undefined 轉為空字串。
 * @param {unknown} value
 * @returns {string}
 */
function toTrimmedString(value) {
  if (value == null) {
    return "";
  }
  return String(value).replace(/\r\n/g, "\n").trim();
}

/**
 * 將值轉為非負整數；無法解析時回傳 null。
 * 空字串、null、undefined 皆回傳 null（代表未填）。
 * @param {unknown} value
 * @returns {number | null}
 */
function toNonNegativeInt(value) {
  if (value == null || value === "") {
    return null;
  }

  const num = Number(value);
  if (!Number.isFinite(num)) {
    return null;
  }

  const int = Math.floor(num);
  if (int < 0) {
    return 0;
  }
  return int;
}

/**
 * 將值轉為布林值。
 * @param {unknown} value
 * @returns {boolean}
 */
function toBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    return v === "true" || v === "1" || v === "yes" || v === "on";
  }
  return false;
}

/**
 * 將值正規化為單一選項字串；不在允許清單中時回傳空字串（或 fallback）。
 * @param {unknown} value
 * @param {ReadonlyArray<string>} allowed
 * @param {string} [fallback=""]
 * @returns {string}
 */
function toEnum(value, allowed, fallback = "") {
  const str = toTrimmedString(value);
  if (!str) {
    return fallback;
  }
  return allowed.includes(str) ? str : fallback;
}

/**
 * 將值正規化為類型陣列。
 * 支援陣列或逗號／頓號分隔字串；過濾不在 GENRE_VALUES 的值並去重。
 * @param {unknown} value
 * @returns {Array<string>}
 */
function toGenres(value) {
  let list = [];

  if (Array.isArray(value)) {
    list = value;
  } else if (typeof value === "string") {
    list = value.split(/[,，、]/);
  } else {
    return [];
  }

  const seen = new Set();
  const result = [];

  for (const item of list) {
    const g = toTrimmedString(item);
    if (!g) {
      continue;
    }
    if (!GENRE_VALUES.includes(g)) {
      continue;
    }
    if (seen.has(g)) {
      continue;
    }
    seen.add(g);
    result.push(g);
  }

  return result;
}

/**
 * 驗證並保留時間字串；無效時使用 fallback。
 * @param {unknown} value
 * @param {string} fallback
 * @returns {string}
 */
function toIsoOr(value, fallback) {
  const str = toTrimmedString(value);
  if (!str) {
    return fallback;
  }
  const date = new Date(str);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }
  return date.toISOString();
}

/* --------------------------------------------------------------------------
   3. 正規化
   -------------------------------------------------------------------------- */

/**
 * 將任意輸入正規化為完整的漫畫紀錄物件。
 * 不產生 id 與時間戳（由 createManga / updateManga 負責）。
 *
 * @param {object} [input]
 * @returns {{
 *   title: string,
 *   kana: string,
 *   readChapters: number | null,
 *   totalChapters: number | null,
 *   status: string,
 *   category: string,
 *   genres: Array<string>,
 *   format: string,
 *   region: string,
 *   author: string,
 *   writer: string,
 *   publisher: string,
 *   favorite: boolean,
 *   note: string
 * }}
 */
export function normalizeManga(input = {}) {
  const src = input && typeof input === "object" ? input : {};

  const readChapters = toNonNegativeInt(src.readChapters);
  const totalChapters = toNonNegativeInt(src.totalChapters);

  return {
    title: toTrimmedString(src.title),
    kana: toTrimmedString(src.kana),
    readChapters,
    totalChapters,
    status: toEnum(src.status, STATUS_VALUES, DEFAULT_STATUS),
    category: toEnum(src.category, CATEGORY_VALUES, ""),
    genres: toGenres(src.genres),
    format: toEnum(src.format, FORMAT_VALUES, ""),
    region: toEnum(src.region, REGION_VALUES, ""),
    author: toTrimmedString(src.author),
    writer: toTrimmedString(src.writer),
    publisher: toTrimmedString(src.publisher),
    favorite: toBoolean(src.favorite),
    note: toTrimmedString(src.note),
  };
}

/* --------------------------------------------------------------------------
   4. 建立與更新
   -------------------------------------------------------------------------- */

/**
 * 建立一筆新的漫畫紀錄。
 * 若 input 已含 id，會沿用；否則產生新 id。
 * createdAt 與 updatedAt 皆設為目前時間。
 *
 * @param {object} [input]
 * @returns {object} 完整紀錄，含 id、createdAt、updatedAt
 */
export function createManga(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const normalized = normalizeManga(src);
  const timestamp = nowIso();

  const id =
    typeof src.id === "string" && src.id.trim()
      ? src.id.trim()
      : generateId();

  return {
    id,
    ...normalized,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * 更新一筆既有紀錄。
 * 以 existing 為基底，套用 patch 中提供的欄位；未提供的欄位保留原值。
 * 若 patch 含 genres，會整組取代（非合併）。
 * createdAt 保留原值；updatedAt 更新為目前時間。
 *
 * @param {object} existing
 * @param {object} [patch]
 * @returns {object} 更新後的完整紀錄
 */
export function updateManga(existing, patch = {}) {
  const base = existing && typeof existing === "object" ? existing : {};
  const changes = patch && typeof patch === "object" ? patch : {};

  // 先將既有資料正規化，再以 patch 覆蓋有提供的欄位
  const mergedInput = {
    ...normalizeManga(base),
  };

  const keys = [
    "title",
    "kana",
    "readChapters",
    "totalChapters",
    "status",
    "category",
    "genres",
    "format",
    "region",
    "author",
    "writer",
    "publisher",
    "favorite",
    "note",
  ];

  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(changes, key)) {
      mergedInput[key] = changes[key];
    }
  }

  const normalized = normalizeManga(mergedInput);
  const timestamp = nowIso();

  const id =
    typeof base.id === "string" && base.id.trim()
      ? base.id.trim()
      : typeof changes.id === "string" && changes.id.trim()
        ? changes.id.trim()
        : generateId();

  const createdAt = toIsoOr(base.createdAt, timestamp);

  return {
    id,
    ...normalized,
    createdAt,
    updatedAt: timestamp,
  };
}

/* --------------------------------------------------------------------------
   5. 其他輔助
   -------------------------------------------------------------------------- */

/**
 * 判斷紀錄是否為收藏狀態。
 * @param {object} record
 * @returns {boolean}
 */
export function isFavorite(record) {
  return Boolean(record && record.favorite);
}

/**
 * 計算閱讀進度百分比（0～100）；無法計算時回傳 null。
 * 條件：readChapters 與 totalChapters 皆為數字，且 totalChapters > 0。
 *
 * @param {object} record
 * @returns {number | null}
 */
export function getProgressPercent(record) {
  if (!record || typeof record !== "object") {
    return null;
  }

  const read = toNonNegativeInt(record.readChapters);
  const total = toNonNegativeInt(record.totalChapters);

  if (read == null || total == null || total <= 0) {
    return null;
  }

  const percent = Math.round((read / total) * 100);
  return Math.max(0, Math.min(100, percent));
}

/**
 * 建立匯出用的純資料物件（移除內部欄位，保留所有紀錄欄位）。
 * 目前保留全部欄位；此函式預留給未來若加入不匯出的內部欄位時使用。
 *
 * @param {object} record
 * @returns {object}
 */
export function toExportRecord(record) {
  if (!record || typeof record !== "object") {
    return {};
  }

  return {
    id: record.id,
    title: record.title,
    kana: record.kana,
    readChapters: record.readChapters,
    totalChapters: record.totalChapters,
    status: record.status,
    category: record.category,
    genres: Array.isArray(record.genres) ? record.genres.slice() : [],
    format: record.format,
    region: record.region,
    author: record.author,
    writer: record.writer,
    publisher: record.publisher,
    favorite: Boolean(record.favorite),
    note: record.note,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
