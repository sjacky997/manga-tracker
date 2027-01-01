# manga-tracker（漫畫紀錄）

本地優先（local-first）的個人漫畫閱讀紀錄工具。純前端、無後端，所有紀錄都存在瀏覽器 IndexedDB，可離線使用，並支援 JSON 匯出／匯入備份。

## 功能

- 手動記錄每部漫畫：標題、假名排序鍵（平假名）、已看／總話數、狀態、類別、類型（多選）、形式、地區、作畫、原作、出版社、收藏、備註。
- 依日語五十音「あ行 → ん行」自動分組排序；未填假名排序鍵的項目歸入「其他」。
- 緊湊版面：卡片約 110–160px，寬螢幕自動 2–3 欄，一屏可看十張以上；沒有密度切換按鈕，永遠是最省空間的排版。
- 假名行篩選：篩選列可選「あ行／か行／…／ん／其他」，直接只看該行的漫畫，可與其他條件疊加。
- 星形按鈕一鍵收藏，可篩選「只看收藏」。
- 篩選與搜尋：假名行、狀態、類別、類型、形式、地區、收藏、標題／作畫／原作關鍵字，可任意疊加。
- 一鍵匯出 JSON 備份；可從 JSON 檔案覆蓋或合併匯入。
- 「清除全部」按鈕：匯出備份後可清空所有紀錄，清空前有兩段確認（先提醒備份、再要求最後確認）。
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
├── dev-server.mjs              # 本機開發伺服器（停用快取）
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

# 啟動本機開發伺服器（預設埠 8010，已停用快取）
npm run dev
```

> `npm run dev` 使用 `dev-server.mjs`（只用 Node 內建模組，無額外依賴），所有回應都加上 `Cache-Control: no-store`，因此覆蓋檔案後一般重新載入就是最新版。若改用 `npm run dev:python`（`python3 -m http.server 8010`），瀏覽器可能仍快取舊的 JS／CSS，需要 `Cmd+Shift+R` 強制重新載入。

瀏覽器開啟 <http://localhost:8010/>。

> 這個專案固定用 **8010** 埠。若你同時開發其他專案，請各給一個固定埠（例如 expense-tracker 8020、portfolio-tracker 8030），見下方「資料存放位置」。

> 由於使用 ES Modules 與 Service Worker，請透過 `http://localhost` 或 `127.0.0.1` 存取，不要直接雙擊 `index.html` 以 `file://` 開啟。

### 只需一次性的舊 Service Worker 清理

早期版本（2026-12-26 之前）在 localhost 也會註冊 SW，且 `index.html` 採快取優先。升級到本版時，若畫面仍是舊版：

1. 先確認伺服器活著：`curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8010/` 要回 `200`。
2. 用無痕視窗（`Cmd+Shift+N`）開 `http://localhost:8010`：能正常顯示就代表只是快取問題。
3. 回到正常視窗，DevTools → Application → Service Workers 按 **Unregister**、Cache Storage 刪掉 `manga-tracker*`，再 `Cmd+Shift+R`。**不要按 Clear site data**，那會清掉 IndexedDB 的漫畫紀錄。

做過這一次之後，本機不會再註冊 SW，之後每輪更新只要覆蓋檔案 + 一般重新載入即可，不需要再開 DevTools。

## 測試

```bash
npm test
```

## 列表版面與快速跳轉

- 列表固定使用**緊湊版面**：`<html data-density="compact">` 是寫死在 `index.html` 的，沒有切換按鈕，也不再讀寫任何密度偏好（舊版留下的 `manga-tracker:density` 這個 localStorage 值已無作用，可忽略）。
- 卡片結構為「標題＋假名 → 標籤 → 作畫／原作／出版社 → 進度 → 備註」五行，備註在列表只顯示一行（完整內容在編輯視窗）；編輯、刪除是圖示按鈕（保留 `aria-label` 與 `title`）。
- 寬度 ≥1024px 時列表排成多欄（每欄最小 320px），分組標題吸附在頁首下方；手機維持單欄。
- 假名行篩選：以 `getKanaRow(item.kana)` 判斷紀錄屬於哪一行（あ行…わ行／ん／其他），選了就直接過濾；分組顯示仍照五十音順序排列。

## 介面文字

