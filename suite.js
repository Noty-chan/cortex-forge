(() => {
  "use strict";
  const tools = [
    ["cortex", "Панель"],
    ["cortex-forge", "Кузница"],
    ["cortex-sheet", "Персонажи"],
    ["cortex-dice", "Бросатор"],
    ["cortex-scene", "Сцена"]
  ];
  const keys = { forge:"cortex-forge-v1", dice:"cortex-dice-v1", sheet:"cortex-sheet-v1", scene:"cortex-scene-v1" };
  const sizes = [4,6,8,10,12];
  const route = slug => "../" + slug + "/";
  const el = id => document.getElementById(id);

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }

  function node(tag, text = "", cls = "") {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (cls) item.className = cls;
    return item;
  }

  function button(text, action, cls = "") {
    const item = node("button", text, cls);
    item.type = "button";
    item.addEventListener("click", action);
    return item;
  }

  function parsePool(raw) {
    const tokens = raw.toLowerCase().trim().split(/[\s+,]+/).filter(Boolean);
    const dice = [];
    for (const token of tokens) {
      const match = /^(\d{1,2})?[dд](4|6|8|10|12)$/u.exec(token);
      const count = Number(match?.[1] ?? 1);
      if (!match || count < 1 || dice.length + count > 30) return null;
      dice.push(...Array(count).fill(Number(match[2])));
    }
    return dice;
  }

  function poolHref(dice, source) {
    return route("cortex-dice") + "#" + new URLSearchParams({ pool:dice.map(size => "d" + size).join("+"), from:source });
  }

  function params() {
    return new URLSearchParams(location.hash.slice(1));
  }

  function consumeHash() {
    window.history.replaceState(window.history.state, "", location.pathname + location.search);
  }

  function dieSelect(value, includeZero = false) {
    const select = node("select");
    if (includeZero) select.add(new Option("—", "0"));
    for (const size of sizes) select.add(new Option("d" + size, size));
    select.value = value;
    return select;
  }

  const mount = document.querySelector("[data-suite-nav]");
  if (mount) {
    const nav = node("nav", "", "suite-nav");
    nav.setAttribute("aria-label", "Инструменты Cortex");
    for (const [slug, title] of tools) {
      const link = node("a", title);
      link.href = route(slug);
      if (mount.dataset.suiteNav === slug) link.setAttribute("aria-current", "page");
      nav.append(link);
    }
    mount.append(nav);
  }

  window.CortexSuite = { keys, read, write, node, button, sizes, el, route, parsePool, poolHref, params, consumeHash, dieSelect };
})();
