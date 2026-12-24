/* ==========================================================================
   importJson.js
   JSON 匯入：讀取檔案、解析、驗證結構與逐筆資料、
   選項性正規化、回傳摘要供 app.js 決定覆蓋或合併
   不直接寫入 IndexedDB（由 app.js 呼叫 db.replaceAllManga / db.mergeManga）
   依賴：constants.js、validation.js、models.js、utils/file.js
   ========================================================================== */

import {
  EXPORT_SCHEMA_VERSION,
  EXPORT_FILENAME_PREFIX,
  APP_NAME,
} from "../constants.js";
import { validateImportData } from "../validation.js";
import { createManga } from "../models.js";
import {
  readFileAsJson,
  isJsonFile,
  formatFileSize,
} from "../utils/file.js";

/* --------------------------------------------------------------------------
   1. 預設選項與上限
   -------------------------------------------------------------------------- */

/** 匯入預設選項 */
export const DEFAULT_IMPORT_OPTIONS = Object.freeze({
  /** 檔案大小上限（位元組）；預設 20MB。設為 0 表示不限制。 */
  maxFileSize: 20 * 1024 * 1024,
  /** 是否允許檔案沒有 items 而直接是陣列（舊格式或手動整理） */
  allowArrayRoot: true,
  /** 是否要求必須有 schemaVersion（純陣列或無版本時允許） */
  requireSchemaVersion: false,
  /** 是否對通過驗證的紀錄套用 createManga 正規化（補 id／時間戳／欄位） */
  normalize: true,
  /** 是否在檔案包含無效紀錄時仍允許匯入有效部分 */
  allowPartial: true,
});

/** 支援的 schemaVersion；未來新增版本時加入此清單 */
export const SUPPORTED_SCHEMA_VERSIONS = Object.freeze([1]);

/* --------------------------------------------------------------------------
   2. 錯誤類別與錯誤碼
   -------------------------------------------------------------------------- */

/** 匯入錯誤碼 */
export const IMPORT_ERROR_CODES = Object.freeze({
  NO_FILE: "NO_FILE",
  NOT_JSON: "NOT_JSON",
  FILE_TOO_LARGE: "FILE_TOO_LARGE",
  READ_FAILED: "READ_FAILED",
  PARSE_FAILED: "PARSE_FAILED",
  INVALID_STRUCTURE: "INVALID_STRUCTURE",
  UNSUPPORTED_SCHEMA_VERSION: "UNSUPPORTED_SCHEMA_VERSION",
  EMPTY: "EMPTY",
  ALL_INVALID: "ALL_INVALID",
});

/**
 * 建立帶有 code 的 Error，方便呼叫端辨識。
 *
 * @param {string} code
 * @param {string} message
 * @param {object} [details]
 * @returns {Error & { code: string, details?: object }}
 */
