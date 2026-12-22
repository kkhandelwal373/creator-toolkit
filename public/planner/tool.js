import { formatDate, isoDate, monthGrid, postsToCsv, postsToIcs } from "../assets/calc.js";
import { $, copyText, download, h, pickJson, say, shell, store } from "../assets/ui.js";

const FORMATS = {
  Instagram: ["Reel", "Carousel", "Photo", "Story", "Live"],
  YouTube: ["Short", "Video", "Live", "Community post"],
  TikTok: ["Video", "Photo", "Live"],
  LinkedIn: ["Post", "Document", "Video", "Article"],
  X: ["Post", "Thread", "Video"],
  Threads: ["Post", "Thread"],
  Facebook: ["Post", "Reel", "Story", "Live"],
  Pinterest: ["Pin", "Video pin"],
};
const STATUSES = ["Idea", "Scripted", "Shot", "Edited", "Scheduled", "Posted"];
const FIELDS = ["title", "date", "time", "platform", "format", "status", "caption", "hashtags"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function cleanPost(raw) {
  const post = Object.fromEntries(FIELDS.map((name) => [name, String(raw?.[name] ?? "")]));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date) || !post.title) return null;
  if (!/^\d{2}:\d{2}$/.test(post.time)) post.time = "";
  if (!FORMATS[post.platform]) post.platform = "Instagram";
  if (!FORMATS[post.platform].includes(post.format)) post.format = FORMATS[post.platform][0];
  if (!STATUSES.includes(post.status)) post.status = "Idea";
  return { id: /^[\w-]{1,40}$/.test(raw.id ?? "") ? raw.id : newId(), ...post };
}

const saved = store.get("planner", []);
let posts = (Array.isArray(saved) ? saved : []).map(cleanPost).filter(Boolean);
const now = new Date();
let year = now.getFullYear();
let month = now.getMonth();
let editing = null;

const byTime = (a, b) => (a.date + (a.time || "99")).localeCompare(b.date + (b.time || "99"));
const visible = () => {
  const platform = $("#filter-platform").value;
  const status = $("#filter-status").value;
  return posts.filter((p) => (!platform || p.platform === platform) && (!status || p.status === status)).sort(byTime);
};

function chip(post) {
  return h("button", {
    type: "button", class: `chip status-${post.status.toLowerCase()}`, draggable: "true", "data-id": post.id,
    onclick: () => openEditor(post),
    ondragstart: (e) => e.dataTransfer.setData("text/plain", post.id),
  },
  h("span", { class: "chip-title" }, post.title),
  h("span", { class: "chip-meta" }, [post.time, `${post.platform} ${post.format}`, post.status].filter(Boolean).join(", ")));
}

function render() {
  const first = new Date(year, month, 1);
  $("#month").textContent = first.toLocaleDateString("en", { month: "long", year: "numeric" });
  const shown = visible();
  const today = isoDate(new Date());

  $("#grid").replaceChildren(
    ...DAYS.map((day) => h("div", { class: "weekday" }, day)),
    ...monthGrid(year, month).map((cell) => {
      const own = shown.filter((p) => p.date === cell.iso);
      return h("div", {
        class: `day${cell.inMonth ? "" : " outside"}${cell.iso === today ? " today" : ""}${own.length ? "" : " no-posts"}`,
        ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add("drop"); },
        ondragleave: (e) => e.currentTarget.classList.remove("drop"),
        ondrop: (e) => {
          e.preventDefault();
          const post = posts.find((p) => p.id === e.dataTransfer.getData("text/plain"));
          if (!post) return render();
          post.date = cell.iso;
          commit(`Moved to ${formatDate(cell.iso)}.`);
        },
      },
      h("button", {
        type: "button", class: "day-number", "aria-label": `Add a post on ${formatDate(cell.iso)}`,
        onclick: () => openEditor(null, cell.iso),
      }, h("span", { class: "short" }, cell.day), h("span", { class: "long" }, formatDate(cell.iso))),
      own.map(chip));
    }),
  );

  const prefix = isoDate(first).slice(0, 7);
  const inMonth = shown.filter((p) => p.date.startsWith(prefix));
  $("#summary").textContent = inMonth.length
    ? `${inMonth.length} ${inMonth.length === 1 ? "post" : "posts"} this month: ` +
      STATUSES.map((s) => [s, inMonth.filter((p) => p.status === s).length]).filter(([, n]) => n).map(([s, n]) => `${n} ${s.toLowerCase()}`).join(", ")
    : "Nothing planned this month. Pick a day to add your first post.";
}

