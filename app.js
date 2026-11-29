"use strict";
const { categories, modules, presets } = window.cortexCatalog;
const library = modules.map(([id, category, title, body]) => ({ id, category, title, body }));
const storageKey = "cortex-forge-v1";
const el = id => document.getElementById(id);
const emptyState = () => ({ version: 1, name: "", modules: [], custom: [] });
const hasCategory = category => Object.hasOwn(categories, category);
let state = emptyState();
let filter = "all";
let editing = null;
let storageReady = true;
let toastTimer;

function validate(data) {
  if (!data || data.version !== 1 || typeof data.name !== "string" || data.name.length > 120 ||
      !Array.isArray(data.modules) || data.modules.length > 300 ||
      (data.custom !== undefined && (!Array.isArray(data.custom) || data.custom.length > 300))) {
    throw new Error("Нужен JSON сборки Кузницы Cortex версии 1 (до 300 модулей).");
  }
  const cleanModules = items => {
    const ids = new Set();
    return items.map(item => {
      if (!item || typeof item.id !== "string" || !/^[a-z0-9-]{1,80}$/.test(item.id) || ids.has(item.id) ||
          !hasCategory(item.category) || typeof item.title !== "string" || !item.title.trim() || item.title.length > 100 ||
          typeof item.body !== "string" || !item.body.trim() || item.body.length > 4000) {
        throw new Error("Некорректные поля или повторяющийся модуль в JSON.");
      }
      ids.add(item.id);
      return { id:item.id, category:item.category, title:item.title.trim(), body:item.body.trim() };
    });
  };
  const clean = cleanModules(data.modules);
  const known = new Set(library.map(module => module.id));
  const custom = new Map(cleanModules(data.custom ?? []).filter(module => !known.has(module.id)).map(module => [module.id, module]));
  for (const module of clean) if (!known.has(module.id)) custom.set(module.id, module);
  if (custom.size > 300) throw new Error("В библиотеке может быть до 300 авторских модулей.");
  return { version:1, name:data.name, modules:clean, custom:[...custom.values()] };
}

try {
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) state = validate(JSON.parse(saved));
} catch {
  storageReady = false;
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    storageReady = true;
  } catch {
    storageReady = false;
  }
  showStorage();
}

function showStorage() {
  el("save-status").textContent = storageReady ? "Сохранение в браузере" : "Скачай JSON для сохранения";
}

function toast(message) {
  el("toast").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el("toast").textContent = ""; }, 2800);
}

function node(tag, label, className) {
  const item = document.createElement(tag);
  if (label) item.textContent = label;
  if (className) item.className = className;
  return item;
}

function button(label, click, className = "quiet", accessibleName) {
  const item = node("button", label, "button " + className);
  item.type = "button";
  if (accessibleName) { item.setAttribute("aria-label", accessibleName); item.title = accessibleName; }
  item.addEventListener("click", click);
  return item;
}

function setModules(items) {
  state.modules = items;
  persist();
  renderAssembly();
  renderCards();
}

function renderFilters() {
  const entries = [["all","Все"], ...Object.entries(categories), ["custom","Авторские"]];
  el("filters").replaceChildren(...entries.map(([id, title]) => {
    const item = button(title, () => {
      filter = id;
      for (const child of el("filters").children) child.setAttribute("aria-pressed", String(child === item));
      renderCards();
    });
    item.setAttribute("aria-pressed", String(filter === id));
    return item;
  }));
}

function selectModule(module) {
  if (state.modules.length >= 300) { toast("В одной сборке может быть до 300 модулей."); return; }
  setModules([...state.modules, { ...module }]);
  toast("В сборке: " + module.title);
}

