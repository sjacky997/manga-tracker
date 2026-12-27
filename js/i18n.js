/* ==========================================================================
   i18n.js
   介面文字集中管理（僅繁體中文；不提供語言切換）
   資料庫內的值（狀態、類別、類型、形式、地區）一律維持中文正規值，
   介面文字只是顯示層，不影響資料與 JSON 備份格式
   依賴：constants.js（各列舉值清單）
   ========================================================================== */

import {
  APP_NAME,
  STATUS_VALUES,
  CATEGORY_VALUES,
  GENRE_VALUES,
  FORMAT_VALUES,
  REGION_VALUES,
} from "./constants.js";

/* --------------------------------------------------------------------------
   1. 介面語言（固定繁體中文）
   -------------------------------------------------------------------------- */

export const LOCALE = "zh-Hant";

/* --------------------------------------------------------------------------
   2. 訊息字典
   參數以 {name} 佔位；缺少 key 時 t() 會回傳 key 本身，方便發現漏字
   -------------------------------------------------------------------------- */

const MESSAGES = Object.freeze({

  /* ---- 應用 ---- */
  "app.title": "漫畫紀錄",
  "main.versionMismatch": "頁面與程式版本不一致，請清掉快取後重新載入。",
  "main.versionMismatchHint": "做法：DevTools → Application → Service Workers 按 Unregister、Cache Storage 全部刪除，再按 Cmd+Shift+R（不要按 Clear site data，會清掉你的漫畫資料）。",
  "app.noscript": "此應用需要啟用 JavaScript 才能使用。",

  /* ---- 通用 ---- */
  "common.confirm": "確認",
  "common.cancel": "取消",

  /* ---- 頁首按鈕 ---- */
  "btn.add": "新增漫畫",
  "btn.export": "匯出 JSON",
  "btn.import": "匯入 JSON",
  "btn.clearAll": "清除全部",
  "btn.clearAllTitle": "清除全部紀錄（清除前請先匯出備份）",

  /* ---- 篩選區 ---- */
  "filter.aria": "篩選與搜尋",
  "filter.search": "搜尋",
  "filter.searchPlaceholder": "標題或作者",
  "filter.status": "狀態",
  "filter.category": "類別",
  "filter.genre": "類型",
  "filter.format": "形式",
  "filter.region": "地區",
  "filter.row": "行",
  "filter.all": "全部",
  "filter.favorite": "只看收藏",
  "filter.reset": "重設篩選",
  "summary.filtered": "顯示 {filtered} / {total} 筆漫畫",
  "summary.all": "共 {total} 筆漫畫",

  /* ---- 列表 ---- */
  "empty.noRecords": "尚無漫畫紀錄，點擊「新增漫畫」開始建立你的清單。",
  "empty.noMatch": "沒有符合篩選條件的漫畫。",
  "empty.none": "目前沒有可顯示的漫畫。",
  "list.untitled": "（無標題）",
  "list.chapters": "已看 {read} / 總 {total}",
  "list.edit": "編輯",
  "list.delete": "刪除",
  "list.favoriteToggle": "切換收藏",
  "list.count": "{count} 筆",
  "row.other": "其他",

  /* ---- 表單 ---- */
  "form.createTitle": "新增漫畫",
  "form.editTitle": "編輯漫畫",
  "form.close": "關閉表單",
  "form.title": "標題",
  "form.titlePlaceholder": "例如：我的英雄學院",
  "form.kana": "假名排序鍵（平假名）",
  "form.kanaPlaceholder": "例如：ぼくのヒーローアカデミア",
  "form.kanaHint": "用於五十音分組排序；請填平假名。留空會歸入「其他」。",
  "form.kanaUnknown": "無法辨識為平假名開頭，將歸入「其他」分組。",
  "form.kanaDetected": "已辨識：{row}",
  "form.readChapters": "已看話數",
  "form.totalChapters": "總話數",
  "form.status": "狀態",
  "form.category": "類別",
  "form.categoryNone": "未分類",
  "form.genres": "類型（可多選）",
  "form.format": "形式",
  "form.formatNone": "未指定",
  "form.region": "地區",
  "form.regionNone": "未指定",
  "form.author": "作者",
  "form.publisher": "出版社",
  "form.favorite": "加入收藏（星形標籤）",
  "form.note": "備註",
  "form.notePlaceholder": "選填",
  "form.cancel": "取消",
  "form.submit": "儲存",
  "form.saveFailed": "儲存失敗，請稍後再試。",
  "form.invalid": "資料驗證失敗。",

  /* ---- 操作訊息 ---- */
  "msg.loadFailed": "載入資料失敗，請重新整理頁面。",
  "msg.notFound": "找不到該筆紀錄。",
  "msg.updated": "已更新漫畫紀錄。",
  "msg.added": "已新增漫畫紀錄。",
  "msg.saveFailed": "儲存失敗，請稍後再試。",
  "msg.deleteTitle": "刪除漫畫紀錄",
  "msg.deleteMessage": "確定要刪除「{title}」嗎？此操作無法復原。",
  "msg.deleteConfirm": "刪除",
  "msg.deleted": "已刪除漫畫紀錄。",
  "msg.deleteFailed": "刪除失敗，請稍後再試。",
  "msg.favAdded": "已加入收藏。",
  "msg.favRemoved": "已取消收藏。",
  "msg.favFailed": "無法更新收藏狀態，請稍後再試。",
  "msg.exported": "已匯出 JSON 備份。",
  "msg.exportFailed": "匯出失敗，請稍後再試。",
  "msg.importEmpty": "檔案中沒有可匯入的紀錄。",
  "msg.importTitle": "匯入 JSON",
  "msg.importAsk": "檔案包含 {count} 筆紀錄，要繼續匯入嗎？",
  "msg.importProceed": "繼續",
  "msg.importModeTitle": "匯入方式",
  "msg.importModeMessage":
    "共 {count} 筆紀錄。\n\n按「覆蓋匯入」會清空現有資料後寫入；\n按「合併匯入」會保留現有資料，並以 id 為準更新。",
  "msg.importOverwrite": "覆蓋匯入",
  "msg.importMerge": "合併匯入",
  "msg.importOverwritten": "已覆蓋匯入 {count} 筆紀錄。",
  "msg.importMerged": "已合併匯入：新增 {added} 筆，更新 {updated} 筆。",
  "msg.importFailed": "匯入失敗，請確認檔案格式是否正確。",
  "msg.importFailedShort": "匯入失敗，請確認檔案格式。",
  "msg.clearTitle": "清除全部紀錄",
  "msg.clearMessage":
    "即將清除 {count} 筆紀錄。\n\n建議先按「匯出 JSON」備份，清除後只能透過備份檔還原。\n要繼續嗎？",
  "msg.clearProceed": "已備份，繼續",
  "msg.clearFinalTitle": "最後確認",
  "msg.clearFinalMessage": "確定要清除全部 {count} 筆紀錄嗎？此操作無法復原。",
  "msg.clearConfirm": "清除全部",
  "msg.cleared": "已清除全部 {count} 筆紀錄。",
  "msg.clearFailed": "清除失敗，請稍後再試。",
  "msg.clearEmpty": "目前沒有紀錄可清除。",

  /* ---- 備份提醒 ---- */
  "backup.never": "尚未備份過。建議匯出 JSON 備份你的 {count} 筆漫畫紀錄。",
  "backup.stale": "上次備份是 {days} 天前{lastPart}，建議匯出 JSON 備份。",
  "backup.lastPart": "（上次：{time}）",

  /* ---- PWA ---- */
  "pwa.updateTitle": "有新版本",
  "pwa.updateMessage":
    "應用有新版本可用。要立即重新載入以套用更新嗎？\n（若選擇「稍後」，下次開啟時仍會提示。）",
  "pwa.updateNow": "立即更新",
  "pwa.later": "稍後",
  "pwa.updateSkipped": "已略過更新，稍後會再次提示。",
  "pwa.offline": "目前處於離線狀態，資料仍會保存在本機。",
  "pwa.online": "網路已恢復。",
  "pwa.installed": "已安裝「{app}」。",
  "pwa.installUnavailable":
    "目前無法顯示安裝提示。請使用瀏覽器選單的「安裝應用程式」或「加入主畫面」。",
  "pwa.installing": "正在安裝…",
  "pwa.installCanceled": "已取消安裝。",
  "pwa.installFailed": "安裝提示失敗，請改用瀏覽器選單安裝。",

  /* ---- 啟動失敗 ---- */
  "main.noIdb": "此瀏覽器不支援 IndexedDB，無法儲存漫畫紀錄。請改用較新的瀏覽器。",
  "main.initFailed":
    "應用初始化失敗。請重新整理頁面；若問題持續，請確認瀏覽器允許本站使用 IndexedDB。",
  "main.unexpected": "發生未預期的錯誤，請重新整理頁面。",

  /* ---- 驗證訊息 ---- */
  "val.notObject": "資料格式錯誤，必須是物件。",
  "val.titleRequired": "標題為必填欄位。",
  "val.titleRequiredField": "請輸入標題。",
  "val.titleTooLong": "標題不可超過 {max} 個字元。",
  "val.kanaTooLong": "假名排序鍵不可超過 {max} 個字元。",
  "val.kanaUnknown": "假名排序鍵無法辨識為平假名開頭，將歸入「其他」分組。",
  "val.statusRequired": "請選擇狀態。",
  "val.statusValueInvalid": "狀態「{value}」無效。",
  "val.statusInvalid": "狀態選項無效。",
  "val.categoryValueInvalid": "類別「{value}」無效。",
  "val.categoryInvalid": "類別選項無效。",
  "val.genresFormat": "類型格式錯誤，必須是陣列或字串。",
  "val.genresInvalidOption": "包含無效的類型選項。",
  "val.genreValueInvalid": "類型「{value}」無效。",
  "val.formatValueInvalid": "形式「{value}」無效。",
  "val.formatInvalid": "形式選項無效。",
  "val.regionValueInvalid": "地區「{value}」無效。",
  "val.regionInvalid": "地區選項無效。",
  "val.readLabel": "已看話數",
  "val.totalLabel": "總話數",
  "val.mustBeNumber": "{label}必須是數字。",
  "val.noNegative": "{label}不可為負數。",
  "val.mustBeInteger": "{label}必須是整數。",
  "val.readExceedsTotal": "已看話數不可超過總話數。",
  "val.totalBelowRead": "總話數不可小於已看話數。",
  "val.authorTooLong": "作者不可超過 {max} 個字元。",
  "val.publisherTooLong": "出版社不可超過 {max} 個字元。",
  "val.noteTooLong": "備註不可超過 {max} 個字元。",
  "val.favoriteFormat": "收藏欄位格式錯誤。",
  "val.fileNotObject": "檔案內容不是有效的 JSON 物件。",
  "val.noItems": "找不到 items 陣列，無法匯入。",
  "val.itemPrefix": "第 {index} 筆：{message}",
  "val.invalidData": "資料無效。",
});