function commit(message) {
  store.set("planner", posts);
  render();
  if (message) say(message);
}

// ------------------------------------------------------------------- Editor

const dialog = $("#editor");
const form = $("#post-form");
const options = (names) => names.map((name) => h("option", { value: name }, name));

function syncFormats(selected) {
  form.format.replaceChildren(...options(FORMATS[form.platform.value]));
  if (selected) form.format.value = selected;
}
const syncCount = () => {
  const n = [form.caption.value, form.hashtags.value].filter(Boolean).join("\n\n").length;
  $("#count").textContent = `${n.toLocaleString()} characters with hashtags`;
};

function openEditor(post, date) {
  editing = post;
  form.reset();
  $("#editor-title").textContent = post ? "Edit post" : "Add post";
  $("#delete").hidden = $("#duplicate").hidden = !post;
  const values = post ?? { date: date ?? isoDate(new Date()), platform: store.get("last-platform", "Instagram"), status: "Idea" };
  form.platform.value = values.platform;
  syncFormats(values.format);
  for (const name of FIELDS) if (values[name] != null) form[name].value = values[name];
  syncCount();
  dialog.showModal();
  form.title.focus();
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const post = cleanPost({ id: editing?.id, ...Object.fromEntries(FIELDS.map((name) => [name, form[name].value.trim()])) });
  if (!post) return say("Add a title and a date.");
  posts = editing ? posts.map((p) => (p.id === editing.id ? post : p)) : [...posts, post];
  store.set("last-platform", post.platform);
  dialog.close();
  commit(editing ? "Post saved." : "Post added.");
});

$("#delete").addEventListener("click", () => {
  if (!confirm(`Delete "${editing.title}"?`)) return;
  posts = posts.filter((p) => p !== editing);
  dialog.close();
  commit("Post deleted.");
});
$("#duplicate").addEventListener("click", () => {
  posts.push({ ...editing, id: newId(), status: "Idea" });
  dialog.close();
  commit("Copy added on the same day.");
});
$("#copy-caption").addEventListener("click", () =>
  copyText([form.caption.value, form.hashtags.value].filter(Boolean).join("\n\n"), "Caption copied."));
$("#cancel").addEventListener("click", () => dialog.close());

// ------------------------------------------------------------------ Toolbar

shell();
form.platform.append(...options(Object.keys(FORMATS)));
form.status.append(...options(STATUSES));
$("#filter-platform").append(...options(Object.keys(FORMATS)));
$("#filter-status").append(...options(STATUSES));
form.platform.addEventListener("change", () => syncFormats());
form.addEventListener("input", syncCount);
$("#filter-platform").addEventListener("change", render);
$("#filter-status").addEventListener("change", render);

function go(delta) {
  const next = new Date(year, month + delta, 1);
  year = next.getFullYear();
  month = next.getMonth();
  render();
}
$("#prev").addEventListener("click", () => go(-1));
$("#next").addEventListener("click", () => go(1));
$("#today").addEventListener("click", () => { year = now.getFullYear(); month = now.getMonth(); render(); });
$("#add").addEventListener("click", () => openEditor());

const exporting = (run) => () => (posts.length ? run(visible()) : say("There are no posts to download yet."));
$("#csv").addEventListener("click", exporting((list) => download("content-plan.csv", "text/csv", `\uFEFF${postsToCsv(list)}`)));
$("#ics").addEventListener("click", exporting((list) => download("content-plan.ics", "text/calendar", postsToIcs(list))));
$("#save").addEventListener("click", exporting(() =>
  download("content-plan.json", "application/json", JSON.stringify({ tool: "planner", posts }, null, 2))));
$("#open").addEventListener("click", () => pickJson((data) => {
  if (data?.tool !== "planner" || !Array.isArray(data.posts)) return say("That file is not a plan saved from this toolkit.");
  const incoming = data.posts.map(cleanPost).filter(Boolean);
  const ids = new Set(incoming.map((p) => p.id));
  posts = [...posts.filter((p) => !ids.has(p.id)), ...incoming];
  commit(`${incoming.length} posts opened.`);
}));

render();
