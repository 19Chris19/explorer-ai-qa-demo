# README asset provenance

Diagrams updated 2026-12-25 for website v0.6.4 / Provider v0.8.2.
Screenshots remain from 2026-10-15, frontend source revision
`478e46d3d081cced90cedf1f2f1e3d392d8525a8`; they predate the model picker.

## Sources

- `hero.svg`, `workflow.svg`, `recovery.svg`: hand-written SVG with CSS animation,
  no scripts or external requests. They are illustrations, not recordings, and
  become static with all content visible under `prefers-reduced-motion`.
- `hero.svg` embeds the unmodified real logo `public/site/logo.png` as a data URI.
  `test/readme-story.test.mjs` checks that the embedded bytes match that file.
- Logo SHA-256: `39993deeecabd8a0e0f568a7ec02f13b4a7dbdbd83e66d4f24a170afa3217102`.
- `screenshots/welcome-desktop.png` and `screenshots/answer-desktop.png`: current
  frontend with **Synthetic HTTP** fixtures in `source/synthetic-http.json`.
- Fixture answer, source link, capacity and elapsed time are fictional. These
  images are UI demonstrations, not live account status or IMA acceptance.

No credentials, real conversations or browser profile are included.

## Reproduce

1. Run `npm ci` and `npm run build` in a clean fixed checkout.
2. Run `node assets/readme/source/preview.mjs 4982`.
3. Open `http://readme.localhost:4982/` in a disposable browser at 1366 x 900 CSS pixels
   with empty local/session storage for the welcome view. Select the fictional
   recent conversation to capture the answer, after welcome-exit animation ends.
   The `.localhost` name resolves to loopback and keeps development-only admin
   links hidden through the application's normal hostname check. Never use real history here.
4. Check `/readme-preview` at 900 and 360 CSS pixels in light and dark themes.
   This is a local trusted-content preview, not a deployable public service.
5. Stop the server afterwards. It only serves local files and synthetic GET/HEAD
   responses; writes and unknown API routes are refused, and no upstream is called.

PNG images are budgeted below 1.5 MB each. Preserve adjacent Markdown for mobile
readability and accessibility even when diagrams or screenshots change.
