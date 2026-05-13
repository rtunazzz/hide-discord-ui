const TOGGLES = [
  { key: "topbar",     label: "Top bar" },
  { key: "servers",    label: "Server bar" },
  { key: "channels",   label: "Channels" },
  { key: "search",     label: "Search" },
  { key: "msgbar",     label: "Message bar" },
  { key: "compactmsg", label: "Compact message bar" },
  { key: "unread",     label: "Unread banner" },
];

const STORAGE_PREFIX = "hd-state:";
const DEFAULTS = {
  topbar: true,
  servers: true,
  channels: true,
  search: false,
  msgbar: false,
  compactmsg: false,
  unread: false,
};

function channelKey() {
  const m = location.pathname.match(/^\/channels\/([^/]+)(?:\/([^/]+))?/);
  if (!m) return "default";
  return m[2] ? `${m[1]}/${m[2]}` : m[1];
}

function storageKey(ch) {
  return STORAGE_PREFIX + ch;
}

function classMatches(el, regex) {
  const c = el.getAttribute && el.getAttribute("class");
  return typeof c === "string" && regex.test(c);
}

const RE_BAR      = /(?:^|\s)(?:bar_\S+|\S+-bar)(?:\s|$)/;
const RE_LEADING  = /(?:^|\s)(?:leading_\S+|\S+-leading)(?:\s|$)/;
const RE_TRAILING = /(?:^|\s)(?:trailing_\S+|\S+-trailing)(?:\s|$)/;

function isTopBar(el) {
  if (el.tagName !== "DIV") return false;
  if (!classMatches(el, RE_BAR)) return false;
  let leading = false, trailing = false;
  for (const c of el.children) {
    if (classMatches(c, RE_LEADING)) leading = true;
    if (classMatches(c, RE_TRAILING)) trailing = true;
  }
  return leading && trailing;
}

const SELECTORS = [
  { attr: "hdTopbar",     key: "topbar",     sel: 'div[class*="bar"]',                                          filter: isTopBar },
  { attr: "hdServers",    key: "servers",    sel: 'nav[aria-label="Servers sidebar"], nav[class*="guilds_"]',   filter: null     },
  { attr: "hdChannels",   key: "channels",   sel: 'nav[aria-label="Channels"], [class*="sidebarList"]',         filter: null     },
  { attr: "hdSearch",     key: "search",     sel: 'section[class*="title_"]',                                   filter: null     },
  { attr: "hdMsgbar",     key: "msgbar",     sel: 'form[class*="form_"]',                                       filter: null     },
  { attr: "hdCompactmsg", key: "compactmsg", sel: 'form[class*="form_"]',                                       filter: null     },
  { attr: "hdUnread",     key: "unread",     sel: '[class*="newMessagesBar"]',                                  filter: null     },
];

const TOPBAR_PARENT_ROWS = "[top] 0 [titleBarEnd] 0 [noticeEnd] 1fr [end]";
const TAG_ONLY_ATTRS = new Set(["hdCompactmsg"]);

function hide(el, attr) {
  el.dataset[attr] = "1";
  if (TAG_ONLY_ATTRS.has(attr)) return;
  if (el.style.getPropertyValue("display") !== "none" ||
      el.style.getPropertyPriority("display") !== "important") {
    el.style.setProperty("display", "none", "important");
  }
  if (attr === "hdTopbar") {
    const parent = el.parentElement;
    if (parent && parent.style.getPropertyValue("grid-template-rows") !== TOPBAR_PARENT_ROWS) {
      parent.dataset.hdTopbarParent = "1";
      parent.style.setProperty("grid-template-rows", TOPBAR_PARENT_ROWS, "important");
    }
  }
}

function unhide(el, attr) {
  delete el.dataset[attr];
  if (TAG_ONLY_ATTRS.has(attr)) return;
  if (el.style.getPropertyValue("display") === "none") {
    el.style.removeProperty("display");
  }
  if (attr === "hdTopbar") {
    for (const p of document.querySelectorAll('[data-hd-topbar-parent]')) {
      delete p.dataset.hdTopbarParent;
      p.style.removeProperty("grid-template-rows");
    }
  }
}

