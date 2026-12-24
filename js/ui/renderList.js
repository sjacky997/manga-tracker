/* ==========================================================================
   renderList.js
   列表渲染：依五十音分組輸出漫畫卡片與操作按鈕
   只負責呈現與事件回報，不直接讀寫 IndexedDB
   依賴：constants.js、utils/dom.js
   ========================================================================== */

import { STATUS_BADGE_CLASS } from "../constants.js";
import { $, createElement, clear, delegate } from "../utils/dom.js";

/* --------------------------------------------------------------------------
   1. 常數
   -------------------------------------------------------------------------- */

/** 卡片操作按鈕的 data-action 取值 */
const ACTION = Object.freeze({
  EDIT: "edit",
  DELETE: "delete",
  FAVORITE: "favorite",
});

/* --------------------------------------------------------------------------
   2. 徽章輔助
   -------------------------------------------------------------------------- */

/**
 * 建立一個徽章元素。
 * @param {string} text 顯示文字
 * @param {string} className 額外徽章 class
 * @returns {HTMLElement|null}
 */
function makeBadge(text, className) {
  const value = (text || "").trim();
  if (!value) {
    return null;
  }
  return createElement("span", {
    className: ["badge", className].filter(Boolean),
    text: value,
  });
}

/**
 * 組合一筆紀錄的所有徽章。
 * @param {object} item
 * @returns {Array<HTMLElement>}
 */
function buildBadges(item) {
  const badges = [];

  const statusClass = STATUS_BADGE_CLASS[item.status];
  const statusBadge = makeBadge(item.status, statusClass);
  if (statusBadge) {
    badges.push(statusBadge);
  }

  const categoryBadge = makeBadge(item.category, "badge--category");
  if (categoryBadge) {
    badges.push(categoryBadge);
  }

  const genres = Array.isArray(item.genres) ? item.genres : [];
  for (const genre of genres) {
    const genreBadge = makeBadge(genre, "badge--genre");
    if (genreBadge) {
      badges.push(genreBadge);
    }
  }

  const formatBadge = makeBadge(item.format, "badge--format");
  if (formatBadge) {
    badges.push(formatBadge);
  }

  const regionBadge = makeBadge(item.region, "badge--region");
  if (regionBadge) {
    badges.push(regionBadge);
  }

  return badges;
}

/**
 * 建立明細欄位（作者／出版社）。
 * @param {string} label
 * @param {string} value
 * @returns {HTMLElement|null}
 */
function makeDetail(label, value) {
  const v = (value || "").trim();
  if (!v) {
    return null;
  }
  const dt = createElement("dt", { text: label });
  const dd = createElement("dd", { text: v });
  return createElement("div", {
    className: "manga-card__detail",
    children: [dt, dd],
  });
}

/**
 * 組裝話數進度區塊。
 * @param {object} item
 * @returns {HTMLElement|null}
 */
function buildChapters(item) {
  const read = Number.isFinite(item.readChapters) ? item.readChapters : null;
  const total = Number.isFinite(item.totalChapters) ? item.totalChapters : null;

  if (read == null && total == null) {
    return null;
  }

  const text = `已看 ${read ?? "—"} / 總 ${total ?? "—"}`;
  const wrap = createElement("div", { className: "manga-card__chapters" });
  wrap.textContent = text;

  if (total != null && total > 0) {
    const progress = createElement("div", { className: "manga-card__progress" });
    const bar = createElement("div", { className: "manga-card__progress-bar" });
    const pct = Math.min(100, Math.max(0, Math.round(((read ?? 0) / total) * 100)));
    bar.style.width = `${pct}%`;
    progress.appendChild(bar);
    wrap.appendChild(progress);
  }

  return wrap;
}

/* --------------------------------------------------------------------------
   3. 卡片組裝
   -------------------------------------------------------------------------- */

/**
 * 建立單張漫畫卡片。
 * @param {object} item 漫畫紀錄
 * @returns {HTMLElement}
 */
