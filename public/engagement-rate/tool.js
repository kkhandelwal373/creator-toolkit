import { engagement, num } from "../assets/calc.js";
import { $, buildForm, copyText, h, shell, slip, slipText } from "../assets/ui.js";

const post = (likes = "", comments = "", saves = "", shares = "", reach = "") => ({ likes, comments, saves, shares, reach });
const defaults = () => ({
  followers: "12000",
  posts: [post("410", "22", "65", "38", "9200"), post("285", "14", "31", "20", "6100"), post("530", "41", "120", "77", "14800")],
});

const percent = (n) => (n === null ? "-" : `${n.toFixed(2)}%`);
let latest;

function benchmarkEl(r, followers) {
  if (r.publicRate === null) return h("p", { class: "note" }, "Enter your followers and at least one post to see your rate.");
  if (!r.benchmark) return h("p", { class: "note" }, "The comparison needs at least 1,000 followers. Below that, single posts swing the rate too much.");
  const words = {
    below: "Lower than the middle half of posts from accounts your size.",
    within: r.publicRate >= r.benchmark.median
      ? "In the middle half for accounts your size, at or above the median."
      : "In the middle half for accounts your size, under the median.",
    above: "Higher than the middle half of posts from accounts your size.",
  }[r.standing];
  const scale = Math.max(r.benchmark.high * 1.25, r.publicRate * 1.1);
  const place = (el, left, width) => {
    el.style.left = `${(left / scale) * 100}%`;
    if (width != null) el.style.width = `${(width / scale) * 100}%`;
    return el;
  };
  return h("div", { class: "bench" },
    h("h3", {}, `Accounts with ${r.benchmark.label} followers`),
    h("div", { class: "bench-bar", role: "img", "aria-label": `Your public rate is ${percent(r.publicRate)}. The middle half runs from ${r.benchmark.low}% to ${r.benchmark.high}%, with a median of ${r.benchmark.median}%.` },
      place(h("span", { class: "bench-range" }), r.benchmark.low, r.benchmark.high - r.benchmark.low),
      place(h("span", { class: "bench-median" }), r.benchmark.median),
      place(h("span", { class: "bench-you" }), r.publicRate)),
    h("p", { class: "bench-key" },
      h("span", { class: "key-you" }, `You ${percent(r.publicRate)}`),
      h("span", { class: "key-range" }, `Middle half ${r.benchmark.low}% to ${r.benchmark.high}%`),
      h("span", { class: "key-median" }, `Median ${r.benchmark.median}%`)),
    h("p", {}, words),
    h("p", { class: "note" }, "Compares likes and comments only. ",
      h("a", { href: "https://instastatistics.com/instagram-engagement-rate-benchmarks", rel: "noopener" }, "Instastatistics data"),
      ", 22 December 2026."));
}

function update(s) {
  const r = engagement(s);
  latest = {
    title: `Average of ${r.count} ${r.count === 1 ? "post" : "posts"}`,
    lines: [
      ["By reach", percent(r.byReach), r.reachCount ? `${r.reachCount} ${r.reachCount === 1 ? "post" : "posts"} with reach` : "Add reach to see this"],
      ["Likes and comments only", percent(r.publicRate), "By followers. What a brand can see from outside"],
    ],
    totalLabel: "By followers",
    total: percent(r.byFollowers),
    after: [benchmarkEl(r, num(s.followers))],
  };
  slip($("#slip"), latest);
}

shell();
const form = buildForm($("#form"), {
  key: "engagement-rate",
  defaults,
  onChange: update,
  sections: [
    { title: "Account", fields: [{ name: "followers", label: "Followers" }] },
    {
      title: "Recent posts",
      note: "The numbers here are examples. Use 5 to 10 of your own recent posts. You can leave out anything you don't know.",
      rows: {
        name: "posts",
        noun: "Post",
        blank: post(),
        columns: [
          { name: "likes", label: "Likes" },
          { name: "comments", label: "Comments" },
          { name: "saves", label: "Saves" },
          { name: "shares", label: "Shares" },
          { name: "reach", label: "Reach" },
        ],
      },
    },
  ],
});

$("#copy").addEventListener("click", () => copyText(slipText(latest), "Engagement summary copied."));
$("#reset").addEventListener("click", () => form.set({ followers: "", posts: [post(), post(), post()] }));