/* --------------------------------------------------------------------------
   3. 列舉欄位
   -------------------------------------------------------------------------- */

/** 各列舉欄位的正規值清單（供測試檢查標籤是否齊全） */
export const ENUM_FIELDS = Object.freeze({
  status: STATUS_VALUES,
  category: CATEGORY_VALUES,
  genre: GENRE_VALUES,
  format: FORMAT_VALUES,
  region: REGION_VALUES,
});

/* --------------------------------------------------------------------------
   4. 翻譯
   -------------------------------------------------------------------------- */

/**
 * 取得介面文字；缺少 key 時回傳 key 本身。
 *
 * @param {string} key
 * @param {Record<string, string | number>} [params] 以 {name} 佔位的參數
 * @returns {string}
 */
export function t(key, params) {
  let text = MESSAGES[key];

  if (text == null) {
    return String(key);
  }

  if (params && typeof params === "object") {
    text = text.replace(/\{(\w+)\}/g, (match, name) => {
      const value = params[name];
      return value == null ? match : String(value);
    });
  }

  return text;
}

/**
 * 取得列舉值的顯示文字（介面固定中文，直接回傳正規值）。
 *
 * @param {"status" | "category" | "genre" | "format" | "region"} field
 * @param {unknown} value
 * @returns {string}
 */
