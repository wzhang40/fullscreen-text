# Full Screen Text

Type something, and it fills the browser window: as large as the window allows, centred, with a margin all round. For a sign at the airport, a message across a noisy room, a note for someone who can't hear you, or a word on a projector. One HTML file that works offline.

Live: https://wzhang40.github.io/fullscreen-text/ (or download `index.html` and open it in a browser).

- **One file, no dependencies.** Plain HTML, CSS and JavaScript, using the device's own font. It uses nothing that iPhone Lockdown Mode turns off.
- **Private and safe by design.** A Content Security Policy lets only the page's own script and styles run, matched by SHA-256 fingerprint. The page loads nothing from other sites, sends nothing anywhere, saves nothing, and never turns text into HTML. Spell-check is off, because some browsers' enhanced spell-check sends text to a server.

## How to use it

Just type. The text grows or shrinks as you type, so it always fills the window, and what you see while typing is what others see. Line breaks are kept. Words are kept whole unless a very long one (such as a web address) would otherwise make the text too small. For more room, use the browser's own full screen (F11 on most computers) or turn a phone sideways: the text follows.

## Limits

Every limit is shown in the faint line at the bottom of the window, and enforced.

- **Smallest text.** The font size never goes below 16 CSS pixels (the browser's normal text size) or 12 of the screen's own pixels, whichever is larger. Twelve screen pixels are about the fewest that can draw any character, Chinese included; Latin letters need only about 5. On a screen with 3 screen pixels to a CSS pixel, as on most phones, 12 screen pixels would be under a millimetre tall, so the 16 CSS pixels decide. The 12 screen pixels decide only when the page is zoomed out below 75%. Safari on iPhone also zooms in on text boxes with text under 16 CSS pixels.
- **Margin.** 5% of the window's shorter side, on every side. The counter sits in the bottom margin.
- **Character limit.** The counter shows characters used and the limit, such as `29 / 1720`. The limit is how many characters of ordinary text fit at the smallest size, so it depends on the window's size, the screen's resolution and the device's font. The browser itself stops typing and pasting beyond it. Some emoji count as 2.
- **Full.** New lines, wide letters and long words take more room than ordinary text, so the text can fill up before the counter does. Then the change is undone and the line says "Full: more text would be too small to read".
- **Window got smaller.** If you turn a phone or shrink a window, your text is kept and shown smaller, and the line says "Too long for this window, shown smaller". You can delete or change it, but not make it longer or smaller.
- **Tiny windows.** If not even one line fits at the smallest size, the limit is 0 and the line says "Window too small".
- **Speed.** Each key press measures the text about three times. On the test computer, typing took about 3 ms per key on a phone-sized window, 7 ms on a laptop, and 32 ms on a 4K screen at 100% holding 30,000 characters.
- **Nothing is saved.** Reloading or closing the page clears the text, on purpose.
- **iPhone.** While typing, the keyboard may cover the lower part of the text. (Expected from the platform's documentation; not yet tried on an iPhone.)

Limits measured in Chrome's engine (Chromium 158) on a Linux test computer whose system font is Inter. Other devices' fonts give somewhat different numbers.

| Window (CSS pixels) | Screen pixels per CSS pixel | Smallest size | Character limit |
| --- | --- | --- | --- |
| Phone, upright, 390 x 844 | 3 | 16 px | 1,720 |
| Phone, sideways, 844 x 390 | 3 | 16 px | 1,700 |
| Tablet, 820 x 1180 | 2 | 16 px | 4,968 |
| Laptop, 1440 x 900 | 1 | 16 px | 6,720 |
| Laptop zoomed out to 50%, 2880 x 1800 | 0.5 | 24 px | 12,375 |
| 4K screen at 100%, 3840 x 2160 | 1 | 16 px | 43,941 |
| Small window, 320 x 240 | 1 | 16 px | 370 |

## What has been checked, and how

| Claim | How it is known |
| --- | --- |
| Text is as large as fits, centred, and never cut off | Tested automatically in Chromium 158 on 14 December 2026: 15 hand-picked texts (including Chinese, Arabic, emoji and a web address) and 700 random texts, in seven windows of different sizes and resolutions, each compared with a second, independent measurement |
| The limits work as described above, including the screen-pixel rule when zoomed out | Tested automatically in Chromium 158 |
| Loads nothing and sends nothing, from a file or a web server | Tested automatically in Chromium 158 |
| Works without what iPhone Lockdown Mode turns off | Simulated in Chromium 158 (those features removed before the page loads). Not yet tried in Lockdown Mode on a device |
| The same, with another font | Tested automatically in Chromium 158 with DejaVu Sans, here and on GitHub's Linux computers (14 December 2026) |
| Works on Windows | Checked in Chrome 156 on Windows (Segoe UI font, display scale 125%) on 14 December 2026: limit 3,751 in a 1024 x 768 window, text sized without overflow, and "Full" refusing 61 lines |
| The tests catch real faults | Seven faults put in on purpose (no centring, never splitting words, no "Full" check, sizes 3 px too big, resolution ignored, the old rule for shrunken windows, a search off by one): every one made tests fail |
| Firefox and Safari's engine (WebKit) | **Not known.** The tests run on GitHub in both, but failed for the first version, for a reason not yet seen (GitHub shows the logs only to signed-in users). Treat Firefox and Safari as untested |
| Real phones | Not yet tried by hand |

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The whole tool |
| `TUTORIAL.md` | How it works, part by part, how to check it and how to change it |
| `SECURITY.md` | What it protects against, what it can't, and how to report a problem |
| `tests/` | `page.test.mjs` (safety rules, and that these documents match the code), `browser.test.mjs` (real browsers), and `page-check.mjs`, copied from the [workbench](https://github.com/wzhang40/workbench/tree/main/tools/page-check) |
| `DECISIONS.md` | Each major design decision, with the options and trade-offs |
| `LESSONS.md` | What building it taught |
| `CLAUDE.md` | Working notes for Claude: what must stay true, and what to run |
| `package.json`, `package-lock.json` | The test tool (Playwright), pinned. Not needed to use the page |
| `.github/workflows/test.yml` | Runs the tests on GitHub in three browser engines |

## Editing and testing

After changing the styles or the script, update their fingerprints in line 5, or the browser will block them:

```bash
node tests/page-check.mjs index.html --fix-fingerprints
```

Then run the checks. The first needs only Node.js 20 or later; the second downloads the browsers once:

```bash
npm test
npm install && npx playwright install && npm run test:browser
```

## How it's made

It follows the principles in [wzhang40/workbench](https://github.com/wzhang40/workbench/blob/main/PRINCIPLES.md): safety first, the core function and nothing more, simple enough to check, and portable.

## Licence

Released under the [MIT Licence](LICENSE).
