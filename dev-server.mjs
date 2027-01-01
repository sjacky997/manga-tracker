#!/usr/bin/env node
/* ==========================================================================
   dev-server.mjs
   本機靜態開發伺服器（無外部依賴，僅使用 Node 內建模組）
   目的：所有回應加上 Cache-Control: no-store，
        避免覆蓋檔案後，瀏覽器仍用快取的舊版 JS／CSS。
   用法：node dev-server.mjs [port]
        PORT=8011 node dev-server.mjs
   ========================================================================== */

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/* --------------------------------------------------------------------------
   1. 設定
   -------------------------------------------------------------------------- */

/** 專案根目錄（此檔案所在目錄） */
const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || process.argv[2] || 8010);

/** 副檔名 → Content-Type（文字類一律指定 UTF-8） */
const MIME_TYPES = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
});

/* --------------------------------------------------------------------------
   2. 輔助函式
   -------------------------------------------------------------------------- */

/**
 * 將 URL 路徑安全地對應到專案根目錄內的路徑。
 * 阻擋路徑穿越（例如 /../），並把 "/" 與目錄導向 index.html。
 *
 * @param {string} pathname
 * @returns {string | null} 絕對路徑；不合法時回傳 null
 */
function resolveRequestPath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (err) {
    return null;
  }

  // 去掉開頭的斜線，再解析為絕對路徑
  const relative = decoded.replace(/^\/+/, "");
  const target = resolve(ROOT, relative || "index.html");

  // 必須仍位於專案根目錄內（避免 /../ 讀到其他檔案）
  if (target !== ROOT && !target.startsWith(ROOT + sep)) {
    return null;
  }

  return target;
}

/**
 * 依副檔名取得 Content-Type。
 * @param {string} filePath
 * @returns {string}
 */
function getContentType(filePath) {
  return MIME_TYPES[extname(filePath).toLowerCase()] || "application/octet-stream";
}

/**
 * 寫出簡單的文字回應。
 * @param {import("node:http").ServerResponse} res
 * @param {number} status
 * @param {string} message
 */
function sendText(res, status, message) {
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(message),
    "Cache-Control": "no-store, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0",
  });
  res.end(message);
}

/* --------------------------------------------------------------------------
   3. 伺服器
   -------------------------------------------------------------------------- */

const server = createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Method Not Allowed");
    return;
  }

  let pathname;
  try {
    pathname = new URL(req.url || "/", "http://localhost").pathname;
  } catch (err) {
    sendText(res, 400, "Bad Request");
    return;
  }

  let filePath = resolveRequestPath(pathname);
  if (!filePath) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    let info = await stat(filePath);

    // 目錄 → 目錄下的 index.html
    if (info.isDirectory()) {
      if (!pathname.endsWith("/")) {
        res.writeHead(301, {
          Location: `${pathname}/`,
          "Cache-Control": "no-store, max-age=0",
        });
        res.end();
        return;
      }
      filePath = join(filePath, "index.html");
      info = await stat(filePath);
    }

    if (!info.isFile()) {
      sendText(res, 404, "Not Found");
      return;
    }

    const body = await readFile(filePath);

    res.writeHead(200, {
      "Content-Type": getContentType(filePath),
      "Content-Length": body.length,
      // 關鍵：完全不讓瀏覽器快取，重新載入一定拿到最新檔案
      "Cache-Control": "no-store, max-age=0",
      "Pragma": "no-cache",
      "Expires": "0",
    });

    if (req.method === "HEAD") {
      res.end();
    } else {
      res.end(body);
    }
  } catch (err) {
    if (err && err.code === "ENOENT") {
      sendText(res, 404, "Not Found");
    } else if (err && err.code === "EACCES") {
      sendText(res, 403, "Forbidden");
    } else {
      console.error("[dev-server] 讀取檔案失敗：", err);
      sendText(res, 500, "Internal Server Error");
    }
  }
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.error(
      `[dev-server] 埠 ${PORT} 已被使用。請先關閉舊的伺服器，或改用其他埠：PORT=8011 node dev-server.mjs`
    );
  } else {
    console.error("[dev-server] 伺服器錯誤：", err);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`[dev-server] 漫畫紀錄已在 http://localhost:${PORT}/ 執行`);
  console.log("[dev-server] 已停用快取（Cache-Control: no-store）。");
});
