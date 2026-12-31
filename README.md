# JOVI Flow

A mobile-first, offline-first camera web app: **shoot, review and share a photo in three touches.** Built for the FIAP 2026 JOVI Challenge (Sprint 2) with vanilla JavaScript, Tailwind CSS v4 and IndexedDB — no framework and no backend.

**[Live demo](https://jgfurlan.github.io/JOVI-Flow-FIAP-2026/)** (best on a phone; when no camera is available the app switches to a labelled demo mode with a simulated feed.)

<p align="center">
  <img src="assets/readme/jovi-flow-demo.gif" alt="Phone recording: the camera in demo mode with the Aura Light slider, three captures, the bento gallery, sharing in the third touch, the photo view and adding a tag" width="270">
</p>

## What it does

- **Touch 1 – capture:** a dark, full-screen viewfinder with one glass deck near the thumb. The Aura Light (color temperature) has a visible slider and three presets, the app reads the scene's light and suggests one of them, and the capture-to-saved loop is held under 200 ms by the audit and shown after every shot.
- **Touch 2 – bento gallery:** the sharpest photo leads the grid, every photo shows its measured sharpness, and tags filter the list. Select several to share them together.
- **Touch 3 – share:** WhatsApp, Instagram, copy and download sit in the gallery's dock and act on the newest photo, through the Web Share API where the browser supports it.
- **Photo view:** sharpness meter, the Aura Light used, tags, and delete with a five-second undo.
- **Light and dark:** gallery, photo and sheets follow the device's theme; the camera stays dark. Reduced motion and reduced transparency are respected.
- **Offline by design:** photos and metadata live in a multi-store IndexedDB; fonts and icons are self-hosted; the audit asserts zero external requests.
- **Demo mode:** when no camera is available the app renders a simulated feed (three scenes) so every flow stays testable.

The interface is in Brazilian Portuguese, as the challenge required.

## Engineering highlights

| Area | What is in place |
| --- | --- |
| Quality gate | `scripts/qa-mobile-audit.mjs`: headless Chrome at three phone viewports (360×640, 390×844, 428×926), 144 assertions: no horizontal overflow and 48×48 px touch targets on every view, the three-touch flow, slider and presets, undo, multi-select, sheets, both themes, `prefers-reduced-motion`, an axe-core scan of five views with no violation, zero console errors |
| Performance budget | Lighthouse mobile in CI, the middle of three runs, against `scripts/lighthouse-budget.mjs` (performance ≥ 80, accessibility and best-practices ≥ 90; LCP ≤ 3 s; TBT ≤ 600 ms; CLS ≤ 0.1; page weight < 150 KB transferred) |
| CI/CD | GitHub Actions: HTMLHint, Stylelint, ESLint, compiled-CSS-in-sync check, Gitleaks, mobile audit, Lighthouse; GitHub Pages deploys only when all of them pass |
| Process | Spec per feature in `docs/specs/`, one task id per branch and commit |

## Run it locally

Requirements: Node.js 22.12 or newer.

```bash
git clone https://github.com/jgfurlan/JOVI-Flow-FIAP-2026.git
cd JOVI-Flow-FIAP-2026
npm ci
npx puppeteer browsers install chrome   # Chrome for Testing, used by the audit (newer npm skips the install script)
npx http-server src/poc -p 8080 # or: python3 -m http.server 8080 --directory src/poc
```

Open <http://localhost:8080> in a browser (use the device toolbar for a phone view). Serving over `http://localhost` is what allows real camera access; the app also works when `src/poc/index.html` is opened directly, in demo mode.

```bash
npm test             # mobile QA audit (headless Chrome)
npm run css          # rebuild src/poc/css/jovi.css after editing input.css
npm run pdf          # regenerate the Sprint 2 presentation PDF
npm run dist         # package the Sprint 2 deliverable zip
```

## Repository map

- `src/poc/` – the app that GitHub Pages serves (`index.html`, `js/app.js`, `css/`)
- `scripts/` – QA audit, Lighthouse budget, PDF and zip tooling, README GIF recorder
- `docs/` – specs, architecture notes and the Sprint 2 presentation

Author: João Gabriel Furlan.
