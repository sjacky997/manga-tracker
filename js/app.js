/* ==========================================================================
   app.js
   應用協調層：管理載入狀態、篩選狀態、渲染流程、CRUD 協調、
   匯出匯入流程、備份提醒
   不直接操作 IndexedDB 細節（交由 db.js）
   不直接寫入卡片 HTML（交由 ui/renderList.js）
   ========================================================================== */

import * as db from "./db.js";
import { createManga, updateManga } from "./models.js";
import { validateManga } from "./validation.js";
import { groupByKanaRow } from "./sort.js";
import {
  createDefaultFilters,
  applyFilters,
  hasActiveFilters,
} from "./filters.js";

import { renderList } from "./ui/renderList.js";
import { openForm, closeForm } from "./ui/form.js";
import {
  initFiltersUI,
  getFiltersFromUI,
  resetFiltersUI,
  setFilterSummary,
} from "./ui/filtersUI.js";
import { showToast } from "./ui/statusLine.js";
import { confirmDialog } from "./ui/confirmDialog.js";
import { t } from "./i18n.js";

import { exportToJson } from "./io/exportJson.js";
import { importFromFile } from "./io/importJson.js";
import { maybeRemindBackup, markBackupDone } from "./io/backupReminder.js";

import { $ } from "./utils/dom.js";

/* --------------------------------------------------------------------------
   1. 應用狀態
   -------------------------------------------------------------------------- */

const state = {
  /** @type {Array<object>} 全部漫畫紀錄 */
  items: [],
  /** @type {object} 目前篩選條件 */
  filters: createDefaultFilters(),
  /** @type {boolean} 是否正在載入 */
  loading: false,
  /** @type {boolean} 是否正在處理匯入（避免重複觸發） */
  importing: false,
};

/* --------------------------------------------------------------------------
   2. 初始化
   -------------------------------------------------------------------------- */

export async function init() {
  bindGlobalEvents();
  initFiltersUI({
    onChange: handleFilterChange,
    onReset: handleFilterReset,
  });


  await loadAll();
  render();

  // 備份提醒：不阻塞渲染
  maybeRemindBackup().catch((err) => {
    console.warn("[app] 備份提醒失敗：", err);
  });
}

/* --------------------------------------------------------------------------
   3. 資料載入
   -------------------------------------------------------------------------- */

async function loadAll() {
  state.loading = true;
  try {
    const items = await db.getAllManga();
    state.items = Array.isArray(items) ? items : [];
  } catch (err) {
    console.error("[app] 載入資料失敗：", err);
    showToast(t("msg.loadFailed"), "error");
    state.items = [];
  } finally {
    state.loading = false;
  }
}

async function reloadAndRender() {
  await loadAll();
  render();
}

/* --------------------------------------------------------------------------
   4. 渲染
   -------------------------------------------------------------------------- */

function render() {
  const listEl = $("#manga-list");
  const emptyEl = $("#empty-state");

  if (!listEl || !emptyEl) {
    console.warn("[app] 找不到列表容器。");
    return;
  }

  const filtered = applyFilters(state.items, state.filters);
  const groups = groupByKanaRow(filtered);

  if (filtered.length === 0) {
    listEl.innerHTML = "";
    emptyEl.hidden = false;

    if (hasActiveFilters(state.filters) && state.items.length > 0) {
      emptyEl.textContent = t("empty.noMatch");
    } else if (state.items.length === 0) {
      emptyEl.textContent = t("empty.noRecords");
    } else {
      emptyEl.textContent = t("empty.none");
    }
  } else {
    emptyEl.hidden = true;
    renderList(listEl, groups, {
      onEdit: handleEdit,
      onDelete: handleDelete,
      onToggleFavorite: handleToggleFavorite,
    });
  }

  setFilterSummary({
    filteredCount: filtered.length,
    totalCount: state.items.length,
    active: hasActiveFilters(state.filters),
  });

}

