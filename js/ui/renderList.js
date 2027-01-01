/* ==========================================================================
   renderList.js
   列表渲染：依五十音分組輸出漫畫卡片與操作按鈕
   只負責呈現與事件回報，不直接讀寫 IndexedDB
   依賴：constants.js、utils/dom.js
   ========================================================================== */

import { STATUS_BADGE_CLASS } from "../constants.js";
import { $, createElement, clear, delegate } from "../utils/dom.js";
import { t, labelForEnum, labelForRow } from "../i18n.js";

/* --------------------------------------------------------------------------
   1. 常數
   -------------------------------------------------------------------------- */

/** 卡片操作按鈕的 data-action 取值 */
const ACTION = Object.freeze({
  EDIT: "edit",
  DELETE: "delete",
  FAVORITE: "favorite",
});

/**
 * 目前已綁定的容器（同一容器只綁一次點擊委派）。
 * 每次改版常見的錯誤：重新渲染時再 delegate 一次，
 * 導致點一下按鈕被呼叫 N 次（N = 已渲染次數），
 * 收藏會連點、提示訊息會一次噴一堆。
 */
const BOUND_CONTAINERS = new WeakSet();

/** 最新的回呼集合；委派處理器只讀這裡，不另外重新綁定 */
let activeCallbacks = {};

/**
 * 列表的點擊委派處理器。
 * @param {MouseEvent} event
 * @param {Element} target 符合 [data-action] 的元素
 */
function handleListClick(event, target) {
  const card = target.closest(".manga-card");
  if (!card || !card.dataset.id) {
    return;
  }

  const id = card.dataset.id;
  const action = target.dataset.action;

  if (action === ACTION.EDIT && activeCallbacks.onEdit) {
    activeCallbacks.onEdit(id);
  } else if (action === ACTION.DELETE && activeCallbacks.onDelete) {
    activeCallbacks.onDelete(id);
  } else if (action === ACTION.FAVORITE && activeCallbacks.onToggleFavorite) {
    activeCallbacks.onToggleFavorite(id);
  }
}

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
  const statusBadge = makeBadge(labelForEnum("status", item.status), statusClass);
  if (statusBadge) {
    badges.push(statusBadge);
  }

  const categoryBadge = makeBadge(labelForEnum("category", item.category), "badge--category");
  if (categoryBadge) {
    badges.push(categoryBadge);
  }

  const genres = Array.isArray(item.genres) ? item.genres : [];
  for (const genre of genres) {
    const genreBadge = makeBadge(labelForEnum("genre", genre), "badge--genre");
    if (genreBadge) {
      badges.push(genreBadge);
    }
  }

  const formatBadge = makeBadge(labelForEnum("format", item.format), "badge--format");
  if (formatBadge) {
    badges.push(formatBadge);
  }

  const regionBadge = makeBadge(labelForEnum("region", item.region), "badge--region");
  if (regionBadge) {
    badges.push(regionBadge);
  }

  return badges;
}

/**
 * 建立單行明細（作畫、原作／出版社）。
 * 標籤與值並排，方便在緊湊版面中與其他欄位共用一行。
 *
 * @param {string} label
 * @param {string} value
 * @returns {HTMLElement|null}
 */
function makeFact(label, value) {
  const v = (value || "").trim();
  if (!v) {
    return null;
  }
  return createElement("span", {
    className: "manga-card__fact",
    children: [
      createElement("span", { className: "manga-card__fact-label", text: label }),
      createElement("span", { className: "manga-card__fact-value", text: v }),
    ],
  });
}

/**
 * 組裝話數進度：左「已看／總」，右細進度條。
 * @param {object} item
 * @returns {HTMLElement|null}
 */
function buildChapters(item) {
  const read = Number.isFinite(item.readChapters) ? item.readChapters : null;
  const total = Number.isFinite(item.totalChapters) ? item.totalChapters : null;

  if (read == null && total == null) {
    return null;
  }

  const row = createElement("div", { className: "manga-card__progress-row" });
  row.appendChild(
    createElement("span", {
      className: "manga-card__chapters",
      text: t("list.chapters", {
        read: read ?? "—",
        total: total ?? "—",
      }),
    })
  );

  if (total != null && total > 0) {
    const progress = createElement("div", { className: "manga-card__progress" });
    const bar = createElement("div", { className: "manga-card__progress-bar" });
    const pct = Math.min(100, Math.max(0, Math.round(((read ?? 0) / total) * 100)));
    bar.style.width = `${pct}%`;
    progress.appendChild(bar);
    row.appendChild(progress);
  }

  return row;
}

/* --------------------------------------------------------------------------
   3. 卡片組裝
   -------------------------------------------------------------------------- */

/* 卡片右上角圖示（靜態字串，不含使用者資料） */
const ICON_EDIT =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L18 10l-4-4L4 16v4z"/><path d="M14 6l4 4"/></svg>';

