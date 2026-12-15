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

## D2. The text box is the display (14 December 2026; Show mode removed by D10)

- **Context:** Editing must be easy, and the display must be clean.
- **Options:**
  - A separate editor and display. Clean display, but you can't see the result while typing.
  - One text box that is also the display, plus a Show mode that hides the controls.
- **Decision:** one text box, sized live as you type, and a Show button that hides the bar. A tap, click or key brings it back.
- **Trade-offs:** while editing, the bar takes 48 pixels, so the text is a little smaller than when showing, and jumps a little at the switch. On iPhone the keyboard can cover part of the text while typing.

## D3. What "clearly visible" means (14 December 2026; replaced by D11)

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

## D7. Show goes full screen and keeps the screen on (14 December 2026; replaced by D10)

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

## D10. One mode, inside the browser window (14 December 2026)

- **Context:** wzhang40 asked for something simpler: no full screen, no separate editing and showing.
- **Options:** keep Show (full screen, screen kept on, controls hidden); or one mode, with the page filling whatever window the browser gives it.
- **Decision:** one mode. The Show button, full screen, the screen wake lock and the key handling are gone, about 50 lines. The counter and messages move to a faint line in the bottom margin, so the limit is still shown without a bar taking room from the text. The browser's own full screen still works, and the page follows it.
- **Trade-offs:** on a phone the screen may dim while the text is shown, unless the phone's settings keep it on. The counter is always visible, though small and faint.

## D11. The smallest size: enough pixels to recognise any character (14 December 2026; replaced by D13)

- **Context:** wzhang40 asked for the smallest size to be decided by the number of pixels that still make any character recognisable, taking resolution into account. This replaces D3's "1/12 of the window", which kept text readable from across a room but held the limit to about 300 characters.
- **Options:**
  - 12 screen pixels alone. About the fewest that draw any character: Chinese needs about 12 x 12, Latin about 5. But on phones (3 screen pixels per CSS pixel) that is 4 CSS pixels, under a millimetre: drawable, not readable.
  - A size in CSS pixels alone, which browsers already scale to the screen. Ignores what zooming out does to the number of screen pixels.
  - Both: at least 12 screen pixels and at least 16 CSS pixels. 16 is the browser's normal text size, and below it Safari on iPhone zooms in when a text box is tapped.
- **Decision:** both (`SMALLEST_DEVICE_PX = 12`, `SMALLEST_CSS_PX = 16`). On almost every screen the 16 CSS pixels decide; the 12 screen pixels decide when the page is zoomed out below 75%.
- **Trade-offs:** much more text fits (about 1,700 characters on a phone, 6,700 on a laptop, 44,000 on a 4K screen at 100%), but long text is readable only up close. Short text is still as large as the window allows. Measuring long text is slower, so the search now starts from the size already shown (D12).

## D12. Search from the size already shown (14 December 2026)

- **Context:** with D11, a 4K screen allows 44,000 characters. Searching all sizes from scratch took about 12 measurements and 210 ms per key press there, on the test computer.
- **Options:** cap the number of characters; or start the search from the size shown now, which one key press rarely changes by much.
- **Decision:** start from the size shown, jump outwards in steps of 1, 2, 4, 8 ... until the answer is passed, then halve the gap. A key press now needs about three measurements: 32 ms per key on that 4K screen, 7 ms on a laptop.
- **Trade-offs:** a slightly longer search function. A paste into an empty box still needs about fifteen measurements (under a second for 30,000 characters on the test computer).

## D13. The smallest size: 12 screen pixels, or the browser's own minimum (14 December 2026)

- **Context:** wzhang40 asked for the smallest size to be 12 pixels, or the smallest font size the browser supports, without worrying for now whether people can see it: they will zoom or change screens if they can't. This drops D11's floor of 16 CSS pixels.
- **Options:** 12 screen pixels alone; 12 screen pixels or the browser's minimum font size, whichever is larger.
- **Decision:** the larger of 12 screen pixels (`SMALLEST_DEVICE_PX / devicePixelRatio`) and the browser's minimum. Browsers draw any size unless a person sets a minimum in their settings, and then they draw smaller text at that minimum anyway, which would make the page's measurements wrong. The page finds that minimum by measuring a sample line at 100 pixels and at 1 pixel.
- **Trade-offs:** on a phone the smallest size is 4 CSS pixels, under a millimetre, and limits grow to about 28,000 characters on a phone and 78,000 on a 4K screen. Safari on iPhone zooms in when a text box with text under 16 CSS pixels is tapped. Chromium driven by the test tool ignores a minimum set in its profile, so that part is tested in Firefox only.

## D14. Test only on computers others can use (14 December 2026)

- **Context:** Some earlier checks used the browser built into the Claude app on wzhang40's own computer. wzhang40 asked for tests to run on the project's own test computer and on GitHub by default, so anyone can repeat them, and for personal computers to be used only for projects kept on them.
- **Decision:** the tests run on the test computer (Linux, Chromium) and on GitHub's computers (Chromium, Firefox, WebKit). Their results and logs are read through GitHub's public API. The README's "What has been checked" table lists only those checks; the earlier check on a Windows computer is gone from it.
- **Trade-offs:** no real phone, Windows or Mac has been used. Firefox and WebKit can be run only on GitHub, because the test computer can't download them, so each fix for them takes a push and a couple of minutes. The live page is checked by the GitHub workflow too, which compares it byte for byte with the commit, because the test computer can't reach github.io.

## D15. Spaces wrap instead of hanging (14 December 2026)

- **Context:** In Firefox, the size search sometimes chose a size well below the largest that fits (11 instead of 19 pixels). With `white-space: pre-wrap`, a space at the end of a wrapped line hangs past the edge, and Firefox counts it as sticking out at some sizes and not others, so "does it fit?" stopped growing steadily with size.
- **Options:** measure the widest word separately (but CSS breaks Chinese and hyphenated text in places a simple word count misses); allow a space's width of overflow (but then a real word could be clipped); or `white-space: break-spaces`, which wraps such a space to the next line instead.
- **Decision:** `break-spaces` for the text box and the ruler.
- **Trade-offs:** a line that ends in a space is centred with the space counted, so it can sit half a space off centre, and a space typed at the very end of a full line starts a new line until the next word.
