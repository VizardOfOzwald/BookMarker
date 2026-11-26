"use strict";
(() => {
  // src/shared/normalize.ts
  function compareChapters(a, b) {
    const na = parseFloat(a);
    const nb = parseFloat(b);
    if (Number.isNaN(na) || Number.isNaN(nb)) return 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
    return 0;
  }
  function isValidChapter(c) {
    return !!c && /^\d{1,5}(\.\d{1,2})?$/.test(c);
  }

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
  async function set(key, value) {
    await chrome.storage.local.set({ [key]: value });
  }
  var getSeriesMap = () => get(K.series, {});
  var saveSeriesMap = (map) => set(K.series, map);
  var getRecipes = () => get(K.recipes, []);
  async function upsertRecipe(recipe) {
    const list = await getRecipes();
    const i = list.findIndex((r) => r.domain === recipe.domain);
    if (i >= 0) list[i] = { ...list[i], ...recipe };
    else list.push(recipe);
    await set(K.recipes, list);
  }
  async function getSettings() {
    const s = await get(K.settings, {});
    return { ...DEFAULT_SETTINGS, ...s };
  }
  var saveSettings = (s) => set(K.settings, s);
  var MAX_EVENTS = 200;
  var getEvents = () => get(K.events, []);
  async function pushEvent(e) {
    const list = await getEvents();
    list.push(e);
    if (list.length > MAX_EVENTS) list.splice(0, list.length - MAX_EVENTS);
    await set(K.events, list);
  }

  // src/background/index.ts
  var GUARD_MS = 6e3;
  var SAFE_TAB_RE = /challenges\.cloudflare\.com|\/cdn-cgi\/|turnstile|hcaptcha|arkoselabs|recaptcha|accounts\.google\.com|anilist\.co/i;
  var guards = /* @__PURE__ */ new Map();
  var pendingNewTabs = /* @__PURE__ */ new Map();
  function sweepGuards(now) {
    for (const [id, g] of guards) if (g.until < now) guards.delete(id);
    for (const [id, s] of pendingNewTabs) if (s.guard.until < now) pendingNewTabs.delete(id);
  }
  function sameOrigin(a, b) {
    if (!a) return false;
    try {
      return new URL(a).origin === new URL(b).origin;
    } catch {
      return false;
    }
  }
  async function closeIfForeign(tabId, url, guard) {
    pendingNewTabs.delete(tabId);
    if (Date.now() > guard.until) return;
    if (guard.expected && url.startsWith(guard.expected)) return;
    if (sameOrigin(guard.origin, url)) return;
    if (SAFE_TAB_RE.test(url)) return;
    try {
      await chrome.tabs.remove(tabId);
    } catch {
    }
  }
  chrome.tabs.onCreated.addListener((tab) => {
    const opener = tab.openerTabId;
    const tabId = tab.id;
    if (opener == null || tabId == null) return;
    const now = Date.now();
    sweepGuards(now);
    const guard = guards.get(opener);
    if (!guard || now > guard.until) return;
    const url = tab.url ?? tab.pendingUrl ?? "";
    if (url && url !== "about:blank") {
      void closeIfForeign(tabId, url, guard);
    } else {
      pendingNewTabs.set(tabId, { guard });
    }
  });
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (!change.url) return;
    const s = pendingNewTabs.get(tabId);
    if (!s) return;
    void closeIfForeign(tabId, change.url, s.guard);
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    guards.delete(tabId);
    pendingNewTabs.delete(tabId);
  });
  async function recordChapter(d) {
    if (!d.seriesKey || !isValidChapter(d.chapter)) return null;
    const map = await getSeriesMap();
    const now = Date.now();
    let series = map[d.seriesKey];
    if (!series) {
      for (const [donorKey, donor] of Object.entries(map)) {
        const p = donor.progress[d.domain];
        if (!p || p.chapter !== d.chapter) continue;
        if (now - p.lastReadAt > 10 * 6e4) continue;
        const merged = {
          key: d.seriesKey,
          title: d.seriesTitle || donor.title,
          createdAt: donor.createdAt,
          progress: donor.progress
        };
        delete map[donorKey];
        map[d.seriesKey] = merged;
        series = merged;
        break;
      }
    }
    if (!series) {
      series = {
        key: d.seriesKey,
        title: d.seriesTitle || d.seriesKey,
        createdAt: now,
        progress: {}
      };
    }
    if (!series.title && d.seriesTitle) series.title = d.seriesTitle;
    const prev = series.progress[d.domain];
    if (!prev) {
      series.progress[d.domain] = {
        chapter: d.chapter,
        lastReadAt: now,
        confirmed: false,
        lastUrl: d.url
      };
    } else {
      const cmp = compareChapters(d.chapter, prev.chapter);
      if (cmp > 0) {
        series.progress[d.domain] = {
          chapter: d.chapter,
          lastReadAt: now,
          confirmed: false,
          lastUrl: d.url
        };
      } else if (cmp === 0) {
        series.progress[d.domain] = { ...prev, lastReadAt: now, lastUrl: d.url };
      } else {
        return { outcome: "ignored-older" };
      }
    }
    map[d.seriesKey] = series;
    await saveSeriesMap(map);
    await pushEvent({
      t: now,
      key: d.seriesKey,
      domain: d.domain,
      chapter: d.chapter,
      kind: "recorded"
    });
    return { outcome: "recorded" };
  }
  async function confirmChapter(key, chapter, domain) {
    if (!isValidChapter(chapter)) return null;
    const map = await getSeriesMap();
    const series = map[key];
    const p = series?.progress[domain];
    if (!series || !p) return null;
    if (compareChapters(chapter, p.chapter) >= 0 && !p.confirmed) {
      p.confirmed = true;
      await saveSeriesMap(map);
      await pushEvent({
        t: Date.now(),
        key,
        domain,
        chapter: p.chapter,
        kind: "finished"
      });
    }
    return null;
  }
  var ACTIVE_SESSION_MS = 20 * 60 * 1e3;
  function crossInfo(latestOther, baseChapter) {
    if (!latestOther) return null;
    const [domain, p] = latestOther;
    if (!baseChapter || compareChapters(p.chapter, baseChapter) > 0) {
      return { domain, chapter: p.chapter };
    }
    return null;
  }
  async function computeResume(seriesKey, domain, currentChapter) {
    if (!seriesKey) return null;
    const map = await getSeriesMap();
    const series = map[seriesKey];
    if (!series) return null;
    const now = Date.now();
    const here = series.progress[domain] ?? null;
    const entries = Object.entries(series.progress);
    const latestOther = entries.filter(([d]) => d !== domain).sort((a, b) => compareChapters(b[1].chapter, a[1].chapter))[0];
    if (currentChapter && here) {
      const cmp = compareChapters(currentChapter, here.chapter);
      if (cmp > 0) return null;
      if (cmp === 0 && now - here.lastReadAt < ACTIVE_SESSION_MS) return null;
      const behindBy = cmp < 0 ? Math.max(1, Math.round(parseFloat(here.chapter) - parseFloat(currentChapter))) : void 0;
      return {
        seriesTitle: series.title,
        storedChapter: here.chapter,
        storedDomain: domain,
        lastReadAt: here.lastReadAt,
        lastUrl: here.lastUrl ?? null,
        mode: behindBy ? "behind" : "continue",
        behindBy,
        crossSite: crossInfo(latestOther, here.chapter)
      };
    }
    if (!currentChapter && here) {
      return {
        seriesTitle: series.title,
        storedChapter: here.chapter,
        storedDomain: domain,
        lastReadAt: here.lastReadAt,
        lastUrl: here.lastUrl ?? null,
        mode: "index",
        crossSite: crossInfo(latestOther, here.chapter)
      };
    }
    if (!currentChapter && !here && latestOther) {
      return {
        seriesTitle: series.title,
        storedChapter: latestOther[1].chapter,
        storedDomain: latestOther[0],
        lastReadAt: latestOther[1].lastReadAt,
        lastUrl: latestOther[1].lastUrl ?? null,
        mode: "index",
        crossSite: null
      };
    }
    return null;
  }
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    void handle(msg, sender).then((result) => sendResponse(result ?? null)).catch(() => sendResponse(null));
    return true;
  });
  async function handle(msg, sender) {
    switch (msg?.type) {
      case "record":
        return recordChapter(msg.detection);
      case "chapterFinished":
        return confirmChapter(
          msg.seriesKey,
          msg.chapter,
          msg.domain
        );
      case "navGesture": {
        const tabId = sender.tab?.id;
        if (tabId == null) return null;
        let origin = null;
        const tabUrl = sender.tab?.url;
        if (tabUrl) {
          try {
            origin = new URL(tabUrl).origin;
          } catch {
            origin = null;
          }
        }
        guards.set(tabId, {
          until: Date.now() + GUARD_MS,
          expected: msg.expectedUrl ?? null,
          origin
        });
        return null;
      }
      case "getResume":
        return computeResume(
          msg.seriesKey ?? null,
          msg.domain,
          msg.currentChapter ?? null
        );
      case "notChapter": {
        const settings = await getSettings();
        const sig = msg.signature;
        if (!settings.confirmDismissed.includes(sig)) settings.confirmDismissed.push(sig);
        if (settings.confirmDismissed.length > 200) {
          settings.confirmDismissed.splice(0, settings.confirmDismissed.length - 200);
        }
        await saveSettings(settings);
        return null;
      }
      case "recipeSaved": {
        const recipe = msg.recipe;
        await upsertRecipe(recipe);
        const detection = msg.detection;
        await pushEvent({
          t: Date.now(),
          key: detection?.seriesKey ?? "",
          domain: recipe.domain,
          chapter: detection?.chapter ?? "",
          kind: "taught"
        });
        if (detection) return recordChapter(detection);
        return null;
      }
      default:
        return null;
    }
  }
  chrome.runtime.onInstalled.addListener(() => {
    void getSettings().then(saveSettings);
  });
})();
