// Pure calculation logic for every tool. No DOM access, so it runs in the
// browser and in Node unchanged. Tests live in /tests/cases.js.

/** Read anything a form can produce as a finite, non-negative number. */
export function num(value) {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Round to 2 decimals without the 1.005 -> 1.00 floating point surprise. */
export function round2(n) {
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(n) + Number.EPSILON) * 100 + 1e-7)) / 100;
}

const pct = (value, max = Infinity) => Math.min(num(value), max) / 100;

export const CURRENCIES = {
  INR: { locale: "en-IN", major: "Rupees", minor: "Paise" },
  USD: { locale: "en-US", major: "Dollars", minor: "Cents" },
  EUR: { locale: "en-IE", major: "Euros", minor: "Cents" },
  GBP: { locale: "en-GB", major: "Pounds", minor: "Pence" },
  AED: { locale: "en-AE", major: "Dirhams", minor: "Fils" },
  AUD: { locale: "en-AU", major: "Dollars", minor: "Cents" },
  CAD: { locale: "en-CA", major: "Dollars", minor: "Cents" },
  SGD: { locale: "en-SG", major: "Dollars", minor: "Cents" },
};

export function formatMoney(amount, currency = "INR", alwaysDecimals = false) {
  const { locale } = CURRENCIES[currency] ?? CURRENCIES.USD;
  const value = round2(amount);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(value) && !alwaysDecimals ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

// ---------------------------------------------------------------- Reel price

/**
 * Price = what the audience is worth + what the work costs you, then add-ons.
 * Follower count is deliberately not an input: brands buy views.
 */
export function reelPrice(input) {
  const quantity = Math.max(1, Math.floor(num(input.quantity)) || 1);
  const audience = (num(input.avgViews) / 1000) * num(input.cpm);
  const production = num(input.hours) * num(input.hourlyRate) + num(input.expenses);
  const worked = audience + production;
  const base = Math.max(worked, num(input.minimumFee));

  const usage = base * pct(input.usagePercent) * num(input.usageMonths);
  const exclusivity = base * pct(input.exclusivityPercent) * num(input.exclusivityMonths);
  const rush = base * pct(input.rushPercent);
  const perReel = base + usage + exclusivity + rush;

  const reels = perReel * quantity;
  const stories = num(input.stories) * num(input.storyFee);
  const beforeDiscount = reels + stories;
  const discount = beforeDiscount * pct(input.bundleDiscount, 100);
  const total = round2(beforeDiscount - discount);

  return {
    quantity,
    audience: round2(audience),
    production: round2(production),
    minimumTopUp: round2(base - worked),
    base: round2(base),
    usage: round2(usage),
    exclusivity: round2(exclusivity),
    rush: round2(rush),
    perReel: round2(perReel),
    stories: round2(stories),
    discount: round2(discount),
    total,
    floor: round2(Math.max(production, num(input.minimumFee)) * quantity),
    opening: round2(total * (1 + pct(input.negotiationBuffer))),
  };
}

// ----------------------------------------------------------- Production cost

export function productionCost({ lines = [], contingency, margin, deliverables, minutes }) {
  const groups = new Map();
  let cost = 0;
  for (const line of lines) {
    const amount = round2(num(line.qty) * num(line.days) * num(line.rate));
    if (!amount) continue;
    groups.set(line.category, round2((groups.get(line.category) ?? 0) + amount));
    cost += amount;
  }
  cost = round2(cost);
  const contingencyAmount = round2(cost * pct(contingency));
  const totalCost = round2(cost + contingencyAmount);
  // Margin is a share of the final price, not a markup on cost.
  const price = round2(totalCost / (1 - pct(margin, 95)));
  const count = num(deliverables);
  const length = num(minutes);
  return {
    groups: [...groups].map(([category, amount]) => ({ category, amount })),
    cost,
    contingency: contingencyAmount,
    totalCost,
    profit: round2(price - totalCost),
    price,
    perDeliverable: count ? round2(price / count) : null,
    perMinute: length ? round2(price / length) : null,
  };
}

// --------------------------------------------------------------- Engagement

/**
 * Median and middle half of (likes + comments) / followers per post.
 * Source: instastatistics.com/instagram-engagement-rate-benchmarks,
 * read on 22 December 2026. Only comparable with the public rate.
 */
export const BENCHMARKS = [
  { min: 1_000, max: 9_999, label: "1,000 to 9,999", low: 0.59, median: 1.95, high: 5.77 },
  { min: 10_000, max: 99_999, label: "10,000 to 99,999", low: 0.21, median: 0.77, high: 2.83 },
  { min: 100_000, max: 999_999, label: "100,000 to 999,999", low: 0.2, median: 0.8, high: 3.09 },
  { min: 1_000_000, max: 9_999_999, label: "1 to 9.9 million", low: 0.29, median: 1.07, high: 3.55 },
  { min: 10_000_000, max: Infinity, label: "10 million or more", low: 0.2, median: 0.73, high: 2.3 },
];

export function engagement({ followers, posts = [] }) {
  const base = num(followers);
  const used = posts
    .map((post, index) => {
      const publicCount = num(post.likes) + num(post.comments);
      return {
        index,
        publicCount,
        all: publicCount + num(post.saves) + num(post.shares),
        reach: num(post.reach),
      };
    })
    .filter((post) => post.all > 0 || post.reach > 0);

  const rate = (part, whole) => (whole ? (part / whole) * 100 : null);
  const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
  const withReach = used.filter((post) => post.reach > 0);
  const byFollowers = base ? mean(used.map((p) => rate(p.all, base))) : null;
  const publicRate = base ? mean(used.map((p) => rate(p.publicCount, base))) : null;
  const byReach = mean(withReach.map((p) => rate(p.all, p.reach)));
  const benchmark = BENCHMARKS.find((tier) => base >= tier.min && base <= tier.max) ?? null;

  let standing = null;
  if (benchmark && publicRate !== null) {
    if (publicRate < benchmark.low) standing = "below";
    else if (publicRate > benchmark.high) standing = "above";
    else standing = "within";
  }
  return {
    count: used.length,
    reachCount: withReach.length,
    byFollowers,
    publicRate,
    byReach,
    benchmark,
    standing,
    posts: used.map((p) => ({ ...p, byFollowers: rate(p.all, base), byReach: rate(p.all, p.reach) })),
  };
}

// ------------------------------------------------- Quotation / invoice totals

export const TAX_MODES = {
  none: "No tax",
  gstIntra: "GST, same state (CGST + SGST)",
  gstInter: "GST, other state (IGST)",
  gstExport: "GST export under LUT (0%)",
  single: "Single tax (VAT, sales tax)",
};

export function documentTotals(input) {
  const lines = (input.items ?? []).map((item) => ({
    ...item,
    amount: round2(num(item.qty) * num(item.rate)),
  }));
  const subtotal = round2(lines.reduce((sum, line) => sum + line.amount, 0));
  const rawDiscount =
    input.discountType === "amount" ? num(input.discount) : subtotal * pct(input.discount, 100);
  const discount = round2(Math.min(rawDiscount, subtotal));
  const taxable = round2(subtotal - discount);

  const rate = num(input.taxRate);
  const at = (r) => round2((taxable * r) / 100);
  let taxes = [];
  if (input.taxMode === "gstIntra") {
    taxes = [
      { label: "CGST", rate: rate / 2, amount: at(rate / 2) },
      { label: "SGST", rate: rate / 2, amount: at(rate / 2) },
    ];
  } else if (input.taxMode === "gstInter") {
    taxes = [{ label: "IGST", rate, amount: at(rate) }];
  } else if (input.taxMode === "gstExport") {
    taxes = [{ label: "IGST", rate: 0, amount: 0 }];
  } else if (input.taxMode === "single") {
    taxes = [{ label: input.taxLabel || "Tax", rate, amount: at(rate) }];
  }

  const tax = round2(taxes.reduce((sum, t) => sum + t.amount, 0));
  const total = round2(taxable + tax);
  const paid = Math.min(num(input.paid), total);
  const due = round2(total - paid);
  // Clients withhold TDS on the value before GST.
  const tds = round2(taxable * pct(input.tdsPercent, 100));
  return {
    lines,
    subtotal,
    discount,
    taxable,
    taxes,
    tax,
    total,
    paid,
    due,
    advance: round2(total * pct(input.advancePercent, 100)),
    tds,
    expected: round2(Math.max(0, due - tds)),
  };
}

/** GST invoice numbers: up to 16 characters, letters, digits, "-" and "/". */
export function gstNumberProblem(value) {
  const text = String(value ?? "").trim();
  if (!text) return "Add an invoice number.";
  if (text.length > 16) return "GST invoice numbers can have at most 16 characters.";
  if (!/^[A-Za-z0-9/-]+$/.test(text)) return "GST invoice numbers can use only letters, numbers, - and /.";
  return null;
}

/** INV-009 -> INV-010. Numbers without trailing digits get "-2". */
export function nextNumber(value) {
  const match = String(value).match(/^(.*?)(\d+)$/);
  if (!match) return value ? `${value}-2` : "";
  return match[1] + String(Number(match[2]) + 1).padStart(match[2].length, "0");
}

// ---------------------------------------------------------- Amount in words

const ONES = ("Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen " +
  "Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen").split(" ");
const TENS = "- - Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split(" ");

function integerWords(n, scales) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  for (const [size, name] of scales) {
    if (n >= size) {
      const rest = n % size;
      return `${integerWords(Math.floor(n / size), scales)} ${name}${rest ? ` ${integerWords(rest, scales)}` : ""}`;
    }
  }
  return "";
}

