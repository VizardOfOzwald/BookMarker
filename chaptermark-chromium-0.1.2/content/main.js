"use strict";
(() => {
  // src/shared/normalize.ts
  var STOPWORDS = /* @__PURE__ */ new Set([
    "read",
    "reading",
    "online",
    "free",
    "official",
    "english",
    "manga",
    "manhwa",
    "manhua",
    "novel",
    "webnovel",
    "webtoon",
    "comic",
    "comics",
    "chapter",
    "chapters",
    "latest",
    "raw",
    "scan",
    "scans",
    "color",
    "colored",
    "light",
    "the",
    "a",
    "an",
    "of",
    "for"
  ]);
  function normalizeTitle(raw) {
    return raw.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").split(" ").filter((w) => w.length > 0 && !STOPWORDS.has(w)).join(" ").trim();
  }
  function isValidChapter(c) {
    return !!c && /^\d{1,5}(\.\d{1,2})?$/.test(c);
  }
  function relativeTime(ts) {
    const d = Date.now() - ts;
    const MIN = 6e4;
    const HOUR = 36e5;
    const DAY = 864e5;
    if (d < MIN) return "just now";
    if (d < HOUR) return `${Math.floor(d / MIN)}m ago`;
    if (d < DAY) return `${Math.floor(d / HOUR)}h ago`;
    if (d < 30 * DAY) return `${Math.floor(d / DAY)}d ago`;
    return `${Math.floor(d / (30 * DAY))}mo ago`;
  }
  function titleCaseSlug(slug) {
    return slug.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // src/shared/detect.ts
  var CH_WORD = "(?:chapters|chapter|episode_no|episode|capitulo|chapitre|kapitel|chap|ch|cap|eps|ep)";
  var NUM = "(\\d{1,5}(?:\\.\\d{1,2})?)";
  var TITLE_SEP = "[\\s#:.\\u00b7-]*";
  var URL_CH_RE = new RegExp(
    `(?:^|[/_\\-.])(?:${CH_WORD})[/_\\-. ]?${NUM}(?=$|[/_\\-.#?])`,
    "i"
  );
  var SEARCH_CH_RE = new RegExp(`(?:[?&]|^)${CH_WORD}=${NUM}(?=&|$)`, "i");
  var TITLE_CH_RE = new RegExp(`(?:${CH_WORD})${TITLE_SEP}${NUM}`, "i");
  var JUNK_RE = /\b(read|reading|online|free|official|english|raw|latest|update|chapter|chapters|manga|manhwa|manhua|novel|webnovel|webtoon|comic|comics|scan|scans|spoilers|page|pages)\b/gi;
  function extractChapterNumber(text) {
    const m = /(\d{1,5}(?:\.\d{1,2})?)/.exec(text ?? "");
    return m && isValidChapter(m[1]) ? m[1] : null;
  }
  var UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  var HEXBLOB_RE = /(?<![\da-f])[0-9a-f]{10,}(?![\da-f])/gi;
  function stripHashTokens(s) {
    return s.replace(UUID_RE, " ").replace(HEXBLOB_RE, " ").replace(/\s+/g, " ").trim();
  }
  function chapterFromUrl(path) {
    const m = URL_CH_RE.exec(path);
    const n = m?.[1];
    return n && isValidChapter(n) ? n : null;
  }
  function chapterFromSearch(search) {
    const m = SEARCH_CH_RE.exec(search);
    const n = m?.[1];
    return n && isValidChapter(n) ? n : null;
  }
  function parseTitle(raw) {
    if (!raw) return null;
    const m = TITLE_CH_RE.exec(raw);
    if (!m) return null;
    const chapter = m[1];
    if (!isValidChapter(chapter)) return null;
    return {
      chapter,
      before: raw.slice(0, m.index),
      after: raw.slice(m.index + m[0].length)
    };
  }
  function cleanSeriesCandidate(raw) {
    if (!raw) return null;
    let s = raw.replace(JUNK_RE, " ");
    s = s.replace(/[|–—:·»«"'()[\]{}]/g, " ");
    s = s.replace(/[-_]+/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    s = s.replace(/^(the|a|an)\s+/i, "");
    s = s.replace(/\s+(the|a|an)$/i, "");
    s = s.trim();
    if (s.length < 2 || s.length > 80) return null;
    if (!/[a-z]/i.test(s)) return null;
    if (/^\d[\d\s.]*$/.test(s)) return null;
    if (normalizeTitle(s).length < 2) return null;
    return s;
  }
  var CH_PHRASE_RE = new RegExp(
    [
      "(?<![\\p{L}])(?:chapters?|chaps?|ch|episode|eps?|ep|cap[i\xED]t[u\xFAo]los?|caps?|chapitre|kapitel|\u0433\u043B\u0430\u0432\u0430|\u0433\u043B\u0430\u0432\u044B|\u0433\u043B|\uD654\uC218)\\s*[:#.\\-\u2013\u2014]?\\s*\\d{1,5}(?:\\.\\d{1,2})?(?![\\p{L}\\p{N}])",
      "\u7B2C\\s*\\d{1,5}(?:\\.\\d{1,2})?\\s*[\u8A71\u56DE]",
      "(?<![\\p{L}\\p{N}])\\d{1,5}(?:\\.\\d{1,2})?\\s*[\u8A71\u56DE\uD654](?![\\p{L}])"
    ].join("|"),
    "giu"
  );
  function cleanTaughtTitle(raw, host) {
    if (!raw) return null;
    let s = stripHashTokens(raw);
    s = s.replace(CH_PHRASE_RE, " ");
    s = s.replace(JUNK_RE, " ");
    s = s.replace(/[|–—:·»«"'()[\]{}]/g, " ");
    s = s.replace(/[-_]+/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    if (host) {
      const h = host.replace(/^www\./, "");
      const label = h.split(".")[0];
      const junkTokens = new Set(
        [h, `www.${h}`, label, label && `www.${label}`].filter(Boolean)
      );
      s = s.split(" ").filter((t) => !junkTokens.has(t.toLowerCase())).join(" ").trim();
    }
    s = s.replace(/\s+\d{1,5}(?:\.\d{1,2})?$/g, "").trim();
    if (s.length < 2 || s.length > 100) return null;
    if (!/\p{L}/u.test(s)) return null;
    if (/^[\p{N}\p{P}\s]+$/u.test(s)) return null;
    return s;
  }
  function seriesFromTitleCandidates(rawTitle) {
    const p = parseTitle(rawTitle);
    if (!p) return null;
    const before = cleanSeriesCandidate(p.before);
    if (before) return { title: before, chapter: p.chapter };
    const after = cleanSeriesCandidate(p.after);
    if (after) return { title: after, chapter: p.chapter };
    return null;
  }
  var STRUCTURAL_SEG_RE = /^(?:reader|reading|read|chapters?|episode|eps?|manga|manhwa|manhua|novel|webnovel|comics?|series|titles?|works?|watch|view|books?|volumes?|vol)$/i;
  function slugTitle(path) {
    const m = URL_CH_RE.exec(path);
    if (!m) return null;
    const before = path.slice(0, m.index);
    const segs = before.split("/").filter(Boolean);
    for (let i = segs.length - 1; i >= 0; i--) {
      if (STRUCTURAL_SEG_RE.test(segs[i])) continue;
      let cleaned = stripHashTokens(segs[i]);
      cleaned = cleaned.replace(/[-_]+/g, " ").trim();
      if (cleaned.length < 3 || !/[a-z]{3}/i.test(cleaned)) continue;
      if (normalizeTitle(cleaned).length < 2) continue;
      return titleCaseSlug(cleaned);
    }
    return null;
  }
  function urlSignature(pathAndQuery) {
    return pathAndQuery.replace(/\d{1,5}(?:\.\d{1,2})?/g, "{n}");
  }
  function recipeChapter(urlPath, urlSearch, recipe) {
    if (!recipe.urlChapterPattern) return null;
    const re = new RegExp(recipe.urlChapterPattern, "i");
    const m = re.exec(urlPath + urlSearch) ?? re.exec(urlPath);
    const n = m?.[1];
    return n && isValidChapter(n) ? n : null;
  }

  // src/shared/recipes.ts
  var BUILTIN_RECIPES = [
    {
      domain: "mangadex.org",
      source: "builtin",
      urlChapterPattern: "^/title/[^/]+/(\\d{1,5}(?:\\.\\d{1,2})?)(?:[/?#]|$)",
      createdAt: 0
    },
    {
      domain: "royalroad.com",
      source: "builtin",
      urlChapterPattern: "^/fiction/\\d+(?:/[^/]+)?/chapter/(\\d{1,5}(?:\\.\\d{1,2})?)(?:[/?#]|$)",
      createdAt: 0
    },
    {
      domain: "webtoons.com",
      source: "builtin",
      urlChapterPattern: "episode_no=(\\d{1,5})(?:&|$)",
      createdAt: 0
    }
  ];

  // src/shared/storage.ts
  var K = {
    series: "cm_series",
    recipes: "cm_recipes",
    settings: "cm_settings",
    events: "cm_events"
  };
  var DEFAULT_SETTINGS = {
    disabledDomains: [],
    confirmDismissed: [],
    bannerPosition: "bottom-right"
  };
  async function get(key, fallback) {
    const res = await chrome.storage.local.get(key);
    const v = res[key];
    return v === void 0 ? fallback : v;
  }
  var getSeriesMap = () => get(K.series, {});
  var getRecipes = () => get(K.recipes, []);
  async function findRecipe(host) {
    const custom = await getRecipes();
    for (const r of custom) {
      if (hostMatches(host, r.domain)) return r;
    }
    for (const r of BUILTIN_RECIPES) {
      if (hostMatches(host, r.domain)) return r;
    }
    return null;
  }
  function hostMatches(host, pattern) {
    const h = host.replace(/^www\./, "");
    if (pattern.startsWith("*.")) {
      const base = pattern.slice(2);
      return h === base || h.endsWith("." + base);
    }
    return h === pattern || h.endsWith("." + pattern);
  }
  async function getSettings() {
    const s = await get(K.settings, {});
    return { ...DEFAULT_SETTINGS, ...s };
  }

  // src/content/ui.ts
  var CARD_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.card {
  background: #1c1917; color: #fafaf9;
  border: 1px solid #44403c; border-radius: 12px;
  padding: 12px 14px;
  box-shadow: 0 10px 30px rgba(0,0,0,.35);
  font-size: 13px; line-height: 1.45;
}
.title { font-weight: 700; font-size: 14px; margin-bottom: 2px; }
.line { color: #d6d3d1; }
.line b { color: #fbbf24; font-weight: 600; }
.sub { color: #a8a29e; font-size: 12px; margin-top: 2px; }
.actions { display: flex; gap: 8px; margin-top: 10px; align-items: center; }
.btn {
  border: 1px solid #57534e; background: #292524; color: #fafaf9;
  border-radius: 8px; padding: 6px 10px; font-size: 12.5px; cursor: pointer;
}
.btn:hover { background: #44403c; }
.btn.primary { background: #f59e0b; border-color: #f59e0b; color: #1c1917; font-weight: 700; }
.btn.primary:hover { background: #d97706; }
.btn.ghost { background: transparent; }
.x {
  margin-left: auto; background: none; border: none; color: #a8a29e;
  font-size: 16px; cursor: pointer; line-height: 1; padding: 4px;
}
.x:hover { color: #fafaf9; }
`;
  function mountCard(opts) {
    const host = document.createElement("div");
    host.style.cssText = "all: initial; position: fixed; z-index: 2147483645; bottom: 16px; width: min(360px, calc(100vw - 32px));";
    host.style[opts.position === "bottom-left" ? "left" : "right"] = "16px";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${CARD_CSS}</style><div class="card"></div>`;
    document.documentElement.appendChild(host);
    return {
      host,
      shadow,
      close() {
        host.remove();
      }
    };
  }

  // src/content/banner.ts
  function showResumeBanner(info, opts) {
    const card = mountCard({ position: opts.position });
    const root = card.shadow.querySelector(".card");
    root.innerHTML = `
    <div class="title" data-t></div>
    <div class="line" data-l></div>
    <div class="sub" data-c hidden></div>
    <div class="actions">
      <button class="btn primary" data-go></button>
      <button class="x" aria-label="Dismiss">&times;</button>
    </div>
  `;
    root.querySelector("[data-t]").textContent = info.seriesTitle;
    const when = relativeTime(info.lastReadAt);
    const lineEl = root.querySelector("[data-l]");
    const strong = document.createElement("b");
    strong.textContent = `ch. ${info.storedChapter}`;
    lineEl.textContent = "";
    lineEl.append("Last read ", strong, ` \xB7 ${when}`);
    const cross = root.querySelector("[data-c]");
    if (info.crossSite) {
      cross.hidden = false;
      cross.textContent = `You are further along on ${info.crossSite.domain} (ch. ${info.crossSite.chapter})`;
    }
    const go = root.querySelector("[data-go]");
    go.textContent = info.mode === "behind" ? `Go to ch. ${info.storedChapter}` : info.mode === "index" ? `Resume ch. ${info.storedChapter}` : "Continue";
    const closeBtn = root.querySelector(".x");
    const auto = window.setTimeout(() => card.close(), 15e3);
    const close = () => {
      window.clearTimeout(auto);
      card.close();
    };
    closeBtn.addEventListener("click", close);
    go.addEventListener("click", () => {
      close();
      opts.onContinue();
    });
    return { close };
  }

  // src/content/confirm.ts
  function showConfirmCard(d, callbacks) {
    const card = mountCard({ position: "bottom-right" });
    const root = card.shadow.querySelector(".card");
    root.innerHTML = `
    <div class="title">Is this a chapter page?</div>
    <div class="line" data-detected></div>
    <div class="actions">
      <button class="btn primary" data-yes>Yes, track it</button>
      <button class="btn ghost" data-no>Not a chapter</button>
      <button class="btn ghost" data-teach>Teach</button>
      <button class="x" aria-label="Close">&times;</button>
    </div>
  `;
    const detected = root.querySelector("[data-detected]");
    const strong = document.createElement("b");
    strong.textContent = `chapter ${d.chapter}`;
    detected.textContent = "";
    if (d.seriesTitle) {
      const title = document.createElement("span");
      title.textContent = `\u201C${d.seriesTitle}\u201D \xB7 `;
      detected.append(title);
    }
    detected.append("Detected: ", strong);
    const finish = (fn) => () => {
      card.close();
      fn();
    };
    root.querySelector("[data-yes]").addEventListener(
      "click",
      finish(callbacks.onConfirm)
    );
    root.querySelector("[data-no]").addEventListener(
      "click",
      finish(callbacks.onNotChapter)
    );
    root.querySelector("[data-teach]").addEventListener(
      "click",
      finish(callbacks.onTeach)
    );
    root.querySelector(".x").addEventListener(
      "click",
      () => card.close()
    );
    const auto = window.setTimeout(() => card.close(), 2e4);
    window.addEventListener("pagehide", () => window.clearTimeout(auto), { once: true });
    return { close: () => card.close() };
  }

  // src/content/detector.ts
  function ogTitleText() {
    const og = document.querySelector('meta[property="og:title"]')?.getAttribute("content");
    return (og || document.title || "").trim();
  }
  function collectReaderSignals() {
    let images = 0;
    for (const img of Array.from(document.images)) {
      const r = img.getBoundingClientRect();
      if (r.width >= 200 && r.height >= 200) images++;
      if (images >= 3) break;
    }
    const textLength = (document.body?.innerText ?? "").length;
    return {
      images,
      textLength,
      readerish: images >= 3 || textLength >= 2500,
      weakReaderish: images >= 1 || textLength >= 1200
    };
  }
  function extractWithRecipe(recipe) {
    let title = null;
    if (recipe.titleSelector) {
      const el = document.querySelector(recipe.titleSelector);
      if (el) {
        title = cleanTaughtTitle(
          (el.textContent ?? "").trim(),
          location.hostname
        );
      }
    }
    if (!title && recipe.titleText) title = recipe.titleText;
    let chapter = null;
    if (recipe.chapterSelector) {
      const el = document.querySelector(recipe.chapterSelector);
      if (el) chapter = extractChapterNumber((el.textContent ?? "").trim());
    }
    if (!chapter) {
      chapter = recipeChapter(location.pathname, location.search, recipe);
    }
    if (!chapter && recipe.chapterText && isValidChapter(recipe.chapterText)) {
      chapter = recipe.chapterText;
    }
    return { title, chapter: chapter && isValidChapter(chapter) ? chapter : null };
  }
  function guardedTitleParse(raw, siteKey) {
    const t = seriesFromTitleCandidates(raw);
    if (!t) return null;
    if (normalizeTitle(t.title) === siteKey) return null;
    return t;
  }
  function cleanMetaTitle(raw, domain, siteKey) {
    const cleaned = cleanTaughtTitle(raw, domain);
    if (!cleaned) return null;
    if (normalizeTitle(cleaned) === siteKey) return null;
    return cleaned;
  }
  function detectPage(recipe) {
    const domain = location.hostname.replace(/^www\./, "");
    const url = location.href;
    const sig = collectReaderSignals();
    const ogTitle = ogTitleText();
    const docTitle = document.title || "";
    const siteKey = normalizeTitle(domain.split(".")[0] ?? domain);
    if (recipe) {
      const r = extractWithRecipe(recipe);
      if (r.chapter) {
        const title = r.title ?? seriesFromTitleCandidates(ogTitle)?.title ?? null;
        return {
          seriesTitle: title,
          seriesKey: title ? normalizeTitle(title) : null,
          chapter: r.chapter,
          domain,
          url,
          confidence: "high",
          source: "recipe",
          readerish: sig.readerish
        };
      }
    }
    const urlCh = chapterFromUrl(location.pathname);
    if (urlCh && (sig.readerish || sig.weakReaderish)) {
      const metaTitle = guardedTitleParse(ogTitle, siteKey)?.title ?? guardedTitleParse(docTitle, siteKey)?.title ?? cleanMetaTitle(ogTitle, domain, siteKey) ?? cleanMetaTitle(docTitle, domain, siteKey);
      const title = metaTitle ?? slugTitle(location.pathname);
      if (title) {
        return {
          seriesTitle: title,
          seriesKey: normalizeTitle(title),
          chapter: urlCh,
          domain,
          url,
          confidence: "high",
          source: "url",
          readerish: true
        };
      }
      return {
        seriesTitle: null,
        seriesKey: null,
        chapter: urlCh,
        domain,
        url,
        confidence: "none",
        source: "url",
        readerish: true
      };
    }
    const t = guardedTitleParse(ogTitle, siteKey) ?? guardedTitleParse(docTitle, siteKey);
    if (t && sig.readerish) {
      return {
        seriesTitle: t.title,
        seriesKey: normalizeTitle(t.title),
        chapter: t.chapter,
        domain,
        url,
        confidence: "medium",
        source: "title",
        readerish: true
      };
    }
    return {
      seriesTitle: null,
      seriesKey: null,
      chapter: null,
      domain,
      url,
      confidence: "none",
      source: "none",
      readerish: sig.readerish
    };
  }
  function isChapterUrl(u) {
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
      return URL_CH_RE.test(parsed.pathname) || URL_CH_RE.test(parsed.search);
    } catch {
      return false;
    }
  }

  // src/content/selector.ts
  var AD_RE = /(^|[\s_-])(ads?|advert|advertorial|adsbygoogle|admob|banner|sponsor|sponsored|popunder|popup|taboola|outbrain|googlesyndication|google_ads|doubleclick|propellerads)(?=$|[\s_-])/i;
  function classString(el) {
    return typeof el.className === "string" ? el.className : "";
  }
  function adSignal(el) {
    let s = `${el.id} ${classString(el)}`;
    let p = el.parentElement;
    for (let i = 0; p && i < 3; i++) {
      s += ` ${p.id} ${classString(p)}`;
      p = p.parentElement;
    }
    return s;
  }
  function isAdLike(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === "iframe" || tag === "embed" || tag === "object" || tag === "ins") return true;
    if (AD_RE.test(el.id) || AD_RE.test(classString(el))) return true;
    if (AD_RE.test(adSignal(el))) return true;
    try {
      if (el.closest('[id*="google_ads"],[class*="adsbygoogle"],[id*="adsbygoogle"]')) {
        return true;
      }
    } catch {
    }
    return false;
  }
  function buildSelector(el) {
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) {
      return `#${CSS.escape(el.id)}`;
    }
    const parts = [];
    let cur = el;
    for (let depth = 0; cur && depth < 4 && cur !== document.body; depth++) {
      const node = cur;
      if (node.id) {
        parts.unshift(`#${CSS.escape(node.id)}`);
        break;
      }
      let seg = node.tagName.toLowerCase();
      const classes = classString(node).split(/\s+/).filter((c) => c && !AD_RE.test(c));
      if (classes.length > 0) {
        seg += "." + classes.slice(0, 2).map(CSS.escape).join(".");
      }
      const parent = node.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter(
          (c) => c.tagName === node.tagName
        );
        if (sameTag.length > 1) {
          seg += `:nth-of-type(${Array.from(parent.children).indexOf(node) + 1})`;
        }
      }
      parts.unshift(seg);
      cur = parent;
    }
    return parts.join(" > ");
  }

  // src/content/teach.ts
  var TEACH_Z = 2147483646;
  var TEACH_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.cap {
  position: fixed; inset: 0; z-index: ${TEACH_Z};
  background: rgba(28,25,23,0.12); cursor: crosshair;
  pointer-events: auto;
}
.hl {
  position: fixed; z-index: ${TEACH_Z};
  border: 2px solid #f59e0b; border-radius: 4px;
  pointer-events: none; display: none;
  box-shadow: 0 0 0 2000px rgba(245,158,11,0.12);
}
.hl span {
  position: absolute; top: -22px; left: 0;
  background: #f59e0b; color: #1c1917; font-size: 11px; font-weight: 700;
  padding: 2px 6px; border-radius: 4px; white-space: nowrap; max-width: 320px;
  overflow: hidden; text-overflow: ellipsis;
}
.bar {
  position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
  z-index: ${TEACH_Z + 1};
  width: min(640px, calc(100vw - 24px));
  background: #1c1917; color: #fafaf9;
  border: 1px solid #44403c; border-radius: 12px;
  padding: 12px 14px; box-shadow: 0 10px 30px rgba(0,0,0,.4);
  font-size: 13px; line-height: 1.45;
  pointer-events: auto;
}
.bar-text { display: flex; flex-direction: column; gap: 2px; margin-bottom: 10px; }
.bar-text b { color: #fbbf24; font-size: 14px; }
.bar-text span { color: #d6d3d1; }
.bar-controls { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.bar-controls input {
  flex: 1 1 140px; min-width: 120px;
  background: #292524; color: #fafaf9; border: 1px solid #57534e;
  border-radius: 8px; padding: 6px 10px; font-size: 13px; outline: none;
}
.bar-controls input.narrow { flex: 0 0 96px; min-width: 96px; }
.bar-controls input:focus { border-color: #f59e0b; }
.btn {
  border: 1px solid #57534e; background: #292524; color: #fafaf9;
  border-radius: 8px; padding: 6px 10px; font-size: 12.5px; cursor: pointer;
}
.btn:hover { background: #44403c; }
.btn.primary { background: #f59e0b; border-color: #f59e0b; color: #1c1917; font-weight: 700; }
.btn.primary:hover { background: #d97706; }
.btn.danger { color: #f87171; }
.toast {
  position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
  z-index: ${TEACH_Z + 2};
  background: #1c1917; color: #fafaf9; border: 1px solid #44403c;
  border-radius: 10px; padding: 10px 14px; font-size: 13px;
  box-shadow: 0 10px 30px rgba(0,0,0,.4);
}
.hidden { display: none !important; }
`;
  var teaching = false;
  var teachPending = false;
  var picking = false;
  var teachRoot = null;
  var uiBar = null;
  var resolveCurrent = () => {
  };
  var toastFn = null;
  function isTeaching() {
    return teaching || teachPending;
  }
  function startTeach() {
    if (teaching || teachPending) return;
    teachPending = true;
    const launch = () => {
      teachPending = false;
      teaching = true;
      void runTeach().catch((err) => {
        try {
          console.error("[ChapterMark] teach mode failed:", err);
        } catch {
        }
      }).finally(() => {
        teaching = false;
      });
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", launch, { once: true });
    } else {
      launch();
    }
  }
  var buttonActions = /* @__PURE__ */ new WeakMap();
  function bindButton(btn, action) {
    buttonActions.set(btn, action);
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      action();
    });
  }
  function safePath(e) {
    try {
      return e.composedPath();
    } catch {
      return [];
    }
  }
  function insideBar(e) {
    if (!uiBar) return false;
    return safePath(e).includes(uiBar);
  }
  var shieldInstalled = false;
  function installEarlyShield() {
    const g = globalThis;
    if (shieldInstalled || g.__chaptermarkShield) return;
    shieldInstalled = true;
    g.__chaptermarkShield = true;
    const swallow = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onPointer = (e) => {
      if (!teaching || !e.isTrusted) return;
      swallow(e);
      if (insideBar(e)) handleUiPointer(e);
      else handlePagePointer(e);
    };
    for (const t of [
      "pointerdown",
      "mousedown",
      "pointerup",
      "mouseup",
      "click",
      "auxclick",
      "dblclick",
      "contextmenu"
    ]) {
      window.addEventListener(t, onPointer, true);
    }
    const onTouch = (e) => {
      if (!teaching || !e.isTrusted) return;
      swallow(e);
      if (e.type === "touchend") {
        if (insideBar(e)) handleUiPointer(e);
        else handlePagePointer(e);
      }
    };
    for (const t of ["touchstart", "touchend", "touchmove", "touchcancel"]) {
      window.addEventListener(t, onTouch, true);
    }
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keypress", onKey, true);
    window.addEventListener("keyup", onKey, true);
  }
  function handlePagePointer(e) {
    if (!picking) return;
    if (e.type === "contextmenu") {
      resolveCurrent({ kind: "cancel" });
      return;
    }
    if (e.type !== "click" && e.type !== "touchend") return;
    let x = 0;
    let y = 0;
    if (e instanceof MouseEvent) {
      x = e.clientX;
      y = e.clientY;
    } else {
      const t = e.changedTouches?.[0];
      if (!t) return;
      x = t.clientX;
      y = t.clientY;
    }
    pickAt(x, y);
  }
  function handleUiPointer(e) {
    const path = safePath(e);
    const btn = path.find(
      (n) => n instanceof HTMLButtonElement
    );
    const input = path.find(
      (n) => n instanceof HTMLInputElement
    );
    if (e.type === "mousedown" || e.type === "pointerdown" || e.type === "touchstart") {
      if (input) input.focus();
      else if (btn) btn.focus();
      return;
    }
    if (e.type === "click" || e.type === "touchend") {
      const action = btn ? buttonActions.get(btn) : void 0;
      if (action) action();
      else if (input) input.focus();
    }
  }
  var activeFields = [];
  function focusedField() {
    const ae = teachRoot?.shadowRoot?.activeElement ?? null;
    for (const f of activeFields) if (f.input === ae) return f;
    return null;
  }
  function focusedButton() {
    const ae = teachRoot?.shadowRoot?.activeElement;
    return ae instanceof HTMLButtonElement ? ae : null;
  }
  function cycleFocus(back) {
    const bar = teachRoot?.shadowRoot?.getElementById("bar");
    if (!bar) return;
    const items = Array.from(bar.querySelectorAll("input, button"));
    if (items.length === 0) return;
    const ae = teachRoot?.shadowRoot?.activeElement;
    let i = ae instanceof HTMLElement ? items.indexOf(ae) : -1;
    if (i < 0) i = back ? items.length - 1 : 0;
    else i = (i + (back ? -1 : 1) + items.length) % items.length;
    items[i]?.focus();
  }
  function onKey(e) {
    if (!teaching) return;
    if (e.isComposing || e.keyCode === 229) return;
    const swallow = () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    if (e.type !== "keydown") {
      swallow();
      return;
    }
    const inside = insideBar(e);
    const field = inside ? focusedField() : null;
    if (field) {
      swallow();
      handleFieldKey(e, field);
      return;
    }
    const btn = inside ? focusedButton() : null;
    if (btn && (e.key === "Enter" || e.key === " ")) {
      swallow();
      buttonActions.get(btn)?.();
      return;
    }
    if (inside && e.key === "Tab") {
      swallow();
      cycleFocus(e.shiftKey);
      return;
    }
    if (e.key === "Escape") {
      swallow();
      resolveCurrent({ kind: "cancel" });
      return;
    }
    swallow();
    if (e.key === "ArrowUp" || e.key === "PageUp") {
      window.scrollBy(0, e.key === "PageUp" ? -Math.round(window.innerHeight * 0.85) : -90);
    } else if (e.key === "ArrowDown" || e.key === "PageDown") {
      window.scrollBy(0, e.key === "PageDown" ? Math.round(window.innerHeight * 0.85) : 90);
    }
  }
  function handleFieldKey(e, field) {
    const input = field.input;
    const key = e.key;
    const ctrl = e.ctrlKey || e.metaKey;
    const len = input.value.length;
    const start = input.selectionStart ?? len;
    const end = input.selectionEnd ?? len;
    const setSel = (a, b) => {
      const max = input.value.length;
      const s = Math.max(0, Math.min(a, max));
      const t = Math.max(0, Math.min(b, max));
      try {
        input.setSelectionRange(Math.min(s, t), Math.max(s, t));
      } catch {
      }
    };
    const edit = (a, b, text) => {
      input.value = input.value.slice(0, a) + text + input.value.slice(b);
      field.anchor = null;
      setSel(a + text.length, a + text.length);
    };
    if (ctrl && (key === "a" || key === "A")) {
      field.anchor = null;
      input.select();
      return;
    }
    if (ctrl && (key === "c" || key === "C")) {
      const sel = input.value.slice(start, end);
      if (sel) void navigator.clipboard?.writeText(sel).catch(() => {
      });
      return;
    }
    if (ctrl && (key === "x" || key === "X")) {
      const sel = input.value.slice(start, end);
      if (sel) void navigator.clipboard?.writeText(sel).catch(() => {
      });
      if (start !== end) edit(start, end, "");
      return;
    }
    if (ctrl && (key === "v" || key === "V")) {
      void navigator.clipboard?.readText().then((t) => {
        if (!t) return;
        const s = input.selectionStart ?? input.value.length;
        const epos = input.selectionEnd ?? s;
        input.value = input.value.slice(0, s) + t + input.value.slice(epos);
        field.anchor = null;
        setSel(s + t.length, s + t.length);
      }).catch(() => {
      });
      return;
    }
    switch (key) {
      case "Enter":
        field.submit();
        return;
      case "Backspace":
        edit(start === end ? Math.max(0, start - 1) : start, end, "");
        return;
      case "Delete":
        edit(start, start === end ? Math.min(input.value.length, end + 1) : end, "");
        return;
      case "Home":
      case "End": {
        const pos = key === "Home" ? 0 : input.value.length;
        if (e.shiftKey) {
          if (field.anchor == null) field.anchor = start;
          setSel(pos, field.anchor);
        } else {
          field.anchor = null;
          setSel(pos, pos);
        }
        return;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        const toLeft = key === "ArrowLeft";
        const caret = start === end ? start : field.dir === "l" ? start : end;
        const pos = Math.max(0, Math.min(input.value.length, caret + (toLeft ? -1 : 1)));
        if (e.shiftKey) {
          if (field.anchor == null) field.anchor = caret;
          setSel(pos, field.anchor);
        } else {
          field.anchor = null;
          setSel(pos, pos);
        }
        field.dir = toLeft ? "l" : "r";
        return;
      }
    }
    if (key.length === 1 && !ctrl && !e.altKey) {
      edit(start, end, key);
    }
  }
  function buildUi() {
    const root = document.createElement("div");
    root.style.cssText = `all: initial; position: fixed; inset: 0; z-index: ${TEACH_Z}; pointer-events: none;`;
    const shadow = root.attachShadow({ mode: "open" });
    shadow.innerHTML = `
    <style>${TEACH_CSS}</style>
    <div class="cap" id="cap"></div>
    <div class="hl" id="hl"><span id="hlTag"></span></div>
    <div class="bar" id="bar">
      <div class="bar-text">
        <b>Teach Mode</b>
        <span id="hint">\u2026</span>
      </div>
      <div class="bar-controls" id="controls">
        <button class="btn danger" id="cancelBtn">Cancel</button>
      </div>
    </div>
    <div class="toast hidden" id="toast"></div>
  `;
    document.documentElement.appendChild(root);
    teachRoot = root;
    uiBar = shadow.getElementById("bar");
    const q = (id) => shadow.getElementById(id);
    const controls = q("controls");
    const toastEl = q("toast");
    let toastTimer;
    toastFn = (message) => {
      toastEl.textContent = message;
      toastEl.classList.remove("hidden");
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toastEl.classList.add("hidden"), 2600);
    };
    const registerField = (input, submit) => {
      const field = { input, submit, anchor: null, dir: "r" };
      activeFields.push(field);
      input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          submit();
        }
      });
      return field;
    };
    const ui = {
      root,
      shadow,
      cleanup() {
        window.clearTimeout(toastTimer);
        activeFields = [];
        uiBar = null;
        if (teachRoot === root) teachRoot = null;
        toastFn = null;
        root.remove();
      },
      setHint(hint) {
        q("hint").textContent = hint;
      },
      toast(message) {
        toastFn?.(message);
      },
      setControls(opts) {
        controls.innerHTML = "";
        activeFields = [];
        if (opts.typed !== void 0) {
          const input = document.createElement("input");
          input.id = "typedInput";
          input.placeholder = opts.typed;
          input.value = opts.typedValue ?? "";
          input.setAttribute("aria-label", "Type it instead");
          const submit = () => {
            const value = input.value.trim();
            if (value) resolveCurrent({ kind: "typed", value });
          };
          registerField(input, submit);
          const ok = document.createElement("button");
          ok.className = "btn";
          ok.textContent = "Use";
          bindButton(ok, submit);
          controls.append(input, ok);
          window.setTimeout(() => input.focus(), 50);
        }
        for (const f of opts.fields ?? []) {
          const input = document.createElement("input");
          input.value = f.value;
          input.placeholder = f.placeholder;
          input.setAttribute("aria-label", f.aria);
          if (f.narrow) input.className = "narrow";
          registerField(input, () => {
            const primary = controls.querySelector("button.primary");
            if (primary) buttonActions.get(primary)?.();
          });
          controls.append(input);
        }
        if (opts.skip) {
          const skip = document.createElement("button");
          skip.className = "btn";
          skip.textContent = "Skip";
          bindButton(skip, () => resolveCurrent({ kind: "skip" }));
          controls.append(skip);
        }
        for (const extra of opts.extraButtons ?? []) {
          const b = document.createElement("button");
          b.className = extra.primary ? "btn primary" : "btn";
          b.textContent = extra.label;
          bindButton(b, () => resolveCurrent({ kind: "extra", value: extra.value }));
          controls.append(b);
        }
        const cancel = document.createElement("button");
        cancel.className = "btn danger";
        cancel.textContent = "Cancel";
        bindButton(cancel, () => resolveCurrent({ kind: "cancel" }));
        controls.append(cancel);
      }
    };
    return ui;
  }
  function pickAt(x, y) {
    try {
      const cap = teachRoot?.shadowRoot?.getElementById("cap");
      let el;
      if (cap) {
        cap.style.pointerEvents = "none";
        el = document.elementFromPoint(x, y);
        cap.style.pointerEvents = "auto";
      } else {
        el = document.elementFromPoint(x, y);
      }
      if (!el || el === teachRoot) return;
      while (el instanceof SVGElement && el.parentElement) {
        el = el.parentElement;
      }
      const tag = el.tagName?.toLowerCase?.() ?? "";
      if (tag === "iframe" || tag === "embed" || tag === "object") {
        toastFn?.("That content is inside an embedded frame - Teach Mode cannot reach it. Click the page content itself.");
        return;
      }
      if (isAdLike(el)) {
        toastFn?.("That looks like an ad element - pick the real content instead");
        return;
      }
      const anchor = el.closest("a");
      resolveCurrent({
        kind: "el",
        selector: buildSelector(el),
        label: pickLabel(el),
        href: anchor?.href
      });
    } catch (err) {
      try {
        console.error("[ChapterMark] pick failed:", err);
      } catch {
      }
      toastFn?.("Pick failed - click the element again");
    }
  }
  function pickLabel(el) {
    const txt = (el.textContent ?? "").trim();
    if (txt) return txt.slice(0, 120);
    const img = el.tagName.toLowerCase() === "img" ? el : el.querySelector("img");
    const alt = img?.getAttribute("alt") ?? el.getAttribute("aria-label") ?? el.getAttribute("title") ?? "";
    return alt.trim().slice(0, 120);
  }
  function hideOverlay(ui) {
    const cap = ui.shadow.getElementById("cap");
    const hl = ui.shadow.getElementById("hl");
    if (cap) cap.style.display = "none";
    if (hl) hl.style.display = "none";
  }
  function textOfSelector(selector) {
    return (document.querySelector(selector)?.textContent ?? "").trim();
  }
  function deriveUrlChapterPattern() {
    const target = location.pathname + location.search;
    if (URL_CH_RE.test(target)) return URL_CH_RE.source;
    if (chapterFromSearch(target)) return SEARCH_CH_RE.source;
    return void 0;
  }
  var TEACH_WATCHDOG_MS = 24e4;
  async function runTeach() {
    const host = location.hostname.replace(/^www\./, "");
    const ui = buildUi();
    const watchdog = window.setTimeout(
      () => resolveCurrent({ kind: "cancel" }),
      TEACH_WATCHDOG_MS
    );
    try {
      while (true) {
        let title = null;
        const titleGuess = cleanTaughtTitle(ogTitleText(), host) ?? cleanTaughtTitle(document.title || "", host) ?? slugTitle(location.pathname + location.search) ?? "";
        while (true) {
          hideOverlay(ui);
          const pick = await pickElement(ui, {
            hint: "Click the element showing the SERIES TITLE - or edit the name pre-filled below. Wheel/arrows scroll, Esc cancels.",
            typed: "series name\u2026",
            typedValue: titleGuess
          });
          if (pick.kind === "cancel") return;
          if (pick.kind === "skip") continue;
          if (pick.kind === "typed") {
            const t = cleanTaughtTitle(pick.value);
            if (!t) {
              ui.toast("That name is too short to track - try again.");
              continue;
            }
            title = { text: t };
            break;
          }
          if (pick.kind === "el") {
            const cleaned = cleanTaughtTitle(pick.label, host);
            if (!cleaned) {
              ui.toast(
                pick.label ? "Could not read a title from that text - click the title itself, or type it below." : "That element has no text (an image?). Click the title text, or type it below."
              );
              continue;
            }
            title = { text: cleaned, selector: pick.selector };
            break;
          }
        }
        let chapter = null;
        const chapterGuess = chapterFromUrl(location.pathname) ?? chapterFromSearch(location.search) ?? "";
        while (true) {
          hideOverlay(ui);
          const pick = await pickElement(ui, {
            hint: "Click the CHAPTER NUMBER element - or edit the number pre-filled below (e.g. 145).",
            typed: "e.g. 145",
            typedValue: chapterGuess
          });
          if (pick.kind === "cancel") return;
          if (pick.kind === "skip") continue;
          if (pick.kind === "typed") {
            const c = extractChapterNumber(pick.value);
            if (!c) {
              ui.toast("That does not look like a chapter number - try again.");
              continue;
            }
            chapter = { text: c };
            break;
          }
          if (pick.kind === "el") {
            const c = extractChapterNumber(pick.label);
            if (!c) {
              ui.toast(
                "No chapter number found in that element - click the number text, or type it below."
              );
              continue;
            }
            chapter = { text: c, selector: pick.selector };
            break;
          }
        }
        hideOverlay(ui);
        const nextPick = await pickElement(ui, {
          hint: "Click the NEXT CHAPTER button or link (optional - Skip if there is none). Buttons work too.",
          skip: true
        });
        if (nextPick.kind === "cancel") return;
        const nextSelector = nextPick.kind === "el" ? nextPick.selector : void 0;
        const pickedTitle = title;
        const pickedChapter = chapter;
        if (!pickedTitle || !pickedChapter) return;
        hideOverlay(ui);
        const autoTitle = pickedTitle.selector ? cleanTaughtTitle(textOfSelector(pickedTitle.selector), host) : null;
        const autoChapter = pickedChapter.selector ? extractChapterNumber(textOfSelector(pickedChapter.selector)) : null;
        ui.setHint(
          `Recipe ready for ${host}. Check the values - edit anything wrong, then save.`
        );
        ui.setControls({
          fields: [
            { value: autoTitle ?? pickedTitle.text, placeholder: "series title", aria: "Series title" },
            {
              value: autoChapter ?? pickedChapter.text,
              placeholder: "chapter",
              aria: "Chapter number",
              narrow: true
            }
          ],
          extraButtons: [
            { label: "Save & track", primary: true, value: "save" },
            { label: "Start over", value: "redo" }
          ]
        });
        const choice = await new Promise((resolve) => {
          resolveCurrent = (p) => {
            if (p.kind === "extra") {
              if (p.value === "save") {
                const titleField = activeFields.find(
                  (f) => f.input.getAttribute("aria-label") === "Series title"
                );
                const chapterField = activeFields.find(
                  (f) => f.input.getAttribute("aria-label") === "Chapter number"
                );
                resolve({
                  kind: "save",
                  title: (titleField?.input.value ?? "").trim() || autoTitle || pickedTitle.text,
                  chapter: (chapterField?.input.value ?? "").trim() || autoChapter || pickedChapter.text
                });
              } else {
                resolve({ kind: "redo" });
              }
            } else if (p.kind === "cancel") {
              resolve({ kind: "cancel" });
            }
          };
        });
        if (choice.kind === "cancel") return;
        if (choice.kind === "redo") continue;
        const finalTitle = cleanTaughtTitle(choice.title, host);
        const finalChapter = isValidChapter(choice.chapter) ? choice.chapter : null;
        if (!finalTitle || !finalChapter) {
          ui.toast("Could not resolve that pick - try again, or type the value.");
          continue;
        }
        if (!normalizeTitle(finalTitle)) {
          ui.toast("The title needs letters or numbers to be trackable - please fix it.");
          continue;
        }
        const titleTrusted = !!pickedTitle.selector && !!autoTitle && normalizeTitle(autoTitle) === normalizeTitle(finalTitle);
        const chapterTrusted = !!pickedChapter.selector && autoChapter === finalChapter;
        const recipe = {
          domain: host,
          source: "taught",
          titleSelector: titleTrusted ? pickedTitle.selector : void 0,
          titleText: titleTrusted ? void 0 : finalTitle,
          chapterSelector: chapterTrusted ? pickedChapter.selector : void 0,
          urlChapterPattern: chapterTrusted ? void 0 : deriveUrlChapterPattern(),
          chapterText: chapterTrusted ? void 0 : finalChapter,
          nextSelector,
          createdAt: Date.now()
        };
        const detection = {
          seriesTitle: finalTitle,
          seriesKey: normalizeTitle(finalTitle),
          chapter: finalChapter,
          domain: host,
          url: location.href,
          confidence: "high",
          source: "recipe",
          readerish: true
        };
        try {
          await chrome.runtime.sendMessage({ type: "recipeSaved", recipe, detection });
        } catch {
        }
        ui.toast(`Saved - "${finalTitle}" is now tracked on ${host}. Reloading\u2026`);
        window.setTimeout(() => location.reload(), 1600);
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        return;
      }
    } finally {
      window.clearTimeout(watchdog);
      ui.cleanup();
    }
  }
  function pickElement(ui, opts) {
    return new Promise((resolve) => {
      let settled = false;
      const settle = (p) => {
        if (settled) return;
        settled = true;
        picking = false;
        resolve(p);
      };
      resolveCurrent = settle;
      picking = true;
      const cap = ui.shadow.getElementById("cap");
      const hl = ui.shadow.getElementById("hl");
      const hlTag = ui.shadow.getElementById("hlTag");
      cap.style.display = "";
      ui.setHint(opts.hint);
      ui.setControls({
        typed: opts.typed,
        typedValue: opts.typedValue,
        skip: opts.skip
      });
      const pointToElement = (x, y) => {
        cap.style.pointerEvents = "none";
        const el = document.elementFromPoint(x, y);
        cap.style.pointerEvents = "auto";
        if (el && uiBar && (el === uiBar || uiBar.contains(el))) return null;
        return el;
      };
      cap.onmousemove = (e) => {
        const me = e;
        const el = pointToElement(me.clientX, me.clientY);
        if (!el || el === ui.root) {
          hl.style.display = "none";
          return;
        }
        const r = el.getBoundingClientRect();
        hl.style.display = "";
        hl.style.left = `${r.left}px`;
        hl.style.top = `${r.top}px`;
        hl.style.width = `${r.width}px`;
        hl.style.height = `${r.height}px`;
        const label = pickLabel(el);
        hlTag.textContent = isAdLike(el) ? "looks like an ad - avoid" : `${el.tagName.toLowerCase()}${label ? `: ${label.slice(0, 40)}` : " (no text)"}`;
      };
      cap.onclick = (e) => {
        const me = e;
        me.preventDefault();
        me.stopPropagation();
        pickAt(me.clientX, me.clientY);
      };
      cap.oncontextmenu = (e) => {
        e.preventDefault();
        resolveCurrent({ kind: "cancel" });
      };
    });
  }

  // src/content/reader.ts
  function watchCompletion(getInfo, onFinish) {
    let fired = false;
    let visibleMs = 0;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (document.visibilityState === "visible") visibleMs += dt;
      if (fired || visibleMs < 8e3) return;
      const info = getInfo();
      if (!info) return;
      if (readerProgress() >= 0.95) {
        fired = true;
        onFinish(info);
        window.clearInterval(timer);
      }
    }, 1e3);
    return () => window.clearInterval(timer);
  }
  function isBigImage(img) {
    const r = img.getBoundingClientRect();
    return r.width >= 200 && r.height >= 200;
  }
  function readerProgress() {
    const imgs = Array.from(document.images).filter(isBigImage);
    if (imgs.length >= 3) {
      let top = Infinity;
      let bottom = -Infinity;
      for (const img of imgs) {
        const r = img.getBoundingClientRect();
        const absTop = r.top + window.scrollY;
        top = Math.min(top, absTop);
        bottom = Math.max(bottom, absTop + r.height);
      }
      const span = bottom - top;
      if (span > 0) {
        return Math.min(1, (window.scrollY + window.innerHeight - top) / span);
      }
    }
    const h = document.documentElement.scrollHeight;
    return h > 0 ? Math.min(1, (window.scrollY + window.innerHeight) / h) : 0;
  }
  function interceptNextChapter(getNextSelector, onGesture, onNextClick) {
    const handler = (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const selector = getNextSelector();
      if (!selector) return;
      const target = e.target;
      const control = target?.closest?.(selector);
      if (!control) return;
      const href = control.getAttribute("href");
      let url = null;
      if (href) {
        try {
          url = new URL(href, location.href).href;
        } catch {
          url = null;
        }
      }
      onGesture(url);
      onNextClick?.();
      if (url && isChapterUrl(url)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        location.assign(url);
      }
    };
    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }
  function bumpChapterInUrl(p, currentChapter) {
    if (UUID_RE.test(p)) return null;
    const m = chapterFromUrl(p) !== null ? /(?:chapter|ch|ep|episode)[^/\d]*(\d{1,5})/i.exec(p) : null;
    if (!m) return null;
    if (m[1] !== currentChapter.split(".")[0]) return null;
    const absIndex = (m.index ?? 0) + m[0].indexOf(m[1]);
    const next = String(parseInt(m[1], 10) + 1);
    return p.slice(0, absIndex) + next + p.slice(absIndex + m[1].length);
  }

  // src/content/main.ts
  var TEACH_FLAG = "__chaptermark_teach";
  var injectedLate = document.readyState !== "loading";
  function startTeachSafely() {
    if (!injectedLate) {
      startTeach();
      return;
    }
    try {
      window.sessionStorage.setItem(TEACH_FLAG, "1");
    } catch {
      startTeach();
      return;
    }
    location.reload();
  }
  var cleanupFns = [];
  var activeCard = null;
  var lastProcessedUrl = "";
  var lastProcessedTitle = "";
  var debounceTimer;
  function send(msg) {
    return chrome.runtime.sendMessage(msg).then((r) => r).catch(() => null);
  }
  function cleanupAll() {
    for (const fn of cleanupFns) fn();
    cleanupFns = [];
    if (activeCard) {
      activeCard.close();
      activeCard = null;
    }
  }
  async function seriesKnown(key) {
    const map = await getSeriesMap();
    return Boolean(map[key]);
  }
  function sendRecord(d) {
    void send({ type: "record", detection: d });
  }
  function startWatcher(d, recipe) {
    if (!d.seriesKey || !d.chapter) return;
    const key = d.seriesKey;
    const chapter = d.chapter;
    const domain = d.domain;
    cleanupFns.push(
      watchCompletion(
        () => ({ seriesKey: key, chapter, domain }),
        (info) => void send({ type: "chapterFinished", ...info })
      )
    );
    if (recipe?.nextSelector) {
      cleanupFns.push(
        interceptNextChapter(
          () => recipe.nextSelector ?? null,
          (expected) => void send({ type: "navGesture", expectedUrl: expected }),
          // Paginated/paged readers (kagane.moe shows one page at a time) can
          // never reach 95% document scroll, so the dwell watcher never fires.
          // Deliberately clicking the taught next-chapter control is the
          // strongest honest "I finished this chapter" signal there is.
          () => void send({ type: "chapterFinished", seriesKey: key, chapter, domain })
        )
      );
    }
  }
  function resolveNextUrl(info, recipe, currentChapter) {
    if (recipe?.nextSelector) {
      const anchor = document.querySelector(recipe.nextSelector);
      const href = anchor?.getAttribute("href");
      if (href) {
        try {
          const u = new URL(href, location.href);
          if (u.protocol === "http:" || u.protocol === "https:") return u.href;
        } catch {
        }
      }
    }
    if (currentChapter) {
      const bumped = bumpChapterInUrl(location.pathname + location.search, currentChapter);
      if (bumped) {
        try {
          return new URL(bumped, location.href).href;
        } catch {
        }
      }
    }
    return info.lastUrl;
  }
  async function cycle() {
    if (isTeaching()) return;
    const url = location.href;
    const title = document.title;
    if (url === lastProcessedUrl && title === lastProcessedTitle) return;
    lastProcessedUrl = url;
    lastProcessedTitle = title;
    cleanupAll();
    const host = location.hostname.replace(/^www\./, "");
    const settings = await getSettings();
    if (settings.disabledDomains.includes(host)) return;
    const recipe = await findRecipe(host);
    const d = detectPage(recipe);
    const signature = `${host}::${urlSignature(location.pathname + location.search)}`;
    if (d.chapter && d.seriesKey) {
      if (d.confidence === "medium") {
        const known = await seriesKnown(d.seriesKey);
        if (!known && !settings.confirmDismissed.includes(signature)) {
          activeCard = showConfirmCard(d, {
            onConfirm: () => {
              sendRecord(d);
              startWatcher(d, recipe);
            },
            onNotChapter: () => {
              void send({ type: "notChapter", signature });
            },
            onTeach: () => startTeachSafely()
          });
          return;
        }
      }
      sendRecord(d);
      startWatcher(d, recipe);
    } else if (!d.seriesKey) {
      const cand = cleanSeriesCandidate(ogTitleText());
      if (cand) {
        const key = normalizeTitle(cand);
        if (await seriesKnown(key)) {
          d.seriesKey = key;
          d.seriesTitle = cand;
        }
      }
    }
    if (!d.seriesKey) return;
    const info = await send({
      type: "getResume",
      seriesKey: d.seriesKey,
      domain: d.domain,
      currentChapter: d.chapter
    });
    if (!info) return;
    const nextUrl = resolveNextUrl(info, recipe, d.chapter);
    activeCard = showResumeBanner(info, {
      position: settings.bannerPosition,
      onContinue: () => {
        if (!nextUrl) return;
        void send({ type: "navGesture", expectedUrl: nextUrl });
        location.assign(nextUrl);
      }
    });
  }
  function scheduleRecheck() {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      void cycle();
    }, 800);
  }
  function watchTitle() {
    try {
      const target = document.head ?? document.documentElement;
      new MutationObserver(() => scheduleRecheck()).observe(target, {
        childList: true,
        subtree: true,
        characterData: true
      });
    } catch {
    }
  }
  function patchHistory() {
    try {
      const origPush = history.pushState.bind(history);
      const origReplace = history.replaceState.bind(history);
      history.pushState = function(...args) {
        origPush(...args);
        scheduleRecheck();
      };
      history.replaceState = function(...args) {
        origReplace(...args);
        scheduleRecheck();
      };
      window.addEventListener("popstate", scheduleRecheck);
    } catch {
    }
  }
  function boot() {
    if (window.__chaptermark_loaded) return;
    window.__chaptermark_loaded = true;
    installEarlyShield();
    patchHistory();
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      const type = msg?.type;
      if (type === "ping") {
        sendResponse({ type: "pong", late: injectedLate });
        return false;
      }
      if (type === "startTeach") startTeachSafely();
      return false;
    });
    let autoTeach = false;
    try {
      autoTeach = window.sessionStorage.getItem(TEACH_FLAG) === "1";
      if (autoTeach) window.sessionStorage.removeItem(TEACH_FLAG);
    } catch {
    }
    if (autoTeach) startTeach();
    const kick = () => {
      watchTitle();
      void cycle();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", kick, { once: true });
    } else {
      kick();
    }
  }
  boot();
})();
