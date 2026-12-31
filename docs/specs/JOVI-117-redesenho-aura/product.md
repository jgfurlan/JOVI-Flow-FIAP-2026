# Product Spec: JOVI-117 — "Aura" interface redesign

## Summary
JOVI Flow keeps every challenge requirement and gets a new interface: a dark camera with one
glass control deck near the thumb, a visible Aura Light slider with one-tap presets, a gallery
that shares the newest photo in a single touch, bottom sheets for sharing and tagging, and
light and dark themes. The promised three-touch flow (capture, gallery, share) becomes true:
today it takes five touches.

## Problem
The app passes its 29 audit checks, but an accessibility scan of its five screens finds 24
failing elements (blue text at 2.58:1 on a dark background, `role="status"` on a button,
content outside landmarks, accessible names that differ from the visible text). Lighthouse
mobile reads accessibility 94, best practices 96 and SEO 90. Screens use different themes,
icons are emoji, the demo label covers the suggestion, the simulated feed prints text under
the thumbnail, the Aura Light gesture is hidden inside the shutter, the gallery shows a
"Bateria: +35%" figure the app never measures, and the opening screen holds the camera for a
fixed two seconds.

## Goals & Non-Goals
- **Goals:** the invariants below, with the stack, the data model and the offline budget
  unchanged.
- **Non-Goals:** the Sprint 2 presentation and its PDF (they document the evaluated version);
  screenshots used outside this repository; a new backend, framework or site dependency; an
  in-app theme switch (the theme follows the device).

## User Experience & Invariants
1. **Opening.** The brand shows for at most 400 ms and never delays the camera, which starts
   with the page.
2. **Camera.** Always dark, viewfinder full screen. Top row: a state button reading
   `Demo · N fps` or `Ao vivo · N fps` (fps measured, a dot beside the text) that switches
   between demo mode and the real camera, and the flash toggle.
3. **Suggestion.** A pill names the reason, measured from the scene's light, and an `Aplicar`
   button sets the suggested temperature in one touch.
4. **Aura Light.** The deck shows the value in kelvin and its band (`Quente` below 3500 K,
   `Natural` up to 5500 K, `Fria` above), a slider from 2000 to 10000 K in steps of 100 and
   three presets: Quente 3000 K, Natural 5000 K, Fria 6500 K. The pressed preset is exposed
   with `aria-pressed`. Dragging the shutter no longer changes the temperature.
5. **Capture notice.** After a capture the status line above the deck reads
   `Foto salva em N ms` with the measured time, which stays under 200 ms.
6. **Three touches.** Shutter, gallery thumbnail, WhatsApp: the third touch shares the newest
   photo from the gallery dock.
7. **Gallery.** Header with back, title, `N fotos neste aparelho` and `Selecionar`; tag
   filters; a `Melhor foto` card; a bento grid led by the sharpest photo as the featured tile,
   the others newest first, with a sharpness badge on every photo; a tile with the measured
   average sharpness and the last capture time
   (no battery estimate); a share dock with WhatsApp, Instagram, Copiar and Baixar, each with
   its label.
8. **Multi-select.** Sharing acts on every selected photo.
9. **Photo.** Date and position (`Foto 1 de 5`), delete, sharpness meter, the Aura Light used,
   tags with a remove button, `+ Tag` and `Compartilhar`.
10. **Sheets.** Sharing (from the photo) and adding a tag open as bottom sheets that trap
    focus. Esc and the browser's Back close them, and focus returns to the button that opened
    them.
11. **Status and undo.** One status region carries every notice and never covers a control.
    Deleting shows `Desfazer` for 5 s; the photo leaves IndexedDB (media, metadata and legacy
    record together) only when that time ends.
12. **Icons.** Single-stroke SVG inlined in the page; no emoji.
13. **Themes.** Gallery, photo and sheets follow the device's light or dark setting. The
    camera stays dark in both.
14. **Accessibility.** Every screen is a named region titled by its own level-one heading, and
    every sheet is named by its title; a visible focus ring; a control's
    accessible name contains its visible text; no `role="status"` on a button; text contrast of
    4.5:1 and control contrast of 3:1; glass turns opaque under reduced transparency; reduced
    motion is respected; every touch target is at least 48 by 48 px on every view.
15. **Demo mode.** Still starts on its own when no camera is available or the page is opened
    from `file://`. Its simulated feed now draws three scenes (night city, mountains, sunset)
    with no text burned into the frame, `Trocar câmera` cycles them, and each capture gets a
    different simulated focus so the sharpness ranking has something to rank.
16. **Kept as is.** HTML, CSS, vanilla JavaScript and Tailwind v4; no new site dependency; zero
    external requests; under 150 KB transferred; `JOVIFlowDB` and its stores; the sharpness
    calculation; the real camera path; the four share targets; View Transitions between
    screens; safe-area insets.
17. **Page basics.** The page has a meta description, every image declares its width and
    height, and no screen logs a console error.

## Success Criteria
- `npm test`: the 29 existing checks plus the new ones (three touches, slider and presets,
  undo, multi-select, themes, sheets, status region) all pass, and each one fails when the
  behaviour it names is broken.
- axe-core reports no violation on camera, gallery, photo, tag sheet and share sheet, in both
  themes.
- Lighthouse mobile: accessibility, best practices and SEO at 100; performance at 99 or more
  on a developer machine and 95 or more on the CI runner.
- Under 150 KB transferred, zero external requests, capture to saved under 200 ms.