function renderCards() {
  const active = new Map(state.modules.map(module => [module.id, module]));
  const custom = state.custom.map(module => active.get(module.id) ?? module);
  const customIds = new Set(custom.map(module => module.id));
  const search = el("search").value.trim().toLocaleLowerCase("ru");
  const matches = [...library.map(module => active.get(module.id) ?? module), ...custom].filter(module => {
    const categoryMatches = filter === "all" || filter === module.category ||
      (filter === "custom" && customIds.has(module.id));
    return categoryMatches && (module.title + " " + module.body).toLocaleLowerCase("ru").includes(search);
  });
  el("results-count").textContent = matches.length + " из " + (library.length + custom.length);
  // Existing cards are reused so adding a rule preserves scroll position and keyboard focus.
  const previous = new Map([...el("cards").children].map(card => [card.dataset.id, card]));
  const upcoming = matches.map(module => {
    const card = previous.get(module.id) ?? node("article", "", "card");
    if (!card.dataset.id) {
      card.dataset.id = module.id;
      const action = button("Добавить", () => {
        const current = state.modules.find(item => item.id === module.id);
        if (current) openEditor(current);
        else selectModule(state.custom.find(item => item.id === module.id) ?? library.find(item => item.id === module.id));
      });
      const edit = button("Настроить", () => {
        const current = state.custom.find(item => item.id === module.id);
        if (current) openEditor(current);
      });
      card.append(node("span", "", "tag"), node("h3"), node("p"), action, edit);
    }
    card.classList.toggle("active", active.has(module.id));
    card.children[0].textContent = categories[module.category] + (customIds.has(module.id) ? " · свой" : "");
    card.children[1].textContent = module.title;
    card.children[2].textContent = module.body;
    card.children[3].textContent = active.has(module.id) ? "В сборке · изменить" : "＋ Добавить";
    card.children[3].setAttribute("aria-label", (active.has(module.id) ? "Изменить: " : "Добавить: ") + module.title);
    card.children[4].hidden = !customIds.has(module.id) || active.has(module.id);
    card.children[4].setAttribute("aria-label", "Настроить: " + module.title);
    return card;
  });
  if (!upcoming.length) upcoming.push(node("p", "Модули не найдены. Попробуй другой поиск или создай свой.", "empty"));
  const keep = new Set(upcoming);
  for (const child of [...el("cards").children]) if (!keep.has(child)) child.remove();
  upcoming.forEach((card, index) => {
    if (el("cards").children[index] !== card) el("cards").insertBefore(card, el("cards").children[index] ?? null);
  });
}

function findWarnings() {
  const selected = new Set(state.modules.map(module => module.id));
  const warnings = [];
  const exclusive = (ids, message) => {
    if (ids.filter(id => selected.has(id)).length > 1) warnings.push(message);
  };
  const requires = (id, required, message) => {
    if (selected.has(id) && !selected.has(required)) warnings.push(message);
  };
  exclusive(["contests", "actions"], "Укажи, когда использовать состязания, а когда действие и реакцию.");
  exclusive(["doom", "limited-doom", "static"], "Выбрано несколько альтернатив для сложности. Укажи, где используется каждая.");
  exclusive(["no-effect","reroll"], "«Без кубика эффекта» и «Переброс для эффекта» — альтернативы.");
  exclusive(["stress","shaken","life","threshold"], "Выбрано несколько систем вреда. Укажи, какой вред учитывает каждая.");
  requires("training","records","Обучение расходует записи встреч.");
  requires("callbacks","records","Для отсылок к прошлому нужны записи встреч.");
  requires("unlockables","milestones","Укажи, откуда берётся опыт для открываемых возможностей.");
  requires("power-sets","powers","Наборы сил обычно объединяют отдельные силы.");
  requires("hero-points","hero-dice","Этот вариант требует запаса героических кубиков.");
  requires("hero-effect","hero-dice","Этот вариант требует запаса героических кубиков.");
  if (selected.has("no-effect") && (selected.has("hero-effect") || selected.has("compare"))) {
    warnings.push("Сравнение и замена кубика эффекта требуют, чтобы у броска был эффект.");
  }
  if (selected.has("sum") && !selected.has("no-effect") && !selected.has("reroll")) {
    warnings.push("Если складываешь все кубики, выбери способ определить эффект.");
  }
  return warnings;
}

