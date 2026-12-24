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
import { showToast } from "./ui/toast.js";
import { confirmDialog } from "./ui/confirmDialog.js";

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
    showToast("載入資料失敗，請重新整理頁面。", "error");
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
      emptyEl.textContent = "沒有符合篩選條件的漫畫。";
    } else if (state.items.length === 0) {
      emptyEl.textContent =
        "尚無漫畫紀錄，點擊「新增漫畫」開始建立你的清單。";
    } else {
      emptyEl.textContent = "目前沒有可顯示的漫畫。";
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

  if (btnAdd) {
    btnAdd.addEventListener("click", () => handleAdd());
  }

  if (btnExport) {
    btnExport.addEventListener("click", () => handleExport());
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
          showToast("匯入失敗，請確認檔案格式。", "error");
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
    showToast("找不到該筆紀錄。", "error");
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
    showToast(validation.errors[0] || "資料驗證失敗。", "error");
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
      showToast("已更新漫畫紀錄。", "success");
    } else {
      const created = createManga(data);
      await db.addManga(created);
      state.items.push(created);
      showToast("已新增漫畫紀錄。", "success");
    }

    closeForm();
    render();
    return true;
  } catch (err) {
    console.error("[app] 儲存失敗：", err);
    showToast("儲存失敗，請稍後再試。", "error");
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
    title: "刪除漫畫紀錄",
    message: `確定要刪除「${item.title}」嗎？此操作無法復原。`,
    confirmText: "刪除",
    cancelText: "取消",
    danger: true,
  });

  if (!ok) {
    return;
  }

  try {
    await db.deleteManga(id);
    state.items = state.items.filter((i) => i.id !== id);
    render();
    showToast("已刪除漫畫紀錄。", "success");
  } catch (err) {
    console.error("[app] 刪除失敗：", err);
    showToast("刪除失敗，請稍後再試。", "error");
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
    showToast(
      updated.favorite ? "已加入收藏。" : "已取消收藏。",
      "success"
    );
  } catch (err) {
    console.error("[app] 收藏切換失敗：", err);
    showToast("無法更新收藏狀態，請稍後再試。", "error");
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
   10. 匯出
   -------------------------------------------------------------------------- */

async function handleExport() {
  try {
    const items = state.items.length > 0 ? state.items : await db.getAllManga();
    await exportToJson(items);
    markBackupDone();
    showToast("已匯出 JSON 備份。", "success");
  } catch (err) {
    console.error("[app] 匯出失敗：", err);
    showToast("匯出失敗，請稍後再試。", "error");
  }
}

/* --------------------------------------------------------------------------
   11. 匯入
   -------------------------------------------------------------------------- */

async function handleImportFile(file) {
  if (state.importing) {
    return;
  }

  state.importing = true;

  try {
    const result = await importFromFile(file);

    if (!result || !Array.isArray(result.items) || result.items.length === 0) {
      showToast("檔案中沒有可匯入的紀錄。", "warning");
      return;
    }

    const count = result.items.length;

    // 第一次確認：是否繼續
    const proceed = await confirmDialog({
      title: "匯入 JSON",
      message: `檔案包含 ${count} 筆紀錄，要繼續匯入嗎？`,
      confirmText: "繼續",
      cancelText: "取消",
    });

    if (!proceed) {
      return;
    }

    // 第二次確認：覆蓋或合併
    const overwrite = await confirmDialog({
      title: "匯入方式",
      message:
        `共 ${count} 筆紀錄。\n\n` +
        "按「覆蓋匯入」會清空現有資料後寫入；\n" +
        "按「合併匯入」會保留現有資料，並以 id 為準更新。",
      confirmText: "覆蓋匯入",
      cancelText: "合併匯入",
      danger: true,
    });

    let summary;

    if (overwrite) {
      await db.replaceAllManga(result.items);
      summary = `已覆蓋匯入 ${count} 筆紀錄。`;
    } else {
      const merged = await db.mergeManga(result.items);
      summary = `已合併匯入：新增 ${merged.added} 筆，更新 ${merged.updated} 筆。`;
    }

    await reloadAndRender();
    showToast(summary, "success");
  } catch (err) {
    console.error("[app] 匯入失敗：", err);
    showToast("匯入失敗，請確認檔案格式是否正確。", "error");
  } finally {
    state.importing = false;
  }
}