const INDIAN = [[1e7, "Crore"], [1e5, "Lakh"], [1e3, "Thousand"], [100, "Hundred"]];
const WESTERN = [[1e12, "Trillion"], [1e9, "Billion"], [1e6, "Million"], [1e3, "Thousand"], [100, "Hundred"]];

export function amountInWords(amount, currency = "INR") {
  const { major, minor } = CURRENCIES[currency] ?? CURRENCIES.USD;
  const scales = currency === "INR" ? INDIAN : WESTERN;
  const units = Math.round(round2(num(amount)) * 100);
  const whole = Math.floor(units / 100);
  const part = units % 100;
  const tail = part ? ` and ${integerWords(part, scales)} ${minor}` : "";
  return `${major} ${integerWords(whole, scales)}${tail} Only`;
}

// ------------------------------------------------------------- Dates, planner

/** Local date as YYYY-MM-DD. toISOString() would shift the day in India. */
export function isoDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d + days));
}

export function formatDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "")) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Whole weeks, Monday first, covering a month (0-based). */
export function monthGrid(year, month) {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const last = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((lead + last) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const date = new Date(year, month, 1 - lead + i);
    return { iso: isoDate(date), day: date.getDate(), inMonth: date.getMonth() === month };
  });
}

const POST_FIELDS = ["date", "time", "platform", "format", "status", "title", "caption", "hashtags"];

