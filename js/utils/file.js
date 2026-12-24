/* ==========================================================================
   file.js
   檔案工具：下載 Blob、下載文字／JSON、讀取檔案、開啟檔案選擇器、
   File System Access API 可選支援
   瀏覽器 DOM 模組，不依賴其他應用模組
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. 下載
   -------------------------------------------------------------------------- */

/**
 * 觸發瀏覽器下載 Blob。
 *
 * 以 <a download> 方式觸發，並延遲 revokeObjectURL，
 * 避免 Safari 在點擊後立即撤銷造成下載失敗。
 *
 * @param {Blob} blob
 * @param {string} filename
 */
export function downloadBlob(blob, filename) {
  if (!(blob instanceof Blob)) {
    throw new TypeError("downloadBlob: 第一個參數必須是 Blob。");
  }

  const name = sanitizeFilename(filename || "download");

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  a.style.display = "none";

  document.body.appendChild(a);

  try {
    a.click();
  } finally {
    a.remove();

    // Safari 需要稍後再 revoke，避免下載尚未開始就被撤銷
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch (err) {
        // 忽略
      }
    }, 1000);
  }
}

/**
 * 下載文字檔案。
 *
 * @param {string} text
 * @param {string} filename
 * @param {string} [mime="text/plain;charset=utf-8"]
 */
export function downloadText(text, filename, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([text == null ? "" : String(text)], { type: mime });
  downloadBlob(blob, filename);
}

/**
 * 下載 JSON 檔案（格式化，含縮排）。
 *
 * @param {unknown} data
 * @param {string} filename
 * @param {{ space?: number }} [options]
 */
export function downloadJson(data, filename, options = {}) {
  const { space = 2 } = options;

  let text;
  try {
    text = JSON.stringify(data, null, space);
  } catch (err) {
    throw new Error(`無法序列化 JSON：${err.message}`);
  }

  if (text == null) {
    throw new Error("無法序列化 JSON：結果為 undefined。");
  }

  const blob = new Blob([text], {
    type: "application/json;charset=utf-8",
  });

  downloadBlob(blob, filename);
}

/* --------------------------------------------------------------------------
   2. 讀取檔案
   -------------------------------------------------------------------------- */

/**
 * 以文字方式讀取 File／Blob。
 *
 * 優先使用 file.text()（現代瀏覽器），否則退回 FileReader。
 *
 * @param {File | Blob} file
 * @returns {Promise<string>}
 */
export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    if (!file || !(file instanceof Blob)) {
      reject(new TypeError("readFileAsText: 參數必須是 File 或 Blob。"));
      return;
    }

    if (typeof file.text === "function") {
      file
        .text()
        .then((text) => resolve(text))
        .catch((err) => reject(err));
      return;
    }

    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => {
      reject(reader.error || new Error("讀取檔案失敗。"));
    };
    reader.onabort = () => reject(new Error("讀取檔案已中止。"));

    reader.readAsText(file, "utf-8");
  });
}

/**
 * 讀取檔案並解析為 JSON。
 *
 * 會先去除 UTF-8 BOM，再 JSON.parse；失敗時拋出含原始訊息的 Error。
 *
 * @param {File | Blob} file
 * @returns {Promise<unknown>}
 */
export async function readFileAsJson(file) {
  const text = await readFileAsText(file);
  return parseJsonText(text);
}

/**
 * 將文字解析為 JSON，處理 BOM 與空白。
 *
 * @param {string} text
 * @returns {unknown}
 */
export function parseJsonText(text) {
  let str = text == null ? "" : String(text);

  // 去除 UTF-8 BOM
  if (str.charCodeAt(0) === 0xfeff) {
    str = str.slice(1);
  }

  str = str.trim();

  if (!str) {
    throw new Error("檔案內容為空。");
  }

  try {
    return JSON.parse(str);
  } catch (err) {
    throw new Error(`JSON 解析失敗：${err.message}`);
  }
}

/* --------------------------------------------------------------------------
   3. 檔案選擇器
   -------------------------------------------------------------------------- */

/**
 * 開啟系統檔案選擇器，回傳使用者選取的 File；取消時回傳 null。
 *
 * @param {{
 *   accept?: string,
 *   multiple?: boolean,
 *   capture?: string
 * }} [options]
 * @returns {Promise<File | null>}
 */
export function pickFile(options = {}) {
  const { accept = "", multiple = false, capture } = options;

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";

    if (accept) {
      input.accept = accept;
    }
    if (multiple) {
      input.multiple = true;
    }
    if (capture) {
      input.setAttribute("capture", capture);
    }

    input.style.position = "fixed";
    input.style.left = "-9999px";
    input.style.opacity = "0";

    let settled = false;

    const finish = (file) => {
      if (settled) {
        return;
      }
      settled = true;
      input.remove();
      resolve(file);
    };

    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      finish(file || null);
    });

    // 使用者取消時不一定會觸發 change；以 window focus 作為 fallback
    const onFocus = () => {
      window.setTimeout(() => {
        if (!settled) {
          const file = input.files && input.files[0];
          finish(file || null);
        }
      }, 300);
    };

    window.addEventListener("focus", onFocus, { once: true });

    document.body.appendChild(input);
    input.click();
  });
}

/**
 * 開啟系統檔案選擇器，回傳多個 File 陣列；取消時回傳空陣列。
 *
 * @param {{ accept?: string }} [options]
 * @returns {Promise<Array<File>>}
 */
