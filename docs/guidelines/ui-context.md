# UI Context: Aesthetics & UX Paradigms

> Single UX reference for JOVI Flow. Consolidated 2026-08-30 from `ui-context.md` +
> `JOVI_Camera_SmartCanvas_Design.md` + `JOVI_Camera_UX_DeepDive.md`. Detailed visual design
> (CSS token values, transition CSS, component dimensions) lives in the historical spec
> `docs/specs/2026-05-21-jovi-ui-refinement-design.md`. The current interface ("Aura", JOVI-117)
> is specified in `docs/specs/JOVI-117-redesenho-aura/`; the tokens and paradigms below follow it.

## Brand Context
**JOVI** is the exclusive brand identity of **vivo Mobile Communication** in Brazil, launched
2025 to avoid the Telefônica/"Vivo" trademark. Positioning: **"The Voice of Youth"** —
youthful (bold, energetic), easy (frictionless, technology that disappears), technological
(inherits vivo's global R&D, incl. the **ZEISS Imaging** partnership). The UI must feel
premium and effortless, never like "just another camera app".

## Challenge Pain Points (design targets)
1. **Low-light frustration** — poor results in dim environments.
2. **Generic design** — interfaces that feel interchangeable.
3. **Perceived slowness** — latency between intent and capture.
4. **Complexity** — feature bloat that hides good results from casual users.

Mission: use **UX + Performance + Design** to make the camera feel "human, intuitive,
intelligent".

## Aesthetic Tokens (JOVI Design System)
Source of truth: the `@theme` block of `src/poc/css/input.css`. Gallery, photo and sheets
follow the device's light or dark setting (`prefers-color-scheme`); the camera is always dark.

| Token | Dark | Light | Usage |
|-------|------|-------|-------|
| `jovi-blue` | `#0A3DFF` | same | Primary action, pressed chips, brand |
| `jovi-yellow` | `#FFD600` | same | Demo dot, pressed Aura preset, focus ring on dark |
| `canvas` | `#07090F` | `#F3F5FA` | Screen background |
| `surface` | `#12151E` | `#FFFFFF` | Cards, sheets, the status notice (always dark) |
| `ink` | `#F4F6FB` | `#11141C` | Text |
| `muted` | `#A7AFC2` | `#535D73` | Secondary text (4.5:1 or more on `canvas` and `surface`) |
| `link` | `#9DB3FF` | `#0A3DFF` | Text buttons |
| `focus` | `#FFD600` | `#0A3DFF` | 2 px focus ring |
| `glass-bg` | `rgb(10 13 22 / 0.68)` + 14 px blur | same | Camera chips, suggestion pill and deck; opaque under `prefers-reduced-transparency` |

## Layout Behaviors
- **Spacing:** 4pt grid — margins/paddings as multiples of `4px` (`--space-4` etc.).
- **Radius:** `20px` for cards/bento tiles, `30px` for the camera deck, `9999px` for round buttons.
- **Mobile First:** optimized for `360px - 428px` viewports.

## UX Paradigms

### 1. Liquid Glass / Invisible Interface
- Viewfinder is 100% fullscreen. Controls float on one glass recipe: a state chip and the
  flash toggle on top, the suggestion pill under them, and a single deck near the thumb with
  the Aura Light slider, its three presets, the gallery thumbnail, the shutter and the camera
  switch.
- Icons are single-stroke SVG from an inline sprite (`<symbol>` + `<use>`); no emoji.
- Sharing and tagging open as bottom sheets (native `<dialog>`): focus stays inside, Esc and
  the browser's Back close them, focus returns to the button that opened them.
- One status line (`role="status"`) carries every notice in its own row of the active screen
  or sheet, so it never covers a control. Deleting a photo offers `Desfazer` there for 5 s.
- Prevent layout shift with predefined skeleton screens during lazy-load of thumbnails.
- `View Transitions API` for app-like Camera ⇄ Gallery switching.

### 2. 3-Touch Shutter
- **Touch 1:** Tap the shutter. The Aura Light is set beforehand on its visible slider
  (2000 to 10000 K) or with a preset (Quente 3000 K, Natural 5000 K, Fria 6500 K); the shutter
  ring shows the chosen colour. Dragging the shutter does nothing.
- **Touch 2:** Tap the thumbnail in the deck to open the Gallery.
- **Touch 3:** Tap WhatsApp, Instagram, Copiar or Baixar in the gallery's share dock: it acts
  on the newest photo, or on every selected photo in `Selecionar` mode. The photo screen keeps
  its own `Compartilhar` sheet.

### 3. Sensory Feedback
- **Haptics:** Vibration API (`navigator.vibrate`) on capture and every 500 K of the slider.
- **Aria:** a control's accessible name contains its visible text; `aria-label` only on
  icon-only controls; every screen and sheet is a named region with its own title.
- **Touch targets:** minimum `48px` on all interactives, on every view.
- **Motion and transparency:** `prefers-reduced-motion` stops the animations and freezes the
  simulated feed; `prefers-reduced-transparency` makes the glass opaque.

### 4. Predictive / Contextual UI
The UI anticipates instead of only reacting:
- The suggestion pill reads the scene's light once a second and names its reason
  (`Pouca luz · usar Luz Quente`); `Aplicar` sets the suggested temperature in one touch.
- **State chip with "Spark":** a pulsing dot beside `Demo · N fps` (gold) or `Ao vivo · N fps`
  (green), with the frame rate really measured; tapping it switches between demo mode and the
  camera.
- Bento Gallery: the sharpest photo leads as the featured tile and as a `Melhor foto` card,
  every photo carries its measured sharpness, tag chips filter the grid, and one tile shows
  the average sharpness and the last capture time. Nothing shown is an estimate.

## Out of Scope (Sprint 2)
Older design notes mention **Service Workers** and **Web Workers** for offline/image
processing. These are **not** part of the Sprint 2 deliverable: grading opens the ZIP from
`file://`, there is no offline-SW requirement, and the stack is locked to HTML/CSS/JS +
Bootstrap/Tailwind. See `docs/jovi-flow-sprint2.pdf` and `architecture.md`.