function retag(state) {
  const body = document.body;
  if (!body) return;
  for (const s of SELECTORS) {
    const enabled = !!state[s.key];
    const found = new Set();
    for (const el of body.querySelectorAll(s.sel)) {
      if (s.filter && !s.filter(el)) continue;
      found.add(el);
      if (enabled) hide(el, s.attr);
      else if (el.dataset[s.attr]) unhide(el, s.attr);
    }
    for (const el of body.querySelectorAll(`[data-hd-${s.key}]`)) {
      if (!found.has(el)) unhide(el, s.attr);
      else if (enabled) hide(el, s.attr);
    }
  }
}

function syncMenuToState(state) {
  const panel = document.getElementById("hd-panel");
  if (!panel) return;
  for (const cb of panel.querySelectorAll("input[type=checkbox]")) {
    cb.checked = !!state[cb.dataset.key];
  }
}

function buildMenu(state, onToggle) {
  if (document.getElementById("hd-root")) return;

  const wrap = document.createElement("div");
  wrap.id = "hd-root";
  wrap.innerHTML = `
    <button id="hd-handle" type="button" aria-label="Toggle Discord UI menu">UI</button>
    <div id="hd-panel" role="menu" hidden></div>
  `;

  const panel = wrap.querySelector("#hd-panel");
  for (const t of TOGGLES) {
    const row = document.createElement("label");
    row.className = "hd-row";
    row.innerHTML = `
      <span></span>
      <input type="checkbox">
      <span class="hd-switch"></span>
    `;
    row.querySelector("span").textContent = t.label;
    const cb = row.querySelector("input");
    cb.checked = !!state[t.key];
    cb.dataset.key = t.key;
    panel.appendChild(row);
  }

  (document.body || document.documentElement).appendChild(wrap);

  const handle = wrap.querySelector("#hd-handle");
  handle.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = panel.hidden;
    panel.hidden = !open;
    wrap.classList.toggle("hd-open", open);
  });

  document.addEventListener("click", (e) => {
    if (!wrap.contains(e.target)) {
      panel.hidden = true;
      wrap.classList.remove("hd-open");
    }
  });

  panel.addEventListener("change", (e) => {
    const cb = e.target.closest("input[type=checkbox]");
    if (!cb) return;
    onToggle(cb.dataset.key, cb.checked);
  });
}

(async () => {
  let currentChannel = channelKey();
  const state = { ...DEFAULTS };

  async function loadStateFor(ch) {
    const key = storageKey(ch);
    const stored = await chrome.storage.local.get(key);
    Object.assign(state, DEFAULTS, stored[key] || {});
    currentChannel = ch;
    syncMenuToState(state);
    retag(state);
  }

  function saveState() {
    chrome.storage.local.set({ [storageKey(currentChannel)]: state });
  }

  await loadStateFor(currentChannel);

  let scheduled = null;
  const scheduleRetag = () => {
    if (scheduled) return;
    scheduled = setTimeout(() => {
      scheduled = null;
      retag(state);
    }, 30);
  };

  const init = () => {
    retag(state);
    buildMenu(state, (key, checked) => {
      state[key] = checked;
      saveState();
      retag(state);
    });

    new MutationObserver(scheduleRetag).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    setInterval(() => {
      const ch = channelKey();
      if (ch !== currentChannel) loadStateFor(ch);
      else retag(state);
    }, 500);

    const runDebug = () => {
      const matched = [...document.querySelectorAll('div[class*="bar"]')].filter(isTopBar);
      console.log(`[hd] channel: ${currentChannel}`);
      console.log(`[hd] topbar matches: ${matched.length}`);
      for (const el of matched) console.log("[hd] match:", el.getAttribute("class"), el);
      console.log("[hd] state:", JSON.parse(JSON.stringify(state)));
    };
    document.addEventListener("hd-debug", runDebug);
  };

  if (document.body) init();
  else document.addEventListener("DOMContentLoaded", init, { once: true });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const key = storageKey(currentChannel);
    if (!changes[key]) return;
    Object.assign(state, DEFAULTS, changes[key].newValue || {});
    syncMenuToState(state);
    retag(state);
  });
})();
