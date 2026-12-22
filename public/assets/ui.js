// Shared interface pieces: elements, storage, page shell, forms and slips.
import { CURRENCIES } from "./calc.js";
import { MADE_BY, REPO_URL, TOOLS } from "./config.js";

export const $ = (selector, root = document) => root.querySelector(selector);

/** h("p", { class: "x", onclick }, "text", child). Text is never parsed as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === false || value == null) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "value") el.value = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

// ------------------------------------------------------------------ Storage

const PREFIX = "creator-toolkit:";
let storageWarned = false;

export const store = {
  get(key, fallback = null) {
    try {
      return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      if (!storageWarned) say("This browser is not saving your work. Download a copy before you close the page.");
      storageWarned = true;
      return false;
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch { /* nothing was stored */ }
  },
};

// --------------------------------------------------------------- Page shell

/** Every page sits one folder deep except the home page. */
const root = document.body.dataset.root ?? "../";

export function shell() {
  const here = document.body.dataset.tool;
  $("#site-header").append(
    h("a", { class: "brand", href: root }, "Creator ", h("mark", {}, "Toolkit")),
    h("nav", { "aria-label": "Tools" },
      TOOLS.map((t) => h("a", { href: `${root}${t.path}/`, "aria-current": t.path === here && "page" }, t.nav))),
  );
  $("#site-footer").append(
    h("p", {}, "Free and open source. Everything you type stays in this browser: there is no account, no tracking and no server."),
    h("p", {},
      MADE_BY && ["A free toolkit by ", h("a", { href: MADE_BY.url }, MADE_BY.name)],
      MADE_BY && REPO_URL && ". ",
      REPO_URL && h("a", { href: REPO_URL }, "Source on GitHub")),
  );
  const current = $("nav [aria-current]");
  if (current) current.parentElement.scrollLeft = current.offsetLeft - 16;
  document.body.append(h("div", { id: "status", role: "status" }));
}

let sayTimer;
export function say(message) {
  const status = $("#status");
  if (!status) return;
  status.textContent = message;
  status.classList.add("show");
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => status.classList.remove("show"), 5000);
}

export async function copyText(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    say(done);
  } catch {
    say("The browser blocked copying. Select the text and copy it by hand.");
  }
}

