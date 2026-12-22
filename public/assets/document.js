// The quotation and the invoice are the same document with different fields.
import {
  TAX_MODES, addDays, amountInWords, documentTotals, formatDate, formatMoney, invoiceProblems, isoDate, nextNumber, num,
} from "./calc.js";
import { $, buildForm, cleanState, currencyField, download, h, homeCurrency, pickJson, say, shell, store } from "./ui.js";

const PROFILE = ["logo", "fromName", "fromAddress", "fromEmail", "fromPhone", "fromTaxId", "payment"];
const isGst = (s) => s.taxMode.startsWith("gst");
const charged = (s) => ["gstIntra", "gstInter", "single"].includes(s.taxMode);

const KINDS = {
  quotation: {
    prefix: "QT-001",
    extra: () => ({ validUntil: addDays(isoDate(new Date()), 15), timeline: "", revisions: "2", advancePercent: "50",
      terms: "Work starts once the advance is received.\nExtra revisions and changes in scope are quoted separately." }),
  },
  invoice: {
    prefix: "INV-001",
    extra: () => ({ dueDate: addDays(isoDate(new Date()), 15), placeOfSupply: "", reverseCharge: "No", tdsPercent: "", paid: "",
      terms: "Please mention the invoice number with your payment." }),
  },
};

const blankItem = { description: "", sac: "", qty: "1", rate: "" };

function defaultsFor(kind) {
  return (currency) => ({
    currency,
    logo: "", fromName: "", fromAddress: "", fromEmail: "", fromPhone: "", fromTaxId: "", payment: "",
    number: KINDS[kind].prefix,
    date: isoDate(new Date()),
    project: "",
    clientName: "", clientAddress: "", clientEmail: "", clientTaxId: "",
    items: [{ ...blankItem }],
    discountType: "percent", discount: "",
    taxMode: "none", taxRate: "18", taxLabel: "VAT",
    ...KINDS[kind].extra(),
  });
}

function sectionsFor(kind) {
  const quote = kind === "quotation";
  return [
    {
      title: "Your details",
      note: "Saved in this browser and shared between quotations and invoices.",
      fields: [
        { name: "fromName", label: "Name or business", type: "text" },
        { name: "fromEmail", label: "Email", type: "email" },
        { name: "fromPhone", label: "Phone", type: "tel" },
        { name: "fromTaxId", label: "GSTIN or tax ID", type: "text", hint: "Leave empty if you are not registered." },
        { name: "fromAddress", label: "Address", type: "textarea", wide: true },
        { name: "logo", label: "Logo", type: "logo", wide: true },
      ],
    },
    {
      title: "Client",
      fields: [
        { name: "clientName", label: "Name or company", type: "text" },
        { name: "clientEmail", label: "Email", type: "email" },
        { name: "clientTaxId", label: "GSTIN or tax ID", type: "text" },
        { name: "clientAddress", label: "Address", type: "textarea", wide: true },
      ],
    },
    {
      title: quote ? "Quotation" : "Invoice",
      fields: [
        { name: "number", label: "Number", type: "text" },
        { name: "project", label: "Project", type: "text" },
        { name: "date", label: "Date", type: "date" },
        quote ? { name: "validUntil", label: "Valid until", type: "date" } : { name: "dueDate", label: "Payment due", type: "date" },
        currencyField,
      ],
    },
    {
      title: "Items",
      rows: {
        name: "items",
        noun: "Item",
        blank: blankItem,
        columns: [
          { name: "description", label: "Description", type: "text" },
          { name: "sac", label: "SAC", type: "text", when: isGst },
          { name: "qty", label: "Qty" },
          { name: "rate", label: "Rate" },
        ],
      },
    },
    {
      title: "Discount and tax",
      fields: [
        { name: "discountType", label: "Discount type", options: { percent: "Percent", amount: "Fixed amount" } },
        { name: "discount", label: "Discount" },
        { name: "taxMode", label: "Tax", options: TAX_MODES, wide: true, hint: "Charge GST only if you are registered for it." },
        { name: "taxRate", label: "Tax rate", unit: "%", when: charged },
        { name: "taxLabel", label: "Tax name", type: "text", when: (s) => s.taxMode === "single" },
        !quote && { name: "placeOfSupply", label: "Place of supply", type: "text", when: isGst, hint: "State name, or country for exports." },
        !quote && { name: "reverseCharge", label: "Reverse charge", options: ["No", "Yes"], when: isGst },
      ].filter(Boolean),
    },
    quote
      ? {
          title: "Terms",
          fields: [
            { name: "advancePercent", label: "Advance", unit: "%" },
            { name: "revisions", label: "Revisions included" },
            { name: "timeline", label: "Delivery", type: "text", placeholder: "10 days after the shoot" },
            { name: "terms", label: "Terms", type: "textarea", lines: 4, wide: true },
          ],
        }
      : {
          title: "Payment",
          fields: [
            { name: "paid", label: "Already paid", unit: "money" },
            { name: "tdsPercent", label: "TDS the client will deduct", unit: "%", hint: "For your planning. It is not printed." },
            { name: "payment", label: "How to pay you", type: "textarea", lines: 4, wide: true, placeholder: "Bank name, account number, IFSC or UPI ID", hint: "Saved in this browser only." },
            { name: "terms", label: "Notes", type: "textarea", wide: true },
          ],
        },
  ];
}

