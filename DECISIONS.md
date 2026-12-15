# Decisions

Major decisions in this project, newest last. Small, obvious choices don't need an entry. Principles: https://github.com/wzhang40/workbench/blob/main/PRINCIPLES.md

## D1. Build it, and keep it to one job (14 December 2026)

- **Context:** The idea: type text, show it as large as the screen allows, editable, with a limit on length. Is it worth building when apps and sites already do it?
- **Options:**
  - Use an existing app or site. Many exist (App Store "big text" apps, Product Hunt's Big Text, full-screen.app, large-type.com). Most add accounts, in-app purchases, saved history, sharing links or styling, and some put the text in the web address, where it stays in history.
  - Use a built-in feature, such as macOS's Large Type. Not on every platform, and not editable in place.
  - Build a small page.
- **Decision:** build it, as one file that works offline, saves nothing and sends nothing. Leave out fonts, colours, effects, saving and sharing.
- **Trade-offs:** fewer features than the apps. In return it is short enough to read in full, private by construction, and works on any device with a browser.

## D2. The text box is the display (14 December 2026)

- **Context:** Editing must be easy, and the display must be clean.
- **Options:**
  - A separate editor and display. Clean display, but you can't see the result while typing.
  - One text box that is also the display, plus a Show mode that hides the controls.
- **Decision:** one text box, sized live as you type, and a Show button that hides the bar. A tap, click or key brings it back.
- **Trade-offs:** while editing, the bar takes 48 pixels, so the text is a little smaller than when showing, and jumps a little at the switch. On iPhone the keyboard can cover part of the text while typing.

## D3. What "clearly visible" means (14 December 2026)

- **Context:** The limit was to be "based on resolution, or what can be displayed reasonably". It needs a number.
- **Options:**
  - A fixed smallest size in pixels, such as 24. The limit then grows with resolution: a 4K screen would allow thousands of characters, too small to read across a room.
  - A smallest size relative to the window, such as 1/12 of its shorter side. The limit stays at roughly 250 to 380 characters on any screen, and text is readable from about the same distance relative to the screen's size.
  - Both: relative, with a floor.
- **Decision:** the font size never goes below 1/12 of the window's shorter side, or 24 pixels, whichever is larger (`SMALLEST_SHARE` and `SMALLEST_PX`).
- **Trade-offs:** the limit depends mostly on the window's shape, not its resolution, which differs from the first idea. A wide, short window allows more than a tall one. Both numbers are one-line settings, and the README and tests follow them.

## D4. Two limits: an estimated character count, and an exact fit check (14 December 2026)

- **Context:** Users should see a number, but how much fits depends on the words, not only their count.
- **Options:**
  - Only a character limit (`maxlength`). Simple, but many new lines or long words could still make the text too small.
  - Only an exact check after each change. Always right, but there is no number to show.
  - Both.
- **Decision:** both. An estimate (characters of ordinary text that fit at the smallest size) becomes `maxlength` and the counter. After each change, an exact check undoes it if the text would be smaller than the smallest size, and says "Full".
- **Trade-offs:** the counter can show room left when the text is already full (with many new lines, for example). The message says so.

## D5. Measure with a hidden copy of the text box (14 December 2026)

- **Context:** To choose the size, the page must know how big the text would be at each size.
- **Options:**
  - A formula from the number of characters. Fast, but wrong for real fonts and line breaks.
  - Measuring with a hidden `<div>`. Tried first: it disagreed with the text box by 2 pixels when a line ended in a space.
  - Measuring with a hidden `<textarea>` styled by the same rule.
- **Decision:** a hidden, zero-height `<textarea>`, and a binary search over whole-pixel sizes. Line height is left at the font's own (`normal`), because with `1.2` the Inter font's letters reached past their lines and the text box grew by up to 0.5% of the font size.
- **Trade-offs:** an extra, invisible form control in the page, hidden from screen readers and the Tab key. Each layout takes about two dozen measurements, which is quick for a few hundred characters.

## D6. Keep words whole unless that makes the text too small (14 December 2026)

- **Decision:** first find the largest size with no word split. Only if that is below the smallest size, allow long words to be split (`overflow-wrap: anywhere`).
- **Trade-offs:** a long word makes all the text smaller, down to the smallest size, before it is split.

## D7. Show goes full screen and keeps the screen on (14 December 2026)

- **Context:** A phone screen dims after about 30 seconds, which ends the display. Keeping it on uses another browser feature, the Screen Wake Lock.
- **Options:** leave the screen alone (the user changes their settings); keep it on while showing.
- **Decision:** while showing, ask for full screen and the screen wake lock where the browser offers them; let go when editing starts. If refused, carry on without.
- **Trade-offs:** two more browser features to reason about. Neither gives the page access to anything, and both stop when you go back to editing. Revisit if they turn out to be unwanted.

## D8. Save nothing, share nothing (14 December 2026)

- **Decision:** no storage, and no text in the web address.
- **Trade-offs:** reloading the page clears the text, and there's no link to share a message. In return nothing is left on the device or in history.

## D9. Playwright for browser tests; Chromium only so far (14 December 2026)

- **Context:** Sizing can only be checked in a real browser. The workbench's grid-piano already uses Playwright 1.63.0, pinned.
- **Decision:** the same: Playwright 1.63.0 as a development tool only, pinned with an integrity hash, tests in `tests/browser.test.mjs`, and a GitHub workflow running Chromium, Firefox and WebKit. The page itself has no dependencies.
- **Trade-offs:** when this was built, the build computer's network didn't allow downloading Firefox and WebKit, so only Chromium has been run. The README says so. The workflow will run the other two once the repository is on GitHub.