function renderAssembly() {
  const rows = state.modules.map(module => {
    const row = node("div", "", "selected-row");
    const actions = node("div", "", "row-actions");
    actions.append(
      button("✎", () => openEditor(module), "quiet", "Изменить: " + module.title),
      button("×", () => {
        setModules(state.modules.filter(item => item.id !== module.id));
        if (document.activeElement === document.body) el("preview").focus({preventScroll:true});
      }, "quiet", "Убрать: " + module.title)
    );
    row.append(node("strong", module.title), actions);
    return row;
  });
  el("selected").replaceChildren(...(rows.length ? rows : [node("p", "Добавь модуль из каталога или загрузи шаблон.", "empty")]));
  el("warnings").replaceChildren(...findWarnings().map(message => node("p", message)));
  el("count").textContent = state.modules.length;
  el("mobile-count").textContent = state.modules.length;
  el("preview").disabled = !rows.length;
  el("make-sheet").hidden = !rows.length || !storageReady;
}

function openEditor(module = null) {
  editing = module?.id ?? null;
  el("editor-title").textContent = module ? "Настроить модуль" : "Свой модуль";
  el("module-title").value = module?.title ?? "";
  el("module-category").value = module?.category ?? (hasCategory(filter) ? filter : "core");
  el("module-text").value = module?.body ?? "";
  el("delete-custom").hidden = !state.custom.some(item => item.id === editing);
  el("editor").showModal();
}

function markdown() {
  const title = state.name.trim().replace(/[\r\n]+/g," ") || "Моя система Cortex";
  const active = new Set(state.modules.map(module => module.id));
  const exceptions = {
    pool: [
      active.has("sum") && "При подсчёте итога применяется мод «Сумма всех кубиков».",
      active.has("no-effect") && "Кубик эффекта не выбирается по моду «Без кубика эффекта».",
      active.has("reroll") && "Кубик эффекта определяется заново по моду «Переброс для эффекта»."
    ],
    points: [active.has("sum") && "При сложении всех кубиков трата PP на дополнительный результат из исходного пула не применяется."],
    heroic: [active.has("no-effect") && "Без кубика эффекта героический успех повышает размер создаваемого преимущества или осложнения."],
    tests: [
      active.has("static") && "В обычных проверках сложность задаётся числом по моду «Фиксированная сложность».",
      active.has("doom") && "Кости сложности берутся из пула рока."
    ]
  };
  const replacements = {
    pool: "Собери пул из подходящих черт и брось его. " +
      (active.has("sum") ? "Сложи все результаты, кроме единиц. " : "Сложи два результата для итога. ") +
      (active.has("no-effect") ? "Исход определяется без отдельного кубика эффекта." :
        active.has("reroll") ? "Для эффекта перебрось исходный пул по соответствующему моду." :
          active.has("sum") ? "Выбери отдельное правило определения эффекта." : "Выбери свободный кубик эффекта. Если его нет, эффект d4."),
    points: "Трать сюжетные очки на подходящие спецэффекты и создание преимуществ.",
    heroic: "За каждые 5 очков перевеса повысь создаваемое преимущество или осложнение на ступень.",
    tests: active.has("static") ?
      "Ведущий задаёт фиксированную сложность проверки. Игрок должен её превысить." :
      "Ведущий первым бросает сложность из пула рока. Игрок должен превысить её."
  };
  const defaults = new Map(library.map(module => [module.id, module.body]));
  return "# " + title + "\n\n" + Object.entries(categories).map(([category, label]) => {
    const matching = state.modules.filter(module => module.category === category);
    if (!matching.length) return "";
    return "## " + label + "\n\n" + matching.map(module => {
      const notes = exceptions[module.id]?.filter(Boolean).join(" ");
      const useReplacement = notes && module.body === defaults.get(module.id);
      return "### " + module.title.replace(/[\r\n]+/g," ") + "\n\n" +
        (notes && !useReplacement ? "> В этой сборке. " + notes + "\n\n" : "") +
        (useReplacement ? replacements[module.id] : module.body);
    }).join("\n\n");
  }).filter(Boolean).join("\n\n") + "\n";
}