const ICON_DELETE =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 12h10l1-12"/><path d="M10 11v5"/><path d="M14 11v5"/></svg>';

/**
 * 建立右上角的圖示按鈕。
 * @param {string} action data-action 值
 * @param {string} label 無障礙名稱
 * @param {string} icon 內嵌 SVG 字串
 * @param {boolean} [danger]
 * @returns {HTMLElement}
 */
function makeToolButton(action, label, icon, danger = false) {
  const btn = createElement("button", {
    type: "button",
    className: ["card-tool", danger ? "card-tool--danger" : ""].filter(Boolean),
    attrs: { "aria-label": label, title: label },
    dataset: { action },
  });
  btn.innerHTML = icon;
  return btn;
}

/**
 * 建立單張漫畫卡片。
 * 結構：標題列（標題／假名＋右側工具）→ 徽章 → 作畫／原作／出版社 → 進度 → 備註。
 * 實際高度由 CSS 的 [data-density] 控制，兩種密度共用同一份 DOM。
 *
 * @param {object} item 漫畫紀錄
 * @returns {HTMLElement}
 */
function buildCard(item) {
  const card = createElement("article", {
    className: ["manga-card", item.favorite ? "manga-card--favorite" : ""].filter(Boolean),
    dataset: { id: item.id },
  });

  /* 標題列 */
  const heading = createElement("div", { className: "manga-card__heading" });
  heading.appendChild(
    createElement("h3", {
      className: "manga-card__title",
      text: item.title || t("list.untitled"),
    })
  );
  if ((item.kana || "").trim()) {
    heading.appendChild(
      createElement("span", { className: "manga-card__kana", text: item.kana })
    );
  }

  /* 右側工具：收藏、編輯、刪除 */
  const starBtn = createElement("button", {
    type: "button",
    className: "star-btn",
    attrs: {
      "aria-pressed": item.favorite ? "true" : "false",
      "aria-label": t("list.favoriteToggle"),
      title: t("list.favoriteToggle"),
    },
    dataset: { action: ACTION.FAVORITE },
  });

  const tools = createElement("div", {
    className: "manga-card__tools",
    children: [
      starBtn,
      makeToolButton(ACTION.EDIT, t("list.edit"), ICON_EDIT),
      makeToolButton(ACTION.DELETE, t("list.delete"), ICON_DELETE, true),
    ],
  });

  const header = createElement("div", {
    className: "manga-card__header",
    children: [heading, tools],
  });

  /* 徽章列 */
  const meta = createElement("div", { className: "manga-card__meta" });
  const badges = buildBadges(item);
  for (const badge of badges) {
    meta.appendChild(badge);
  }

  /* 作畫／原作／出版社（單行） */
  const facts = createElement("div", { className: "manga-card__facts" });
  const authorFact = makeFact(t("form.author"), item.author);
  const writerFact = makeFact(t("form.writer"), item.writer);
  const publisherFact = makeFact(t("form.publisher"), item.publisher);
  if (authorFact) facts.appendChild(authorFact);
  if (writerFact) facts.appendChild(writerFact);
  if (publisherFact) facts.appendChild(publisherFact);

  const chapters = buildChapters(item);

  const note = (item.note || "").trim();
  const noteEl = note
    ? createElement("p", { className: "manga-card__note", text: note })
    : null;

  card.appendChild(header);
  if (meta.childElementCount > 0) card.appendChild(meta);
  if (facts.childElementCount > 0) card.appendChild(facts);
  if (chapters) card.appendChild(chapters);
  if (noteEl) card.appendChild(noteEl);

  return card;
}

/**
 * 建立單一分組區塊。
 * @param {{ row: string, items: Array<object>, count: number }} group
 * @returns {HTMLElement}
 */
function buildGroup(group) {
  const section = createElement("section", {
    className: "group-section",
    dataset: { row: group.row || "其他" },
  });

  const header = createElement("header", { className: "group-header" });
  const title = createElement("h2", {
    className: "group-title",
    text: labelForRow(group.row) || t("row.other"),
  });
  const count = createElement("span", {
    className: "group-count",
    text: t("list.count", { count: group.items.length }),
  });
  header.appendChild(title);
  header.appendChild(count);
  section.appendChild(header);

  // 卡片放在獨立容器，方便寬螢幕切成多欄
  const cards = createElement("div", { className: "group-cards" });
  for (const item of group.items) {
    cards.appendChild(buildCard(item));
  }
  section.appendChild(cards);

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

  // 事件委派：同一個容器只綁一次，之後只更新回呼
  activeCallbacks = callbacks || {};
  if (!BOUND_CONTAINERS.has(container)) {
    delegate(container, "click", "[data-action]", handleListClick);
    BOUND_CONTAINERS.add(container);
  }
}

export default { renderList };
