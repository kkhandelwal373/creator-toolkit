import { formatMoney, num, reelPrice } from "../assets/calc.js";
import { $, buildForm, copyText, currencyField, sendToQuotation, shell, slip, slipText } from "../assets/ui.js";

const defaults = (currency) => {
  const inr = currency === "INR";
  return {
    currency,
    avgViews: "10000",
    cpm: inr ? "250" : "20",
    hours: "5",
    hourlyRate: inr ? "500" : "35",
    expenses: "",
    minimumFee: "",
    usageMonths: "",
    usagePercent: "20",
    exclusivityMonths: "",
    exclusivityPercent: "15",
    rushPercent: "",
    quantity: "1",
    stories: "",
    storyFee: inr ? "1000" : "50",
    bundleDiscount: "",
    negotiationBuffer: "15",
  };
};

let latest;

function update(s) {
  const r = reelPrice(s);
  const money = (n) => formatMoney(n, s.currency);
  const months = (n) => `${num(n)} ${num(n) === 1 ? "month" : "months"}`;
  latest = {
    title: "Your price",
    lines: [
      ["Audience", money(r.audience), `${num(s.avgViews).toLocaleString()} views at ${money(num(s.cpm))} per 1,000`],
      ["Production", money(r.production), `${num(s.hours)} hours plus expenses`],
      r.minimumTopUp > 0 && ["Minimum fee top-up", money(r.minimumTopUp)],
      r.usage > 0 && ["Paid ad usage", money(r.usage), months(s.usageMonths)],
      r.exclusivity > 0 && ["Exclusivity", money(r.exclusivity), months(s.exclusivityMonths)],
      r.rush > 0 && ["Rush delivery", money(r.rush)],
      r.quantity > 1 && [`${r.quantity} reels`, money(r.perReel * r.quantity), `${money(r.perReel)} each`],
      r.stories > 0 && ["Stories", money(r.stories), `${num(s.stories)} at ${money(num(s.storyFee))}`],
      r.discount > 0 && ["Bundle discount", `-${money(r.discount)}`],
    ],
    totalLabel: "Charge",
    total: money(r.total),
    result: r,
  };
  slip($("#slip"), latest);
  $("#opening").textContent = money(r.opening);
  $("#floor").textContent = money(r.floor);
}

shell();
const form = buildForm($("#form"), {
  key: "reel-pricing",
  defaults,
  onChange: update,
  sections: [
    {
      title: "Audience",
      fields: [
        currencyField,
        { name: "avgViews", label: "Average views per reel", hint: "Use the middle of your last 10 reels, not the best one." },
        { name: "cpm", label: "Rate per 1,000 views", unit: "money", hint: "Raise it if your audience is niche or buys a lot." },
      ],
    },
    {
      title: "Your work",
      fields: [
        { name: "hours", label: "Hours per reel", hint: "Script, shoot, edit and changes." },
        { name: "hourlyRate", label: "Your hourly rate", unit: "money" },
        { name: "expenses", label: "Expenses per reel", unit: "money", hint: "Props, travel, editor, music." },
        { name: "minimumFee", label: "Minimum fee per reel", unit: "money", hint: "You never quote below this." },
      ],
    },
    {
      title: "Rights and deadline",
      note: "Charged on top of the base price, once you enter a number of months or a rush fee.",
      fields: [
        { name: "usageMonths", label: "Brand runs it as an ad for", unit: "months" },
        { name: "usagePercent", label: "Ad usage fee per month", unit: "%" },
        { name: "exclusivityMonths", label: "No competing brands for", unit: "months" },
        { name: "exclusivityPercent", label: "Exclusivity fee per month", unit: "%" },
        { name: "rushPercent", label: "Rush fee", unit: "%" },
      ],
    },
    {
      title: "Package",
      fields: [
        { name: "quantity", label: "Number of reels" },
        { name: "stories", label: "Stories included" },
        { name: "storyFee", label: "Fee per story", unit: "money" },
        { name: "bundleDiscount", label: "Bundle discount", unit: "%" },
        { name: "negotiationBuffer", label: "Room to negotiate", unit: "%", hint: "Added to your opening quote only." },
      ],
    },
  ],
});

$("#copy").addEventListener("click", () => copyText(slipText(latest), "Price breakdown copied."));
$("#reset").addEventListener("click", () => form.reset());
$("#quote").addEventListener("click", () => {
  const s = form.state;
  const r = latest.result;
  const extras = [
    r.usage > 0 && `${num(s.usageMonths)} months of paid ad usage`,
    r.exclusivity > 0 && `${num(s.exclusivityMonths)} months of exclusivity`,
    r.rush > 0 && "rush delivery",
  ].filter(Boolean);
  // One line with the discounted total, so the quotation matches this page to the cent.
  const what = [`${r.quantity} Instagram ${r.quantity === 1 ? "reel" : "reels"}`, num(s.stories) && `${num(s.stories)} stories`]
    .filter(Boolean).join(" and ");
  const description = `${what}${extras.length ? `, including ${extras.join(", ")}` : ""}`;
  sendToQuotation([{ description, qty: "1", rate: String(r.total) }], s.currency, "Reel pricing");
});