function download(content, extension, kind) {
  const url = URL.createObjectURL(new Blob([content], { type:kind }));
  const link = node("a");
  link.href = url;
  link.download = (state.name.trim().replace(/[^\p{L}\p{N}-]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,70) || "cortex-build") + extension;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

el("edit-form").addEventListener("submit", event => {
  event.preventDefault();
  const title = el("module-title").value.trim();
  const body = el("module-text").value.trim();
  if (!title || !body) { (title ? el("module-text") : el("module-title")).focus(); return; }
  if (!editing && state.custom.length >= 300) { toast("В библиотеке уже 300 авторских модулей."); return; }
  if (!editing && state.modules.length >= 300) { el("editor").close(); toast("В сборке уже 300 модулей."); return; }
  const id = editing ?? ("custom-" + (crypto.randomUUID?.() ?? Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)));
  const module = { id, title, body, category:el("module-category").value };
  const index = state.modules.findIndex(item => item.id === id);
  const updated = [...state.modules];
  if (!editing) updated.push(module);
  else if (index !== -1) updated[index] = module;
  if (!editing) state.custom.push(module);
  else state.custom = state.custom.map(item => item.id === id ? module : item);
  el("editor").close();
  setModules(updated);
  toast("Модуль сохранён");
});
el("delete-custom").addEventListener("click", () => {
  if (!state.custom.some(module => module.id === editing)) return;
  if (!confirm("Удалить этот модуль из библиотеки и сборки?")) return;
  state.custom = state.custom.filter(module => module.id !== editing);
  el("editor").close();
  setModules(state.modules.filter(module => module.id !== editing));
  toast("Модуль удалён из библиотеки");
});

for (const [id, title] of Object.entries(categories)) el("module-category").add(new Option(title, id));
for (const control of document.querySelectorAll("[data-close]")) {
  control.addEventListener("click", () => el(control.dataset.close).close());
}
el("search").addEventListener("input", renderCards);
el("custom").addEventListener("click", () => openEditor());
el("name").addEventListener("input", event => { state.name = event.target.value; persist(); });
el("preset").addEventListener("change", event => {
  const ids = presets[event.target.value];
  event.target.value = "";
  if (!ids) return;
  const additions = ids.filter(id => !state.modules.some(module => module.id === id));
  if (state.modules.length + additions.length > 300) { toast("Шаблон не помещается в сборку."); return; }
  setModules([...state.modules, ...additions.map(id => ({ ...library.find(module => module.id === id) }))]);
  toast(additions.length ? "Добавлено из шаблона: " + additions.length : "Все модули шаблона уже в сборке");
});
el("preview").addEventListener("click", () => { el("markdown").value = markdown(); el("export").showModal(); });
el("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(el("markdown").value);
    el("copy").textContent = "Скопировано";
    setTimeout(() => { el("copy").textContent = "Копировать Markdown"; }, 1800);
  } catch {
    el("markdown").focus();
    el("markdown").select();
    el("copy").textContent = "Выделено для копирования";
    setTimeout(() => { el("copy").textContent = "Копировать Markdown"; }, 2500);
  }
});
el("save-md").addEventListener("click", () => download(markdown(), ".md", "text/markdown;charset=utf-8"));
el("save-json").addEventListener("click", () => download(JSON.stringify(state, null, 2), ".json", "application/json"));
el("load-json").addEventListener("click", () => el("file").click());
el("file").addEventListener("change", async event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 6_000_000) throw new Error("Файл сборки слишком большой.");
    const imported = validate(JSON.parse(await file.text()));
    if ((state.name || state.modules.length) && !confirm("Заменить текущую сборку данными из файла?")) return;
    state = imported;
    el("name").value = state.name;
    setModules(state.modules);
    toast("Сборка импортирована");
  } catch (error) {
    toast(error instanceof SyntaxError ? "Файл не удалось прочитать как JSON." : error.message);
  }
});
el("reset").addEventListener("click", () => {
  if ((!state.name && !state.modules.length) || !confirm("Очистить текущую сборку?")) return;
  state = { ...emptyState(), custom:state.custom };
  el("name").value = "";
  setModules([]);
});
el("name").value = state.name;
showStorage();
renderFilters();
renderAssembly();
renderCards();
