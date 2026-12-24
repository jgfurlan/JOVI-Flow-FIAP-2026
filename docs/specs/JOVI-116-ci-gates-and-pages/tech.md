# Technical Spec: JOVI-116

- `.github/workflows/ci.yml`: Node 22 everywhere (Puppeteer 25 needs >= 22.12); new jobs `mobile-audit` (`npm test`) and `lighthouse` (local `lighthouse` binary from the lockfile, mobile preset, against `python3 -m http.server` on `src/poc`, then `npm run test:budget` and `npm run lighthouse:budget`); `deploy.needs` extended.
- `scripts/lighthouse-budget.mjs`: exports `evaluate(report)`; CLI exits 1 on any miss, 2 on a non-mobile report. A missing audit counts as a failure.
- `scripts/lighthouse-budget.test.mjs`: `node:test` cases from a real baseline report; each regression fails alone.
- `scripts/record-readme-gif.mjs`: loopback-only server, resources closed and frames removed in `finally`.
- `package.json`: `engines.node >= 22.12`, `lighthouse` devDependency, tailwind cli 4.3.5, puppeteer 25.18.1.
- `src/poc/css/input.css`: short hex colors, duplicate view-transition rule removed; `jovi.css` regenerated.
