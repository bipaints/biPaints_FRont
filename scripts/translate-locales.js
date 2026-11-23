/**
 * translate-locales.js — automatic Hindi & Gujarati locale generator.
 *
 * Content is written ONCE, in English, in src/locales/en.js.
 * This script machine-translates every string in en.js and writes:
 *
 *   src/locales/hi.js   (हिंदी)     — AUTO-GENERATED, do not edit
 *   src/locales/gu.js   (ગુજરાતી)   — AUTO-GENERATED, do not edit
 *
 * It runs automatically through the Vite plugin in vite.config.js
 * (on `npm run dev` start, whenever en.js is saved, and before
 * `npm run build`). It can also be run by hand: `npm run translate`.
 *
 * How it works
 * - Every translation is cached in src/locales/translation-cache.json,
 *   keyed by the English text. Only new or changed English strings are
 *   sent for translation; unchanged strings never hit the network.
 * - To correct a machine translation, edit its value in the cache file.
 *   It is kept as long as the English text stays the same.
 * - Brand names (BI Group, BI Paints, …) and {placeholders} are protected
 *   so they are never translated or broken.
 * - Engines (free, no API key): Google Translate's public "gtx" endpoint,
 *   falling back to MyMemory. Both are only called here, at dev/build
 *   time — website visitors never contact a translation service.
 * - If translation fails (offline, rate-limited), the build still
 *   succeeds; untranslated strings are written in English and are
 *   retried on the next run.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES_DIR = path.join(ROOT, "src", "locales");
export const SOURCE_FILE = path.join(LOCALES_DIR, "en.js");
const CACHE_FILE = path.join(LOCALES_DIR, "translation-cache.json");

export const TARGET_LANGUAGES = {
  hi: "Hindi (हिंदी)",
  gu: "Gujarati (ગુજરાતી)",
};

/** Names that must stay exactly as written (longest match wins). Extend as needed. */
export const PROTECTED_TERMS = [
  /\{\w+\}/g, // runtime placeholders such as {n} or {name}
  /\bBI Group Of Companies\b/g,
  /\bBI(?:\s+(?:Group|Paints|PAINTS|Foundation|Insider|Homeopathic|Homeopathy|Engineering|Electronics|Agriculture|Modular|Painting Solution|Air Conditioner|Clothes|E-commerce))?\b/g,
  /\bBiGroup\b/g,
  /\bAM\/NS India\b/g,
  /\bArcelorMittal\b/g,
  /\bNippon Steel(?: India)?\b/g,
  /\bGodrej\b/g,
];

const REQUEST_TIMEOUT_MS = 20000;
const BATCH_CHAR_BUDGET = 3000;
const BATCH_MAX_ITEMS = 40;

// ── helpers ──────────────────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const collectStrings = (node, out = new Set()) => {
  if (typeof node === "string") {
    if (/[A-Za-z]/.test(node)) out.add(node);
  } else if (Array.isArray(node)) node.forEach((n) => collectStrings(n, out));
  else if (node && typeof node === "object") Object.values(node).forEach((n) => collectStrings(n, out));
  return out;
};

const mapStrings = (node, fn) => {
  if (typeof node === "string") return fn(node);
  if (Array.isArray(node)) return node.map((n) => mapStrings(n, fn));
  if (node && typeof node === "object") {
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, mapStrings(v, fn)]));
  }
  return node;
};

/** Replace protected terms with [[i]] tokens (Google keeps these intact). */
const protect = (text) => {
  const terms = [];
  let out = text;
  for (const pattern of PROTECTED_TERMS) {
    out = out.replace(pattern, (match) => {
      terms.push(match);
      return `[[${terms.length - 1}]]`;
    });
  }
  return { text: out, terms };
};

/** Restore tokens; returns null if a token went missing (translation rejected). */
const restore = (translated, terms) => {
  let out = translated.replace(/\[\[\s*(\d+)\s*\]\]/g, (m, i) => terms[Number(i)] ?? m);
  const allPresent = terms.every((term) => out.includes(term));
  return allPresent && !/\[\[\s*\d+\s*\]\]/.test(out) ? out : null;
};

