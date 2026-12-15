# Notes for Claude

This project follows https://github.com/wzhang40/workbench/blob/main/PRINCIPLES.md (the `safe-dev-principles` skill). In order of priority: safety, the core function, simplicity, portability. MIT licence. Discuss proposed directions briefly before building, and record decisions in DECISIONS.md and lessons in LESSONS.md.

## This project

- **What it is:** a one-file web page that shows typed text as large as the browser window allows, centred, in one mode (the text box is the display). Live at https://wzhang40.github.io/fullscreen-text/
- **Files:**
  - `index.html`: the whole tool
  - `TUTORIAL.md`: how it works, with excerpts by line number
  - `tests/page.test.mjs`: safety rules, README limits and tutorial excerpts (Node only)
  - `tests/browser.test.mjs`: sizing, limits, modes and safety in real browsers (Playwright)
  - `tests/page-check.mjs`: copied from workbench/tools/page-check at commit 2651958 (14 December 2026)
- **Where to test:** on this project's own test computer and on GitHub's (read results through GitHub's REST API), so anyone can repeat the tests. Don't use the person's own computers or their browsers unless the project lives on that computer.
- **Before every commit:** `npm test` passes, and `npm run test:browser` passes in every engine available. After editing the script or style block, run `node tests/page-check.mjs index.html --fix-fingerprints`. After any edit to `index.html`, update TUTORIAL.md's line numbers and excerpts.
- **Must stay true:**
  - The font size is never below `max(ceil(SMALLEST_DEVICE_PX / devicePixelRatio), the browser's own minimum)` for accepted edits, and the README states the number and the 5% margin.
  - The page asks the browser for nothing beyond showing text: no full screen, screen lock, storage or clipboard.
  - Text is kept whole: a window that shrinks shows it smaller; it never deletes it.
  - The page loads nothing, sends nothing, saves nothing, and never turns text into HTML.
  - It uses nothing iPhone Lockdown Mode turns off: system fonts only.
  - The README's "What has been checked" table matches what has actually been run.
