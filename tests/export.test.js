import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildExportPayload,
  serializeExportJson,
} from "../js/io/exportJson.js";

function rawRecord(id, title) {
  return {
    id,
    title,
    kana: "",
    readChapters: null,
    totalChapters: null,
    status: "未看",
    category: "",
    genres: [],
    format: "",
    region: "",
    author: "",
    writer: "",
    publisher: "",
    favorite: false,
    note: "",
    createdAt: "2026-12-25T06:00:00.000Z",
    updatedAt: "2026-12-25T06:00:00.000Z",
  };
}

test("buildExportPayload 去除重複 id 並補上計數", () => {
  const items = [
    rawRecord("1", "第一部"),
    rawRecord("1", "重複的第一部"),
    rawRecord("2", "第二部"),
  ];

  const payload = buildExportPayload(items, {
    sort: false,
    exportedAt: "2026-12-25T06:00:00.000Z",
  });

  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.count, 2);
  assert.equal(payload.items.length, 2);
  assert.equal(payload.app.name, "漫畫紀錄");
});

test("serializeExportJson 可還原為物件", () => {
  const record = rawRecord("1", "單本");
  record.writer = "原作範例";
  const payload = buildExportPayload([record], {
    sort: false,
    exportedAt: "2026-12-25T06:00:00.000Z",
  });

  const text = serializeExportJson(payload);
  const parsed = JSON.parse(text);
  assert.equal(parsed.count, 1);
  assert.equal(parsed.items[0].id, "1");
  assert.equal(parsed.items[0].writer, "原作範例");
});
