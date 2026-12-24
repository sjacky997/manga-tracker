# manga-tracker（漫畫紀錄）

本地優先（local-first）的個人漫畫閱讀紀錄工具。純前端、無後端，所有紀錄都存在瀏覽器 IndexedDB，可離線使用，並支援 JSON 匯出／匯入備份。

## 功能

- 手動記錄每部漫畫：標題、假名排序鍵（平假名）、已看／總話數、狀態、類別、類型（多選）、形式、地區、作者、出版社、收藏、備註。
- 依日語五十音「あ行 → ん行」自動分組排序；未填假名排序鍵的項目歸入「其他」。
- 星形按鈕一鍵收藏，可篩選「只看收藏」。
- 篩選與搜尋：標題／作者關鍵字、狀態、類別、類型、形式、地區、收藏。
- 一鍵匯出 JSON 備份；可從 JSON 檔案覆蓋或合併匯入。
- PWA：可安裝、可離線使用；Service Worker 快取靜態資源，不快取使用者資料。

## 技術棧

- 原生 HTML + ES Modules（無框架、無建置步驟）
- IndexedDB（封裝於 `js/db.js`）
- Service Worker + Web App Manifest
- 測試：Node 內建 `node:test`

## 目錄結構

```text
manga-tracker/
├── index.html                  # 應用主入口
├── offline.html                # 離線回退頁
├── manifest.webmanifest        # PWA 設定
├── sw.js                       # Service Worker
├── package.json                # 測試與本機伺服器腳本
├── css/                        # 樣式（reset / variables / layout / components / responsive）
├── js/
│   ├── main.js                 # 啟動入口
│   ├── app.js                  # 應用協調層
│   ├── constants.js            # 枚舉、預設值與 UI 常數
│   ├── db.js                   # IndexedDB 封裝
│   ├── models.js               # 紀錄模型與正規化
│   ├── validation.js           # 資料與匯入驗證
│   ├── kana.js                 # 假名轉換、正規化與行判定
│   ├── sort.js                 # 五十音排序與分組
│   ├── filters.js              # 篩選條件套用
│   ├── pwa.js                  # Service Worker 註冊與更新提示
│   ├── ui/                     # 列表、表單、篩選列、Toast、確認對話框
│   ├── io/                     # JSON 匯出、匯入、備份提醒
│   └── utils/                  # DOM、日期、檔案工具
├── assets/                     # 圖示與 favicon
├── data/sample-export.json     # 範例備份檔（測試匯入用）
├── tests/                      # node:test 單元測試
└── docs/                       # 資料模型、排序規則、備份格式說明
```

## 本地運行

需要 Node.js 18 或以上（僅用於本機靜態伺服器與測試，執行階段無後端）。

```bash
# 進入專案目錄
cd manga-tracker

# 啟動本機靜態伺服器（預設埠 5173）
npm run dev
# 或
python3 -m http.server 5173
```

瀏覽器開啟 <http://localhost:5173/>。

> 由於使用 ES Modules 與 Service Worker，請透過 `http://localhost` 或 `127.0.0.1` 存取，不要直接雙擊 `index.html` 以 `file://` 開啟。

## 測試

```bash
npm test
```

## 備份與還原

- **匯出**：點擊「匯出 JSON」，下載備份檔（檔名含時間戳）。
- **匯入**：點擊「匯入 JSON」選擇備份檔；可選擇「覆蓋匯入」（清空現有資料後寫入）或「合併匯入」（以 id 為準更新／新增）。
- 備份檔格式見 [`docs/backup-format.md`](docs/backup-format.md)。

## 資料隱私

所有漫畫紀錄僅存於目前瀏覽器的 IndexedDB，不會上傳至任何伺服器。清除瀏覽資料前請先匯出 JSON 備份；更換瀏覽器或裝置時，請透過匯出／匯入轉移資料。

## 開發約束

- 倉庫僅存放程式碼、文件、範例資料與測試；真實紀錄與本機備份 JSON 不進版控。
- 排序、篩選、匯出／匯入等純前端邏輯修改後，請執行 `npm test` 確認測試通過。
