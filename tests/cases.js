// Test cases shared by Node (tests/calc.test.js) and the browser (tests/index.html).
import * as c from "../public/assets/calc.js";

const same = (actual, expected, note = "") => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${note} expected ${b}, got ${a}`);
};
const near = (actual, expected) => {
  if (Math.abs(actual - expected) > 1e-9) throw new Error(`expected ${expected}, got ${actual}`);
};
const has = (text, part) => {
  if (!text.includes(part)) throw new Error(`missing ${JSON.stringify(part)} in ${JSON.stringify(text)}`);
};

const item = (qty, rate) => ({ description: "x", qty, rate });

export const cases = {
  "num: blanks, junk and negatives become 0": () =>
    same(["", null, undefined, "abc", -5, Infinity, "1,250.5"].map(c.num), [0, 0, 0, 0, 0, 0, 1250.5]),
  "round2: halves round up": () => same([1.005, 2.675, 10.1 * 3].map(c.round2), [1.01, 2.68, 30.3]),
  "formatMoney: Indian grouping": () => has(c.formatMoney(1234567, "INR"), "12,34,567"),
  "formatMoney: decimals only when needed": () => {
    has(c.formatMoney(99.5, "USD"), "99.50");
    if (c.formatMoney(100, "USD").includes(".")) throw new Error("unexpected decimals");
  },

  "reel: audience plus production": () => {
    const r = c.reelPrice({ avgViews: 10000, cpm: 250, hours: 5, hourlyRate: 500, expenses: 300 });
    same([r.audience, r.production, r.total, r.floor], [2500, 2800, 5300, 2800]);
  },
  "reel: minimum fee tops up small jobs": () => {
    const r = c.reelPrice({ avgViews: 1000, cpm: 200, minimumFee: 3000 });
    same([r.minimumTopUp, r.total, r.floor], [2800, 3000, 3000]);
  },
  "reel: add-ons, stories and discount": () => {
    const r = c.reelPrice({
      avgViews: 10000, cpm: 1000, usagePercent: 20, usageMonths: 2, exclusivityPercent: 10,
      exclusivityMonths: 1, rushPercent: 25, quantity: 2, stories: 3, storyFee: 1000,
      bundleDiscount: 10, negotiationBuffer: 10,
    });
    // 10000 + 4000 + 1000 + 2500 = 17500; x2 = 35000; + 3000 = 38000; - 10% = 34200
    same([r.perReel, r.stories, r.discount, r.total, r.opening], [17500, 3000, 3800, 34200, 37620]);
  },
  "reel: blank form is zero, not NaN": () => same(c.reelPrice({}).total, 0),

  "production: margin is a share of the price": () => {
    const r = c.productionCost({
      lines: [
        { category: "Crew", qty: 2, days: 2, rate: 5000 },
        { category: "Gear", qty: 1, days: 2, rate: 2500 },
        { category: "Crew", qty: 1, days: 1, rate: 0 },
      ],
      contingency: 10, margin: 25, deliverables: 4, minutes: 0,
    });
    same([r.cost, r.contingency, r.totalCost, r.price, r.profit], [25000, 2500, 27500, 36666.67, 9166.67]);
    same([r.perDeliverable, r.perMinute], [9166.67, null]);
    same(r.groups, [{ category: "Crew", amount: 20000 }, { category: "Gear", amount: 5000 }]);
  },
  "production: a 100% margin does not divide by zero": () =>
    same(c.productionCost({ lines: [{ qty: 1, days: 1, rate: 5 }], margin: 100 }).price, 100),

  "engagement: averages the rate of each post": () => {
    const r = c.engagement({
      followers: 10000,
      posts: [
        { likes: 200, comments: 20, saves: 50, shares: 30, reach: 6000 },
        { likes: 90, comments: 10 },
        {},
      ],
    });
    same([r.count, r.reachCount, r.standing], [2, 1, "within"]);
    near(r.byFollowers, 2);
    near(r.publicRate, 1.6);
    near(r.byReach, 5);
  },
  "engagement: no followers gives no follower rate": () => {
    const r = c.engagement({ followers: "", posts: [{ likes: 10, reach: 100 }] });
    same([r.byFollowers, r.byReach, r.benchmark], [null, 10, null]);
  },
  "engagement: no benchmark under 1,000 followers": () =>
    same(c.engagement({ followers: 500, posts: [{ likes: 10 }] }).standing, null),

  "document: same-state GST splits in two": () => {
    const r = c.documentTotals({ items: [item(2, 5000), item(1, 2500)], discount: 10, taxMode: "gstIntra", taxRate: 18 });
    same([r.subtotal, r.discount, r.taxable, r.total], [12500, 1250, 11250, 13275]);
    same(r.taxes.map((t) => [t.label, t.rate, t.amount]), [["CGST", 9, 1012.5], ["SGST", 9, 1012.5]]);
  },
  "document: printed tax lines always add up to the total": () => {
    const r = c.documentTotals({ items: [item(1, 99.99)], taxMode: "gstIntra", taxRate: 5 });
    same(c.round2(r.taxable + r.taxes[0].amount + r.taxes[1].amount), r.total);
  },
  "document: export under LUT is zero rated": () => {
    const r = c.documentTotals({ items: [item(1, 1000)], taxMode: "gstExport", taxRate: 18 });
    same([r.tax, r.total], [0, 1000]);
  },
  "document: TDS is taken on the value before GST": () => {
    const r = c.documentTotals({ items: [item(1, 10000)], taxMode: "gstInter", taxRate: 18, tdsPercent: 10 });
    same([r.total, r.tds, r.expected], [11800, 1000, 10800]);
  },
  "document: discount and payment cannot go past the total": () => {
    const r = c.documentTotals({ items: [item(1, 100)], discountType: "amount", discount: 500, paid: 900 });
    same([r.discount, r.total, r.paid, r.due], [100, 0, 0, 0]);
  },
  "document: advance is a share of the total": () =>
    same(c.documentTotals({ items: [item(1, 1000)], advancePercent: 50 }).advance, 500),

  "GST number rules": () =>
    same(["INV/26-27/001", "INV_1", "ABCDEFGHIJKLMNOPQ", ""].map((n) => c.gstNumberProblem(n) === null), [true, false, false, false]),
  "invoice checks: complete GST invoice is clean, wrong tax type is flagged": () => {
    const good = {
      taxMode: "gstIntra", number: "INV-001", fromName: "A", fromAddress: "Pune", fromTaxId: "27ABCDE1234F1Z5",
      clientName: "B", clientAddress: "Mumbai", clientTaxId: "27PQRSX5678K1Z2", placeOfSupply: "Maharashtra",
      items: [{ sac: "9983", qty: 1, rate: 100 }],
    };
    same(c.invoiceProblems(good), []);
    has(c.invoiceProblems({ ...good, clientTaxId: "29PQRSX5678K1Z2" }).join(), "usually means IGST");
    has(c.invoiceProblems({ ...good, fromTaxId: "123" }).join(), "Your GSTIN does not look right");
    same(c.invoiceProblems({ taxMode: "none", number: "1", fromName: "A", clientName: "B", items: [item(1, 1)] }), []);
  },
  "nextNumber keeps zero padding": () =>
    same(["INV-009", "2026/099", "A", ""].map(c.nextNumber), ["INV-010", "2026/100", "A-2", ""]),

  "words: lakh and crore": () =>
    same(c.amountInWords(12345678.5, "INR"),
      "Rupees One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight and Fifty Paise Only"),
  "words: millions": () => same(c.amountInWords(1200015, "USD"), "Dollars One Million Two Hundred Thousand Fifteen Only"),
  "words: zero": () => same(c.amountInWords(0, "INR"), "Rupees Zero Only"),

  "dates: addDays crosses months and leap days": () =>
    same([c.addDays("2026-12-22", 15), c.addDays("2028-02-28", 1)], ["2027-01-06", "2028-02-29"]),
  "dates: month grid starts on Monday": () => {
    const grid = c.monthGrid(2026, 11); // 1 December 2026 is a Tuesday
    same([grid.length, grid[0].iso, grid[1].iso, grid.at(-1).iso], [35, "2026-11-30", "2026-12-01", "2027-01-03"]);
  },
  "csv: quotes, newlines and formulas": () => {
    const csv = c.postsToCsv([{ date: "2026-12-25", title: 'Say "hi", all', caption: "a\nb", hashtags: "=1+1" }]);
    has(csv, '"Say ""hi"", all"');
    has(csv, '"a\nb"');
    has(csv, "'=1+1");
  },
  "ics: escaping, timed and all-day events": () => {
    const base = { id: "1", platform: "Instagram", format: "Reel", title: "A, B; C", caption: "x\ny" };
    const ics = c.postsToIcs([{ ...base, date: "2026-12-25", time: "18:30" }, { ...base, id: "2", date: "2026-12-26" }]);
    ["DTSTART:20261225T183000", "DTSTART;VALUE=DATE:20261226", "A\\, B\\; C", "x\\ny"].forEach((p) => has(ics, p));
  },
  "ics: long lines are folded to 75 bytes": () => {
    const ics = c.postsToIcs([{ id: "1", date: "2026-12-25", platform: "Instagram", format: "Reel", title: "नमस्ते ".repeat(30) }]);
    const longest = Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length));
    if (longest > 75) throw new Error(`line of ${longest} bytes`);
    has(ics.replace(/\r\n /g, ""), "नमस्ते ".repeat(30));
  },
};