/* --------------------------------------------------------------------------
   5. 全域事件綁定
   -------------------------------------------------------------------------- */

function bindGlobalEvents() {
  const btnAdd = $("#btn-add");
  const btnExport = $("#btn-export");
  const btnImport = $("#btn-import");
  const inputImport = $("#input-import");
  const btnClearAll = $("#btn-clear-all");

  if (btnAdd) {
    btnAdd.addEventListener("click", () => handleAdd());
  }

  if (btnExport) {
    btnExport.addEventListener("click", () => handleExport());
  }

  if (btnClearAll) {
    btnClearAll.addEventListener("click", () => handleClearAll());
  }

  if (btnImport && inputImport) {
    btnImport.addEventListener("click", () => {
      inputImport.value = "";
      inputImport.click();
    });

    inputImport.addEventListener("change", () => {
      const file = inputImport.files && inputImport.files[0];
      if (file) {
        handleImportFile(file).catch((err) => {
          console.error("[app] 匯入失敗：", err);
          showToast(t("msg.importFailedShort"), "error");
        });
      }
      inputImport.value = "";
    });
  }
}

/* --------------------------------------------------------------------------
   6. 篩選事件
   -------------------------------------------------------------------------- */

function handleFilterChange() {
  state.filters = getFiltersFromUI();
  render();
}

function handleFilterReset() {
  resetFiltersUI();
  state.filters = createDefaultFilters();
  render();
}

/* --------------------------------------------------------------------------
   7. 新增 / 編輯
   -------------------------------------------------------------------------- */

function handleAdd() {
  openForm({
    mode: "create",
    record: null,
    onSubmit: handleFormSubmit,
  });
}

function handleEdit(id) {
  const item = state.items.find((i) => i.id === id);
  if (!item) {
    showToast(t("msg.notFound"), "error");
    return;
  }

  openForm({
    mode: "edit",
    record: item,
    onSubmit: handleFormSubmit,
  });
}

async function handleFormSubmit(data) {
  const validation = validateManga(data);

  if (!validation.valid) {
    // 驗證錯誤由 form.js 顯示；此處僅提示
    showToast(validation.errors[0] || t("form.invalid"), "error");
    return false;
  }

  try {
    if (data.id) {
      const existing = state.items.find((i) => i.id === data.id);
      const updated = existing
        ? updateManga(existing, data)
        : createManga({ ...data, id: data.id });

      await db.putManga(updated);
      replaceLocalItem(updated);
      showToast(t("msg.updated"), "success");
    } else {
      const created = createManga(data);
      await db.addManga(created);
      state.items.push(created);
      showToast(t("msg.added"), "success");
    }

    closeForm();
    render();
    return true;
  } catch (err) {
    console.error("[app] 儲存失敗：", err);
    showToast(t("msg.saveFailed"), "error");
    return false;
  }
}

/* --------------------------------------------------------------------------
   8. 刪除
   -------------------------------------------------------------------------- */

async function handleDelete(id) {
  const item = state.items.find((i) => i.id === id);
  if (!item) {
    return;
  }

  const ok = await confirmDialog({
    title: t("msg.deleteTitle"),
    message: t("msg.deleteMessage", { title: item.title }),
    confirmText: t("msg.deleteConfirm"),
    cancelText: t("common.cancel"),
    danger: true,
  });

  if (!ok) {
    return;
  }

  try {
    await db.deleteManga(id);
    state.items = state.items.filter((i) => i.id !== id);
    render();
    showToast(t("msg.deleted"), "success");
  } catch (err) {
    console.error("[app] 刪除失敗：", err);
    showToast(t("msg.deleteFailed"), "error");
  }
}

/* --------------------------------------------------------------------------
   9. 收藏切換
   -------------------------------------------------------------------------- */