function buildCard(item) {
  const card = createElement("article", {
    className: ["manga-card", item.favorite ? "manga-card--favorite" : ""].filter(Boolean),
    dataset: { id: item.id },
  });

  /* 標題列：標題＋假名＋星形收藏 */
  const titleBox = createElement("div");
  const titleEl = createElement("h3", {
    className: "manga-card__title",
    text: item.title || "（無標題）",
  });
  titleBox.appendChild(titleEl);

  if ((item.kana || "").trim()) {
    const kanaEl = createElement("span", {
      className: "manga-card__kana",
      text: item.kana,
    });
    titleBox.appendChild(kanaEl);
  }

  const starBtn = createElement("button", {
    type: "button",
    className: "star-btn",
    attrs: {
      "aria-pressed": item.favorite ? "true" : "false",
      "aria-label": "切換收藏",
    },
    dataset: { action: ACTION.FAVORITE },
  });

  const header = createElement("div", {
    className: "manga-card__header",
    children: [titleBox, starBtn],
  });

  /* 徽章列 */
  const meta = createElement("div", { className: "manga-card__meta" });
  const badges = buildBadges(item);
  for (const badge of badges) {
    meta.appendChild(badge);
  }

  /* 明細（作者／出版社） */
  const details = createElement("dl", { className: "manga-card__details" });
  const authorDetail = makeDetail("作者", item.author);
  const publisherDetail = makeDetail("出版社", item.publisher);
  if (authorDetail) details.appendChild(authorDetail);
  if (publisherDetail) details.appendChild(publisherDetail);

  const chapters = buildChapters(item);

  const note = (item.note || "").trim();
  const noteEl = note
    ? createElement("p", { className: "manga-card__note", text: note })
    : null;

  /* 操作列 */
  const editBtn = createElement("button", {
    type: "button",
    className: "btn",
    dataset: { action: ACTION.EDIT },
    text: "編輯",
  });
  const deleteBtn = createElement("button", {
    type: "button",
    className: "btn",
    dataset: { action: ACTION.DELETE },
    text: "刪除",
  });
  const actions = createElement("div", {
    className: "manga-card__actions",
    children: [editBtn, deleteBtn],
  });

  card.appendChild(header);
  if (meta.childElementCount > 0) card.appendChild(meta);
  if (details.childElementCount > 0) card.appendChild(details);
  if (chapters) card.appendChild(chapters);
  if (noteEl) card.appendChild(noteEl);
  card.appendChild(actions);

  return card;
}

/**
 * 建立單一分組區塊。
 * @param {{ row: string, items: Array<object>, count: number }} group
 * @returns {HTMLElement}
 */
function buildGroup(group) {
  const section = createElement("section", { className: "group-section" });

  const header = createElement("header", { className: "group-header" });
  const title = createElement("h2", {
    className: "group-title",
    text: group.row || "其他",
  });
  const count = createElement("span", {
    className: "group-count",
    text: `${group.items.length} 筆`,
  });
  header.appendChild(title);
  header.appendChild(count);
  section.appendChild(header);

  for (const item of group.items) {
    section.appendChild(buildCard(item));
  }

  return section;
}

/* --------------------------------------------------------------------------
   4. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 渲染分組列表。
 *
 * @param {HTMLElement} container 列表容器（#manga-list）
 * @param {Array<{ row: string, items: Array<object>, count: number }>} groups
 * @param {{ onEdit?: Function, onDelete?: Function, onToggleFavorite?: Function }} callbacks
 */
export function renderList(container, groups, callbacks = {}) {
  if (!container) {
    return;
  }
  clear(container);

  if (!Array.isArray(groups) || groups.length === 0) {
    return;
  }

  for (const group of groups) {
    if (!group || !Array.isArray(group.items) || group.items.length === 0) {
      continue;
    }
    container.appendChild(buildGroup(group));
  }

  // 事件委派：依 data-action 與資料 id 回呼
  delegate(container, "click", "[data-action]", (event, target) => {
    const card = target.closest(".manga-card");
    if (!card || !card.dataset.id) {
      return;
    }
    const id = card.dataset.id;
    const action = target.dataset.action;

    if (action === ACTION.EDIT && callbacks.onEdit) {
      callbacks.onEdit(id);
    } else if (action === ACTION.DELETE && callbacks.onDelete) {
      callbacks.onDelete(id);
    } else if (action === ACTION.FAVORITE && callbacks.onToggleFavorite) {
      callbacks.onToggleFavorite(id);
    }
  });
}

export default { renderList };