export function pickFiles(options = {}) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;

    if (options.accept) {
      input.accept = options.accept;
    }

    input.style.position = "fixed";
    input.style.left = "-9999px";
    input.style.opacity = "0";

    let settled = false;

    const finish = (files) => {
      if (settled) {
        return;
      }
      settled = true;
      input.remove();
      resolve(files);
    };

    input.addEventListener("change", () => {
      const files = input.files ? Array.from(input.files) : [];
      finish(files);
    });

    const onFocus = () => {
      window.setTimeout(() => {
        if (!settled) {
          const files = input.files ? Array.from(input.files) : [];
          finish(files);
        }
      }, 300);
    };

    window.addEventListener("focus", onFocus, { once: true });

    document.body.appendChild(input);
    input.click();
  });
}

/* --------------------------------------------------------------------------
   4. 檔案資訊與檔名輔助
   -------------------------------------------------------------------------- */

/**
 * 判斷檔案是否為 JSON（以 MIME 或副檔名判斷）。
 *
 * @param {File | null | undefined} file
 * @returns {boolean}
 */
export function isJsonFile(file) {
  if (!file) {
    return false;
  }

  const type = (file.type || "").toLowerCase();
  if (
    type === "application/json" ||
    type === "text/json" ||
    type === "application/manifest+json"
  ) {
    return true;
  }

  const name = (file.name || "").toLowerCase();
  return name.endsWith(".json") || name.endsWith(".webmanifest");
}

/**
 * 格式化檔案大小為可讀字串。
 *
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const rounded = unitIndex === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[unitIndex]}`;
}

/**
 * 取得不含副檔名的檔名。
 *
 * @param {string} filename
 * @returns {string}
 */
export function stripExtension(filename) {
  if (!filename) {
    return "";
  }
  const name = String(filename);
  const idx = name.lastIndexOf(".");
  if (idx <= 0) {
    return name;
  }
  return name.slice(0, idx);
}

/**
 * 取得副檔名（小寫，含點）。
 *
 * @param {string} filename
 * @returns {string}
 */
export function getExtension(filename) {
  if (!filename) {
    return "";
  }
  const name = String(filename);
  const idx = name.lastIndexOf(".");
  if (idx < 0 || idx === name.length - 1) {
    return "";
  }
  return name.slice(idx).toLowerCase();
}

/**
 * 清理檔名：移除不允許的字元、控制字元與路徑分隔符。
 *
 * @param {string} filename
 * @param {string} [fallback="file"]
 * @returns {string}
 */
export function sanitizeFilename(filename, fallback = "file") {
  if (!filename) {
    return fallback;
  }

  let name = String(filename);

  // 移除控制字元與路徑分隔符
  name = name.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_");

  // 移除前後空白與點
  name = name.replace(/^[\s.]+|[\s.]+$/g, "");

  // 避免 Windows 保留名稱
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
  if (reserved.test(name)) {
    name = `_${name}`;
  }

  if (!name) {
    return fallback;
  }

  // 限制長度，避免某些檔案系統上限
  if (name.length > 200) {
    const ext = getExtension(name);
    const base = name.slice(0, 200 - ext.length);
    name = base + ext;
  }

  return name;
}

/* --------------------------------------------------------------------------
   5. File System Access API（可選）
   -------------------------------------------------------------------------- */

/**
 * 判斷瀏覽器是否支援 File System Access API 的儲存選擇器。
 *
 * @returns {boolean}
 */
export function supportsFileSystemAccess() {
  return (
    typeof window !== "undefined" &&
    typeof window.showSaveFilePicker === "function"
  );
}

/**
 * 以 File System Access API 儲存文字檔案；不支援時退回 downloadText。
 * 使用者取消時回傳 { ok: false, canceled: true }。
 *
 * @param {string} text
 * @param {{
 *   suggestedName?: string,
 *   types?: Array<{ description: string, accept: Record<string, string[]> }>,
 *   mime?: string
 * }} [options]
 * @returns {Promise<{ ok: boolean, canceled?: boolean, error?: Error }>}
 */
export async function saveTextWithPicker(text, options = {}) {
  const {
    suggestedName = "download.txt",
    types,
    mime = "text/plain;charset=utf-8",
  } = options;

  if (!supportsFileSystemAccess()) {
    downloadText(text, suggestedName, mime);
    return { ok: true };
  }

  try {
    const pickerOptions = {
      suggestedName: sanitizeFilename(suggestedName),
    };

    if (Array.isArray(types) && types.length > 0) {
      pickerOptions.types = types;
    }

    const handle = await window.showSaveFilePicker(pickerOptions);
    const writable = await handle.createWritable();

    try {
      await writable.write(text == null ? "" : String(text));
    } finally {
      await writable.close();
    }

    return { ok: true };
  } catch (err) {
    if (err && (err.name === "AbortError" || err.code === 20)) {
      return { ok: false, canceled: true };
    }
    return {
      ok: false,
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}

/**
 * 以 File System Access API 儲存 JSON；不支援時退回 downloadJson。
 *
 * @param {unknown} data
 * @param {{
 *   suggestedName?: string,
 *   space?: number
 * }} [options]
 * @returns {Promise<{ ok: boolean, canceled?: boolean, error?: Error }>}
 */
export async function saveJsonWithPicker(data, options = {}) {
  const { suggestedName = "backup.json", space = 2 } = options;

  let text;
  try {
    text = JSON.stringify(data, null, space);
  } catch (err) {
    return {
      ok: false,
      error: new Error(`無法序列化 JSON：${err.message}`),
    };
  }

  if (text == null) {
    return {
      ok: false,
      error: new Error("無法序列化 JSON：結果為 undefined。"),
    };
  }

  return saveTextWithPicker(text, {
    suggestedName,
    mime: "application/json;charset=utf-8",
    types: [
      {
        description: "JSON 檔案",
        accept: { "application/json": [".json"] },
      },
    ],
  });
}
