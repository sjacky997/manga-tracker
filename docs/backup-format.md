# JSON 備份格式

匯出由 `js/io/exportJson.js` 產生，匯入由 `js/io/importJson.js` 處理。目前支援的格式版本為 `schemaVersion: 1`。

## 檔案結構

```json
{
  "schemaVersion": 1,
  "app": { "name": "漫畫紀錄", "lang": "zh-Hant" },
  "exportedAt": "2026-12-25T06:00:00.000Z",
  "count": 2,
  "items": [
    {
      "id": "a1b2c3",
      "title": "我的英雄學院",
      "kana": "ぼくのヒーローアカデミア",
      "readChapters": 120,
      "totalChapters": null,
      "status": "沒完",
      "category": "少年漫畫",
      "genres": ["動作·冒險", "科幻·奇幻"],
      "format": "黑白",
      "region": "日本",
      "author": "堀越耕平",
      "writer": "",
      "publisher": "集英社",
      "favorite": true,
      "note": "持續連載中",
      "createdAt": "2026-12-25T06:00:00.000Z",
      "updatedAt": "2026-12-25T06:00:00.000Z"
    }
  ]
}
```

### 頂層欄位

| 欄位 | 型別 | 說明 |
|---|---|---|
| `schemaVersion` | `number` | 備份格式版本；目前為 `1`。 |
| `app.name` | `string` | 產生備份的應用名稱。 |
| `app.lang` | `string` | 應用語言（固定 `zh-Hant`，僅供記錄）。 |
| `exportedAt` | `string` | 匯出時間（ISO 8601）。 |
| `count` | `number` | `items` 筆數。 |
| `items` | `object[]` | 漫畫紀錄；欄位見 [data-schema.md](data-schema.md)。 |

## 匯入規則

- **結構**：接受 `{ "items": [...] }` 應用匯出格式；也接受頂層為純陣列的簡易格式（相容手動整理的檔案）。
- **逐筆驗證**：缺少 `title`、`status` 無效，或列舉值不在允許範圍內的紀錄會被略過；有效部分仍可匯入。
- **去重**：同一 `id` 重複時，匯出端已先去重；匯入合併時以 `id` 為準更新。
- **時間保留**：匯入時若原有合法 `createdAt`／`updatedAt` 會保留；無效時以匯入時間校正。

## 匯入方式

- **覆蓋匯入**：清空現有資料後寫入備份內容。
- **合併匯入**：保留現有資料；`id` 相同者更新，不存在者新增。

## 相容性

- 未來格式升版時，舊版備份需在正規化階段轉換欄位；`SUPPORTED_SCHEMA_VERSIONS` 清單定義目前可接受的版本。
- 備份檔含個人閱讀紀錄，請妥善保存；此工具不會主動上傳備份至任何伺服器。
