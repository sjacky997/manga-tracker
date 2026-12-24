/* ==========================================================================
   db.js
   IndexedDB 封裝：資料庫建立、CRUD、批次讀寫、版本升級
   不直接操作 DOM；不負責欄位驗證（由 validation.js 處理）
   依賴：constants.js（可選，用於 DB 名稱與版本常數）
   ========================================================================== */

import { DB_NAME, DB_VERSION, DB_STORE } from "./constants.js";

/* --------------------------------------------------------------------------
   1. 內部狀態
   -------------------------------------------------------------------------- */

/** @type {Promise<IDBDatabase> | null} */
let dbPromise = null;

/**
 * 取得（或建立）資料庫連線。同一個頁面生命週期內只會開啟一次。
 * @returns {Promise<IDBDatabase>}
 */
export function openDB() {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("此瀏覽器不支援 IndexedDB。"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;
      const transaction = request.transaction;

      upgradeSchema(db, transaction, oldVersion);
    };

    request.onsuccess = () => {
      const db = request.result;

      // 其他分頁要求升級時，主動關閉目前連線，避免阻擋升級
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };

      resolve(db);
    };

    request.onerror = () => {
      reject(request.error || new Error("無法開啟 IndexedDB。"));
    };

    request.onblocked = () => {
      reject(
        new Error("資料庫升級被其他分頁阻擋，請關閉其他分頁後重試。")
      );
    };
  });

  return dbPromise;
}

/**
 * 依版本差異建立或調整 schema。
 * @param {IDBDatabase} db
 * @param {IDBTransaction | null} transaction
 * @param {number} oldVersion
 */
function upgradeSchema(db, transaction, oldVersion) {
  // v0 → v1：建立主 store 與索引
  if (oldVersion < 1) {
    if (!db.objectStoreNames.contains(DB_STORE)) {
      const store = db.createObjectStore(DB_STORE, {
        keyPath: "id",
        autoIncrement: false,
      });

      // 五十音排序鍵（字串）
      store.createIndex("kana", "kana", { unique: false });

      // 標題（用於搜尋，實際搜尋由前端過濾，索引保留給未來查詢）
      store.createIndex("title", "title", { unique: false });

      // 狀態：未看 / 沒完 / 看完
      store.createIndex("status", "status", { unique: false });

      // 收藏：true / false（IndexedDB 可索引布林值）
      store.createIndex("favorite", "favorite", { unique: false });

      // 類別
      store.createIndex("category", "category", { unique: false });

      // 地區
      store.createIndex("region", "region", { unique: false });

      // 更新時間（用於排序或未來同步）
      store.createIndex("updatedAt", "updatedAt", { unique: false });
    }
  }

  // 未來版本升級可在此追加：
  // if (oldVersion < 2) { ... }
}

/**
 * 關閉資料庫連線（主要供測試或頁面卸載時使用）。
 * @returns {Promise<void>}
 */
export async function closeDB() {
  if (!dbPromise) {
    return;
  }

  try {
    const db = await dbPromise;
    db.close();
  } finally {
    dbPromise = null;
  }
}

/* --------------------------------------------------------------------------
   2. 交易輔助
   -------------------------------------------------------------------------- */

/**
 * 以指定模式開啟交易。
 * @param {"readonly" | "readwrite"} mode
 * @returns {Promise<{ db: IDBDatabase, tx: IDBTransaction, store: IDBObjectStore }>}
 */
async function withStore(mode) {
  const db = await openDB();
  const tx = db.transaction(DB_STORE, mode);
  const store = tx.objectStore(DB_STORE);
  return { db, tx, store };
}

/**
 * 將 IDBRequest 包成 Promise。
 * @template T
 * @param {IDBRequest<T>} request
 * @returns {Promise<T>}
 */
function promisifyRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB 請求失敗。"));
  });
}

/**
 * 等待交易完成（確保寫入已提交）。
 * @param {IDBTransaction} tx
 * @returns {Promise<void>}
 */
function promisifyTransaction(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB 交易失敗。"));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB 交易已中止。"));
  });
}

/* --------------------------------------------------------------------------
   3. 讀取
   -------------------------------------------------------------------------- */

/**
 * 取得全部漫畫紀錄。
 * @returns {Promise<Array<object>>}
 */
export async function getAllManga() {
  const { store } = await withStore("readonly");
  const request = store.getAll();
  const result = await promisifyRequest(request);
  return Array.isArray(result) ? result : [];
}

/**
 * 依 id 取得單筆紀錄。
 * @param {string} id
 * @returns {Promise<object | undefined>}
 */
export async function getMangaById(id) {
  if (!id) {
    return undefined;
  }
  const { store } = await withStore("readonly");
  const request = store.get(id);
  return promisifyRequest(request);
}

