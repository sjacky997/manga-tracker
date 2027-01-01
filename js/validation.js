/* ==========================================================================
   validation.js
   資料驗證：表單提交前的必填欄位、選項合法性、話數格式、
   匯入資料結構檢查
   純函式模組，不直接操作 DOM 或 IndexedDB
   ========================================================================== */

import {
  STATUS_VALUES,
  CATEGORY_VALUES,
  GENRE_VALUES,
  FORMAT_VALUES,
  REGION_VALUES,
  DEFAULT_STATUS,
} from "./models.js";
import { getKanaRow, OTHER_ROW } from "./kana.js";
import { t } from "./i18n.js";

/* --------------------------------------------------------------------------
   1. 欄位長度上限
   -------------------------------------------------------------------------- */

const MAX_LENGTH = Object.freeze({
  title: 200,
  kana: 200,
  author: 200,
  writer: 200,
  publisher: 200,
  note: 5000,
});

/* --------------------------------------------------------------------------
   2. 輔助函式
   -------------------------------------------------------------------------- */

/**
 * 將值轉為去除前後空白的字串；null/undefined 轉為空字串。
 * @param {unknown} value
 * @returns {string}
 */
function toTrimmed(value) {
  if (value == null) {
    return "";
  }
  return String(value).trim();
}

/**
 * 檢查字串長度是否在上限內。
 * @param {string} value
 * @param {number} max
 * @returns {boolean}
 */
function isWithinMax(value, max) {
  return value.length <= max;
}

/**
 * 解析話數欄位。
 * 回傳 { value, error }：value 為 number | null；error 為 string | null。
 * 空值視為未填（value = null, error = null）。
 *
 * @param {unknown} raw
 * @param {string} label
 * @returns {{ value: number | null, error: string | null }}
 */
function parseChapterCount(raw, label) {
  if (raw == null || raw === "") {
    return { value: null, error: null };
  }

  const num = Number(raw);

  if (!Number.isFinite(num)) {
    return { value: null, error: t("val.mustBeNumber", { label }) };
  }

  if (num < 0) {
    return { value: null, error: t("val.noNegative", { label }) };
  }

  if (!Number.isInteger(num)) {
    return { value: null, error: t("val.mustBeInteger", { label }) };
  }

  return { value: num, error: null };
}

/**
 * 將類型值正規化為陣列（支援字串或陣列）。
 * @param {unknown} value
 * @returns {Array<string>}
 */
function toGenreArray(value) {
  if (Array.isArray(value)) {
    return value.map((g) => toTrimmed(g)).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,，、]/)
      .map((g) => g.trim())
      .filter(Boolean);
  }
  return [];
}

/* --------------------------------------------------------------------------
   3. 主要驗證：表單資料
   -------------------------------------------------------------------------- */

/**
 * 驗證單筆漫畫資料（供表單提交與匯入逐筆檢查使用）。
 *
 * 回傳物件：
 *   {
 *     valid: boolean,
 *     errors: string[],           // 所有錯誤訊息，依欄位順序
 *     fieldErrors: { [field]: string }, // 欄位級錯誤訊息，供表單顯示
 *     warnings: string[]          // 非阻斷性提示（例如假名無法辨識行）
 *   }
 *
 * 驗證規則：
 *   - title 必填，非空且不超過 200 字元
 *   - status 必填，必須在 STATUS_VALUES 中
 *   - category、format、region 可為空；非空時必須在對應清單中
 *   - genres 可為空陣列；非空時每個元素必須在 GENRE_VALUES 中
 *   - readChapters、totalChapters 可為空；非空時必須是非負整數
 *   - readChapters 不可超過 totalChapters（兩者皆有值時）
 *   - kana 可為空；非空時檢查是否可辨識行，無法辨識僅列入 warnings
 *   - author、publisher、note 為可選字串，檢查長度上限
 *
 * @param {object} data
 * @returns {{ valid: boolean, errors: string[], fieldErrors: object, warnings: string[] }}
 */