/** Muted stand-in text for parts that are still empty. */
const or = (value, fallback) => (String(value ?? "").trim() ? value : h("span", { class: "empty" }, fallback));

function party(title, rows) {
  return h("div", {}, h("h3", {}, title), rows.filter(Boolean).map((row) => h("p", {}, row)));
}

function paper(kind, s, t) {
  const quote = kind === "quotation";
  const money = (n) => formatMoney(n, s.currency, true);
  const taxIdName = isGst(s) ? "GSTIN" : "Tax ID";
  const heading = quote ? "Quotation" : isGst(s) ? "Tax invoice" : "Invoice";
  const items = t.lines.filter((line) => line.description || line.amount);
  const showSac = isGst(s) && items.some((line) => line.sac);
  const row = (label, value, cls) => h("div", { class: cls }, h("dt", {}, label), h("dd", {}, value));

  return [
    h("header", { class: "doc-head" },
      h("div", {},
        s.logo && h("img", { src: s.logo, alt: "" }),
        h("p", { class: "doc-from" }, or(s.fromName, "Your name"))),
      h("div", { class: "doc-title" },
        h("h2", {}, heading),
        h("p", {}, or(s.number, "Number")))),
    h("div", { class: "doc-meta" },
      party("From", [or(s.fromAddress, "Your address"), s.fromEmail, s.fromPhone, s.fromTaxId && `${taxIdName}: ${s.fromTaxId}`]),
      party(quote ? "Prepared for" : "Billed to",
        [or(s.clientName, "Client name"), s.clientAddress, s.clientEmail, s.clientTaxId && `${taxIdName}: ${s.clientTaxId}`]),
      h("dl", {},
        row("Date", formatDate(s.date) || "-"),
        quote ? row("Valid until", formatDate(s.validUntil) || "-") : row("Payment due", formatDate(s.dueDate) || "-"),
        s.project && row("Project", s.project),
        !quote && isGst(s) && s.placeOfSupply && row("Place of supply", s.placeOfSupply),
        !quote && isGst(s) && row("Reverse charge", s.reverseCharge))),
    h("table", { class: "doc-items" },
      h("thead", {}, h("tr", {},
        h("th", { scope: "col" }, "Description"),
        showSac && h("th", { scope: "col" }, "SAC"),
        ["Qty", "Rate", "Amount"].map((label) => h("th", { scope: "col", class: "n" }, label)))),
      h("tbody", {}, items.length
        ? items.map((line) => h("tr", {},
            h("td", {}, or(line.description, "Description")),
            showSac && h("td", {}, line.sac),
            h("td", { class: "n" }, num(line.qty).toLocaleString()),
            h("td", { class: "n" }, money(num(line.rate))),
            h("td", { class: "n" }, money(line.amount))))
        : h("tr", {}, h("td", { colspan: showSac ? 5 : 4 }, h("span", { class: "empty" }, "Your items appear here"))))),
    h("dl", { class: "doc-totals" },
      (t.discount > 0 || t.taxes.length > 0) && row("Subtotal", money(t.subtotal)),
      t.discount > 0 && row("Discount", `-${money(t.discount)}`),
      t.discount > 0 && t.taxes.length > 0 && row("Taxable value", money(t.taxable)),
      t.taxes.map((tax) => row(`${tax.label} ${tax.rate}%`, money(tax.amount))),
      row("Total", h("mark", {}, money(t.total)), "grand"),
      !quote && t.paid > 0 && row("Paid", `-${money(t.paid)}`),
      !quote && t.paid > 0 && row("Balance due", money(t.due), "grand")),
    h("p", { class: "doc-words" }, amountInWords(t.total, s.currency)),
    !quote && s.taxMode === "gstExport" &&
      h("p", { class: "doc-export" }, "SUPPLY MEANT FOR EXPORT UNDER BOND OR LETTER OF UNDERTAKING WITHOUT PAYMENT OF INTEGRATED TAX"),
    h("div", { class: "doc-notes" },
      quote && (t.advance > 0 || s.timeline || num(s.revisions) > 0) && h("div", {}, h("h3", {}, "What to expect"),
        t.advance > 0 && h("p", {}, t.advance < t.total
          ? `${money(t.advance)} in advance (${Math.min(num(s.advancePercent), 100)}%), then ${money(t.total - t.advance)} on delivery.`
          : `${money(t.advance)} in advance.`),
        s.timeline && h("p", {}, `Delivery: ${s.timeline}`),
        num(s.revisions) > 0 && h("p", {}, `${num(s.revisions)} ${num(s.revisions) === 1 ? "round" : "rounds"} of revisions included.`)),
      !quote && s.payment && h("div", {}, h("h3", {}, "How to pay"), h("p", {}, s.payment)),
      s.terms && h("div", {}, h("h3", {}, quote ? "Terms" : "Notes"), h("p", {}, s.terms))),
    h("div", { class: "doc-sign" },
      quote && h("p", {}, "Accepted by client, with date"),
      h("p", {}, s.fromName ? `For ${s.fromName}` : "Your signature")),
  ];
}