function createImportError(code, message, details) {
  const error = new Error(message);
  error.code = code;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

/* --------------------------------------------------------------------------
   3. 檔案前檢查
   -------------------------------------------------------------------------- */

/**
 * 檢查檔案是否可匯入；不合格時拋出帶 code 的 Error。
 *
 * @param {File | Blob} file
 * @param {{ maxFileSize?: number }} options
 */
function assertFileAcceptable(file, options) {
  if (!file) {
    throw createImportError(
      IMPORT_ERROR_CODES.NO_FILE,
      "未選擇檔案。"
    );
  }

  if (!(file instanceof Blob)) {
    throw createImportError(
      IMPORT_ERROR_CODES.NO_FILE,
      "檔案物件無效。"
    );
  }

  const maxSize = options.maxFileSize;
  if (typeof maxSize === "number" && maxSize > 0 && file.size > maxSize) {
    throw createImportError(
      IMPORT_ERROR_CODES.FILE_TOO_LARGE,
      `檔案大小 ${formatFileSize(file.size)} 超過上限 ${formatFileSize(maxSize)}。`,
      { size: file.size, maxSize }
    );
  }

  if (!isJsonFile(file)) {
    // 僅警告，不阻斷；因為部分系統回傳空 MIME，或使用者可能自行命名
    // 實際解析失敗會在後續以 PARSE_FAILED 回報
  }
}

/* --------------------------------------------------------------------------
   4. 頂層結構檢查
   -------------------------------------------------------------------------- */

/**
 * 檢查解析後的 JSON 頂層結構。
 * 回傳 { items: Array, schemaVersion: number | null, exportedAt: string | null, app: object | null }。
 *
 * 規則：
 *   - 物件含 items 陣列 → 視為應用匯出格式
 *   - 純陣列 → 視為簡易格式（allowArrayRoot 為 true 時）
 *   - 其他 → INVALID_STRUCTURE
 *   - 若物件含 schemaVersion 且不在 SUPPORTED_SCHEMA_VERSIONS → UNSUPPORTED_SCHEMA_VERSION
 *   - requireSchemaVersion 為 true 且缺少 schemaVersion → UNSUPPORTED_SCHEMA_VERSION
 *
 * @param {unknown} parsed
 * @param {object} options
 * @returns {{
 *   items: Array<unknown>,
 *   schemaVersion: number | null,
 *   exportedAt: string | null,
 *   app: object | null
 * }}
 */
function inspectRoot(parsed, options) {
  if (parsed == null) {
    throw createImportError(
      IMPORT_ERROR_CODES.INVALID_STRUCTURE,
      "檔案內容為空。"
    );
  }

  let items = null;
  let schemaVersion = null;
  let exportedAt = null;
  let app = null;

  if (Array.isArray(parsed)) {
    if (!options.allowArrayRoot) {
      throw createImportError(
        IMPORT_ERROR_CODES.INVALID_STRUCTURE,
        "檔案格式不符：預期為 { items: [...] }，但收到陣列。"
      );
    }
    items = parsed;
  } else if (typeof parsed === "object") {
    if (Array.isArray(parsed.items)) {
      items = parsed.items;
    } else {
      throw createImportError(
        IMPORT_ERROR_CODES.INVALID_STRUCTURE,
        "找不到 items 陣列，無法匯入。",
        { keys: Object.keys(parsed) }
      );
    }

    if (parsed.schemaVersion != null) {
      const ver = Number(parsed.schemaVersion);
      if (!Number.isFinite(ver)) {
        throw createImportError(
          IMPORT_ERROR_CODES.UNSUPPORTED_SCHEMA_VERSION,
          `schemaVersion「${parsed.schemaVersion}」無效。`
        );
      }
      schemaVersion = ver;
    }

    if (typeof parsed.exportedAt === "string") {
      exportedAt = parsed.exportedAt;
    }

    if (parsed.app && typeof parsed.app === "object") {
      app = parsed.app;
    }
  } else {
    throw createImportError(
      IMPORT_ERROR_CODES.INVALID_STRUCTURE,
      "檔案內容不是有效的 JSON 物件或陣列。"
    );
  }

  if (options.requireSchemaVersion && schemaVersion == null) {
    throw createImportError(
      IMPORT_ERROR_CODES.UNSUPPORTED_SCHEMA_VERSION,
      "檔案缺少 schemaVersion，無法確認版本。"
    );
  }

  if (
    schemaVersion != null &&
    !SUPPORTED_SCHEMA_VERSIONS.includes(schemaVersion)
  ) {
    throw createImportError(
      IMPORT_ERROR_CODES.UNSUPPORTED_SCHEMA_VERSION,
      `不支援的 schemaVersion：${schemaVersion}（支援：${SUPPORTED_SCHEMA_VERSIONS.join(", ")}）。`,
      { schemaVersion, supported: SUPPORTED_SCHEMA_VERSIONS.slice() }
    );
  }

  return { items, schemaVersion, exportedAt, app };
}

/* --------------------------------------------------------------------------
   5. 逐筆正規化
   -------------------------------------------------------------------------- */

/**
 * 對通過驗證的紀錄套用 createManga 正規化。
 * 若原始紀錄已有 id，createManga 會沿用；缺少則產生新 id。
 * createdAt／updatedAt 若原始有合法值會保留（createManga 目前一律使用現在時間，
 * 因此這裡改為：先以 createManga 產生，再嘗試保留原始時間）。
 *
 * @param {object} raw
 * @returns {object}
 */
function normalizeImportedRecord(raw) {
  const created = createManga(raw);

  const src = raw && typeof raw === "object" ? raw : {};

  // 保留合法的原始時間，避免匯入後所有紀錄的建立時間都變成現在
  if (typeof src.createdAt === "string" && src.createdAt) {
    const d = new Date(src.createdAt);
    if (!Number.isNaN(d.getTime())) {
      created.createdAt = d.toISOString();
    }
  }

  if (typeof src.updatedAt === "string" && src.updatedAt) {
    const d = new Date(src.updatedAt);
    if (!Number.isNaN(d.getTime())) {
      created.updatedAt = d.toISOString();
    }
  }

  // 若 createdAt 無效但 updatedAt 有效，仍保留 updatedAt
  // 若 createdAt 晚於 updatedAt，校正為 updatedAt（保持一致性）
  const cTime = new Date(created.createdAt).getTime();
  const uTime = new Date(created.updatedAt).getTime();
  if (
    !Number.isNaN(cTime) &&
    !Number.isNaN(uTime) &&
    cTime > uTime
  ) {
    created.createdAt = created.updatedAt;
  }

  return created;
}

/* --------------------------------------------------------------------------
   6. 匯入主函式
   -------------------------------------------------------------------------- */

/**
 * 從檔案匯入 JSON。
 *
 * 流程：
 *   1. 檢查檔案（存在、大小）
 *   2. 讀取文字並解析 JSON
 *   3. 檢查頂層結構與 schemaVersion
 *   4. 逐筆驗證（validateImportData）
 *   5. 依選項正規化（normalize）
 *   6. 回傳摘要
 *
 * 注意：
 *   - 本函式不寫入 IndexedDB；由 app.js 決定使用 replaceAllManga 或 mergeManga
 *   - 若所有紀錄皆無效，拋出 ALL_INVALID（除非 allowPartial 為 true 且 validCount > 0）
 *   - 若檔案無任何紀錄，拋出 EMPTY
 *
 * 回傳物件：
 *   {
 *     items: Array<object>,          // 通過驗證（且已正規化，若 normalize 為 true）
 *     totalCount: number,            // 檔案中的總筆數
 *     validCount: number,            // 通過驗證的筆數
 *     skippedCount: number,          // 被跳過的筆數
 *     errors: string[],              // 逐筆錯誤訊息
 *     warnings: string[],            // 非阻斷性提示
 *     meta: {
 *       schemaVersion: number | null,
 *       exportedAt: string | null,
 *       app: object | null,
 *       filename: string,
 *       fileSize: number,
 *       usedArrayRoot: boolean
 *     }
 *   }
 *
 * @param {File | Blob} file
 * @param {Partial<typeof DEFAULT_IMPORT_OPTIONS>} [options]
 * @returns {Promise<object>}
 */
export async function importFromFile(file, options = {}) {
  const opts = { ...DEFAULT_IMPORT_OPTIONS, ...(options || {}) };

  /* ---- 1. 檔案檢查 ---- */
  assertFileAcceptable(file, opts);

  /* ---- 2. 讀取與解析 ---- */
  let parsed;
  try {
    parsed = await readFileAsJson(file);
  } catch (err) {
    const message = err && err.message ? err.message : String(err);

    // 區分「解析失敗」與「讀取失敗」
    if (message.startsWith("JSON 解析失敗")) {
      throw createImportError(
        IMPORT_ERROR_CODES.PARSE_FAILED,
        message,
        { cause: err }
      );
    }

    if (message === "檔案內容為空。") {
      throw createImportError(
        IMPORT_ERROR_CODES.EMPTY,
        "檔案內容為空。"
      );
    }

    throw createImportError(
      IMPORT_ERROR_CODES.READ_FAILED,
      `無法讀取檔案：${message}`,
      { cause: err }
    );
  }

  /* ---- 3. 頂層結構 ---- */
  const root = inspectRoot(parsed, opts);

  if (!root.items || root.items.length === 0) {
    throw createImportError(
      IMPORT_ERROR_CODES.EMPTY,
      "檔案中沒有任何紀錄。"
    );
  }

  /* ---- 4. 逐筆驗證 ---- */
  const validation = validateImportData(parsed);

  if (validation.validCount === 0) {
    throw createImportError(
      IMPORT_ERROR_CODES.ALL_INVALID,
      `檔案中的 ${validation.totalCount} 筆紀錄皆未通過驗證。`,
      {
        errors: validation.errors.slice(0, 20),
        totalCount: validation.totalCount,
      }
    );
  }

  if (!validation.valid && !opts.allowPartial) {
    throw createImportError(
      IMPORT_ERROR_CODES.ALL_INVALID,
      `檔案包含 ${validation.skippedCount} 筆無效紀錄，且不允許部分匯入。`,
      {
        errors: validation.errors.slice(0, 20),
        totalCount: validation.totalCount,
        validCount: validation.validCount,
        skippedCount: validation.skippedCount,
      }
    );
  }

  /* ---- 5. 正規化 ---- */
  let items;
  if (opts.normalize) {
    items = validation.items.map((raw) => normalizeImportedRecord(raw));
  } else {
    items = validation.items.slice();
  }

  /* ---- 6. 回傳摘要 ---- */
  const filename =
    file && typeof file.name === "string" ? file.name : "";

  return {
    items,
    totalCount: validation.totalCount,
    validCount: validation.validCount,
    skippedCount: validation.skippedCount,
    errors: validation.errors,
    warnings: validation.warnings,
    meta: {
      schemaVersion: root.schemaVersion,
      exportedAt: root.exportedAt,
      app: root.app,
      filename,
      fileSize: file && typeof file.size === "number" ? file.size : 0,
      usedArrayRoot: Array.isArray(parsed),
    },
  };
}

/* --------------------------------------------------------------------------
   7. 輔助：從文字匯入（測試或貼上用途）
   -------------------------------------------------------------------------- */

/**
 * 從 JSON 文字匯入（不經檔案）。
 * 流程與 importFromFile 相同，但不檢查檔案大小與名稱。
 *
 * @param {string} text
 * @param {Partial<typeof DEFAULT_IMPORT_OPTIONS>} [options]
 * @returns {Promise<object>}
 */
export async function importFromText(text, options = {}) {
  const opts = { ...DEFAULT_IMPORT_OPTIONS, ...(options || {}) };

  let parsed;
  try {
    const str = text == null ? "" : String(text).trim();
    if (!str) {
      throw createImportError(
        IMPORT_ERROR_CODES.EMPTY,
        "匯入文字為空。"
      );
    }
    parsed = JSON.parse(str);
  } catch (err) {
    if (err && err.code === IMPORT_ERROR_CODES.EMPTY) {
      throw err;
    }
    throw createImportError(
      IMPORT_ERROR_CODES.PARSE_FAILED,
      `JSON 解析失敗：${err.message}`,
      { cause: err }
    );
  }

  const root = inspectRoot(parsed, opts);

  if (!root.items || root.items.length === 0) {
    throw createImportError(
      IMPORT_ERROR_CODES.EMPTY,
      "檔案中沒有任何紀錄。"
    );
  }

  const validation = validateImportData(parsed);

  if (validation.validCount === 0) {
    throw createImportError(
      IMPORT_ERROR_CODES.ALL_INVALID,
      `匯入內容中的 ${validation.totalCount} 筆紀錄皆未通過驗證。`,
      {
        errors: validation.errors.slice(0, 20),
        totalCount: validation.totalCount,
      }
    );
  }

  if (!validation.valid && !opts.allowPartial) {
    throw createImportError(
      IMPORT_ERROR_CODES.ALL_INVALID,
      `匯入內容包含 ${validation.skippedCount} 筆無效紀錄，且不允許部分匯入。`,
      {
        errors: validation.errors.slice(0, 20),
        totalCount: validation.totalCount,
        validCount: validation.validCount,
        skippedCount: validation.skippedCount,
      }
    );
  }

  const items = opts.normalize
    ? validation.items.map((raw) => normalizeImportedRecord(raw))
    : validation.items.slice();

  return {
    items,
    totalCount: validation.totalCount,
    validCount: validation.validCount,
    skippedCount: validation.skippedCount,
    errors: validation.errors,
    warnings: validation.warnings,
    meta: {
      schemaVersion: root.schemaVersion,
      exportedAt: root.exportedAt,
      app: root.app,
      filename: "",
      fileSize: 0,
      usedArrayRoot: Array.isArray(parsed),
    },
  };
}

/* --------------------------------------------------------------------------
   8. 預覽輔助（不寫入、不產生 id）
   -------------------------------------------------------------------------- */

/**
 * 預覽匯入檔案：回傳筆數、錯誤摘要與前幾筆標題，供 UI 顯示確認訊息。
 * 不做正規化（不產生 id），因此可安全地重複呼叫。
 *
 * @param {File | Blob} file
 * @param {Partial<typeof DEFAULT_IMPORT_OPTIONS>} [options]
 * @returns {Promise<{
 *   totalCount: number,
 *   validCount: number,
 *   skippedCount: number,
 *   previewTitles: string[],
 *   errors: string[],
 *   warnings: string[],
 *   meta: object
 * }>}
 */
export async function previewImportFile(file, options = {}) {
  const opts = {
    ...DEFAULT_IMPORT_OPTIONS,
    ...(options || {}),
    normalize: false,
  };

  const result = await importFromFile(file, opts);

  const previewTitles = result.items
    .slice(0, 5)
    .map((item) => {
      const title = item && item.title != null ? String(item.title).trim() : "";
      return title || "（無標題）";
    });

  return {
    totalCount: result.totalCount,
    validCount: result.validCount,
    skippedCount: result.skippedCount,
    previewTitles,
    errors: result.errors,
    warnings: result.warnings,
    meta: result.meta,
  };
}

/* --------------------------------------------------------------------------
   9. 與應用資訊的關聯（可選）
   -------------------------------------------------------------------------- */

/**
 * 判斷匯入資料是否來自本應用（以 app.name 判斷）。
 *
 * @param {object} meta
 * @returns {boolean}
 */
export function isFromThisApp(meta) {
  if (!meta || typeof meta !== "object") {
    return false;
  }
  const app = meta.app;
  if (!app || typeof app !== "object") {
    return false;
  }
  return app.name === APP_NAME;
}

/**
 * 檢查匯入檔名是否為本應用匯出的命名慣例（`${EXPORT_FILENAME_PREFIX}-...`）。
 *
 * @param {string} filename
 * @returns {boolean}
 */
export function hasExpectedFilenamePrefix(filename) {
  if (typeof filename !== "string" || !filename) {
    return false;
  }
  return filename.startsWith(EXPORT_FILENAME_PREFIX);
}

/**
 * 取得目前的匯出格式版本（供參考或顯示）。
 * @returns {number}
 */
export function getCurrentSchemaVersion() {
  return EXPORT_SCHEMA_VERSION;
}
