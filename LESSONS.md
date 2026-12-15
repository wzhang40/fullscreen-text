# Lessons

What this project taught, especially surprises and mistakes. Mark a lesson **(general)** if it applies beyond this project, and copy it to https://github.com/wzhang40/workbench/blob/main/LESSONS.md.

## Measuring text

- **(general) Measure text with the same kind of element that shows it.** A hidden `<div>` with the same font and width agreed with the `<textarea>` until a line ended in a space: the `<div>` lets the space hang past the edge, the text box counts it. The `<div>` said "fits" while the text box overflowed by 2 pixels. A hidden `<textarea>` fixed it.
- **(general) A fixed line height can be smaller than the font's own.** With `line-height: 1.2`, the Inter font's letters (1.21 tall) reached past their lines, and a text box's `scrollHeight` grew by 0.5% of the font size: 5 pixels at 1,000. `line-height: normal` uses the font's own spacing. Fonts differ: Windows' Segoe UI needs about 1.33.
- **A zero-height text box measures its text.** Its `scrollHeight` is then the text's height, and with `white-space: pre` and zero width, `scrollWidth` is the width of a line.

## Checking input

- **(general) Some browsers send several `input` events for one change.** Chrome, given multi-line text through automation (`Input.insertText`), sends one `beforeinput` and then an `input` event per line. Code that reacts to `input` must cope with events where nothing changed; here the second event was clearing the "Full" message.
- **Say the rule you mean.** "Shorter text is always allowed" was meant to let people delete when a window shrank. Random tests found it also let a shorter paste through that was still too small. "A change may not make the text smaller" says what was meant.
- **(general) Once text is over its `maxlength`, Chrome turns a same-length replacement into a deletion:** the selected letters go, and the typed one is dropped. Typing more is blocked. So text that is too long after a window shrinks can only get shorter, which suits this page, but it is easy to misread in a test.
- **Playwright's `fill()` sends extra `input` events.** Tests that check reactions to one edit use `keyboard.insertText()`.

- **(general) Whole-pixel sizes hide small changes.** Once text was already too small, the rule "a change may not make it smaller" let new lines through: one more line among forty shrinks the text by less than a pixel, so the rounded size stayed the same. The rule became "neither longer nor smaller".

## Resolution

- **(general) Count both kinds of pixel.** A character needs about 12 screen pixels to be drawn (Chinese; Latin needs about 5), but on a phone with 3 screen pixels per CSS pixel that is under a millimetre. A smallest size needs a floor in CSS pixels, which browsers scale to the screen, as well as one in screen pixels (`devicePixelRatio`), which matters when a page is zoomed out.
- **(general) Safari on iPhone zooms in on text boxes with text under 16 CSS pixels.** A text box that may show small text should keep at least 16.
- **(general) A bigger limit makes measuring the bottleneck.** With 44,000 characters allowed, each measurement of the text took about 18 ms, and a search from scratch needed twelve. Starting the search from the current answer cut a key press to three measurements.

- **(general) A browser's minimum font size breaks measuring.** If a person sets one, the browser draws smaller text at that size anyway, so a page that measures text at small sizes gets the wrong answer. Measure a sample at 100 pixels and at 1 pixel to find it. Chromium driven by Playwright ignores the setting in its profile; Firefox takes it as a start-up preference.

## Testing

- **(general) Break the code on purpose to test the tests.** Of five deliberate faults (no vertical centring, never splitting words, no "Full" check, sizes 3 pixels too big, README out of step), four were caught at once. The missing centring passed, because the check excused any text with no gap above it. With the excuse removed, all five fail and the real page passes.
- For the simpler version, seven deliberate faults (the five above with README drift swapped for "resolution ignored", plus the old rule for shrunken windows and a search off by one) all made tests fail.

- **(general) Test with more than one font.** A test passed with the Inter font and failed on GitHub's machines, where DejaVu Sans is wider: its fixed sample text no longer fitted the limit. Tests now size their text from the limit the page measures. Reproduced locally by pointing fontconfig at DejaVu Sans (`FONTCONFIG_FILE`).

- **(general) Make test loops fail fast.** A loop that added lines until the page said "Full" ran for over ten minutes when that check was broken on purpose. Every loop needs a cap well above what a working page needs.
- **(general) Results from GitHub Actions can be read without the web page.** The run's logs, jobs and annotations come from GitHub's REST API (`/actions/runs/ID/logs`, `/jobs`, `/check-runs/ID/annotations`), which the test computer could reach when the web page wanted a sign-in.
- **WebKit reports an unknown viewport setting as a console error.** `interactive-widget=resizes-content` (Android Chrome only) made every WebKit test fail.

- **(general) Firefox asks for `/favicon.ico` by itself**, and when the page's policy (`default-src 'none'`) blocks it, Firefox's favicon loader logs a console error and the page sees a policy violation. Allowing it would loosen the policy for nothing, so the tests ignore exactly that message.

## Tools

- **(general) A page-reading tool may strip what you need to check.** A web fetch tool returned the live page without its `<head>` or script, so it could not confirm the deployed code. A workflow step on GitHub that downloads the live page and compares it byte for byte with the commit can, and anyone can read its result.

- **The build computer's network may block browser downloads.** Only a preinstalled Chromium was available, so Firefox and WebKit are left to the GitHub workflow. The README says which engines have actually run.
