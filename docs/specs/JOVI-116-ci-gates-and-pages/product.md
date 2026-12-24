# Product Spec: JOVI-116 — CI gates, Pages deploy and recruiter README

## Summary
Main CI has failed since 2026-11-03 on Stylelint, and the Pages deploy depends on lint, so the public site stayed on the 2026-08-31 build. This task makes main green, adds the mobile audit and a Lighthouse mobile budget as permanent gates, and rewrites the README for a recruiter audience. There is no change to app behavior.

## Goals & Non-Goals
- **Goals:** Stylelint clean; `npm test` (mobile audit) and a Lighthouse mobile budget run in CI and gate the deploy; the deployed page equals `src/poc/index.html`; Dependabot PRs #39 and #41 superseded; English README with a phone GIF, live link and run instructions.
- **Non-Goals:** removing the RM from history or documents (LAF-75); publishing the evaluated-version tag (kept local because the tagged tree still contains the RM).

## Invariants
1. Deploy `needs` lint, mobile-audit, lighthouse and gitleaks.
2. Budget: performance >= 80; accessibility and best-practices >= 90; FCP <= 2.5 s; LCP <= 3 s; TBT <= 600 ms; CLS <= 0.1; total transferred strictly below 150,000 bytes (architecture limit; 150,000 fails). CPU-bound limits carry headroom measured on the GitHub runner (perf 89, TBT 375 ms, LCP 1.93 s).
3. README claims only what the app does.

## Success Criteria
- CI green on the PR and on main; budget validator rejects each regression on its own (`npm run test:budget`).
- The Sprint 2 evaluated version is tagged locally before any change here; the tag is retained locally only and is not published or named here. Its target and creation date are checked privately against the delivery evidence and the first change commit.
- After merge: main CI and deploy succeed and the public HTML equals the committed `src/poc/index.html` (checked by the crew).
