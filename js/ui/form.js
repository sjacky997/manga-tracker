/* ==========================================================================
   form.js
   表單 UI：新增/編輯漫畫表單、欄位填寫與讀取、假名排序鍵提示、提交處理
   依賴 validation.js（validateManga）與 kana.js（getKanaRow、OTHER_ROW）
   ========================================================================== */

import { validateManga } from "../validation.js";
import { getKanaRow, OTHER_ROW } from "../kana.js";
import { t, labelForRow } from "../i18n.js";

/* --------------------------------------------------------------------------
   1. 模組狀態
   -------------------------------------------------------------------------- */

let initialized = false;
let dialogEl = null;
let formEl = null;
let titleEl = null;
let errorEl = null;
let kanaHintEl = null;
let submitEl = null;
let cancelEl = null;
let closeEl = null;

/** @type {((data: object) => boolean | Promise<boolean>) | null} */
let currentOnSubmit = null;

let submitting = false;

/* --------------------------------------------------------------------------
   2. 初始化（延遲執行，確保 DOM 已就緒）
   -------------------------------------------------------------------------- */

function ensureInit() {
  if (initialized) {
    return;
  }
  initialized = true;

  dialogEl = document.getElementById("manga-form-dialog");
  formEl = document.getElementById("manga-form");
  titleEl = document.getElementById("form-title");
  errorEl = document.getElementById("form-error");
  submitEl = document.getElementById("btn-form-submit");
  cancelEl = document.getElementById("btn-form-cancel");
  closeEl = document.getElementById("btn-form-close");

  if (!dialogEl || !formEl) {
    console.warn("[form] 找不到表單對話框元素。");
    return;
  }

  // kana 欄位的提示元素
  const kanaInput = formEl.elements.kana;
  if (kanaInput) {
    if (kanaInput.parentElement) {
      kanaHintEl = kanaInput.parentElement.querySelector(".form-hint");
    }
    kanaInput.addEventListener("input", updateKanaHint);
  }

  formEl.addEventListener("submit", handleSubmit);

  if (cancelEl) {
    cancelEl.addEventListener("click", closeForm);
  }
  if (closeEl) {
    closeEl.addEventListener("click", closeForm);
  }

  // 對話框關閉時清理狀態（Escape、X、取消按鈕皆會觸發 close 事件）
  dialogEl.addEventListener("close", resetState);
}

/* --------------------------------------------------------------------------
   3. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 開啟表單。
 *
 * @param {{
 *   mode?: "create" | "edit",
 *   record?: object | null,
 *   onSubmit?: (data: object) => boolean | Promise<boolean>
 * }} [options]
 *
 * - mode 為 "edit" 時填入 record 的欄位；"create" 時清空表單。
 * - onSubmit 由 app.js 傳入：回傳 false 代表不關閉表單（例如儲存失敗）；
 *   回傳 true 或 undefined 代表成功。
 */
export function openForm({ mode = "create", record = null, onSubmit } = {}) {
  ensureInit();

  if (!dialogEl || !formEl) {
    console.warn("[form] 無法開啟表單：對話框元素不存在。");
    return;
  }

  currentOnSubmit = typeof onSubmit === "function" ? onSubmit : null;
  submitting = false;

  setTitle(mode === "edit" ? t("form.editTitle") : t("form.createTitle"));
  setError("");
  fillForm(record);
  updateKanaHint();

  if (submitEl) {
    submitEl.disabled = false;
  }

  if (typeof dialogEl.showModal === "function") {
    if (!dialogEl.open) {
      dialogEl.showModal();
    }
  } else {
    dialogEl.setAttribute("open", "");
  }

  const titleInput = formEl.elements.title;
  if (titleInput && typeof titleInput.focus === "function") {
    window.setTimeout(() => titleInput.focus(), 0);
  }
}

/**
 * 關閉表單並重置狀態。
 * 可由 X 按鈕、取消按鈕、Escape 或 app.js 成功儲存後呼叫。
 */
export function closeForm() {
  if (!dialogEl) {
    return;
  }

  if (dialogEl.open) {
    if (typeof dialogEl.close === "function") {
      dialogEl.close();
    } else {
      dialogEl.removeAttribute("open");
    }
  }

  resetState();
}

/* --------------------------------------------------------------------------
   4. 表單填寫與讀取
   -------------------------------------------------------------------------- */

