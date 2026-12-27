/* ==========================================================================
   filters.test.js
   篩選邏輯單元測試（重點：假名行篩選）
     - 依假名排序鍵判斷行（あ行、か行…、ん、其他）
     - 假名行可與其他條件（狀態、收藏、關鍵字）疊加
     - 未選行時不影響結果；hasActiveFilters / getActiveFilterLabels 有計入
   ========================================================================== */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createDefaultFilters,
  applyFilters,
  hasActiveFilters,
  getActiveFilterLabels,
} from "../js/filters.js";
import { getKanaRow } from "../js/kana.js";

function item(overrides = {}) {
  return {
    id: overrides.id || "id-1",
    title: overrides.title || "測試",
    kana: overrides.kana || "",
    status: overrides.status || "未看",
    category: overrides.category || "少年漫畫",
    genres: overrides.genres || [],
    format: overrides.format || "黑白",
    region: overrides.region || "日本",
    favorite: overrides.favorite === true,
    ...overrides,
  };
}

const items = [
  item({ id: "a1", kana: "あてすと", status: "看完", favorite: true }),
  item({ id: "a2", kana: "あい", status: "未看" }),
  item({ id: "k1", kana: "かてすと", status: "沒完" }),
  item({ id: "n1", kana: "ん", status: "看完" }),
  item({ id: "o1", kana: "English Title", status: "未看" }),
  item({ id: "x1", kana: "", status: "未看" }),
];

test("未選假名行時保留全部紀錄", () => {
  const result = applyFilters(items, createDefaultFilters());
  assert.equal(result.length, items.length);
});

test("選 あ行 只留下該行紀錄", () => {
  const result = applyFilters(items, { ...createDefaultFilters(), row: "あ行" });
  assert.deepEqual(result.map((i) => i.id).sort(), ["a1", "a2"]);
});

test("選 其他 時包含非假名與空假名的紀錄", () => {
  const result = applyFilters(items, { ...createDefaultFilters(), row: "其他" });
  assert.deepEqual(result.map((i) => i.id).sort(), ["o1", "x1"]);
});

test("選 ん 只留下單一假名紀錄", () => {
  const result = applyFilters(items, { ...createDefaultFilters(), row: "ん" });
  assert.deepEqual(result.map((i) => i.id), ["n1"]);
});

test("假名行可與狀態、收藏條件疊加", () => {
  const result = applyFilters(items, {
    ...createDefaultFilters(),
    row: "あ行",
    status: "看完",
    favorite: true,
  });
  assert.deepEqual(result.map((i) => i.id), ["a1"]);
});

test("假名行可與關鍵字搜尋疊加", () => {
  const result = applyFilters(items, {
    ...createDefaultFilters(),
    row: "か行",
    search: "かて",
  });
  assert.deepEqual(result.map((i) => i.id), ["k1"]);
});

test("hasActiveFilters 會把假名行視為啟用", () => {
  assert.equal(hasActiveFilters(createDefaultFilters()), false);
  assert.equal(hasActiveFilters({ ...createDefaultFilters(), row: "あ行" }), true);
});

test("getActiveFilterLabels 會列出假名行", () => {
  const labels = getActiveFilterLabels({ ...createDefaultFilters(), row: "さ行" });
  const rowLabel = labels.find((l) => l.key === "row");
  assert.ok(rowLabel, "缺少 row 標籤");
  assert.ok(rowLabel.label.includes("さ行"), rowLabel.label);
});

test("getKanaRow 與篩選結果一致", () => {
  assert.equal(getKanaRow("あてすと"), "あ行");
  assert.equal(getKanaRow("かてすと"), "か行");
  assert.equal(getKanaRow("English"), "其他");
  assert.equal(getKanaRow(""), "其他");
});