export function download(filename, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h("a", { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function pickJson(onLoad) {
  const input = h("input", { type: "file", accept: ".json,application/json" });
  input.addEventListener("change", async () => {
    try {
      onLoad(JSON.parse(await input.files[0].text()));
    } catch {
      say("That file could not be opened. Choose a .json file saved from this tool.");
    }
  });
  input.click();
}

/** Pass items to the quotation tool and open it. */
export function sendToQuotation(items, currency, source) {
  if (store.set("handoff:quotation", { items, currency, source })) location.href = `${root}quotation/`;
}

// -------------------------------------------------------------------- Forms

export const currencyField = {
  name: "currency",
  label: "Currency",
  options: Object.keys(CURRENCIES),
  hint: "Changing this does not convert amounts.",
};

export const homeCurrency = () =>
  /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? "INR" : "USD";

const symbol = (currency) =>
  new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" })
    .formatToParts(0)
    .find((part) => part.type === "currency").value;

const clone = (value) => JSON.parse(JSON.stringify(value));
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const looksNumeric = (text) => /^\s*(\d[\d,]*\.?\d*|\.\d+)?\s*$/.test(text);

/**
 * Build a form from a description and keep it saved in the browser.
 *
 * spec.key        storage key
 * spec.defaults   (currency) => full state object
 * spec.shared     field names saved in the profile that quotation and invoice share
 * spec.sections   [{ title, note, fields | rows, optional }]
 * spec.onChange   called with the state after every change
 */
export function buildForm(form, spec) {
  const shared = spec.shared ?? [];
  let state;

  const load = () => {
    const saved = store.get(spec.key, {});
    state = { ...spec.defaults(saved.currency ?? homeCurrency()), ...saved };
    const profile = store.get("profile", {});
    for (const name of shared) if (profile[name] != null) state[name] = profile[name];
  };

  const save = () => {
    const own = { ...state };
    if (shared.length) {
      const profile = store.get("profile", {});
      for (const name of shared) {
        profile[name] = state[name];
        delete own[name];
      }
      store.set("profile", profile);
    }
    store.set(spec.key, own);
  };

  function changed() {
    save();
    refresh();
  }

  function refresh() {
    for (const el of form.querySelectorAll("[data-when]")) {
      el.hidden = !whens.get(el)(state);
    }
    for (const redraw of columnChecks) redraw();
    for (const el of form.querySelectorAll("[data-symbol]")) el.textContent = symbol(state.currency);
    spec.onChange(state);
  }

  const whens = new Map();
  let columnChecks = [];

  function control(field, value, onValue, id) {
    if (field.options) {
      const entries = Array.isArray(field.options) ? field.options.map((o) => [o, o]) : Object.entries(field.options);
      const select = h("select", { id, onchange: (e) => onValue(e.target.value) },
        entries.map(([v, label]) => h("option", { value: v }, label)));
      select.value = value;
      return select;
    }
    if (field.type === "textarea") {
      return h("textarea", { id, rows: field.lines ?? 3, value: value ?? "", placeholder: field.placeholder, oninput: (e) => onValue(e.target.value) });
    }
    const numeric = !field.type;
    const input = h("input", {
      id,
      type: field.type ?? "text",
      inputmode: numeric && "decimal",
      autocomplete: "off",
      placeholder: field.placeholder,
      value: value ?? "",
      oninput: (e) => {
        if (numeric) {
          const bad = !looksNumeric(e.target.value);
          e.target.setAttribute("aria-invalid", bad);
          e.target.closest(".field, .cell").classList.toggle("invalid", bad);
        }
        onValue(e.target.value);
      },
    });
    if (!field.unit) return input;
    const unit = h("span", { class: "unit", "data-symbol": field.unit === "money" }, field.unit === "money" ? "" : field.unit);
    return h("span", { class: "with-unit" }, field.unit === "money" ? [unit, input] : [input, unit]);
  }

  function fieldEl(field) {
    const id = `f-${field.name}`;
    const set = (value) => {
      if (field.name === "currency") return setCurrency(value);
      state[field.name] = value;
      changed();
    };
    const el = h("div", { class: `field${field.wide ? " wide" : ""}`, "data-when": Boolean(field.when) },
      field.type === "logo"
        ? logoControl(field, set)
        : [h("label", { for: id }, field.label), control(field, state[field.name], set, id)],
      h("p", { class: "error" }, "Use numbers only."),
      field.hint && h("p", { class: "hint" }, field.hint));
    if (field.when) whens.set(el, field.when);
    return el;
  }

  function logoControl(field, set) {
    const input = h("input", { type: "file", id: `f-${field.name}`, accept: "image/png,image/jpeg,image/webp" });
    input.addEventListener("change", async () => {
      try {
        const bitmap = await createImageBitmap(input.files[0]);
        const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
        const canvas = h("canvas", { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        set(canvas.toDataURL("image/png"));
      } catch {
        say("That image could not be read. Try a PNG or JPG.");
      }
    });
    return [
      h("label", { for: input.id }, field.label),
      input,
      h("button", { type: "button", class: "link", onclick: () => { input.value = ""; set(""); } }, "Remove logo"),
    ];
  }

  /** Swap untouched example amounts when the currency changes. */
  function setCurrency(next) {
    const before = spec.defaults(state.currency);
    const after = spec.defaults(next);
    for (const key of Object.keys(before)) if (equal(state[key], before[key])) state[key] = after[key];
    state.currency = next;
    save();
    render();
  }

  function rowsEl(section) {
    const { name, columns, blank, noun } = section.rows;
    const list = h("div", { class: `rows rows-${name}` });
    const shownColumns = () => columns.filter((col) => !col.when || col.when(state));
    let drawn;
    const draw = (focusRow) => {
      drawn = shownColumns();
      list.replaceChildren(
        ...state[name].map((row, index) =>
          h("div", { class: "row", role: "group", "aria-label": `${noun} ${index + 1}` },
            drawn.map((col) =>
              h("label", { class: `cell cell-${col.name}` },
                h("span", { class: "cell-label" }, col.label),
                control(col, row[col.name], (value) => { row[col.name] = value; changed(); }))),
            h("button", {
              type: "button", class: "remove", "aria-label": `Remove ${noun.toLowerCase()} ${index + 1}`,
              onclick: () => {
                state[name].splice(index, 1);
                if (!state[name].length) state[name].push(clone(blank));
                draw(Math.max(0, index - 1));
                changed();
              },
            }, "×"))));
      if (focusRow != null) list.children[focusRow]?.querySelector("input, select, textarea")?.focus();
    };
    draw();
    // Some columns depend on other fields, such as SAC codes on the tax type.
    if (columns.some((col) => col.when)) {
      columnChecks.push(() => { if (shownColumns().length !== drawn.length) draw(); });
    }
    return [
      list,
      h("button", {
        type: "button", class: "secondary small",
        onclick: () => { state[name].push(clone(blank)); draw(state[name].length - 1); changed(); },
      }, `Add ${noun.toLowerCase()}`),
    ];
  }

  function render() {
    const open = new Set([...form.querySelectorAll("details[open]")].map((d) => d.dataset.title));
    whens.clear();
    columnChecks = [];
    form.replaceChildren(...spec.sections.map((section) => {
      const body = [
        section.note && h("p", { class: "hint" }, section.note),
        section.fields && h("div", { class: "fields" }, section.fields.map(fieldEl)),
        section.rows && rowsEl(section),
      ];
      return section.optional
        ? h("details", { "data-title": section.title, open: open.has(section.title) }, h("summary", {}, section.title), body)
        : h("fieldset", {}, h("legend", {}, section.title), body);
    }));
    refresh();
  }

  form.addEventListener("submit", (e) => e.preventDefault());
  load();
  render();

  return {
    get state() { return state; },
    /** Merge values in and redraw. */
    set(patch) { state = { ...state, ...patch }; save(); render(); },
    /** Back to defaults. Shared profile fields stay. */
    reset() {
      const kept = Object.fromEntries(shared.map((name) => [name, state[name]]));
      state = { ...spec.defaults(state.currency), ...kept };
      save();
      render();
    },
    render,
  };
}

/** Keep only known keys and the expected shapes from an opened file. */
export function cleanState(data, defaults) {
  const out = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = data?.[key];
    if (Array.isArray(fallback)) {
      if (!Array.isArray(value) || !value.length) continue;
      out[key] = value.map((row) =>
        Object.fromEntries(Object.keys(fallback[0]).map((k) => [k, String(row?.[k] ?? "")])));
    } else if (typeof value === "string" || typeof value === "number") {
      out[key] = String(value);
    }
  }
  if (out.currency && !CURRENCIES[out.currency]) delete out.currency;
  if (out.logo && !out.logo.startsWith("data:image/")) delete out.logo;
  return out;
}

// --------------------------------------------------------------------- Slip

/** The itemised result beside each calculator. Falsy lines are skipped. */
export function slip(el, { title, lines, totalLabel, total, after = [] }) {
  el.replaceChildren(
    h("h2", {}, title),
    h("dl", { class: "lines" }, lines.filter(Boolean).map(([label, amount, detail]) =>
      h("div", {}, h("dt", {}, label, detail && h("small", {}, detail)), h("dd", {}, amount)))),
    h("p", { class: "total" }, h("span", {}, totalLabel), h("strong", {}, h("mark", {}, total))),
    ...after.filter(Boolean),
  );
}

export function slipText({ title, lines, totalLabel, total }) {
  return [title, "", ...lines.filter(Boolean).map(([label, amount, detail]) => `${label}${detail ? ` (${detail})` : ""}: ${amount}`),
    "", `${totalLabel}: ${total}`].join("\n");
}
