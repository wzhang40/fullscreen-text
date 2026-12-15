# Full Screen Text

Type something, and it fills the screen: as large as the window allows, centred, with a margin all round. For a sign at the airport, a message across a noisy room, a note for someone who can't hear you, or a word on a projector. One HTML file that works offline.

Live: https://wzhang40.github.io/fullscreen-text/ (or download `index.html` and open it in a browser).

- **One file, no dependencies.** Plain HTML, CSS and JavaScript, using the device's own font. It uses nothing that iPhone Lockdown Mode turns off.
- **Private and safe by design.** A Content Security Policy lets only the page's own script and styles run, matched by SHA-256 fingerprint. The page loads nothing from other sites, sends nothing anywhere, saves nothing, and never turns text into HTML. Spell-check is off, because some browsers' enhanced spell-check sends text to a server.

## How to use it

1. **Type.** The text grows or shrinks as you type, so it always fills the space. Line breaks are kept. Words are kept whole unless a very long one (such as a web address) would otherwise make the text too small.
2. **Show.** The bar disappears and the text gets the whole screen. Where the browser allows it, the page goes full screen and keeps the screen from dimming.
3. **Edit again.** Tap or click anywhere, or press any key. Esc leaves full screen.

## Limits

Every limit is shown in the bar at the top and enforced.

- **Smallest text.** The font size never goes below 1/12 of the window's shorter side, and never below 24 pixels. That is what "clearly visible" means here. The margin is 5% of the window's shorter side, on every side.
- **Character limit.** The counter shows characters used and the limit, such as `29 / 378`. The limit is how many characters of ordinary text fit at the smallest size, so it depends on the window's size and shape and on the device's font. The browser itself stops typing and pasting beyond it. Some emoji count as 2.
- **Full.** New lines, wide letters and long words take more room than ordinary text, so the text can fill up before the counter does. Then the change is undone and the bar says "Full: more text would be too small to read".
- **Window got smaller.** If you turn a phone or shrink a window, your text is kept and shown smaller, and the bar says "Too long for this window, shown smaller". You can delete or shorten it, but not add to it.
- **Tiny windows.** If not even one line fits at the smallest size, the limit is 0 and the bar says "Window too small".
- **Nothing is saved.** Reloading or closing the page clears the text, on purpose.
- **iPhone.** Safari on iPhone doesn't let web pages go full screen, so Show hides the bar and the text fills Safari's window. While typing, the keyboard may cover the lower part of the text. (Expected from the platform's documentation; not yet tried on an iPhone.)

Limits measured in Chrome's engine (Chromium 158) on a Linux test computer whose system font is Inter. Other devices' fonts give somewhat different numbers.

| Window (CSS pixels) | Smallest size | Character limit |
| --- | --- | --- |
| Phone, upright, 390 x 844 | 33 px | 378 |
| Phone, sideways, 844 x 390 | 33 px | 336 |
| Tablet, 820 x 1180 | 69 px | 252 |
| Laptop, 1440 x 900 | 75 px | 288 |
| 4K screen, 3840 x 2160 | 180 px | 320 |
| Small window, 320 x 240 | 24 px | 120 |

## What has been checked, and how

| Claim | How it is known |
| --- | --- |
| Text is as large as fits, centred, and never cut off | Tested automatically in Chromium 158 on 14 December 2026: 15 hand-picked texts (including Chinese, Arabic, emoji and a web address) and 600 random texts, in six window sizes, each compared with a second, independent measurement |
| The limits work as described above | Tested automatically in Chromium 158 |
| Loads nothing and sends nothing, from a file or a web server | Tested automatically in Chromium 158 |
| Works without what iPhone Lockdown Mode turns off | Simulated in Chromium 158 (those features removed before the page loads). Not yet tried in Lockdown Mode on a device |
| The same, with another font | Tested automatically in Chromium on GitHub's Linux computers (DejaVu Sans) on 14 December 2026 |
| Works on Windows | Checked in Chrome 156 on Windows (Segoe UI font) on 14 December 2026: sizes without overflow, limit 210 in a 1024 x 768 window, "Full" refuses a change that is too long |
| Firefox and Safari's engine (WebKit) | **Failing.** The tests ran on GitHub on 14 December 2026 and failed in both; the cause is being investigated. Until then, treat Firefox and Safari as untested |
| Real phones, full screen, keeping the screen on | Not yet tried by hand. Expected from the browsers' documentation |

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
