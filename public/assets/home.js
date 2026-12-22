import { formatMoney, num, reelPrice } from "./calc.js";
import { $, homeCurrency, shell } from "./ui.js";

shell();
const currency = homeCurrency();
const inr = currency === "INR";
const rates = { cpm: inr ? 250 : 20, hourlyRate: inr ? 500 : 35 };
const form = $("#quick");

function update() {
  const r = reelPrice({ avgViews: form.views.value, hours: form.hours.value, ...rates });
  $("#q-audience").textContent = formatMoney(r.audience, currency);
  $("#q-production").textContent = formatMoney(r.production, currency);
  $("#q-total").textContent = formatMoney(r.total, currency);
  $("#q-views").textContent = `${num(form.views.value).toLocaleString()} views`;
  $("#q-hours").textContent = `${num(form.hours.value)} ${num(form.hours.value) === 1 ? "hour" : "hours"}`;
}
$("#q-basis").textContent =
  `Example rates: ${formatMoney(rates.cpm, currency)} per 1,000 views and ${formatMoney(rates.hourlyRate, currency)} an hour.`;
form.addEventListener("input", update);
form.addEventListener("submit", (e) => e.preventDefault());
update();
