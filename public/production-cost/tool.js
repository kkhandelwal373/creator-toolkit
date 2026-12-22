import { formatMoney, num, productionCost } from "../assets/calc.js";
import { $, buildForm, copyText, currencyField, sendToQuotation, shell, slip, slipText } from "../assets/ui.js";

const CATEGORIES = ["Pre-production", "Crew", "Gear", "Location", "Travel and food", "Post-production", "Other"];

const line = (category, item, qty, days, rate) => ({ category, item, qty, days, rate });

const defaults = (currency) => {
  const r = (inr, other) => (currency === "INR" ? inr : other);
  return {
    currency,
    project: "",
    lines: [
      line("Pre-production", "Script and shot list", "1", "1", r("4000", "200")),
      line("Crew", "Camera operator", "1", "1", r("8000", "450")),
      line("Gear", "Camera and lens kit", "1", "1", r("3500", "150")),
      line("Travel and food", "Cab and meals", "1", "1", r("1500", "80")),
      line("Post-production", "Editing", "1", "2", r("5000", "300")),
    ],
    deliverables: "1",
    minutes: "",
    contingency: "10",
    margin: "25",
  };
};

let latest;

function update(s) {
  const r = productionCost(s);
  const money = (n) => formatMoney(n, s.currency);
  latest = {
    title: s.project || "Production budget",
    lines: [
      ...r.groups.map((g) => [g.category, money(g.amount)]),
      r.contingency > 0 && ["Contingency", money(r.contingency), `${num(s.contingency)}% for surprises`],
      ["Your total cost", money(r.totalCost)],
      ["Profit", money(r.profit), `${Math.min(num(s.margin), 95)}% of the price`],
    ],
    totalLabel: "Charge",
    total: money(r.price),
    result: r,
  };
  slip($("#slip"), latest);
  $("#each").textContent = r.perDeliverable === null ? "-" : money(r.perDeliverable);
  $("#minute").textContent = r.perMinute === null ? "-" : money(r.perMinute);
}

shell();
const form = buildForm($("#form"), {
  key: "production-cost",
  defaults,
  onChange: update,
  sections: [
    { title: "Project", fields: [{ name: "project", label: "Project name", type: "text", placeholder: "Cafe launch film" }, currencyField] },
    {
      title: "Costs",
      note: "The rates here are examples. Replace them with yours.",
      rows: {
        name: "lines",
        noun: "Cost",
        blank: line("Crew", "", "1", "1", ""),
        columns: [
          { name: "category", label: "Type", options: CATEGORIES },
          { name: "item", label: "Item", type: "text" },
          { name: "qty", label: "Qty" },
          { name: "days", label: "Days" },
          { name: "rate", label: "Rate per day" },
        ],
      },
    },
    {
      title: "Price",
      fields: [
        { name: "contingency", label: "Contingency", unit: "%", hint: "Covers overruns, reshoots and repairs." },
        { name: "margin", label: "Profit margin", unit: "%", hint: "Share of the final price you keep as profit." },
        { name: "deliverables", label: "Videos delivered" },
        { name: "minutes", label: "Total finished length", unit: "minutes" },
      ],
    },
  ],
});

$("#copy").addEventListener("click", () => copyText(slipText(latest), "Budget copied."));
$("#reset").addEventListener("click", () => {
  if (confirm("Clear this budget and go back to the example?")) form.reset();
});
$("#quote").addEventListener("click", () => {
  const { state } = form;
  // The client sees one price, not your costs and margin.
  const count = num(state.deliverables);
  const what = state.project || "Video production";
  const description = count > 1 ? `${what} (${count} videos)` : what;
  sendToQuotation([{ description, qty: "1", rate: String(latest.result.price) }], state.currency, "Production cost");
});
