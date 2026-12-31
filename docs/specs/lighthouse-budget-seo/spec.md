# Lighthouse budget floors at 100, SEO measured, CHROME_PATH fixed

## Problem
After the Aura redesign (JOVI-117) the page reads 100 in Lighthouse mobile for performance,
accessibility, best practices and SEO, in every one of three local runs. The CI budget still
has the old floors (performance 80, accessibility 90, best practices 90), so a real drop of
ten points would pass. SEO is not measured at all. The CI step that sets `CHROME_PATH` stores
the return value of `puppeteer.executablePath()`, which is a Promise in Puppeteer 25, so the
variable never holds a path.

## Change
- `scripts/lighthouse-budget.mjs`: score floors become performance 95, accessibility 100,
  best practices 100, SEO 100. Metric limits (FCP, LCP, TBT, CLS, 150 KB) are unchanged.
- `scripts/lighthouse-budget.test.mjs`: the baseline is the 2026-12-31 run (all 100, FCP
  1052.75 ms, LCP 1801.83 ms, TBT 0 ms, CLS 0, 128,554 bytes). New cases pin the performance
  boundary at 95, a 99 in each of accessibility, best practices and SEO failing alone, and a
  missing SEO category failing.
- `.github/workflows/ci.yml`: the Lighthouse run adds `seo` to `--only-categories`, and the
  `CHROME_PATH` step awaits `executablePath()`.

## Verification
- `npm run test:budget`: 11 of 11 pass.
- The three new cases fail against the previous budget script (the 94 performance case,
  the 99 scores and the missing SEO category).
- `npm run lighthouse:budget` on three local runs of `src/poc` (Lighthouse 12.8.2, the CI
  recipe with `--disable-gpu` added locally): all four scores 100, budget met.
- The CI YAML parses, and the `CHROME_PATH` command prints a path to a Chrome for Testing
  binary once awaited.

## Not done
- CI itself has not run: the job runs on the pull request.
- Local Chrome for Testing is not downloaded here, so the printed path was not launched.