export function validateManga(data) {
  const errors = [];
  const fieldErrors = {};
  const warnings = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    errors.push(t("val.notObject"));
    fieldErrors._form = t("val.notObject");
    return { valid: false, errors, fieldErrors, warnings };
  }

  /* ---- 標題 ---- */
  const title = toTrimmed(data.title);
  if (!title) {
    errors.push(t("val.titleRequired"));
    fieldErrors.title = t("val.titleRequiredField");
  } else if (!isWithinMax(title, MAX_LENGTH.title)) {
    const msg = t("val.titleTooLong", { max: MAX_LENGTH.title });
    errors.push(msg);
    fieldErrors.title = msg;
  }

  /* ---- 假名排序鍵（可選） ---- */
  const kana = toTrimmed(data.kana);
  if (kana) {
    if (!isWithinMax(kana, MAX_LENGTH.kana)) {
      const msg = t("val.kanaTooLong", { max: MAX_LENGTH.kana });
      errors.push(msg);
      fieldErrors.kana = msg;
    } else {
      const row = getKanaRow(kana);
      if (row === OTHER_ROW) {
        warnings.push(t("val.kanaUnknown"));
      }
    }
  }

  /* ---- 狀態 ---- */
  const status = toTrimmed(data.status);
  if (!status) {
    errors.push(t("val.statusRequired"));
    fieldErrors.status = t("val.statusRequired");
  } else if (!STATUS_VALUES.includes(status)) {
    errors.push(t("val.statusValueInvalid", { value: status }));
    fieldErrors.status = t("val.statusInvalid");
  }

  /* ---- 類別（可選） ---- */
  const category = toTrimmed(data.category);
  if (category && !CATEGORY_VALUES.includes(category)) {
    errors.push(t("val.categoryValueInvalid", { value: category }));
    fieldErrors.category = t("val.categoryInvalid");
  }

  /* ---- 類型（可選，可多選） ---- */
  let genresRaw = data.genres;
  if (genresRaw != null && !Array.isArray(genresRaw) && typeof genresRaw !== "string") {
    errors.push(t("val.genresFormat"));
    fieldErrors.genres = t("val.genresFormat");
  } else {
    const genres = toGenreArray(genresRaw);
    const invalidGenres = genres.filter((g) => !GENRE_VALUES.includes(g));
    if (invalidGenres.length > 0) {
      errors.push(t("val.genreValueInvalid", { value: invalidGenres[0] }));
      fieldErrors.genres = t("val.genresInvalidOption");
    }
  }

  /* ---- 形式（可選） ---- */
  const format = toTrimmed(data.format);
  if (format && !FORMAT_VALUES.includes(format)) {
    errors.push(t("val.formatValueInvalid", { value: format }));
    fieldErrors.format = t("val.formatInvalid");
  }

  /* ---- 地區（可選） ---- */
  const region = toTrimmed(data.region);
  if (region && !REGION_VALUES.includes(region)) {
    errors.push(t("val.regionValueInvalid", { value: region }));
    fieldErrors.region = t("val.regionInvalid");
  }

  /* ---- 話數 ---- */
  const readResult = parseChapterCount(data.readChapters, t("val.readLabel"));
  const totalResult = parseChapterCount(data.totalChapters, t("val.totalLabel"));

  if (readResult.error) {
    errors.push(readResult.error);
    fieldErrors.readChapters = readResult.error;
  }

  if (totalResult.error) {
    errors.push(totalResult.error);
    fieldErrors.totalChapters = totalResult.error;
  }

  if (
    !readResult.error &&
    !totalResult.error &&
    readResult.value != null &&
    totalResult.value != null &&
    readResult.value > totalResult.value
  ) {
    const msg = t("val.readExceedsTotal");
    errors.push(msg);
    fieldErrors.readChapters = msg;
    fieldErrors.totalChapters = t("val.totalBelowRead");
  }

  /* ---- 作畫、原作、出版社、備註（可選） ---- */
  const author = toTrimmed(data.author);
  if (!isWithinMax(author, MAX_LENGTH.author)) {
    const msg = t("val.authorTooLong", { max: MAX_LENGTH.author });
    errors.push(msg);
    fieldErrors.author = msg;
  }

  const writer = toTrimmed(data.writer);
  if (!isWithinMax(writer, MAX_LENGTH.writer)) {
    const msg = t("val.writerTooLong", { max: MAX_LENGTH.writer });
    errors.push(msg);
    fieldErrors.writer = msg;
  }

  const publisher = toTrimmed(data.publisher);
  if (!isWithinMax(publisher, MAX_LENGTH.publisher)) {
    const msg = t("val.publisherTooLong", { max: MAX_LENGTH.publisher });
    errors.push(msg);
    fieldErrors.publisher = msg;
  }

  const note = data.note == null ? "" : String(data.note).trim();
  if (!isWithinMax(note, MAX_LENGTH.note)) {
    const msg = t("val.noteTooLong", { max: MAX_LENGTH.note });
    errors.push(msg);
    fieldErrors.note = msg;
  }

  /* ---- 收藏（可選，布林） ---- */
  if (
    data.favorite != null &&
    typeof data.favorite !== "boolean" &&
    typeof data.favorite !== "number" &&
    typeof data.favorite !== "string"
  ) {
    errors.push(t("val.favoriteFormat"));
    fieldErrors.favorite = t("val.favoriteFormat");
  }

  return {
    valid: errors.length === 0,
    errors,
    fieldErrors,
    warnings,
  };
}

