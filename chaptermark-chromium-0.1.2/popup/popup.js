"use strict";
(() => {
  // src/shared/normalize.ts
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
  async function getSettings() {
    const s = await get(K.settings, {});
    return { ...DEFAULT_SETTINGS, ...s };
  }
  var saveSettings = (s) => set(K.settings, s);

  // src/popup/popup.ts
  function $(id) {
    return document.getElementById(id);
  }
  function safeUrl(u) {
    if (!u) return null;
    try {
      const url = new URL(u);
      if (url.protocol === "http:" || url.protocol === "https:") return url;
    } catch {
    }
    return null;
  }
  async function renderSiteControls() {
    const siteHost = $("siteHost");
    const status = $("siteStatus");
    const btnTrack = $("btnTrack");
    const btnPause = $("btnPause");
    const btnTeach = $("btnTeach");
    [btnTrack, btnPause, btnTeach].forEach((b) => b.classList.add("hidden"));
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = safeUrl(tab?.url);
    if (!url || tab?.id == null) {
      siteHost.textContent = "Open a reading site to manage it";
      status.textContent = "";
      return;
    }
    const tabId = tab.id;
    const host = url.hostname.replace(/^www\./, "");
    siteHost.textContent = host;
    const originPattern = `${url.origin}/*`;
    let granted = false;
    try {
      granted = await chrome.permissions.contains({ origins: [originPattern] });
    } catch {
      granted = false;
    }
    const settings = await getSettings();
    const paused = settings.disabledDomains.includes(host);
    if (!granted) {
      status.textContent = "not allowed yet";
      status.className = "pill warn";
      btnTrack.classList.remove("hidden");
      btnTrack.onclick = async () => {
        try {
          const ok = await chrome.permissions.request({ origins: [originPattern] });
          if (ok) {
            await chrome.scripting.executeScript({ target: { tabId }, files: ["content/main.js"] }).catch(() => null);
          }
        } catch {
        }
        await renderSiteControls();
      };
      return;
    }
    btnPause.classList.remove("hidden");
    btnTeach.classList.remove("hidden");
    if (paused) {
      status.textContent = "paused";
      status.className = "pill warn";
      btnPause.textContent = "Resume";
    } else {
      status.textContent = "tracking";
      status.className = "pill ok";
      btnPause.textContent = "Pause";
    }
    btnPause.onclick = async () => {
      const s = await getSettings();
      s.disabledDomains = paused ? s.disabledDomains.filter((d) => d !== host) : [...s.disabledDomains, host];
      await saveSettings(s);
      await renderSiteControls();
    };
    btnTeach.onclick = async () => {
      const reloadAndTeach = async () => {
        try {
          await chrome.scripting.executeScript({
            target: { tabId },
            func: (flag) => {
              try {
                window.sessionStorage.setItem(flag, "1");
              } catch {
              }
              location.reload();
            },
            args: ["__chaptermark_teach"]
          });
        } catch {
        }
      };
      let pong = null;
      try {
        pong = await chrome.tabs.sendMessage(tabId, {
          type: "ping"
        });
      } catch {
        pong = null;
      }
      if (pong && !pong.late) {
        try {
          await chrome.tabs.sendMessage(tabId, { type: "startTeach" });
        } catch {
          await reloadAndTeach();
        }
      } else {
        await reloadAndTeach();
      }
      window.close();
    };
  }
  function rowsFromMap(map) {
    const rows = [];
    for (const s of Object.values(map)) {
      const entries = Object.entries(s.progress).sort(
        (a, b) => b[1].lastReadAt - a[1].lastReadAt
      );
      if (entries.length === 0) continue;
      const [domain, p] = entries[0];
      rows.push({
        key: s.key,
        title: s.title || s.key,
        domain,
        chapter: p.chapter,
        confirmed: p.confirmed,
        lastReadAt: p.lastReadAt,
        lastUrl: p.lastUrl,
        extraSites: entries.length - 1
      });
    }
    rows.sort((a, b) => b.lastReadAt - a.lastReadAt);
    return rows;
  }
  function buildRow(row, onMutate) {
    const el = document.createElement("div");
    el.className = "row";
    el.setAttribute("role", "listitem");
    const main = document.createElement("div");
    main.className = "row-main";
    const title = document.createElement("div");
    title.className = "row-title";
    title.textContent = row.title;
    title.title = row.title;
    const meta = document.createElement("div");
    meta.className = "row-meta";
    meta.textContent = `Ch. ${row.chapter} \xB7 ${row.domain} \xB7 ${relativeTime(row.lastReadAt)}`;
    if (row.confirmed) {
      const done = document.createElement("span");
      done.className = "finished";
      done.textContent = " \xB7 finished";
      meta.append(done);
    }
    if (row.extraSites > 0) {
      const extra = document.createElement("span");
      extra.textContent = ` \xB7 +${row.extraSites} more site${row.extraSites === 1 ? "" : "s"}`;
      meta.append(extra);
    }
    main.append(title, meta);
    el.append(main);
    const actions = document.createElement("div");
    actions.className = "row-actions";
    if (row.lastUrl) {
      const open = document.createElement("button");
      open.className = "icon-btn";
      open.textContent = "Open";
      open.setAttribute("aria-label", `Open ${row.title} chapter ${row.chapter}`);
      open.addEventListener("click", () => {
        void chrome.tabs.create({ url: row.lastUrl });
      });
      actions.append(open);
    }
    const edit = document.createElement("button");
    edit.className = "icon-btn";
    edit.textContent = "Edit";
    edit.setAttribute("aria-label", `Edit chapter for ${row.title}`);
    edit.addEventListener("click", () => {
      const input = document.createElement("input");
      input.className = "row-edit";
      input.value = row.chapter;
      input.setAttribute("aria-label", `New chapter number for ${row.title}`);
      main.replaceChildren(title, input);
      input.focus();
      input.select();
      const commit = async () => {
        const value = input.value.trim();
        if (value && /^\d{1,5}(\.\d{1,2})?$/.test(value) && value !== row.chapter) {
          const map = await getSeriesMap();
          const series = map[row.key];
          if (series?.progress[row.domain]) {
            series.progress[row.domain].chapter = value;
            series.progress[row.domain].confirmed = false;
            series.progress[row.domain].lastReadAt = Date.now();
            await saveSeriesMap(map);
            onMutate();
            return;
          }
        }
        onMutate();
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") void commit();
        if (e.key === "Escape") onMutate();
      });
      input.addEventListener("blur", () => void commit());
    });
    actions.append(edit);
    const del = document.createElement("button");
    del.className = "icon-btn";
    del.textContent = "\xD7";
    del.setAttribute("aria-label", `Forget ${row.title}`);
    let armed = false;
    let disarm;
    del.addEventListener("click", () => {
      if (!armed) {
        armed = true;
        del.textContent = "Sure?";
        del.classList.add("danger-text");
        disarm = window.setTimeout(() => {
          armed = false;
          del.textContent = "\xD7";
          del.classList.remove("danger-text");
        }, 3e3);
        return;
      }
      window.clearTimeout(disarm);
      void (async () => {
        const map = await getSeriesMap();
        const series = map[row.key];
        if (series) {
          delete series.progress[row.domain];
          if (Object.keys(series.progress).length === 0) delete map[row.key];
          await saveSeriesMap(map);
          onMutate();
        }
      })();
    });
    actions.append(del);
    el.append(actions);
    return el;
  }
  async function renderList(filter) {
    const map = await getSeriesMap();
    const rows = rowsFromMap(map);
    const list = $("list");
    list.replaceChildren();
    const f = filter.trim().toLowerCase();
    const visible = f ? rows.filter((r) => r.title.toLowerCase().includes(f)) : rows;
    $("empty").classList.toggle("hidden", visible.length > 0);
    for (const row of visible) {
      list.append(buildRow(row, () => void renderList(filter)));
    }
    const siteCount = rows.reduce((n, r) => n + 1 + r.extraSites, 0);
    $("stats").textContent = `${rows.length} series \xB7 ${siteCount} site${siteCount === 1 ? "" : "s"} \xB7 all data stays on this device`;
  }
  function init() {
    const search = $("search");
    let timer;
    search.addEventListener("input", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void renderList(search.value), 120);
    });
    void renderSiteControls();
    void renderList("");
  }
  document.addEventListener("DOMContentLoaded", init);
})();
