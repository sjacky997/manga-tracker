/* ==========================================================================
   date.js
   日期工具：建立/格式化時間、解析與驗證、檔名時間戳、天數差與備份時間比較
   純函式模組，不依賴 DOM 或其他應用模組
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. 基本建立與解析
   -------------------------------------------------------------------------- */

/**
 * 取得目前時間的 ISO 字串。
 * @returns {string}
 */
export function nowIso() {
  return new Date().toISOString();
}

/**
 * 解析任意日期值為 Date 物件；無效時回傳 null。
 * 支援：Date、number（毫秒時間戳）、ISO 字串、可被 Date 解析的字串。
 *
 * @param {unknown} value
 * @returns {Date | null}
 */
export function parseDate(value) {
  if (value == null || value === "") {
    return null;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return null;
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof value === "string") {
    const str = value.trim();
    if (!str) {
      return null;
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  return null;
}

/**
 * 判斷值是否為有效日期。
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidDate(value) {
  return parseDate(value) !== null;
}

/**
 * 將值轉為 ISO 字串；無效時回傳 fallback（若 fallback 也未提供則回傳現在時間）。
 *
 * @param {unknown} value
 * @param {string} [fallback]
 * @returns {string}
 */
export function toIsoOr(value, fallback) {
  const d = parseDate(value);
  if (d) {
    return d.toISOString();
  }
  if (typeof fallback === "string" && fallback) {
    const fb = parseDate(fallback);
    if (fb) {
      return fb.toISOString();
    }
  }
  return nowIso();
}

/* --------------------------------------------------------------------------
   2. 本地時間格式化
   -------------------------------------------------------------------------- */

/**
 * 補零。
 * @param {number} n
 * @param {number} [width=2]
 * @returns {string}
 */
function pad(n, width = 2) {
  return String(n).padStart(width, "0");
}

/**
 * 格式化為本地日期時間字串：YYYY-MM-DD HH:mm。
 * 無效日期回傳空字串。
 *
 * @param {unknown} value
 * @param {{ seconds?: boolean }} [options]
 * @returns {string}
 */
export function formatLocalDateTime(value, options = {}) {
  const d = parseDate(value);
  if (!d) {
    return "";
  }

  const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timePart = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  if (options.seconds) {
    return `${datePart} ${timePart}:${pad(d.getSeconds())}`;
  }

  return `${datePart} ${timePart}`;
}

/**
 * 格式化為本地日期字串：YYYY-MM-DD。
 * 無效日期回傳空字串。
 *
 * @param {unknown} value
 * @returns {string}
 */
export function formatLocalDate(value) {
  const d = parseDate(value);
  if (!d) {
    return "";
  }
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * 格式化為本地時間字串：HH:mm（可選含秒）。
 * 無效日期回傳空字串。
 *
 * @param {unknown} value
 * @param {{ seconds?: boolean }} [options]
 * @returns {string}
 */
export function formatLocalTime(value, options = {}) {
  const d = parseDate(value);
  if (!d) {
    return "";
  }
  const base = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return options.seconds ? `${base}:${pad(d.getSeconds())}` : base;
}

/**
 * 格式化為相對時間描述（例如「剛剛」「3 分鐘前」「2 天前」）。
 * 無效日期回傳空字串；超過 30 天改為本地日期字串。
 *
 * @param {unknown} value
 * @param {Date | number | string} [now]
 * @returns {string}
 */
export function formatRelative(value, now) {
  const d = parseDate(value);
  if (!d) {
    return "";
  }

  const nowDate = parseDate(now) || new Date();
  const diffMs = nowDate.getTime() - d.getTime();
  const absMs = Math.abs(diffMs);
  const suffix = diffMs >= 0 ? "前" : "後";

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (absMs < minute) {
    return diffMs >= 0 ? "剛剛" : "即將";
  }
  if (absMs < hour) {
    return `${Math.floor(absMs / minute)} 分鐘${suffix}`;
  }
  if (absMs < day) {
    return `${Math.floor(absMs / hour)} 小時${suffix}`;
  }
  if (absMs < 30 * day) {
    return `${Math.floor(absMs / day)} 天${suffix}`;
  }

  return formatLocalDate(d);
}

/* --------------------------------------------------------------------------
   3. 檔名時間戳
   -------------------------------------------------------------------------- */

/**
 * 產生檔名用的本地時間戳：YYYYMMDD-HHmmss。
 * 無效日期回傳空字串。
 *
 * @param {unknown} [value] 省略時使用現在時間
 * @returns {string}
 */
export function toFileStamp(value) {
  const d = value == null ? new Date() : parseDate(value);
  if (!d) {
    return "";
  }
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
    `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  );
}

/* --------------------------------------------------------------------------
   4. 天數差與比較
   -------------------------------------------------------------------------- */

/**
 * 取得指定日期的本地當日開始時間（00:00:00.000）。
 * @param {unknown} value
 * @returns {Date | null}
 */
export function startOfDay(value) {
  const d = parseDate(value);
  if (!d) {
    return null;
  }
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * 在日期上加減天數，回傳新 Date；無效日期回傳 null。
 * @param {unknown} value
 * @param {number} days
 * @returns {Date | null}
 */
export function addDays(value, days) {
  const d = parseDate(value);
  if (!d || !Number.isFinite(days)) {
    return null;
  }
  const result = new Date(d.getTime());
  result.setDate(result.getDate() + Math.trunc(days));
  return result;
}

/**
 * 計算兩個日期之間的整日差（以本地日曆日為準，to - from）。
 * 無效日期回傳 null；可為負數。
 *
 * @param {unknown} from
 * @param {unknown} to
 * @returns {number | null}
 */
export function diffInDays(from, to) {
  const a = startOfDay(from);
  const b = startOfDay(to);
  if (!a || !b) {
    return null;
  }
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

/**
 * 計算自指定日期至今經過的整日數。
 * 無效日期回傳 null；未來日期回傳負數。
 *
 * @param {unknown} value
 * @param {Date | number | string} [now]
 * @returns {number | null}
 */
export function daysSince(value, now) {
  const nowDate = parseDate(now) || new Date();
  return diffInDays(value, nowDate);
}

/**
 * 判斷指定日期是否早於 N 天前（即已超過 days 天）。
 * 無效日期回傳 false。
 *
 * @param {unknown} value
 * @param {number} days
 * @param {Date | number | string} [now]
 * @returns {boolean}
 */
export function isOlderThanDays(value, days, now) {
  const diff = daysSince(value, now);
  if (diff == null || !Number.isFinite(days)) {
    return false;
  }
  return diff >= Math.trunc(days);
}

/**
 * 比較兩個日期，回傳 -1／0／1；任一無效時回傳 0。
 *
 * @param {unknown} a
 * @param {unknown} b
 * @returns {number}
 */
export function compareDates(a, b) {
  const da = parseDate(a);
  const db = parseDate(b);
  if (!da || !db) {
    return 0;
  }
  const ta = da.getTime();
  const tb = db.getTime();
  if (ta < tb) {
    return -1;
  }
  if (ta > tb) {
    return 1;
  }
  return 0;
}

/**
 * 取得較新的日期；任一無效時回傳另一個；兩者皆無效回傳 null。
 *
 * @param {unknown} a
 * @param {unknown} b
 * @returns {Date | null}
 */
export function maxDate(a, b) {
  const da = parseDate(a);
  const db = parseDate(b);
  if (!da) {
    return db;
  }
  if (!db) {
    return da;
  }
  return da.getTime() >= db.getTime() ? da : db;
}

/**
 * 取得較舊的日期；任一無效時回傳另一個；兩者皆無效回傳 null。
 *
 * @param {unknown} a
 * @param {unknown} b
 * @returns {Date | null}
 */
export function minDate(a, b) {
  const da = parseDate(a);
  const db = parseDate(b);
  if (!da) {
    return db;
  }
  if (!db) {
    return da;
  }
  return da.getTime() <= db.getTime() ? da : db;
}