/* --------------------------------------------------------------------------
   4. 匯入資料驗證
   -------------------------------------------------------------------------- */

/**
 * 驗證匯入 JSON 的結構與每筆資料。
 *
 * 支援兩種頂層結構：
 *   1. 應用匯出格式：{ schemaVersion, exportedAt, items: [...] }
 *   2. 純陣列：[ ... ]
 *
 * 回傳物件：
 *   {
 *     valid: boolean,            // 頂層結構是否有效
 *     errors: string[],          // 頂層與逐筆錯誤訊息
 *     items: Array<object>,      // 通過驗證的紀錄（原始物件，未正規化）
 *     totalCount: number,        // 檔案中的總筆數
 *     validCount: number,        // 通過驗證的筆數
 *     skippedCount: number,      // 被跳過的筆數
 *     warnings: string[]         // 非阻斷性提示
 *   }
 *
 * 注意：此函式不修改原始物件，也不產生 id 或時間戳；
 * 正規化與 id 產生交由 models.js 的 createManga 處理。
 *
 * @param {unknown} data
 * @returns {{
 *   valid: boolean,
 *   errors: string[],
 *   items: Array<object>,
 *   totalCount: number,
 *   validCount: number,
 *   skippedCount: number,
 *   warnings: string[]
 * }}
 */