export function labelForEnum(field, value) {
  const raw = value == null ? "" : String(value).trim();
  return raw;
}

/**
 * 五十音分組名稱的顯示文字（行名本身是日文，只有「其他」需要翻譯）。
 * @param {string} row
 * @returns {string}
 */
export function labelForRow(row) {
  const raw = row == null ? "" : String(row).trim();
  if (!raw) {
    return "";
  }
  if (raw === "其他") {
    return t("row.other");
  }
  return raw;
}

/* --------------------------------------------------------------------------
   5. 套用靜態文字到 DOM
   -------------------------------------------------------------------------- */

/**
 * 將字典文字套用到 DOM。
 *
 * 支援的屬性：
 *   data-i18n                → textContent
 *   data-i18n-placeholder    → placeholder
 *   data-i18n-title          → title
 *   data-i18n-aria-label     → aria-label
 *   data-enum + data-value   → 列舉值顯示標籤
 *
 * @param {ParentNode} [root]
 */
export function applyI18n(root) {
  if (typeof document === "undefined" && !root) {
    return;
  }

  const scope = root || document;
  const doc = scope.ownerDocument || scope;

  if (doc && doc.documentElement) {
    doc.documentElement.setAttribute("lang", LOCALE);
    doc.title = t("app.title");
  }

  scope.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });

  scope.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder));
  });

  scope.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.setAttribute("title", t(el.dataset.i18nTitle));
  });

  scope.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAriaLabel));
  });

  scope.querySelectorAll("[data-enum]").forEach((el) => {
    const field = el.dataset.enum;
    const value = el.dataset.value != null ? el.dataset.value : el.value;
    el.textContent = labelForEnum(field, value);
  });
}

/* --------------------------------------------------------------------------
   6. 除錯輔助
   -------------------------------------------------------------------------- */

/** 取得完整訊息表（供測試與除錯）。 */
export function getMessages() {
  return MESSAGES;
}

/** 取得應用名稱（匯出檔仍用 constants.js 的 APP_NAME）。 */
export function getAppName() {
  return t("app.title") || APP_NAME;
}

export default { LOCALE, t, labelForEnum, labelForRow, applyI18n, getMessages };