async function handleToggleFavorite(id) {
  const item = state.items.find((i) => i.id === id);
  if (!item) {
    return;
  }

  const updated = updateManga(item, { favorite: !item.favorite });

  try {
    await db.putManga(updated);
    replaceLocalItem(updated);
    render();
    showToast(t(updated.favorite ? "msg.favAdded" : "msg.favRemoved"), "success");
  } catch (err) {
    console.error("[app] 收藏切換失敗：", err);
    showToast(t("msg.favFailed"), "error");
  }
}

function replaceLocalItem(updated) {
  const idx = state.items.findIndex((i) => i.id === updated.id);
  if (idx >= 0) {
    state.items[idx] = updated;
  } else {
    state.items.push(updated);
  }
}

/* --------------------------------------------------------------------------
   10. 清除全部紀錄
   -------------------------------------------------------------------------- */

/**
 * 清除全部漫畫紀錄。
 * 兩段確認：先提醒匯出備份，再要求最後確認，避免誤觸清空資料。
 */
async function handleClearAll() {
  if (state.loading) {
    return;
  }

  const count = state.items.length;

  if (count === 0) {
    showToast(t("msg.clearEmpty"), "warning");
    return;
  }

  // 第一段：提醒先備份
  const proceed = await confirmDialog({
    title: t("msg.clearTitle"),
    message: t("msg.clearMessage", { count }),
    confirmText: t("msg.clearProceed"),
    cancelText: t("common.cancel"),
  });

  if (!proceed) {
    return;
  }

  // 第二段：最後確認（破壞性操作）
  const finalOk = await confirmDialog({
    title: t("msg.clearFinalTitle"),
    message: t("msg.clearFinalMessage", { count }),
    confirmText: t("msg.clearConfirm"),
    cancelText: t("common.cancel"),
    danger: true,
  });

  if (!finalOk) {
    return;
  }

  try {
    await db.clearAllManga();
    state.items = [];
    render();
    showToast(t("msg.cleared", { count }), "success");
  } catch (err) {
    console.error("[app] 清除全部紀錄失敗：", err);
    showToast(t("msg.clearFailed"), "error");
  }
}

/* --------------------------------------------------------------------------
   11. 匯出
   -------------------------------------------------------------------------- */

async function handleExport() {
  try {
    const items = state.items.length > 0 ? state.items : await db.getAllManga();
    await exportToJson(items);
    markBackupDone();
    showToast(t("msg.exported"), "success");
  } catch (err) {
    console.error("[app] 匯出失敗：", err);
    showToast(t("msg.exportFailed"), "error");
  }
}

/* --------------------------------------------------------------------------
   12. 匯入
   -------------------------------------------------------------------------- */

async function handleImportFile(file) {
  if (state.importing) {
    return;
  }

  state.importing = true;

  try {
    const result = await importFromFile(file);

    if (!result || !Array.isArray(result.items) || result.items.length === 0) {
      showToast(t("msg.importEmpty"), "warning");
      return;
    }

    const count = result.items.length;

    // 第一次確認：是否繼續
    const proceed = await confirmDialog({
      title: t("msg.importTitle"),
      message: t("msg.importAsk", { count }),
      confirmText: t("msg.importProceed"),
      cancelText: t("common.cancel"),
    });

    if (!proceed) {
      return;
    }

    // 第二次確認：覆蓋或合併
    const overwrite = await confirmDialog({
      title: t("msg.importModeTitle"),
      message: t("msg.importModeMessage", { count }),
      confirmText: t("msg.importOverwrite"),
      cancelText: t("msg.importMerge"),
      danger: true,
    });

    let summary;

    if (overwrite) {
      await db.replaceAllManga(result.items);
      summary = t("msg.importOverwritten", { count });
    } else {
      const merged = await db.mergeManga(result.items);
      summary = t("msg.importMerged", {
        added: merged.added,
        updated: merged.updated,
      });
    }

    await reloadAndRender();
    showToast(summary, "success");
  } catch (err) {
    console.error("[app] 匯入失敗：", err);
    showToast(t("msg.importFailed"), "error");
  } finally {
    state.importing = false;
  }
}
