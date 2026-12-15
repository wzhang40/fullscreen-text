# Full Screen Text: how it works

This explains every part of [`index.html`](index.html): what it does, how to check it, and how to change it. Each code excerpt names the lines it comes from, and `tests/page.test.mjs` checks that the excerpts still match the file. In an excerpt, `...` stands for text left out.

## What the page does

The whole window is one big text box. Whatever you type is made as large as it can be while every word still fits, with a margin all round, and is put in the middle. There is no separate editing and showing: what you see while typing is what others see. A faint line at the bottom shows how many characters you have used and how many the window allows.

What it deliberately leaves out: full screen (the browser's own full screen works, and the page follows it), saving, sharing links, fonts, colours and effects. Each would add code to check and, for saving and sharing, a way for private text to leave the screen. The page follows the device's light or dark setting and uses its own system font in bold.

## The parts of the page

**Lines 24-28: the text box, the counter line, and the ruler**

```html
<main id="stage">
<textarea id="text" aria-label="Text to show" aria-describedby="info" placeholder="Type here" dir="auto" autofocus spellcheck="false" autocomplete="off" writingsuggestions="false"></textarea>
</main>
<p id="info"><span id="status" role="status"></span><span id="count">0 / 0</span></p>
<textarea id="ruler" aria-hidden="true" tabindex="-1" readonly dir="auto" spellcheck="false" autocomplete="off"></textarea>
```

- The **stage** is the area around the text box. Its padding is the margin.
- The **text box** (`#text`) is where you type, and it is also the display. `autofocus` puts the cursor in it when the page opens, so you can type at once. `dir="auto"` lets Arabic or Hebrew run right to left. `spellcheck="false"` matters for privacy: Chrome's enhanced spell-check sends what you type to Google. `autocomplete="off"` stops the browser remembering the text, and `writingsuggestions="false"` turns off the browser's own writing suggestions.
- The **counter line** (`#info`) holds a status message on the left and the counter on the right. `role="status"` makes screen readers announce the messages, and `aria-describedby` makes them read the line when the text box is selected.
- The **ruler** (`#ruler`) is a second text box that nobody sees. The page puts the text into it to measure how big the text would be at a given size. It is read-only, hidden from screen readers (`aria-hidden`) and skipped by the Tab key (`tabindex="-1"`).

**Lines 12-20: the layout**

```css
#stage { flex: 1; min-height: 0; display: flex; padding: 5vmin 5vmin 0; }
#text, #ruler { box-sizing: border-box; margin: 0; padding: 0; border: 0; resize: none; overflow: hidden; outline: none;
  background: transparent; color: inherit; font: 700 1rem system-ui, sans-serif; text-align: center; white-space: break-spaces; }
#text { flex: 1; min-width: 0; }
#text::placeholder { color: GrayText; opacity: 1; }
#ruler { position: absolute; top: 0; left: 0; height: 0; visibility: hidden; }
#info { flex: none; display: flex; gap: 1em; justify-content: flex-end; margin: 0; padding: 0.25rem 5vmin; min-height: 5vmin;
  box-sizing: border-box; color: GrayText; font-size: 0.75rem; line-height: 1.25; }
#status { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
```

- The page is a column: the stage, which takes all the height it can (`flex: 1`), then the counter line.
- The margin is `5vmin`: 5% of the window's shorter side. (`vmin` is 1% of the shorter side.) The stage has it on the top, left and right. At the bottom, the counter line takes its place: it is at least `5vmin` tall, so the counter sits in the bottom margin rather than taking room from the text.
- The text box fills the stage. `min-width: 0` stops a big font from making the box wider than the window.
- The text box and the ruler share one rule, so they always use the same font and wrap lines the same way. `font: 700 ...` is bold, in the device's own font. The line height is the font's own (`normal`), so tall letters never stick out of their line.
- `white-space: break-spaces` keeps your line breaks and spaces, and wraps long lines. Unlike the more common `pre-wrap`, it wraps a space that doesn't fit at the end of a line instead of letting it hang past the edge. Firefox counts a hanging space as sticking out at some sizes and not others, which misled the size search; with `break-spaces`, only a word that is truly too long can stick out.
- The ruler is zero pixels tall. Its text spills out of it, and that spill (its `scrollHeight`) is exactly the height of the text.

## The smallest size

**Lines 35-36: settings**

```js
const SMALLEST_DEVICE_PX = 12; // the smallest font size: 12 of the screen's own pixels, about the fewest that draw any character
const SAMPLE = 'the quick brown fox jumps over the lazy dog'; // typical text, for estimating the limit
```

The rule is "every character must still be drawn recognisably", counted in the screen's own pixels, the dots the screen is made of. Latin letters can be drawn in a grid only 5 pixels tall, but Chinese characters need about 12 x 12, and even that is barely legible. So the smallest font size is 12 screen pixels.

That is a rule about pixels, not about eyesight. On a phone, 12 screen pixels can be under a millimetre tall: drawn correctly, but too small for most people to read without zooming in. People can zoom or use a larger screen if they need to. (Safari on iPhone also zooms in by itself when you tap a text box whose text is under 16 CSS pixels.)

The README's limits section and the tests read these lines, so they can't drift apart.

**Lines 50-70: the smallest size for this screen and browser**

```js
// The smallest font size allowed, in CSS pixels: 12 screen pixels, or the smallest size this
// browser draws, if that is larger. devicePixelRatio is how many screen pixels make one CSS pixel
// (it changes with zoom).
function smallestSize() {
  return Math.max(Math.ceil(SMALLEST_DEVICE_PX / devicePixelRatio), browserMinimum());
}

// The smallest font size the browser draws, in CSS pixels. Most draw any size, but a person can set
// a minimum in the browser's settings, and smaller text is then drawn at that size anyway.
// Found by measuring one line of the sample at 100 pixels and at 1 pixel.
function browserMinimum() {
  ruler.style.width = '0';
  ruler.style.whiteSpace = 'pre'; // no wrapping: the sample stays on one line, which spills out to its full width
  ruler.value = SAMPLE;
  ruler.style.fontSize = '100px';
  const atHundred = ruler.scrollWidth;
  ruler.style.fontSize = '1px';
  const atOne = ruler.scrollWidth;
  ruler.style.whiteSpace = '';
  return Math.max(1, Math.round(atOne * 100 / atHundred));
}
```

- **Web pages measure in CSS pixels**, which browsers scale to the screen. `devicePixelRatio` is the browser's count of screen pixels per CSS pixel: 1 on most desktop screens, 2 or 3 on phones and high-resolution laptops, and less than 1 when the page is zoomed out. Dividing 12 screen pixels by it gives the size in CSS pixels: 4 on a typical phone, 12 on a typical desktop screen, 24 on a desktop zoomed out to 50%. `Math.ceil` rounds up to a whole pixel, so it is never fewer than 12 screen pixels.
- **The browser's own minimum.** Most browsers draw text at any size. But a person can set a minimum font size in the browser's settings, and the browser then draws smaller text at that size anyway, so the page's measurements would be wrong. `browserMinimum` finds it by measuring the sample sentence at 100 pixels and at 1 pixel: with no minimum, the 1-pixel line is a hundredth as wide; with a minimum of 10, it is ten hundredths. The larger of the two rules wins.

## Finding the largest size that fits

**Lines 72-80: does the text fit at this size?**

```js
// Does the ruler's text fit in a box of width x height pixels at this font size?
// splitWords false: every word must fit on one line. true: a long word may be split.
// The ruler is zero pixels tall, so its scrollHeight is the height of its text. One pixel is kept
// free at the bottom, as browsers round the height differently.
function fits(size, splitWords, width, height) {
  ruler.style.fontSize = size + 'px';
  ruler.style.overflowWrap = splitWords ? 'anywhere' : 'normal';
  return ruler.scrollWidth <= width && ruler.scrollHeight < height;
}
```

The browser does the measuring. The page sets the ruler's font size, and the browser lays the text out exactly as it would in the real box. Then:

- `scrollHeight` is how tall the text is. It must be at least one pixel shorter than the box, because browsers round heights differently: in Firefox, text that exactly filled the box overflowed it by a pixel.
- `scrollWidth` is how wide it is. With `overflow-wrap: normal`, a word is never split, so a word too long for one line sticks out, and `scrollWidth` becomes larger than the box. With `overflow-wrap: anywhere`, the browser may split a word that doesn't fit on a line of its own ([CSS Text, overflow-wrap](https://www.w3.org/TR/css-text-3/#overflow-wrap-property)).

Why a hidden text box, and not a simpler element? The first version measured with a `<div>`. It agreed with the text box until a line ended in a space: a `<div>` lets that space hang past the edge, while a text box counts it, so the `<div>` said "fits" when the text box overflowed by 2 pixels. Measuring with the same kind of element removes the difference. (LESSONS.md has the details.)

**Lines 85-105: the largest size, starting from the size shown now**

```js
function largestSize(splitWords, width, height, guess) {
  const test = size => fits(size, splitWords, width, height);
  let low = 0;                       // the largest size known to fit (0: none yet)
  let high = Math.floor(height) + 1; // the smallest size known not to fit (letters can't be taller than the box)
  let step = 1;
  const start = Math.min(Math.max(1, guess), high - 1);
  if (test(start)) {
    low = start;
    while (low + step < high && test(low + step)) { low += step; step *= 2; }
    high = Math.min(high, low + step);
  } else {
    high = start;
    while (high - step > 0 && !test(high - step)) { high -= step; step *= 2; }
    low = Math.max(0, high - step);
  }
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (test(middle)) low = middle; else high = middle;
  }
  return low;
}
```

Bigger text never fits better than smaller text, so there is one largest size that fits, and every size below it fits too. The search keeps two numbers: `low`, a size known to fit, and `high`, a size known not to. The answer lies between them.

1. **Start from the size shown now.** One key press rarely changes the size by more than a pixel or two.
2. **Jump** away from it, up if it fits and down if it doesn't, in steps of 1, 2, 4, 8 and so on, until the answer is passed. Then it lies between `low` and `high`.
3. **Halve the gap** between them, as in the "guess a number between 1 and 1,000" game, until they are next to each other. `low` is the answer.

A typical key press needs three measurements, and a paste into an empty box about fifteen. Measuring takes longer the more text there is, so this matters: a 4K screen allows over 77,000 characters. Searching from scratch each time took about 12 measurements per key, and starting from the size shown brought it to 3. On the test computer, a key press with 55,000 characters on a 4K screen takes about 41 ms.

**Lines 107-118: the character limit (an estimate)**

```js
// About how many characters of typical text fit at the smallest size.
// It becomes the box's maxlength and the counter's limit. The exact check is in edited().
function estimateLimit(width, height) {
  ruler.style.width = '0';
  ruler.style.whiteSpace = 'pre'; // as in browserMinimum
  ruler.style.fontSize = smallest + 'px';
  ruler.value = SAMPLE;
  const perCharacter = ruler.scrollWidth / SAMPLE.length;
  const lineHeight = ruler.scrollHeight;
  ruler.style.whiteSpace = '';
  return Math.floor(width / perCharacter) * Math.floor(height / lineHeight);
}
```

The page measures one line of ordinary text at the smallest size, works out the average width of a character, and multiplies: characters per line times lines. It uses the device's real font, so it adapts to every device.

This number becomes the box's `maxlength`, the [HTML attribute](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-maxlength) that makes the browser itself refuse to type or paste beyond it. It counts UTF-16 code units, so some emoji count as 2. It is an estimate: wide letters, long words and new lines use more room than average text.

**Lines 122-148: laying out the text**

```js
function layout() {
  const width = text.clientWidth;
  const height = text.clientHeight;
  smallest = smallestSize();
  limit = estimateLimit(width, height);
  text.maxLength = limit; // the browser itself stops typing and pasting beyond this
  const content = text.value || text.placeholder;
  ruler.style.width = width + 'px';
  ruler.value = content;
  const shown = parseFloat(text.style.fontSize) || smallest; // the size shown now: the search starts here
  let splitWords = false;
  let size = largestSize(false, width, height, shown);
  if (size < smallest) { // keeping words whole would make the text too small,
    splitWords = true;   // so let long words be split
    size = Math.max(1, largestSize(true, width, height, shown));
  }
  fits(size, splitWords, width, height); // set the ruler to the chosen size, to measure the text's height
  const used = ruler.scrollHeight;
  text.style.fontSize = size + 'px';
  text.style.overflowWrap = splitWords ? 'anywhere' : 'normal';
  text.style.paddingTop = Math.max(0, Math.floor((height - used) / 2)) + 'px'; // centre the text from top to bottom
  text.scrollTop = 0;
  count.textContent = text.value.length + ' / ' + limit;
  statusLine.textContent = limit === 0 ? 'Window too small'
    : size >= smallest ? '' : 'Too long for this window, shown smaller';
  return size;
}
```

Step by step:

1. Read the box's size. `clientWidth` and `clientHeight` are the inside of the box, already without the margin.
2. Work out the smallest size (it changes when the page is zoomed) and the character limit.
3. Copy the text into the ruler, at the box's width. An empty box measures its placeholder, "Type here", so that is shown large too.
4. First try with **whole words**. Only if that would make the text smaller than the smallest size, allow long words (such as web addresses) to be **split**. So "Supercalifragilisticexpialidocious" shrinks to fit on one line rather than breaking, unless that would make it too small.
5. Apply the size to the real box, and centre the text from top to bottom by adding half the spare height above it. (A text box can centre text from left to right with `text-align: center`, but has no setting for top to bottom.)
6. Update the counter, and say so if the text is smaller than the smallest size.

The page sets sizes through `element.style`, which the security policy allows; it never writes a `style="..."` attribute, which the policy would block.

**Lines 150-168: the exact check after every change**

```js
// After every change to the text: lay it out, and undo the change if it made the text too small.
// If the window has shrunk so the text is already too small, a change is kept only if it makes
// the text neither longer nor smaller, so deleting still works but adding doesn't.
function edited(composing) {
  if (text.value === accepted) return; // nothing changed (some browsers send extra events)
  const size = layout();
  if (composing) return; // an input method (as for Chinese) is still building a word
  const harmless = size >= acceptedSize && text.value.length <= accepted.length;
  if (size < smallest && !harmless) {
    text.value = accepted;
    text.setSelectionRange(selection[0], selection[1]);
    text.style.fontSize = acceptedSize + 'px'; // so the search starts from the size this text had
    acceptedSize = layout();
    statusLine.textContent = 'Full: more text would be too small to read';
  } else {
    accepted = text.value;
    acceptedSize = size;
  }
}
```

So even under the character limit, a change is refused if it would make the text smaller than the smallest size: for example, one new line too many. The page puts back the last accepted text and the cursor where it was, and says "Full". It lays the text out again starting from the size that text had before, not from the refused text's size: Firefox's tests showed that starting from the refused size could settle on a size too small.

Two cases needed care:

- **The window got smaller.** Turn a phone, or shrink a window, and text that fitted may now be too small. The page never deletes your text: it shows it smaller and says "Too long for this window, shown smaller". A change is then kept only if it makes the text neither longer nor smaller, so you can always delete, and can't make it worse. Both conditions are needed. "Not smaller" alone let new lines through, because sizes are whole pixels and one more line among forty shrinks the text by less than one. "Shorter" alone let through a shorter paste that was still too small. The tests found both.
- **Input methods.** For Chinese, Japanese and other languages, an input method builds a word over several key presses, and the text box shows the unfinished word. Undoing in the middle would break the input method, so the check waits for the `compositionend` event.

**Lines 170-176: what starts each step**

```js
text.addEventListener('beforeinput', () => { selection = [text.selectionStart, text.selectionEnd]; });
text.addEventListener('input', event => edited(event.isComposing));
text.addEventListener('compositionend', () => edited(false));
// A click or tap in the margin also puts the cursor in the text.
stage.addEventListener('click', () => text.focus());
// Lay the text out again whenever its space changes: window resized or zoomed, phone turned.
new ResizeObserver(() => { acceptedSize = layout(); }).observe(stage);
```

- `beforeinput` remembers where the cursor was before each change, so a refused change can put it back.
- A click or tap in the margin puts the cursor in the text, so the whole window is somewhere to type.
- A [`ResizeObserver`](https://www.w3.org/TR/resize-observer/) lays the text out again whenever the stage changes size: the window resized, a phone turned, the browser's full screen entered or left, or the page zoomed (zooming changes how many CSS pixels fit in the window, and `devicePixelRatio` with it). Moving a window to a screen with a different resolution, without resizing it, is noticed at the next key press.

## How it stays safe

**Lines 5-5: the security policy**

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-...'; style-src 'sha256-...'; form-action 'none'; base-uri 'none'; require-trusted-types-for 'script'">
```

A [Content Security Policy](https://www.w3.org/TR/CSP3/) tells the browser what the page may do. `default-src 'none'` forbids loading or sending anything. The only script and styles allowed are the page's own, identified by their SHA-256 fingerprints, so injected code would not run. `require-trusted-types-for 'script'` ([Trusted Types](https://w3c.github.io/trusted-types/dist/spec/)) makes Chrome and Edge refuse to turn text into HTML at all.

And the second lock: the code only reads and writes text with `.value` and `.textContent`, never as HTML. What you type is shown exactly as typed, even if it looks like code. The page asks the browser for nothing else: no full screen, no screen lock, no storage, no clipboard. SECURITY.md lists what the page protects against and what it can't.

## How to check it

- `npm test` checks the safety rules (with the workbench's `page-check`), that the script asks for no extra browser features, the settings named in the README, and this tutorial's excerpts. It needs only Node.js.
- `npm run test:browser` opens the page in real browsers and checks, against a second, independent measurement, that the text is as large as fits, centred and never cut off. It uses 15 hand-picked texts and 700 random ones, in seven windows of different sizes and resolutions. It also checks the limits (including when zoomed out, and, in Firefox, with a minimum font size set in the browser), that nothing is loaded or sent, and that the page works without what iPhone Lockdown Mode turns off. The same tests run on GitHub's computers in Chromium, Firefox and WebKit whenever the code changes, so anyone can see and repeat them. After a push to main, the workflow also waits for GitHub Pages and checks that the live page is byte-for-byte this `index.html`.
- To check with another font on Linux, point fontconfig at it: `FONTCONFIG_FILE=my-fonts.conf npm run test:browser` (LESSONS.md says more).
- By hand: open `index.html`, type, resize and zoom the window, and try the README's limits.

## How to change it

- **Smallest size:** change `SMALLEST_DEVICE_PX` (line 35), and the README's limits section to match. `npm test` fails until they agree.
- **Margin:** change `5vmin` in lines 12 and 18, and the README.
- **Font or weight:** change `font: 700 1rem system-ui, sans-serif` in line 14. Use a font already on the device: a downloaded font would need the security policy loosened, and iPhone Lockdown Mode blocks it.
- **After any change to the styles or script**, update the fingerprints in line 5, or the browser will block the page: `node tests/page-check.mjs index.html --fix-fingerprints`. Then update this tutorial's line numbers and excerpts; `npm test` shows which no longer match.
