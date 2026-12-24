/* ==========================================================================
   exportJson.js
   JSON 匯出：整理 schemaVersion、exportedAt、items 並觸發下載
   依賴：constants.js、models.js、sort.js、utils/file.js、utils/date.js
   ========================================================================== */

import {
  EXPORT_SCHEMA_VERSION,
  EXPORT_FILENAME_PREFIX,
  APP_NAME,
  APP_LANG,
} from "../constants.js";
import { toExportRecord } from "../models.js";
import { sortManga } from "../sort.js";
import { downloadJson, saveJsonWithPicker } from "../utils/file.js";
import { toFileStamp, nowIso } from "../utils/date.js";

/* --------------------------------------------------------------------------
   1. 預設選項
   -------------------------------------------------------------------------- */

/**
 * 匯出預設選項。
 *   useFilePicker  是否使用 File System Access API（false 時以 <a download> 下載）
 *   space          JSON 縮排空格數
 *   sort           是否依五十音行／假名排序（預設 true，使備份順序確定）
 *   filename       自訂檔名；空字串代表自動產生
 *   exportedAt     自訂匯出時間（測試用）；未提供時使用現在時間
 */
export const DEFAULT_EXPORT_OPTIONS = Object.freeze({
  useFilePicker: false,
  space: 2,
  sort: true,
  filename: "",
  exportedAt: "",
});

/* --------------------------------------------------------------------------
   2. 建立 payload
   -------------------------------------------------------------------------- */

/**
 * 建立匯出 payload。
 *
 * 回傳結構：
 *   {
 *     schemaVersion: number,
 *     app: { name: string, lang: string },
 *     exportedAt: string,       // ISO 字串
 *     count: number,
 *     items: Array<object>      // 已通過 toExportRecord 正規化
 *   }
 *
 * 處理規則：
 *   - 僅保留有非空 id 的紀錄；缺少 id 或 id 為空字串者略過
 *   - 依 id 去重，避免匯入時互相覆蓋
 *   - 每筆經 toExportRecord 正規化，確保欄位完整（例如 genres 為陣列）
 *   - sort 為 true 時以 sortManga 排序（行順序 → 假名 → 標題），使輸出順序確定
 *
 * @param {Array<object>} items
 * @param {{
 *   sort?: boolean,
 *   exportedAt?: string
 * }} [options]
 * @returns {{
 *   schemaVersion: number,
 *   app: { name: string, lang: string },
 *   exportedAt: string,
 *   count: number,
 *   items: Array<object>
 * }}
 */
export function buildExportPayload(items, options = {}) {
  const opts = options || {};
  const sort =
    opts.sort !== undefined
      ? Boolean(opts.sort)
      : DEFAULT_EXPORT_OPTIONS.sort;
  const exportedAt = opts.exportedAt || nowIso();

  const list = Array.isArray(items) ? items : [];

  const normalized = [];
  const seenIds = new Set();

  for (const item of list) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const rawId = item.id;
    if (rawId == null) {
      continue;
    }

    const idKey = String(rawId).trim();
    if (!idKey) {
      continue;
    }

    if (seenIds.has(idKey)) {
      continue;
    }

    seenIds.add(idKey);
    normalized.push(toExportRecord(item));
  }

  const ordered = sort ? sortManga(normalized) : normalized;

  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    app: {
      name: APP_NAME,
      lang: APP_LANG,
    },
    exportedAt,
    count: ordered.length,
    items: ordered,
  };
}

/* --------------------------------------------------------------------------
   3. 檔名
   -------------------------------------------------------------------------- */

/**
 * 產生匯出檔名，格式：`${EXPORT_FILENAME_PREFIX}-YYYYMMDD-HHmmss.json`。
 * 例如 `manga-tracker-backup-20261225-143012.json`。
 *
 * @param {Date | number | string} [now] 省略時使用現在時間
 * @returns {string}
 */
export function buildExportFilename(now) {
  const stamp =
    toFileStamp(now == null ? new Date() : now) || toFileStamp(new Date());
  return `${EXPORT_FILENAME_PREFIX}-${stamp}.json`;
}

/* --------------------------------------------------------------------------
   4. 序列化
   -------------------------------------------------------------------------- */

/**
 * 將 payload 序列化為 JSON 字串。
 * 與 downloadJson／saveJsonWithPicker 分離，方便測試或未來改以其他方式傳輸。
 *
 * @param {object} payload
 * @param {number} [space=2]
 * @returns {string}
 */
export function serializeExportJson(payload, space = 2) {
  if (!payload || typeof payload !== "object") {
    throw new TypeError("serializeExportJson: payload 必須是物件。");
  }

  let text;
  try {
    text = JSON.stringify(payload, null, space);
  } catch (err) {
    throw new Error(`無法序列化匯出內容：${err.message}`);
  }

  if (text == null) {
    throw new Error("無法序列化匯出內容。");
  }

  return text;
}

/* --------------------------------------------------------------------------
   5. 匯出主函式
   -------------------------------------------------------------------------- */

/**
 * 匯出漫畫紀錄為 JSON。
 *
 * 預設行為：以 `<a download>` 觸發下載，不阻塞。
 * 使用 `useFilePicker: true` 時：呼叫 File System Access API 讓使用者選擇儲存位置；
 * 使用者取消時拋出 `code === "USER_CANCELED"` 的 Error，呼叫端應辨識並提示「已取消」。
 *
 * @param {Array<object>} items
 * @param {{
 *   useFilePicker?: boolean,
 *   space?: number,
 *   sort?: boolean,
 *   filename?: string,
 *   exportedAt?: string
 * }} [options]
 * @returns {Promise<{
 *   payload: object,
 *   filename: string,
 *   saved: boolean
 * }>}
 */
export async function exportToJson(items, options = {}) {
  const opts = { ...DEFAULT_EXPORT_OPTIONS, ...(options || {}) };

  const payload = buildExportPayload(items, {
    sort: opts.sort,
    exportedAt: opts.exportedAt,
  });

  const filename = opts.filename || buildExportFilename();

  if (opts.useFilePicker) {
    const result = await saveJsonWithPicker(payload, {
      suggestedName: filename,
      space: opts.space,
    });

    if (result.canceled) {
      const error = new Error("已取消匯出。");
      error.code = "USER_CANCELED";
      throw error;
    }

    if (!result.ok) {
      throw result.error || new Error("匯出失敗。");
    }

    return {
      payload,
      filename,
      saved: true,
    };
  }

  downloadJson(payload, filename, { space: opts.space });

  return {
    payload,
    filename,
    saved: true,
  };
}

/* --------------------------------------------------------------------------
   6. 摘要輔助
   -------------------------------------------------------------------------- */

/**
 * 取得 payload 的摘要資訊，供顯示或用於記錄。
 *
 * @param {object} payload
 * @returns {{
 *   count: number,
 *   schemaVersion: number | null,
 *   exportedAt: string | null
 * }}
 */
export function summarizeExportPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return {
      count: 0,
      schemaVersion: null,
      exportedAt: null,
    };
  }

  return {
    count: Array.isArray(payload.items) ? payload.items.length : 0,
    schemaVersion: payload.schemaVersion ?? null,
    exportedAt: payload.exportedAt ?? null,
  };
}
