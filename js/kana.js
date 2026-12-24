/* ==========================================================================
   kana.js
   假名處理：片假名→平假名、排序鍵正規化、五十音行判定、排序比較
   純函式模組，不依賴 DOM 或 IndexedDB
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. 常數與映射
   -------------------------------------------------------------------------- */

/** 平假名區段（ぁ U+3041 ～ ゖ U+3096） */
const HIRAGANA_START = 0x3041;
const HIRAGANA_END = 0x3096;

/** 片假名區段（ァ U+30A1 ～ ヶ U+30F6） */
const KATAKANA_START = 0x30a1;
const KATAKANA_END = 0x30f6;

/** 片假名轉平假名的碼位偏移 */
const KATAKANA_TO_HIRAGANA_OFFSET = 0x60;

/** 小寫假名 → 對應大字（用於排序正規化與行判定） */
const SMALL_TO_LARGE = Object.freeze({
  "ぁ": "あ", "ぃ": "い", "ぅ": "う", "ぇ": "え", "ぉ": "お",
  "っ": "つ", "ゃ": "や", "ゅ": "ゆ", "ょ": "よ", "ゎ": "わ",
  "ゕ": "か", "ゖ": "け",
});

/** 濁音／半濁音 → 清音（僅用於行判定，排序時保留濁音） */
const VOICED_TO_BASE = Object.freeze({
  "が": "か", "ぎ": "き", "ぐ": "く", "げ": "け", "ご": "こ",
  "ざ": "さ", "じ": "し", "ず": "す", "ぜ": "せ", "ぞ": "そ",
  "だ": "た", "ぢ": "ち", "づ": "つ", "で": "て", "ど": "と",
  "ば": "は", "び": "ひ", "ぶ": "ふ", "べ": "へ", "ぼ": "ほ",
  "ぱ": "は", "ぴ": "ひ", "ぷ": "ふ", "ぺ": "へ", "ぽ": "ほ",
  "ゔ": "う",
});

/** 行定義：基本假名集合 */
const ROW_DEFINITIONS = Object.freeze([
  { label: "あ行", chars: ["あ", "い", "う", "え", "お"] },
  { label: "か行", chars: ["か", "き", "く", "け", "こ"] },
  { label: "さ行", chars: ["さ", "し", "す", "せ", "そ"] },
  { label: "た行", chars: ["た", "ち", "つ", "て", "と"] },
  { label: "な行", chars: ["な", "に", "ぬ", "ね", "の"] },
  { label: "は行", chars: ["は", "ひ", "ふ", "へ", "ほ"] },
  { label: "ま行", chars: ["ま", "み", "む", "め", "も"] },
  { label: "や行", chars: ["や", "ゆ", "よ"] },
  { label: "ら行", chars: ["ら", "り", "る", "れ", "ろ"] },
  { label: "わ行", chars: ["わ", "ゐ", "ゑ", "を"] },
  { label: "ん", chars: ["ん"] },
]);

/** 無法判定時使用的行標籤 */
export const OTHER_ROW = "其他";

/** 行順序（分組顯示時使用） */
export const ROW_ORDER = Object.freeze([
  "あ行", "か行", "さ行", "た行", "な行",
  "は行", "ま行", "や行", "ら行", "わ行",
  "ん", OTHER_ROW,
]);

/** 假名 → 行 的映射表 */
const CHAR_TO_ROW = new Map();
for (const row of ROW_DEFINITIONS) {
  for (const ch of row.chars) {
    CHAR_TO_ROW.set(ch, row.label);
  }
}

/**
 * 五十音順序字串（含濁音、半濁音；不含小寫假名，因正規化時已轉大字）。
 * 用於建立字元 → 順序索引的映射。
 */
const GOJUON_ORDER_STRING =
  "あいうゔえお" +
  "かがきぎくぐけげこご" +
  "さざしじすずせぜそぞ" +
  "ただちぢつづてでとど" +
  "なにぬねの" +
  "はばぱひびぴふぶぷへべぺほぼぽ" +
  "まみむめも" +
  "やゆよ" +
  "らりるれろ" +
  "わゐゑを" +
  "ん";

/** 假名 → 五十音順序索引 */
const CHAR_ORDER = new Map();
for (let i = 0; i < GOJUON_ORDER_STRING.length; i += 1) {
  CHAR_ORDER.set(GOJUON_ORDER_STRING[i], i);
}

/** 行判定時要跳過的空白與常見標點 */
const SKIP_CHAR_RE = /[\s\u3000・･、。,.!！?？\-―—–〜~「」『』（）()【】［］\[\]…‥:：;；]/;

/** 長音符（排序時移除） */
const CHOON = "ー";

/* --------------------------------------------------------------------------
   2. 基礎轉換
   -------------------------------------------------------------------------- */

/**
 * 單一字元：片假名 → 平假名；其他字元原樣回傳。
 * @param {string} ch
 * @returns {string}
 */
function katakanaToHiraganaChar(ch) {
  if (!ch || ch.length !== 1) {
    return ch || "";
  }
  const code = ch.charCodeAt(0);
  if (code >= KATAKANA_START && code <= KATAKANA_END) {
    return String.fromCharCode(code - KATAKANA_TO_HIRAGANA_OFFSET);
  }
  return ch;
}

/**
 * 將字串中的片假名轉為平假名，其他字元保留。
 * @param {string} str
 * @returns {string}
 */
export function toHiragana(str) {
  if (str == null) {
    return "";
  }
  let result = "";
  for (const ch of String(str)) {
    result += katakanaToHiraganaChar(ch);
  }
  return result;
}