export function postsToCsv(posts) {
  const cell = (value) => {
    let text = String(value ?? "");
    // Stop spreadsheets from running a caption as a formula.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [POST_FIELDS, ...posts.map((post) => POST_FIELDS.map((f) => post[f]))]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}

/** RFC 5545: lines longer than 75 bytes continue on the next, after a space. */
function foldLine(line) {
  const encoder = new TextEncoder();
  const out = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      out.push(current);
      current = " ";
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  return [...out, current].join("\r\n");
}

export function postsToIcs(posts, now = new Date()) {
  const esc = (t) => String(t ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Creator Toolkit//Content Planner//EN"];
  for (const post of posts) {
    const day = post.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${post.id}@creator-toolkit`, `DTSTAMP:${stamp}`);
    if (post.time) lines.push(`DTSTART:${day}T${post.time.replace(":", "")}00`, "DURATION:PT15M");
    else lines.push(`DTSTART;VALUE=DATE:${day}`);
    lines.push(
      `SUMMARY:${esc(`${post.platform} ${post.format}: ${post.title}`)}`,
      `DESCRIPTION:${esc([post.caption, post.hashtags].filter(Boolean).join("\n\n"))}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

// ------------------------------------------------------- Invoice pre-checks

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Things worth fixing before an invoice goes out. Returns plain sentences. */
export function invoiceProblems(input) {
  const blank = (key) => !String(input[key] ?? "").trim();
  const problems = [];
  if (blank("fromName")) problems.push("Add your name or business name.");
  if (blank("clientName")) problems.push("Add the client's name.");
  if (!(input.items ?? []).some((item) => num(item.qty) * num(item.rate) > 0)) {
    problems.push("Add at least one item with a rate.");
  }
  if (!String(input.taxMode).startsWith("gst")) {
    if (blank("number")) problems.push("Add an invoice number.");
    return problems;
  }

  const numberProblem = gstNumberProblem(input.number);
  if (numberProblem) problems.push(numberProblem);
  if (blank("fromAddress")) problems.push("Add your address.");
  const mine = String(input.fromTaxId ?? "").trim().toUpperCase();
  const theirs = String(input.clientTaxId ?? "").trim().toUpperCase();
  if (!mine) problems.push("Add your GSTIN. Only GST-registered businesses can charge GST.");
  else if (!GSTIN.test(mine)) problems.push("Your GSTIN does not look right. It has 15 characters, like 27ABCDE1234F1Z5.");
  if (blank("clientAddress")) problems.push("Add the client's address.");
  if (blank("placeOfSupply")) problems.push("Add the place of supply (state, or country for exports).");
  if ((input.items ?? []).some((item) => num(item.qty) * num(item.rate) > 0 && !String(item.sac ?? "").trim())) {
    problems.push("Add a SAC code to each item.");
  }
  if (input.taxMode !== "gstExport" && theirs) {
    if (!GSTIN.test(theirs)) problems.push("The client's GSTIN does not look right.");
    else if (GSTIN.test(mine)) {
      const sameState = mine.slice(0, 2) === theirs.slice(0, 2);
      if (sameState && input.taxMode === "gstInter") problems.push("Both GSTINs are from the same state, which usually means CGST + SGST.");
      if (!sameState && input.taxMode === "gstIntra") problems.push("The GSTINs are from different states, which usually means IGST.");
    }
  }
  return problems;
}
