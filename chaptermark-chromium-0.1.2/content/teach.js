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

  // src/content/detector.ts
  function ogTitleText() {
    const og = document.querySelector('meta[property="og:title"]')?.getAttribute("content");
    return (og || document.title || "").trim();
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
  var activeFields = [];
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

  // src/content/teach-entry.ts
  var FLAG = "__chaptermark_teach";
  try {
    window.sessionStorage.setItem(FLAG, "1");
    location.reload();
  } catch {
    startTeach();
  }
})();