/**
 * 單一字元正規化（用於排序比較）：
 * 片假名→平假名、小寫→大字、移除長音。
 * 保留濁音／半濁音，因其在五十音順序中有獨立位置。
 * @param {string} ch
 * @returns {string} 空字串代表應移除
 */
function normalizeCharForSort(ch) {
  let c = katakanaToHiraganaChar(ch);
  if (SMALL_TO_LARGE[c]) {
    c = SMALL_TO_LARGE[c];
  }
  if (c === CHOON) {
    return "";
  }
  return c;
}

/**
 * 單一字元正規化（用於行判定）：
 * 片假名→平假名、小寫→大字、濁音／半濁音→清音。
 * @param {string} ch
 * @returns {string}
 */
function normalizeCharForRow(ch) {
  let c = katakanaToHiraganaChar(ch);
  if (SMALL_TO_LARGE[c]) {
    c = SMALL_TO_LARGE[c];
  }
  if (VOICED_TO_BASE[c]) {
    c = VOICED_TO_BASE[c];
  }
  return c;
}

/* --------------------------------------------------------------------------
   3. 對外 API
   -------------------------------------------------------------------------- */

/**
 * 排序鍵正規化：片假名→平假名、小寫→大字、移除長音與前後空白。
 * 保留濁音／半濁音，供 compareKana 使用。
 * @param {string} str
 * @returns {string}
 */
export function normalizeKana(str) {
  if (str == null) {
    return "";
  }
  let result = "";
  for (const ch of String(str)) {
    result += normalizeCharForSort(ch);
  }
  return result.trim();
}

/**
 * 判定假名排序鍵所屬的五十音行。
 * 會跳過開頭的空白與常見標點；遇到第一個非跳過字元即判定。
 * 若該字元正規化後不在五十音表中，回傳 OTHER_ROW。
 *
 * @param {string} kana
 * @returns {string} 例如 "あ行"、"か行"、…、"ん"、"其他"
 */
export function getKanaRow(kana) {
  if (kana == null) {
    return OTHER_ROW;
  }

  const trimmed = String(kana).trim();
  if (!trimmed) {
    return OTHER_ROW;
  }

  for (const ch of trimmed) {
    if (SKIP_CHAR_RE.test(ch)) {
      continue;
    }

    const normalized = normalizeCharForRow(ch);
    if (!normalized) {
      continue;
    }

    if (CHAR_TO_ROW.has(normalized)) {
      return CHAR_TO_ROW.get(normalized);
    }

    // 第一個有效字元不是假名 → 歸入其他
    return OTHER_ROW;
  }

  return OTHER_ROW;
}

/**
 * 取得行在 ROW_ORDER 中的索引；找不到時回傳 OTHER_ROW 的索引。
 * @param {string} row
 * @returns {number}
 */
export function getRowOrderIndex(row) {
  const idx = ROW_ORDER.indexOf(row);
  return idx >= 0 ? idx : ROW_ORDER.length - 1;
}

/**
 * 比較兩個假名排序鍵。
 * 回傳負數表示 a 排在 b 前，正數表示 a 排在 b 後，0 表示相同。
 *
 * 規則：
 * 1. 先以 normalizeKana 正規化。
 * 2. 逐字比較五十音順序索引；假名字元優先於非假名字元。
 * 3. 非假名字元之間以字元碼比較。
 * 4. 前綴相同時，較短者在前。
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareKana(a, b) {
  const na = normalizeKana(a);
  const nb = normalizeKana(b);

  const len = Math.min(na.length, nb.length);

  for (let i = 0; i < len; i += 1) {
    const ca = na[i];
    const cb = nb[i];

    if (ca === cb) {
      continue;
    }

    const oa = CHAR_ORDER.get(ca);
    const ob = CHAR_ORDER.get(cb);

    if (oa !== undefined && ob !== undefined) {
      return oa - ob;
    }
    if (oa !== undefined) {
      return -1; // 假名排在非假名之前
    }
    if (ob !== undefined) {
      return 1;
    }

    // 兩者皆非假名：以字元碼比較
    return ca < cb ? -1 : 1;
  }

  return na.length - nb.length;
}

/**
 * 判斷排序鍵是否以可辨識的假名開頭（跳過空白與標點後）。
 * 供表單即時提示使用。
 * @param {string} kana
 * @returns {boolean}
 */
export function hasValidKanaStart(kana) {
  return getKanaRow(kana) !== OTHER_ROW;
}

/**
 * 建立可直接傳給 Array.prototype.sort 的比較函式。
 * 依序比較：行順序 → 假名排序鍵 → 標題（可選）。
 *
 * @param {object} [options]
 * @param {boolean} [options.favoriteFirst=false] 是否將收藏項目置頂
 * @returns {(a: object, b: object) => number}
 */
export function createMangaComparator(options = {}) {
  const { favoriteFirst = false } = options;

  return function compare(a, b) {
    if (favoriteFirst) {
      const fa = a && a.favorite ? 1 : 0;
      const fb = b && b.favorite ? 1 : 0;
      if (fa !== fb) {
        return fb - fa; // true 在前
      }
    }

    const rowA = getKanaRow(a && a.kana);
    const rowB = getKanaRow(b && b.kana);
    const rowDiff = getRowOrderIndex(rowA) - getRowOrderIndex(rowB);
    if (rowDiff !== 0) {
      return rowDiff;
    }

    const kanaDiff = compareKana(a && a.kana, b && b.kana);
    if (kanaDiff !== 0) {
      return kanaDiff;
    }

    const titleA = (a && a.title) || "";
    const titleB = (b && b.title) || "";
    return titleA.localeCompare(titleB, "zh-Hant");
  };
}
