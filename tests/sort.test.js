import { test } from "node:test";
import assert from "node:assert/strict";

import { groupByKanaRow, sortManga } from "../js/sort.js";

function makeItem(id, kana, extra = {}) {
  return { id, title: id, kana, favorite: false, ...extra };
}

test("groupByKanaRow 依五十音行分組並依照行順序輸出", () => {
  const items = [
    makeItem("a", "かきくけこ"),
    makeItem("b", "あいうえお"),
    makeItem("c", "さしすせそ"),
    makeItem("d", ""),
  ];

  const groups = groupByKanaRow(items);
  const rows = groups.map((g) => g.row);

  assert.deepEqual(rows, ["あ行", "か行", "さ行", "其他"]);
  assert.equal(groups[0].count, 1);
  assert.equal(groups[3].items[0].id, "d");
});

test("groupByKanaRow 空白輸入回傳空陣列", () => {
  assert.deepEqual(groupByKanaRow([]), []);
});

test("sortManga 同行內收藏優先，其餘依假名排序", () => {
  const items = [
    makeItem("plain", "かきくけこ"),
    makeItem("fav", "あいうえお", { favorite: true }),
    makeItem("other", "さしすせそ"),
  ];

  const sorted = sortManga(items, { favoriteFirst: true });
  assert.equal(sorted[0].id, "fav");
  assert.deepEqual(
    sorted.map((i) => i.id),
    ["fav", "plain", "other"]
  );
});