export function validateImportData(data) {
  const errors = [];
  const warnings = [];

  if (!data || typeof data !== "object") {
    errors.push(t("val.fileNotObject"));
    return {
      valid: false,
      errors,
      items: [],
      totalCount: 0,
      validCount: 0,
      skippedCount: 0,
      warnings,
    };
  }

  // 判斷頂層結構
  let rawItems = null;

  if (Array.isArray(data)) {
    rawItems = data;
  } else if (Array.isArray(data.items)) {
    rawItems = data.items;
  } else {
    errors.push(t("val.noItems"));
    return {
      valid: false,
      errors,
      items: [],
      totalCount: 0,
      validCount: 0,
      skippedCount: 0,
      warnings,
    };
  }

  const totalCount = rawItems.length;
  const validItems = [];

  rawItems.forEach((item, index) => {
    const result = validateManga(item);

    if (result.valid) {
      validItems.push(item);
    } else {
      const firstError = result.errors[0] || t("val.invalidData");
      errors.push(t("val.itemPrefix", { index: index + 1, message: firstError }));
    }

    if (result.warnings && result.warnings.length > 0) {
      for (const w of result.warnings) {
        warnings.push(t("val.itemPrefix", { index: index + 1, message: w }));
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    items: validItems,
    totalCount,
    validCount: validItems.length,
    skippedCount: totalCount - validItems.length,
    warnings,
  };
}

/* --------------------------------------------------------------------------
   5. 單欄位即時驗證（供表單使用）
   -------------------------------------------------------------------------- */

/**
 * 驗證單一欄位，回傳錯誤訊息字串；無錯誤回傳空字串。
 * 供 ui/form.js 在輸入時即時提示使用。
 *
 * @param {string} field 欄位名稱
 * @param {unknown} value 欄位值
 * @returns {string}
 */
export function validateField(field, value) {
  switch (field) {
    case "title": {
      const title = toTrimmed(value);
      if (!title) {
        return t("val.titleRequiredField");
      }
      if (!isWithinMax(title, MAX_LENGTH.title)) {
        return t("val.titleTooLong", { max: MAX_LENGTH.title });
      }
      return "";
    }

    case "kana": {
      const kana = toTrimmed(value);
      if (!kana) {
        return "";
      }
      if (!isWithinMax(kana, MAX_LENGTH.kana)) {
        return t("val.kanaTooLong", { max: MAX_LENGTH.kana });
      }
      return "";
    }

    case "status": {
      const status = toTrimmed(value);
      if (!status) {
        return t("val.statusRequired");
      }
      if (!STATUS_VALUES.includes(status)) {
        return t("val.statusInvalid");
      }
      return "";
    }

    case "category": {
      const category = toTrimmed(value);
      if (category && !CATEGORY_VALUES.includes(category)) {
        return t("val.categoryInvalid");
      }
      return "";
    }

    case "format": {
      const format = toTrimmed(value);
      if (format && !FORMAT_VALUES.includes(format)) {
        return t("val.formatInvalid");
      }
      return "";
    }

    case "region": {
      const region = toTrimmed(value);
      if (region && !REGION_VALUES.includes(region)) {
        return t("val.regionInvalid");
      }
      return "";
    }

    case "readChapters": {
      const result = parseChapterCount(value, t("val.readLabel"));
      return result.error || "";
    }

    case "totalChapters": {
      const result = parseChapterCount(value, t("val.totalLabel"));
      return result.error || "";
    }

    case "author": {
      const author = toTrimmed(value);
      if (!isWithinMax(author, MAX_LENGTH.author)) {
        return t("val.authorTooLong", { max: MAX_LENGTH.author });
      }
      return "";
    }

    case "writer": {
      const writer = toTrimmed(value);
      if (!isWithinMax(writer, MAX_LENGTH.writer)) {
        return t("val.writerTooLong", { max: MAX_LENGTH.writer });
      }
      return "";
    }

    case "publisher": {
      const publisher = toTrimmed(value);
      if (!isWithinMax(publisher, MAX_LENGTH.publisher)) {
        return t("val.publisherTooLong", { max: MAX_LENGTH.publisher });
      }
      return "";
    }

    case "note": {
      const note = value == null ? "" : String(value).trim();
      if (!isWithinMax(note, MAX_LENGTH.note)) {
        return t("val.noteTooLong", { max: MAX_LENGTH.note });
      }
      return "";
    }

    default:
      return "";
  }
}

/* --------------------------------------------------------------------------
   6. 話數一致性檢查（獨立函式，供表單即時驗證）
   -------------------------------------------------------------------------- */

/**
 * 檢查已看話數與總話數是否一致（已看不可大於總話數）。
 * 回傳 { valid: boolean, message: string }。
 * 任一為空時視為一致。
 *
 * @param {unknown} readChapters
 * @param {unknown} totalChapters
 * @returns {{ valid: boolean, message: string }}
 */
export function checkChaptersConsistency(readChapters, totalChapters) {
  const readResult = parseChapterCount(readChapters, t("val.readLabel"));
  const totalResult = parseChapterCount(totalChapters, t("val.totalLabel"));

  if (readResult.error) {
    return { valid: false, message: readResult.error };
  }
  if (totalResult.error) {
    return { valid: false, message: totalResult.error };
  }

  if (
    readResult.value != null &&
    totalResult.value != null &&
    readResult.value > totalResult.value
  ) {
    return { valid: false, message: t("val.readExceedsTotal") };
  }

  return { valid: true, message: "" };
}
