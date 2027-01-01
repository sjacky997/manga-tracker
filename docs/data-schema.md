# 資料模型（Data Schema）

每筆漫畫紀錄存於 IndexedDB 物件商店 `manga`（主鍵 `id`）。欄位由 `js/models.js` 的 `normalizeManga` 正規化，並由 `js/validation.js` 驗證。

## 欄位一覽

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `id` | `string` | 系統產生 | 唯一識別碼；匯入時若原有合法 id 會沿用。 |
| `title` | `string` | 是 | 漫畫標題。去除前後空白。 |
| `kana` | `string` | 否 | 假名排序鍵（平假名）。用於五十音分組排序；留空歸入「其他」。 |
| `readChapters` | `number \| null` | 否 | 已看話數；非負整數。 |
| `totalChapters` | `number \| null` | 否 | 總話數；非負整數。 |
| `status` | `string` | 是 | 閱讀狀態，見下方列舉。預設「未看」。 |
| `category` | `string` | 否 | 類別；不在列舉內時存空字串。 |
| `genres` | `string[]` | 否 | 類型（多選）；僅保留列舉內的值。 |
| `format` | `string` | 否 | 形式（黑白／彩漫）；不在列舉內時存空字串。 |
| `region` | `string` | 否 | 地區；不在列舉內時存空字串。 |
| `author` | `string` | 否 | 作畫（漫畫家）。欄位名稱沿用舊版 `author`，舊資料與舊備份可直接相容。 |
| `writer` | `string` | 否 | 原作（原作故事／原案）；原創漫畫可留空。 |
| `publisher` | `string` | 否 | 出版社。 |
| `favorite` | `boolean` | 否 | 是否加入收藏（星形標籤）。預設 `false`。 |
| `note` | `string` | 否 | 備註。 |
| `createdAt` | `string` | 系統產生 | 建立時間（ISO 8601）。 |
| `updatedAt` | `string` | 系統產生 | 更新時間（ISO 8601）。 |

## 列舉值

> 列舉值一律以**中文正規值**入庫、顯示與匯出，介面不做任何語言轉換（介面僅繁體中文）。

### 狀態 `status`

- `未看`
- `沒完`
- `看完`

### 類別 `category`

- `少年漫畫`
- `少女漫畫`
- `青年漫畫`
- `女性漫畫`
- `TL`
- `BL`
- `成人向漫畫`

### 類型 `genres`（可多選）

- `戀愛`
- `科幻·奇幻`
- `動作·冒險`
- `運動`
- `懸疑推理`
- `搞笑喜劇`
- `劇情·人性`
- `恐怖`
- `美食`
- `歷史`
- `職場`
- `不良·黑道`
- `賭博`
- `醫療`
- `夜生活`

### 形式 `format`

- `黑白`
- `彩漫`

### 地區 `region`

- `日本`
- `中國`
- `韓國`
- `美國`

## 範例紀錄

```json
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
```