function fillForm(record) {
  const r = record && typeof record === "object" ? record : {};

  formEl.elements.id.value = r.id || "";
  formEl.elements.title.value = r.title || "";
  formEl.elements.kana.value = r.kana || "";
  formEl.elements.readChapters.value =
    r.readChapters == null ? "" : String(r.readChapters);
  formEl.elements.totalChapters.value =
    r.totalChapters == null ? "" : String(r.totalChapters);
  formEl.elements.status.value = r.status || "未看";
  formEl.elements.category.value = r.category || "";
  formEl.elements.format.value = r.format || "";
  formEl.elements.region.value = r.region || "";
  formEl.elements.author.value = r.author || "";
  formEl.elements.writer.value = r.writer || "";
  formEl.elements.publisher.value = r.publisher || "";
  formEl.elements.favorite.checked = Boolean(r.favorite);
  formEl.elements.note.value = r.note || "";

  const genreSet = new Set(Array.isArray(r.genres) ? r.genres : []);
  const genreInputs = formEl.querySelectorAll('input[name="genres"]');
  genreInputs.forEach((input) => {
    input.checked = genreSet.has(input.value);
  });
}

function readFormData() {
  const fd = new FormData(formEl);

  const genres = fd
    .getAll("genres")
    .map((v) => String(v).trim())
    .filter(Boolean);

  const idRaw = fd.get("id");
  const id =
    typeof idRaw === "string" && idRaw.trim() ? idRaw.trim() : undefined;

  const readRaw = fd.get("readChapters");
  const totalRaw = fd.get("totalChapters");

  return {
    id,
    title: String(fd.get("title") || ""),
    kana: String(fd.get("kana") || ""),
    readChapters: readRaw == null ? "" : String(readRaw),
    totalChapters: totalRaw == null ? "" : String(totalRaw),
    status: String(fd.get("status") || ""),
    category: String(fd.get("category") || ""),
    genres,
    format: String(fd.get("format") || ""),
    region: String(fd.get("region") || ""),
    author: String(fd.get("author") || ""),
    writer: String(fd.get("writer") || ""),
    publisher: String(fd.get("publisher") || ""),
    favorite: fd.get("favorite") === "on",
    note: String(fd.get("note") || ""),
  };
}

/* --------------------------------------------------------------------------
   5. 提示與錯誤
   -------------------------------------------------------------------------- */

function setTitle(text) {
  if (!titleEl) {
    return;
  }
  titleEl.textContent = text || "";
}

function setError(text) {
  if (!errorEl) {
    return;
  }
  if (!text) {
    errorEl.hidden = true;
    errorEl.textContent = "";
  } else {
    errorEl.hidden = false;
    errorEl.textContent = text;
  }
}

function updateKanaHint() {
  if (!kanaHintEl || !formEl) {
    return;
  }

  const kanaInput = formEl.elements.kana;
  if (!kanaInput) {
    return;
  }

  const value = String(kanaInput.value || "").trim();
  const defaultText = t("form.kanaHint");

  if (!value) {
    kanaHintEl.textContent = defaultText;
    return;
  }

  const row = getKanaRow(value);
  if (row === OTHER_ROW) {
    kanaHintEl.textContent = t("form.kanaUnknown");
  } else {
    kanaHintEl.textContent = t("form.kanaDetected", { row: labelForRow(row) });
  }
}

/* --------------------------------------------------------------------------
   6. 提交處理
   -------------------------------------------------------------------------- */

async function handleSubmit(event) {
  event.preventDefault();

  if (submitting) {
    return;
  }

  const data = readFormData();
  const validation = validateManga(data);

  if (!validation.valid) {
    const msg = validation.errors[0] || t("form.invalid");
    setError(msg);
    return;
  }

  setError("");

  const onSubmit = currentOnSubmit;
  if (!onSubmit) {
    closeForm();
    return;
  }

  submitting = true;
  if (submitEl) {
    submitEl.disabled = true;
  }

  try {
    const result = await onSubmit(data);

    if (result === false) {
      // 由 onSubmit 負責顯示錯誤（例如 app.js 的 Toast）；保持表單開啟
      return;
    }

    // 成功：app.js 可能已呼叫 closeForm()；若尚未關閉，這裡補上
    if (dialogEl && dialogEl.open) {
      closeForm();
    }
  } catch (err) {
    console.error("[form] 提交失敗：", err);
    setError(t("form.saveFailed"));
  } finally {
    submitting = false;
    if (submitEl) {
      submitEl.disabled = false;
    }
  }
}

/* --------------------------------------------------------------------------
   7. 狀態重置
   -------------------------------------------------------------------------- */

function resetState() {
  currentOnSubmit = null;
  submitting = false;
  setError("");

  if (submitEl) {
    submitEl.disabled = false;
  }
}
