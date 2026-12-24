import { test } from "node:test";
import assert from "node:assert/strict";

import {
  normalizeKana,
  getKanaRow,
  compareKana,
  toHiragana,
  OTHER_ROW,
} from "../js/kana.js";

test("toHiragana 將片假名轉為平假名", () => {
  assert.equal(toHiragana("キミ"), "きみ");
  assert.equal(toHiragana("アイウ"), "あいう");
});

test("normalizeKana 移除長音符並轉小寫假名", () => {
  assert.equal(normalizeKana("キミ"), "きみ");
  assert.equal(normalizeKana("ぼくーの"), "ぼくの");
  assert.equal(normalizeKana("っ"), "つ");
});

test("getKanaRow 判定清音所屬行", () => {
  assert.equal(getKanaRow("あいうえお"), "あ行");
  assert.equal(getKanaRow("かきくけこ"), "か行");
  assert.equal(getKanaRow("さしすせそ"), "さ行");
});

test("getKanaRow 將濁音／半濁音還原至清音行", () => {
  assert.equal(getKanaRow("がっこう"), "か行");
  assert.equal(getKanaRow("ぱん"), "は行");
});

test("getKanaRow 處理ん與非假名", () => {
  assert.equal(getKanaRow("ん"), "ん");
  assert.equal(getKanaRow(""), OTHER_ROW);
  assert.equal(getKanaRow("abc"), OTHER_ROW);
});

test("compareKana 依五十音順序比較", () => {
  assert.ok(compareKana("あ", "か") < 0);
  assert.ok(compareKana("か", "あ") > 0);
  assert.equal(compareKana("あ", "あ"), 0);
});