export function startDocument(kind) {
  const quote = kind === "quotation";
  const defaults = defaultsFor(kind);
  let totals;

  function update(s) {
    totals = documentTotals(s);
    $("#paper").replaceChildren(...paper(kind, s, totals).filter(Boolean));
    if (quote) return;
    const problems = invoiceProblems(s);
    $("#checks").replaceChildren(problems.length
      ? h("details", { open: true }, h("summary", {}, `Before you send: ${problems.length} to fix`), h("ul", {}, problems.map((p) => h("li", {}, p))))
      : h("p", {}, "Nothing obvious is missing."));
    $("#expected").textContent = totals.tds > 0
      ? `After ${num(s.tdsPercent)}% TDS (${formatMoney(totals.tds, s.currency)}), expect ${formatMoney(totals.expected, s.currency)} in your account.`
      : "";
  }

  shell();
  const form = buildForm($("#form"), { key: kind, shared: PROFILE, defaults, sections: sectionsFor(kind), onChange: update });

  const filled = (items) => items.filter((item) => item.description || num(item.rate));
  const handoff = store.get(`handoff:${kind}`);
  if (handoff) {
    store.remove(`handoff:${kind}`);
    const incoming = cleanState(handoff, defaults(homeCurrency()));
    const mine = filled(form.state.items);
    const items = (incoming.items ?? [blankItem]).map((item) => ({ ...blankItem, ...item }));
    if (handoff.replace) {
      if (!mine.length || confirm("Replace the invoice you have open with this quotation? Save a copy first if you still need it.")) {
        const number = mine.length ? nextNumber(form.state.number) : form.state.number;
        const fresh = defaults(incoming.currency);
        for (const name of PROFILE) delete fresh[name];
        form.set({ ...fresh, ...incoming, items, number });
        say("Invoice filled in from your quotation.");
      }
    } else if (!mine.length || form.state.currency === incoming.currency) {
      form.set({ currency: incoming.currency, items: [...mine, ...items] });
      say(`Added from ${handoff.source}.`);
    } else if (confirm(`This quotation is in ${form.state.currency} and the new item is in ${incoming.currency}. Replace the current items?`)) {
      form.set({ currency: incoming.currency, items });
    }
  }

  $("#print").addEventListener("click", () => {
    const title = document.title;
    // Browsers use the page title as the PDF file name.
    document.title = [form.state.number, form.state.clientName].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]/g, "-") || kind;
    addEventListener("afterprint", () => { document.title = title; }, { once: true });
    print();
  });

  $("#save").addEventListener("click", () => {
    const name = `${kind}-${form.state.number || "draft"}`.replace(/[^\w-]+/g, "-");
    download(`${name}.json`, "application/json", JSON.stringify({ tool: kind, ...form.state }, null, 2));
  });

  $("#open").addEventListener("click", () => pickJson((data) => {
    if (data?.tool !== kind) return say(`That file is not ${quote ? "a quotation" : "an invoice"} saved from this toolkit.`);
    form.set({ ...defaults(form.state.currency), ...cleanState(data, defaults("INR")) });
    say("Opened.");
  }));

  $("#new").addEventListener("click", () => {
    if (!confirm(`Start a new ${kind}? This clears the client and items. Your own details stay.`)) return;
    const { number, taxMode, taxRate, taxLabel, terms } = form.state;
    form.reset();
    form.set({ number: nextNumber(number), taxMode, taxRate, taxLabel, terms });
  });

  $("#to-invoice")?.addEventListener("click", () => {
    const s = form.state;
    const carried = ["currency", "project", "clientName", "clientAddress", "clientEmail", "clientTaxId",
      "discountType", "discount", "taxMode", "taxRate", "taxLabel"];
    const data = Object.fromEntries(carried.map((name) => [name, s[name]]));
    if (store.set("handoff:invoice", { ...data, items: filled(s.items), replace: true })) location.href = "../invoice/";
  });
}
