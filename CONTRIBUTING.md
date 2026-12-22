# Contributing

Thanks for helping. Bug reports, new currencies, tax rules for other countries and new tools are all useful.

1. Open an issue first for anything larger than a small fix.
2. Keep it free of dependencies and build steps.
3. Keep user data in the browser. The content security policy blocks network requests on purpose.
4. Put calculations in `public/assets/calc.js` and add cases to `tests/cases.js`.
5. Use `h()` from `ui.js` to create elements. It never treats text as HTML.
6. Check your change on a phone-sized screen, in dark mode, and in print if it touches the quotation or invoice.

When you report a wrong number, include what you typed, what you got and what you expected.