- 介面只有繁體中文一種語言，沒有語言切換按鈕；`localStorage` 也不會再寫入任何語言偏好。
- 所有介面文字集中在 `js/i18n.js` 的 `MESSAGES` 字典，HTML 端用 `data-i18n`、`data-i18n-placeholder`、`data-i18n-title`、`data-i18n-aria-label`、`data-enum` 屬性掛鉤。`t()` 缺 key 時直接回傳 key 本身，漏字在畫面上很容易看出來。
- 狀態、類別、類型、形式、地區在 IndexedDB 與 JSON 備份裡一律是中文正規值（例如 `看完`、`青年漫畫`、`黑白`、`韓國`），顯示與儲存完全相同，不做任何轉換。
- `tests/i18n.test.js` 會檢查字典沒有空字串、佔位名稱合法、`index.html` 用到的 key 都存在，以及頁面已完全移除語言切換入口。

## 本機開發與快取（為什麼不會再出現「按鈕按不到」）

- **localhost／127.0.0.1 不註冊 Service Worker**：`js/pwa.js` 偵測到本機主機名稱時會直接跳過註冊，並主動註銷舊的註冊、刪掉 `manga-tracker*` 快取（不會動 IndexedDB）。加上 `npm run dev` 的 no-store 標頭，覆蓋檔案後重新載入就是最新版，不必每次手動清快取。
- **只有部署到 https 網域才會啟用離線快取**；那裡的更新由頁面跳出「有新版本」提示處理，SW 快取版次在 `sw.js` 的 `CACHE_VERSION`。
- **啟動失敗一定有畫面**：`index.html` 內嵌一段不依賴模組的看門狗，主程式由動態 `import()` 啟動。若某個 js 檔 404 或語法錯誤，列表上方會出現紅框並寫出原因與缺失檔名，而不是只有一片空白。
- **沒有版本化載入器**：CSS／JS 一律用固定路徑引用（沒有 `?v=` 之類的查詢字串），頁面也沒有版本標記或版本比對機制。
- **本機用停用快取的開發伺服器**：`npm run dev` 執行 `dev-server.mjs`，對所有檔案送出 `Cache-Control: no-store`，所以本機更新就是覆蓋檔案後一般重新載入；不必依賴版本化網址，也不必每次硬重新載入。
- **上述防護只對「新版載入過一次之後」有效**。如果瀏覽器裡還留著早期版本註冊的 Service Worker，它會把「舊的 index.html」直接從快取回給你，那段清除腳本根本沒機會執行，於是看起來像永遠不會更新——這種情況只需清一次（見下）。
- 若真的遇到紅框：把整包 zip 覆蓋到 repo 根目錄，再按一次 `Cmd+Shift+R`（硬重新載入會繞過 SW 取得新檔案），之後本機就會自動清掉舊 SW。

## 資料存放位置（為什麼換埠就看不到紀錄）

IndexedDB 以 **協定 + 主機 + 埠** 三者組成的 origin 為單位隔離儲存，所以：

- `http://localhost:8010` 和 `http://127.0.0.1:8010` 是**兩個不同的倉庫**，資料不互通；請固定用同一種寫法。
- 同一專案換埠（例如 8010 → 8020）也會變成另一個空倉庫，舊資料沒有被刪，只是看不到。
- `Ctrl+C` 只是關掉靜態伺服器，跟瀏覽器儲存完全無關。
- 資料不會自動過期，但「清除瀏覽資料 / 無痕模式 / 換瀏覽器 / 系統磁碟壓力回收」會清掉；安裝成 PWA 並定期匯出 JSON 才是最保險的做法。

## 備份與還原

- **匯出**：點擊「匯出 JSON」，下載備份檔（檔名含時間戳）。
- **匯入**：點擊「匯入 JSON」選擇備份檔；可選擇「覆蓋匯入」（清空現有資料後寫入）或「合併匯入」（以 id 為準更新／新增）。
- 備份檔格式見 [`docs/backup-format.md`](docs/backup-format.md)。

## 資料隱私

所有漫畫紀錄僅存於目前瀏覽器的 IndexedDB，不會上傳至任何伺服器。清除瀏覽資料前請先匯出 JSON 備份；更換瀏覽器或裝置時，請透過匯出／匯入轉移資料。

## 開發約束

- 倉庫僅存放程式碼、文件、範例資料與測試；真實紀錄與本機備份 JSON 不進版控。
- 排序、篩選、匯出／匯入等純前端邏輯修改後，請執行 `npm test` 確認測試通過。
