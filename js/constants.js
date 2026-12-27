/* ==========================================================================
   constants.js
   枚舉與固定選項：資料庫常數、選項清單、應用資訊、UI 常數
   純常數模組，不依賴 DOM 或 IndexedDB
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. 資料庫常數（db.js 依賴）
   -------------------------------------------------------------------------- */

/** IndexedDB 資料庫名稱 */
export const DB_NAME = "manga-tracker";

/**
 * IndexedDB 版本。
 * 修改 schema（新增 store、索引或欄位）時遞增，並在 db.js 的 upgradeSchema 追加對應區塊。
 */
export const DB_VERSION = 1;

/** 主要 object store 名稱 */
export const DB_STORE = "manga";

/* --------------------------------------------------------------------------
   2. 應用資訊
   -------------------------------------------------------------------------- */

export const APP_NAME = "漫畫紀錄";
export const APP_SHORT_NAME = "漫畫紀錄";
export const APP_LANG = "zh-Hant";

/** 建置標記：必須與 index.html 的 <meta name="app-build"> 一致，用於偵測新舊檔案混搭 */
export const APP_BUILD = "2026-12-27.13";

/** 匯出 JSON 的 schema 版本；格式不相容時遞增 */
export const EXPORT_SCHEMA_VERSION = 1;

/** 匯出檔名格式（日期由 io/exportJson.js 以本地時間產生） */
export const EXPORT_FILENAME_PREFIX = "manga-tracker-backup";

/* --------------------------------------------------------------------------
   3. 選項清單（單一來源）
   -------------------------------------------------------------------------- */

/** 狀態選項 */
export const STATUS_VALUES = Object.freeze(["未看", "沒完", "看完"]);

/** 預設狀態 */
export const DEFAULT_STATUS = "未看";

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

/* --------------------------------------------------------------------------
   4. 狀態與徽章對應（renderList.js 使用）
   -------------------------------------------------------------------------- */

/**
 * 狀態 → CSS 徽章類名。
 * 對應 components.css 的 .badge--unread / .badge--ongoing / .badge--completed。
 */
export const STATUS_BADGE_CLASS = Object.freeze({
  未看: "badge--unread",
  沒完: "badge--ongoing",
  看完: "badge--completed",
});

/* --------------------------------------------------------------------------
   5. 表單欄位名稱（validation.js、ui/form.js 共用）
   -------------------------------------------------------------------------- */

/** 表單與紀錄欄位名稱清單 */
export const MANGA_FIELDS = Object.freeze([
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
  "publisher",
  "favorite",
  "note",
]);

/** 必填欄位 */
export const REQUIRED_FIELDS = Object.freeze(["title", "status"]);

/* --------------------------------------------------------------------------
   6. UI 常數
   -------------------------------------------------------------------------- */

/** Toast 類型（ui/toast.js 使用） */
export const TOAST_TYPES = Object.freeze({
  SUCCESS: "success",
  ERROR: "error",
  WARNING: "warning",
  INFO: "info",
});

/** Toast 預設顯示時間（毫秒） */
export const TOAST_DURATION = 3200;

/** 確認對話框預設文字 */
export const CONFIRM_DEFAULTS = Object.freeze({
  TITLE: "確認",
  CONFIRM_TEXT: "確認",
  CANCEL_TEXT: "取消",
});

/* --------------------------------------------------------------------------
   7. 備份提醒與本地儲存鍵（io/backupReminder.js 使用）
   -------------------------------------------------------------------------- */

/** localStorage 鍵：上次匯出時間（ISO 字串） */
export const LS_LAST_BACKUP_KEY = "manga-tracker:last-backup-at";

/** localStorage 鍵：備份提醒間隔天數（可選，若未設定使用預設值） */
export const LS_BACKUP_INTERVAL_KEY = "manga-tracker:backup-interval-days";

/** localStorage 鍵：介面語言（"zh-Hant" | "ja"） */

/** 預設備份提醒間隔天數 */
export const DEFAULT_BACKUP_INTERVAL_DAYS = 14;

/** 若從未備份，超過此天數（自首次建立紀錄起）才提醒；目前簡化為立即提醒 */
export const BACKUP_REMINDER_ENABLED = true;

/* --------------------------------------------------------------------------
   8. 排序與分組相關（可選，kana.js 已有 ROW_ORDER，此處不重複）
   -------------------------------------------------------------------------- */

/**
 * 是否預設將收藏項目在分組內置頂。
 * 目前 app.js 未傳入選項，使用 sort.js 的預設 false。
 * 若想改為預設置頂，改為 true 並在 app.js 呼叫 groupByKanaRow 時傳入。
 */
export const FAVORITE_FIRST_DEFAULT = false;

/* --------------------------------------------------------------------------
   10. 除錯開關
   -------------------------------------------------------------------------- */

/** 是否輸出除錯 log；正式部署可設為 false */
export const DEBUG = false;
