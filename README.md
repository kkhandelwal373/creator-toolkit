# Creator Toolkit

Free, open-source tools for content creators and freelancers. No account, no tracking, no server: everything you type stays in your browser.

**Use it now: [creator-toolkit-pearl.vercel.app](https://creator-toolkit-pearl.vercel.app)**

Made by [Framatic Social](https://framatic-social.vercel.app/), a creative studio in Ranchi.

| Tool | What it does |
| --- | --- |
| Reel pricing calculator | Prices a brand reel from your views, hours, ad usage rights, exclusivity and rush fees, and shows the lowest price to accept |
| Video production cost calculator | Adds up crew, gear, location and editing, then contingency and profit margin |
| Instagram engagement rate calculator | Rates by followers and by reach, compared with accounts of the same size |
| Quotation generator | PDF quotations with tax, advance, revisions and terms |
| Invoice generator | PDF invoices with GST (CGST + SGST, IGST, export under LUT), another tax or none, plus a TDS estimate |
| Content planner | Monthly calendar from idea to posted, with calendar and spreadsheet export |

The tools connect: send a price from either calculator to a quotation, then turn the quotation into an invoice.

## Run it

There is nothing to install or build. With Python 3:

```sh
python scripts/serve.py
```

Then open http://localhost:4173. The script sends the same security headers as production, so anything the content security policy would block also fails locally.

## Test it

With Node 20 or newer:

```sh
npm test
```

Without Node, run `python scripts/serve.py --tests` and open http://localhost:4174/tests/. Both run the same cases from `tests/cases.js`.

## Deploy it on Vercel

1. Import the repository at [vercel.com/new](https://vercel.com/new).
2. Leave every setting as it is and choose **Deploy**. `vercel.json` already sets the output folder and headers.

Vercel's free Hobby plan is for personal, non-commercial use. Check its terms if you add ads, paid features or client work. The site is plain files in `public/`, so any static host works.

If you fork it, change the repository address and credit in `public/assets/config.js`. The footer shows both.

## How it is organised

```
public/assets/calc.js       every calculation, with no page code
public/assets/ui.js         forms, saving, page header and the result slip
public/assets/document.js   the quotation and invoice
public/assets/style.css     all styles, including print
public/<tool>/              one page and one script per tool
tests/cases.js              test cases for calc.js
```

To add a tool, copy an existing folder in `public/`, list it in `config.js` and on the home page, and put the maths in `calc.js` with tests.

## What to know about the numbers

- Rates filled in at the start are examples, not market data.
- Engagement benchmarks come from [Instastatistics](https://instastatistics.com/instagram-engagement-rate-benchmarks), read on 22 December 2026. They cover likes and comments only. To update them, edit `BENCHMARKS` in `calc.js` and the date in `public/engagement-rate/tool.js`.
- The invoice checks cover common GST details. They are not tax advice, and the tool does not create e-invoices (IRN).

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