/**
 * 取得紀錄總數。
 * @returns {Promise<number>}
 */
export async function countManga() {
  const { store } = await withStore("readonly");
  const request = store.count();
  return promisifyRequest(request);
}

/**
 * 依索引查詢（例如 status、favorite、category、region）。
 * 注意：genres 為陣列，不建立索引；類型篩選由前端處理。
 * @param {string} indexName
 * @param {IDBValidKey} query
 * @returns {Promise<Array<object>>}
 */
export async function getMangaByIndex(indexName, query) {
  const { store } = await withStore("readonly");
  if (!store.indexNames.contains(indexName)) {
    throw new Error(`Index "${indexName}" 不存在。`);
  }
  const index = store.index(indexName);
  const request = index.getAll(query);
  const result = await promisifyRequest(request);
  return Array.isArray(result) ? result : [];
}

/* --------------------------------------------------------------------------
   4. 寫入
   -------------------------------------------------------------------------- */

/**
 * 新增一筆紀錄。若 id 已存在，IndexedDB 會報錯，可用 add 區分。
 * @param {object} record
 * @returns {Promise<string>} 寫入的 id
 */
export async function addManga(record) {
  const { store, tx } = await withStore("readwrite");
  const request = store.add(record);
  const key = await promisifyRequest(request);
  await promisifyTransaction(tx);
  return String(key);
}

/**
 * 更新一筆紀錄（以 put 覆寫）。若不存在則新增。
 * @param {object} record
 * @returns {Promise<string>} 寫入的 id
 */
export async function putManga(record) {
  const { store, tx } = await withStore("readwrite");
  const request = store.put(record);
  const key = await promisifyRequest(request);
  await promisifyTransaction(tx);
  return String(key);
}

/**
 * 批次寫入多筆紀錄（單一交易，全部成功或全部失敗）。
 * @param {Array<object>} records
 * @returns {Promise<number>} 寫入筆數
 */
export async function bulkPutManga(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return 0;
  }

  const { store, tx } = await withStore("readwrite");

  for (const record of records) {
    store.put(record);
  }

  await promisifyTransaction(tx);
  return records.length;
}

/**
 * 刪除一筆紀錄。
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteManga(id) {
  if (!id) {
    return;
  }
  const { store, tx } = await withStore("readwrite");
  store.delete(id);
  await promisifyTransaction(tx);
}

/**
 * 清空所有紀錄（匯入覆蓋或重設時使用）。
 * @returns {Promise<void>}
 */
export async function clearAllManga() {
  const { store, tx } = await withStore("readwrite");
  store.clear();
  await promisifyTransaction(tx);
}

/**
 * 以一批資料取代全部紀錄（先清空再批次寫入，單一交易）。
 * 用於「匯入並覆蓋」流程，確保原子性。
 * @param {Array<object>} records
 * @returns {Promise<number>} 寫入筆數
 */
export async function replaceAllManga(records) {
  const list = Array.isArray(records) ? records : [];
  const { store, tx } = await withStore("readwrite");

  store.clear();
  for (const record of list) {
    store.put(record);
  }

  await promisifyTransaction(tx);
  return list.length;
}

/* --------------------------------------------------------------------------
   5. 匯入合併（可選）
   -------------------------------------------------------------------------- */

/**
 * 合併匯入：以 id 為準，已存在則覆寫，不存在則新增。
 * @param {Array<object>} records
 * @returns {Promise<{ added: number, updated: number }>}
 */
export async function mergeManga(records) {
  const list = Array.isArray(records) ? records : [];
  if (list.length === 0) {
    return { added: 0, updated: 0 };
  }

  const { store, tx } = await withStore("readwrite");
  let added = 0;
  let updated = 0;

  await new Promise((resolve, reject) => {
    let pending = list.length;

    for (const record of list) {
      const getRequest = store.get(record.id);
      getRequest.onsuccess = () => {
        if (getRequest.result) {
          updated += 1;
        } else {
          added += 1;
        }
        store.put(record);
        pending -= 1;
        if (pending === 0) {
          resolve();
        }
      };
      getRequest.onerror = () => reject(getRequest.error);
    }
  });

  await promisifyTransaction(tx);
  return { added, updated };
}

/* --------------------------------------------------------------------------
   6. 除錯輔助
   -------------------------------------------------------------------------- */

/**
 * 刪除整個資料庫（僅供開發除錯或「重設應用」使用）。
 * @returns {Promise<void>}
 */
export async function deleteDatabase() {
  await closeDB();

  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error("刪除資料庫失敗。"));
    request.onblocked = () => reject(new Error("刪除資料庫被其他分頁阻擋。"));
  });
}
