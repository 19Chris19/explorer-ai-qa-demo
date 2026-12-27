# README asset provenance

Diagrams and screenshots updated 2026-12-27 for website v0.7.0 / Provider v0.8.2.

## Sources

- `hero.svg`, `workflow.svg`, `recovery.svg`: hand-written SVG with CSS animation,
  no scripts or external requests. They are illustrations, not recordings, and
  become static with all content visible under `prefers-reduced-motion`.
- `hero.svg` embeds the unmodified real logo `assets/readme/logo.png` as a data URI.
  `test/readme-story.test.mjs` checks that the embedded bytes match that file.
- Logo SHA-256: `39993deeecabd8a0e0f568a7ec02f13b4a7dbdbd83e66d4f24a170afa3217102`.
- `screenshots/*.png`: current frontend with the **synthetic** conversations in
  `test-support/experience-preview.mjs`. The browser clock was set to an autumn
  morning, so the companion wears its autumn look.
- Fixture answer, source link, capacity and elapsed time are fictional. These
  images are UI demonstrations, not live account status or IMA acceptance.

No credentials, real conversations or browser profile are included.

## Reproduce

1. Run `npm ci` and `npm run build` in a clean fixed checkout.
2. Run `node test-support/experience-preview.mjs 4391` and open `http://127.0.0.1:4391/`
   in a disposable browser with empty storage. Never use real history here.
3. Capture the welcome view at 1366 x 800 and 390 x 800 CSS pixels. Ask the question
   in the image, wait until the answer ends, scroll to its start and open reference 2
   on desktop.
4. Run `node assets/readme/source/preview.mjs 4982` and check `/readme-preview` at 900 and 360 CSS pixels in light and dark themes.
   This is a local trusted-content preview, not a deployable public service.
5. Stop the server afterwards. It only serves local files and synthetic GET/HEAD
   responses; writes and unknown API routes are refused, and no upstream is called.

PNG images are budgeted below 1.5 MB each. Preserve adjacent Markdown for mobile
readability and accessibility even when diagrams or screenshots change.