const fetchWithTimeout = async (url, options = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

// ── engines ──────────────────────────────────────────────────────────

/** Google Translate public endpoint — batch of strings in one request. */
async function googleBatch(texts, lang) {
  const body = new URLSearchParams();
  texts.forEach((t) => body.append("q", t));
  const res = await fetchWithTimeout(
    `https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=${lang}&format=text`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body,
    }
  );
  if (!res.ok) throw new Error(`Google HTTP ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data) ? data : [data];
  if (list.length !== texts.length) throw new Error("Google returned an unexpected batch size");
  return list.map((item) => (Array.isArray(item) ? item[0] : item));
}

/** MyMemory free API — one string per request (fallback only). */
async function myMemory(text, lang) {
  const url = `https://api.mymemory.translated.net/get?langpair=en|${lang}&q=${encodeURIComponent(text)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  if (data.responseStatus !== 200 || data.quotaFinished) throw new Error(`MyMemory: ${data.responseDetails}`);
  return data.responseData.translatedText;
}

const makeBatches = (items) => {
  const batches = [];
  let current = [];
  let size = 0;
  for (const item of items) {
    if (current.length && (size + item.length > BATCH_CHAR_BUDGET || current.length >= BATCH_MAX_ITEMS)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += item.length;
  }
  if (current.length) batches.push(current);
  return batches;
};

/** Translate a list of English strings; returns Map(english → translation) of successes. */
async function translateAll(strings, lang, log) {
  const results = new Map();
  const prepared = strings.map((s) => ({ source: s, ...protect(s) }));
  const pending = [];

  for (const batch of makeBatches(prepared.map((p) => p.text))) {
    const items = prepared.splice(0, batch.length);
    let translated = null;
    for (let attempt = 0; attempt < 3 && !translated; attempt++) {
      try {
        translated = await googleBatch(batch, lang);
      } catch (err) {
        if (attempt === 2) log.warn(`  Google batch failed (${err.message}); trying fallback`);
        else await sleep(1000 * (attempt + 1));
      }
    }
    items.forEach((item, i) => {
      const restored = translated ? restore(translated[i], item.terms) : null;
      if (restored) results.set(item.source, restored);
      else pending.push(item);
    });
    await sleep(150); // be gentle with the free endpoint
  }

  // Fallback: retry individually with Google, then MyMemory
  for (const item of pending) {
    for (const engine of [async (t) => (await googleBatch([t], lang))[0], myMemory]) {
      try {
        const restored = restore(await engine(item.text, lang), item.terms);
        if (restored) {
          results.set(item.source, restored);
          break;
        }
      } catch {
        /* try next engine */
      }
    }
    await sleep(150);
  }
  return results;
}

// ── main ─────────────────────────────────────────────────────────────

const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return fallback;
  }
};

/** Write only when content changed (avoids needless dev-server reloads). */
const writeIfChanged = async (file, content) => {
  const existing = await fs.readFile(file, "utf8").catch(() => null);
  if (existing === content) return false;
  await fs.writeFile(file, content, "utf8");
  return true;
};

const renderLocale = (lang, dict) =>
  `/**
 * ${TARGET_LANGUAGES[lang]} translations.
 *
 * AUTO-GENERATED from src/locales/en.js by scripts/translate-locales.js.
 * DO NOT EDIT — changes are overwritten. Edit English in en.js; to fix a
 * translation, edit its entry in src/locales/translation-cache.json.
 */
const ${lang} = ${JSON.stringify(dict, null, 2)};

export default ${lang};
`;

export async function translateLocales({ log = console } = {}) {
  // Cache-busting query so the dev server always reads the latest en.js
  const { default: en } = await import(`${pathToFileURL(SOURCE_FILE).href}?t=${Date.now()}`);
  const strings = [...collectStrings(en)];
  const cache = await readJson(CACHE_FILE, {});
  const summary = {};

  for (const lang of Object.keys(TARGET_LANGUAGES)) {
    const langCache = cache[lang] || {};
    const missing = strings.filter((s) => !(s in langCache));

    if (missing.length) {
      log.info(`[translate] ${lang}: translating ${missing.length} new/changed string(s)…`);
      const translated = await translateAll(missing, lang, log);
      translated.forEach((value, key) => (langCache[key] = value));
      const failed = missing.length - translated.size;
      if (failed) log.warn(`[translate] ${lang}: ${failed} string(s) not translated — English will be shown`);
    }

    // Drop cache entries whose English text no longer exists, keep order stable
    cache[lang] = Object.fromEntries(
      strings.filter((s) => s in langCache).map((s) => [s, langCache[s]])
    );

    // Untranslated strings keep their English text (graceful fallback)
    const dict = mapStrings(en, (s) => cache[lang][s] ?? s);
    const changed = await writeIfChanged(path.join(LOCALES_DIR, `${lang}.js`), renderLocale(lang, dict));
    summary[lang] = { strings: strings.length, translated: Object.keys(cache[lang]).length, changed };
  }

  await writeIfChanged(CACHE_FILE, JSON.stringify(cache, null, 2) + "\n");
  return summary;
}

// CLI: `npm run translate`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  translateLocales()
    .then((summary) => {
      for (const [lang, s] of Object.entries(summary)) {
        console.log(`[translate] ${lang}: ${s.translated}/${s.strings} strings${s.changed ? " (updated)" : ""}`);
      }
    })
    .catch((err) => {
      console.error("[translate] failed:", err.message);
      process.exitCode = 1;
    });
}
