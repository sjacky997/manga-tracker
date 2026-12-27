/* ==========================================================================
   backupReminder.js
   備份提醒：記錄上次匯出時間、超過間隔天數時提示備份
   依賴：constants.js、utils/date.js、ui/statusLine.js、db.js
   不直接操作 DOM 以外的模組；不修改漫畫資料
   ========================================================================== */

import {
  LS_LAST_BACKUP_KEY,
  LS_BACKUP_INTERVAL_KEY,
  DEFAULT_BACKUP_INTERVAL_DAYS,
  BACKUP_REMINDER_ENABLED,
  TOAST_TYPES,
} from "../constants.js";
import { daysSince, nowIso, formatLocalDateTime } from "../utils/date.js";
import { showToast } from "../ui/statusLine.js";
import { countManga } from "../db.js";
import { t } from "../i18n.js";

/* --------------------------------------------------------------------------
   1. 模組狀態
   -------------------------------------------------------------------------- */

/** 同一分頁工作階段內是否已提醒過，避免每次操作都重複彈出 */
let remindedThisSession = false;

/* --------------------------------------------------------------------------
   2. localStorage 安全存取
   -------------------------------------------------------------------------- */

/**
 * 安全讀取 localStorage；不可用時回傳 null。
 * @param {string} key
 * @returns {string | null}
 */
function safeGetItem(key) {
  try {
    if (typeof localStorage === "undefined") {
      return null;
    }
    return localStorage.getItem(key);
  } catch (err) {
    // 隱私模式或停用儲存空間時可能拋錯
    return null;
  }
}

/**
 * 安全寫入 localStorage；不可用時回傳 false。
 * @param {string} key
 * @param {string} value
 * @returns {boolean}
 */
function safeSetItem(key, value) {
  try {
    if (typeof localStorage === "undefined") {
      return false;
    }
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * 安全移除 localStorage 項目。
 * @param {string} key
 */
function safeRemoveItem(key) {
  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.removeItem(key);
  } catch (err) {
    // 忽略
  }
}

/* --------------------------------------------------------------------------
   3. 讀寫備份記錄與間隔設定
   -------------------------------------------------------------------------- */

/**
 * 取得上次匯出備份的時間（ISO 字串）；從未備份或值無效時回傳 null。
 *
 * @returns {string | null}
 */
export function getLastBackupAt() {
  const raw = safeGetItem(LS_LAST_BACKUP_KEY);
  if (!raw) {
    return null;
  }

  const time = new Date(raw).getTime();
  if (Number.isNaN(time)) {
    return null;
  }

  return new Date(time).toISOString();
}

/**
 * 取得備份提醒間隔天數。
 * 優先讀取使用者設定；無效或未設定時使用 DEFAULT_BACKUP_INTERVAL_DAYS。
 *
 * @returns {number}
 */
export function getBackupIntervalDays() {
  const raw = safeGetItem(LS_BACKUP_INTERVAL_KEY);
  if (!raw) {
    return DEFAULT_BACKUP_INTERVAL_DAYS;
  }

  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return DEFAULT_BACKUP_INTERVAL_DAYS;
  }

  return Math.max(1, Math.floor(num));
}

/**
 * 設定備份提醒間隔天數（整數，至少 1 天）。
 * 若 localStorage 不可用則靜默失敗。
 *
 * @param {number} days
 * @returns {boolean} 是否成功寫入
 */
export function setBackupIntervalDays(days) {
  const num = Number(days);
  if (!Number.isFinite(num) || num <= 0) {
    return false;
  }

  const normalized = Math.max(1, Math.floor(num));
  return safeSetItem(LS_BACKUP_INTERVAL_KEY, String(normalized));
}

/* --------------------------------------------------------------------------
   4. 標記與清除
   -------------------------------------------------------------------------- */

/**
 * 標記備份完成：更新上次備份時間為現在。
 * 由 app.js 在匯出成功後呼叫。
 *
 * @returns {boolean} 是否成功寫入
 */
export function markBackupDone() {
  const ok = safeSetItem(LS_LAST_BACKUP_KEY, nowIso());

  if (ok) {
    // 備份完成後重設旗標，允許未來同一分頁再次被提醒（例如間隔天數設得很短）
    remindedThisSession = false;
  }

  return ok;
}

/**
 * 清除備份記錄與提醒旗標（除錯或「重設應用」時使用）。
 * 不影響備份間隔設定。
 */
export function clearBackupReminder() {
  safeRemoveItem(LS_LAST_BACKUP_KEY);
  remindedThisSession = false;
}

/* --------------------------------------------------------------------------
   5. 提醒判斷
   -------------------------------------------------------------------------- */

/**
 * 檢查是否需要提醒備份；需要時顯示 Toast。
 *
 * 判斷順序：
 *   1. BACKUP_REMINDER_ENABLED 為 false → 不提醒
 *   2. 本分頁工作階段已提醒過 → 不提醒
 *   3. 資料庫無任何紀錄 → 不提醒
 *   4. 從未備份 → 提醒
 *   5. 距上次備份天數 >= 間隔天數 → 提醒
 *   6. 其他 → 不提醒
 *
 * 不拋出錯誤；失敗時僅記錄並返回。
 *
 * @returns {Promise<{ reminded: boolean, reason: string }>}
 */
export async function maybeRemindBackup() {
  if (!BACKUP_REMINDER_ENABLED) {
    return { reminded: false, reason: "disabled" };
  }

  if (remindedThisSession) {
    return { reminded: false, reason: "already-reminded" };
  }

  // 檢查是否有資料；空資料庫時不提醒
  let count;
  try {
    count = await countManga();
  } catch (err) {
    console.warn("[backupReminder] 無法讀取紀錄筆數：", err);
    return { reminded: false, reason: "db-error" };
  }

  if (!count || count <= 0) {
    return { reminded: false, reason: "empty" };
  }

  const lastBackupAt = getLastBackupAt();
  const intervalDays = getBackupIntervalDays();

  if (!lastBackupAt) {
    remindedThisSession = true;

    showToast(t("backup.never", { count }), TOAST_TYPES.WARNING);

    return { reminded: true, reason: "never-backed-up" };
  }

  const days = daysSince(lastBackupAt);
  if (days == null) {
    return { reminded: false, reason: "invalid-date" };
  }

  if (days >= intervalDays) {
    remindedThisSession = true;

    const lastText = formatLocalDateTime(lastBackupAt);
    const lastPart = lastText ? t("backup.lastPart", { time: lastText }) : "";

    showToast(t("backup.stale", { days, lastPart }), TOAST_TYPES.WARNING);

    return { reminded: true, reason: "interval-elapsed" };
  }

  return { reminded: false, reason: "recent-backup" };
}

/* --------------------------------------------------------------------------
   6. 除錯輔助
   -------------------------------------------------------------------------- */

/**
 * 取得目前備份提醒狀態（供除錯或未來 UI 顯示）。
 *
 * @returns {{
 *   enabled: boolean,
 *   lastBackupAt: string | null,
 *   intervalDays: number,
 *   remindedThisSession: boolean
 * }}
 */
export function getBackupReminderStatus() {
  return {
    enabled: BACKUP_REMINDER_ENABLED,
    lastBackupAt: getLastBackupAt(),
    intervalDays: getBackupIntervalDays(),
    remindedThisSession,
  };
}
