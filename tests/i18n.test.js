/* ==========================================================================
   i18n.test.js
   介面文字單元測試（介面固定繁體中文，不提供語言切換）：
     1. 字典完整性：沒有空字串、key 命名合法、佔位名稱合法
     2. t() 插值、缺 key 時回傳 key 本身
     3. labelForEnum / labelForRow 行為
     4. index.html 用到的 data-i18n / data-enum 都能在字典中找到
     5. 確認頁面與程式碼已不再引用語言切換
   ========================================================================== */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  LOCALE,
  getMessages,
  t,
  labelForEnum,
  labelForRow,
  ENUM_FIELDS,
} from "../js/i18n.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** 取出字串中所有 {name} 佔位（排序後回傳，方便比較） */
function placeholders(text) {
  return [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

/* --------------------------------------------------------------------------
   1. 字典完整性
   -------------------------------------------------------------------------- */

test("介面語言固定為 zh-Hant", () => {
  assert.equal(LOCALE, "zh-Hant");
});

test("字典每個 key 都有非空字串", () => {
  const messages = getMessages();
  const keys = Object.keys(messages);

  assert.ok(keys.length > 100, `key 數量應超過 100，實際 ${keys.length}`);

  const empty = keys.filter(
    (key) => typeof messages[key] !== "string" || !messages[key].trim()
  );
  assert.deepEqual(empty, [], `這些 key 是空字串：${empty.join(", ")}`);
});

test("key 都帶有模組前綴", () => {
  const keys = Object.keys(getMessages());
  const badPrefix = keys.filter((key) => !/^[a-z][a-zA-Z]*\.[a-zA-Z]/.test(key));
  assert.deepEqual(badPrefix, [], `這些 key 缺少前綴：${badPrefix.join(", ")}`);
});

test("佔位名稱都是合法識別字", () => {
  const messages = getMessages();
  const bad = [];
  for (const [key, text] of Object.entries(messages)) {
    for (const name of placeholders(text)) {
      if (!/^[a-zA-Z_]\w*$/.test(name)) {
        bad.push(`${key} → {${name}}`);
      }
    }
  }
  assert.deepEqual(bad, [], `佔位名稱不合法：${bad.join(", ")}`);
});

/* --------------------------------------------------------------------------
   2. t() 行為
   -------------------------------------------------------------------------- */

test("t() 回傳字典文字", () => {
  assert.equal(t("app.title"), "漫畫紀錄");
  assert.equal(t("btn.add"), "新增漫畫");
});

test("t() 會替換佔位參數", () => {
  const text = t("summary.filtered", { filtered: 12, total: 120 });
  assert.ok(text.includes("12"), text);
  assert.ok(text.includes("120"), text);
  assert.ok(!text.includes("{"), `不應留下未替換的佔位：${text}`);
});

test("t() 缺少 key 時回傳 key 本身（方便發現漏字）", () => {
  assert.equal(t("not.exist.key"), "not.exist.key");
});

test("t() 未提供參數時保留原佔位", () => {
  assert.ok(t("list.chapters").includes("{read}"));
});

/* --------------------------------------------------------------------------
   3. 列舉與分組標籤
   -------------------------------------------------------------------------- */

test("labelForEnum 直接回傳正規值", () => {
  for (const [field, values] of Object.entries(ENUM_FIELDS)) {
    for (const value of values) {
      assert.equal(labelForEnum(field, value), value);
    }
  }
});

test("labelForEnum 對空值回傳空字串", () => {
  assert.equal(labelForEnum("status", null), "");
  assert.equal(labelForEnum("status", "  "), "");
});

test("labelForRow 保留日文行名、翻譯「其他」", () => {
  const rows = ["あ行", "か行", "さ行", "た行", "な行", "は行", "ま行", "や行", "ら行", "わ行", "ん"];
  for (const row of rows) {
    assert.equal(labelForRow(row), row);
  }
  assert.equal(labelForRow("其他"), t("row.other"));
  assert.equal(labelForRow(""), "");
  assert.equal(labelForRow(null), "");
});

/* --------------------------------------------------------------------------
   4. index.html 的 key 都存在
   -------------------------------------------------------------------------- */

test("index.html 的 data-i18n / data-enum 都能對應到字典", () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  const messages = getMessages();

  const i18nKeys = new Set();
  for (const match of html.matchAll(/data-i18n(?:-placeholder|-title|-aria-label)?="([^"]+)"/g)) {
    i18nKeys.add(match[1]);
  }

  const missingKeys = [...i18nKeys].filter((key) => !(key in messages));
  assert.deepEqual(missingKeys, [], `index.html 用了不存在的 key：${missingKeys.join(", ")}`);
  assert.ok(i18nKeys.size > 20, `index.html 應標註多個 key，實際 ${i18nKeys.size}`);

  // data-enum 的欄位名稱必須是支援的列舉欄位
  const enumFields = new Set();
  for (const match of html.matchAll(/data-enum="([^"]+)"/g)) {
    enumFields.add(match[1]);
  }
  const unknownFields = [...enumFields].filter(
    (field) => !(field in ENUM_FIELDS)
  );
  assert.deepEqual(unknownFields, [], `未知的列舉欄位：${unknownFields.join(", ")}`);
});

test("頁面已移除語言切換入口", () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  assert.ok(!html.includes('id="btn-locale"'), "index.html 仍有 #btn-locale");
  assert.ok(!html.includes("data-locale-switch"), "index.html 仍有 data-locale-switch");
  assert.ok(!html.includes("日本語"), "index.html 仍有日語字樣");
});

test("頁面固定緊湊版面，沒有密度切換", () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  assert.ok(html.includes('data-density="compact"'), "index.html 應固定 data-density=\"compact\"");
  assert.ok(!html.includes('id="btn-density"'), "index.html 仍有 #btn-density");

  const messages = getMessages();
  const keys = Object.keys(messages);
  for (const key of ["btn.densityCompact", "btn.densityComfortable", "btn.densityTitle"]) {
    assert.ok(!keys.includes(key), `字典仍有 ${key}`);
  }

  const appJs = readFileSync(join(ROOT, "js", "app.js"), "utf8");
  assert.ok(!appJs.includes("btn-density"), "app.js 仍引用 btn-density");
  assert.ok(!appJs.includes("LS_DENSITY_KEY"), "app.js 仍引用 LS_DENSITY_KEY");
});

test("篩選列有假名行選單，且五十音跳轉列已移除", () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  assert.ok(html.includes('id="filter-row"'), "缺少 #filter-row");
  assert.ok(!html.includes('id="kana-index"'), "仍有 #kana-index 跳轉列");
  assert.ok(!html.includes("kanaIndex."), "仍有 kanaIndex 相關標記");

  const messages = getMessages();
  assert.ok(typeof messages["filter.row"] === "string", "字典缺少 filter.row");
});

test("程式碼與字典不再引用語言切換", () => {
  const appJs = readFileSync(join(ROOT, "js", "app.js"), "utf8");
  assert.ok(!appJs.includes("toggleLocale"), "app.js 仍引用 toggleLocale");
  assert.ok(!appJs.includes("onLocaleChange"), "app.js 仍引用 onLocaleChange");

  const keys = Object.keys(getMessages());
  assert.ok(!keys.includes("btn.localeAria"), "字典仍有 btn.localeAria");
});
