// Checks the page in real browser engines, driven by Playwright.
// Run: npm install && npx playwright install && npm run test:browser
// Choose engines with ENGINES=chromium,firefox,webkit (default: all three).
//
// The sizing is checked against a second, independent measurement: a copy of the real text box,
// grown or shrunk one pixel at a time, instead of the page's invisible ruler and its halving search.
import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as playwright from "playwright";

const PAGE_PATH = fileURLToPath(new URL("../index.html", import.meta.url));
const SOURCE = readFileSync(PAGE_PATH, "utf8");
const ENGINES = (process.env.ENGINES || "chromium,firefox,webkit").split(",");
const FILE_URL = pathToFileURL(PAGE_PATH).href;

// The two settings that define the smallest size, read from the page itself so the test can't drift from it.
const CSS_PX = Number(SOURCE.match(/const SMALLEST_CSS_PX = (\d+);/)[1]);
const DEVICE_PX = Number(SOURCE.match(/const SMALLEST_DEVICE_PX = (\d+);/)[1]);
const SMALLEST = [CSS_PX, DEVICE_PX];

// Windows: size in CSS pixels, and scale, the number of screen pixels per CSS pixel (devicePixelRatio).
// A laptop zoomed out to 50% has twice the CSS pixels, each half a screen pixel.
const VIEWPORTS = {
  "phone portrait": { width: 390, height: 844, scale: 3 },
  "phone landscape": { width: 844, height: 390, scale: 3 },
  tablet: { width: 820, height: 1180, scale: 2 },
  laptop: { width: 1440, height: 900, scale: 1 },
  "laptop zoomed out to 50%": { width: 2880, height: 1800, scale: 0.5 },
  "4K screen at 100%": { width: 3840, height: 2160, scale: 1 },
  "small window": { width: 320, height: 240, scale: 1 },
};

// Hand-picked texts: the edge cases. Non-ASCII text is written with \u escapes.
const TEXTS = {
  "one letter": "A",
  "short word": "Hi",
  "two lines": "Welcome, Dr. Alvarez!\nGate 23",
  "long word": "Supercalifragilisticexpialidocious is a word",
  "web address": "https://example.com/a/very/long/path/with/no/spaces/at/all",
  "wide letters": "WWWWW MMMMM WWWWW MMMMM",
  "trailing newline": "Hello\n",
  "only newlines": "\n\n\n",
  "spaces only": "     ",
  "tabs": "a\tb\tc",
  Chinese: "\u6b22\u8fce\u5149\u4e34\uff0c\u8bf7\u7a0d\u5019\u3002",
  Arabic: "\u0645\u0631\u062d\u0628\u0627 \u0628\u0643\u0645",
  emoji: "Happy birthday \u{1F382}\u{1F389}",
  "HTML-looking text": '<img src=x onerror="document.title=1"><b>bold?</b>',
  "near the limit": "The quick brown fox jumps over the lazy dog. ".repeat(6).trim(),
};

// A small, repeatable random number generator (mulberry32), so a failure can be reproduced.
function randomNumbers(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randomText(random) {
  const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const length = 1 + Math.floor(random() ** 2 * 2000);
  let out = "";
  while (out.length < length) {
    const wordLength = 1 + Math.floor(random() ** 3 * 25);
    for (let i = 0; i < wordLength; i++) out += letters[Math.floor(random() * letters.length)];
    out += random() < 0.1 ? "\n" : " ";
  }
  return out.slice(0, length);
}

// A small local web server that serves only the page, and remembers every request.
const serverRequests = [];
const server = http.createServer((request, response) => {
  serverRequests.push(request.url);
  if (request.url === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(readFileSync(PAGE_PATH));
  } else {
    response.writeHead(404);
    response.end();
  }
});
let HTTP_URL;
before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  HTTP_URL = `http://127.0.0.1:${server.address().port}/`;
});
after(() => server.close());

// Runs in the page before its own script: records policy violations, and can remove what
// iPhone Lockdown Mode turns off.
function initScript({ lockdown }) {
  window.__problems = [];
  document.addEventListener("securitypolicyviolation", (e) => window.__problems.push("policy: " + e.violatedDirective));
  if (lockdown) {
    for (const name of ["WebAssembly", "WebGLRenderingContext", "WebGL2RenderingContext", "AudioContext", "webkitAudioContext", "FontFace"]) {
      delete window[name];
    }
  }
}

// Opens the page and collects anything that looks like a problem.
async function openPage(browser, { url = FILE_URL, viewport = VIEWPORTS.laptop, colorScheme = "light", lockdown = false } = {}) {
  const { width, height, scale } = viewport;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme });
  const page = await context.newPage();
  await page.addInitScript(initScript, { lockdown });
  const problems = [];
  const requests = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push("console: " + m.text()); });
  page.on("pageerror", (e) => problems.push("error: " + e.message));
  page.on("dialog", (d) => { problems.push("dialog: " + d.message()); d.dismiss(); });
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(url);
  await page.waitForFunction(() => document.getElementById("count").textContent !== "0 / 0" || innerHeight < 100);
  const finish = async () => {
    problems.push(...(await page.evaluate(() => window.__problems)));
    await context.close();
    return { problems, requests };
  };
  return { page, finish };
}

// Replaces all the text, as one edit (like a paste), and returns what the box then holds.
async function replaceText(page, value) {
  await page.evaluate(() => { const t = document.getElementById("text"); t.focus(); t.select(); });
  if (value === "") await page.keyboard.press("Delete");
  else await page.keyboard.insertText(value);
  return page.evaluate(() => document.getElementById("text").value);
}

// Measures what the page did, and works out independently what it should have done.
function inspect(args) {
  const [cssPx, devicePx] = args;
  const t = document.getElementById("text");
  const W = t.clientWidth;
  const H = t.clientHeight;
  const size = parseFloat(t.style.fontSize);
  const split = t.style.overflowWrap === "anywhere";
  const paddingTop = parseFloat(t.style.paddingTop);
  const smallest = Math.ceil(Math.max(cssPx, devicePx / devicePixelRatio));
  // A copy of the real text box, zero pixels tall, so its scrollHeight is the height of the text.
  const copy = t.cloneNode();
  copy.value = t.value || t.placeholder;
  Object.assign(copy.style, { position: "fixed", left: "0", top: "0", visibility: "hidden", flex: "none", width: W + "px", height: "0", paddingTop: "0" });
  document.body.append(copy);
  const fitsIn = (s, anywhere) => {
    copy.style.fontSize = s + "px";
    copy.style.overflowWrap = anywhere ? "anywhere" : "normal";
    return copy.scrollHeight <= H && copy.scrollWidth <= copy.clientWidth;
  };
  // Largest size that fits: from a little above the page's choice, drop in steps of 8 pixels
  // until it fits, then climb one pixel at a time.
  const largest = (anywhere) => {
    let s = Math.min(Math.floor(H), size + 8);
    while (s > 1 && !fitsIn(s, anywhere)) s = Math.max(1, s - 8);
    while (s < H && fitsIn(s + 1, anywhere)) s++;
    return fitsIn(s, anywhere) ? s : 0;
  };
  fitsIn(size, split);
  const textHeight = copy.scrollHeight;
  const result = {
    value: t.value, size, split, W, H, paddingTop, textHeight, smallest,
    overflowX: t.scrollWidth - t.clientWidth,
    overflowY: t.scrollHeight - t.clientHeight,
    wholeWords: largest(false),
    splitWords: largest(true),
    maxLength: t.maxLength,
    count: document.getElementById("count").textContent,
    status: document.getElementById("status").textContent,
  };
  copy.remove();
  return result;
}

// The rules every layout must keep. Returns a list of broken rules (empty if all hold).
function brokenRules(m) {
  const broken = [];
  const tolerance = (s) => Math.max(2, Math.ceil(s * 0.02));
  if (m.overflowX > 0 || m.overflowY > 0) broken.push(`text overflows the box by ${m.overflowX} x ${m.overflowY} px`);
  const reference = m.split ? m.splitWords : m.wholeWords;
  if (m.size > reference) broken.push(`size ${m.size} is larger than the ${reference} that fits`);
  if (m.size < reference - tolerance(reference)) broken.push(`size ${m.size} is well below the ${reference} that fits`);
  if (!m.split && m.size < m.smallest) broken.push(`whole words chosen at ${m.size}, below the smallest size ${m.smallest}`);
  if (m.split && m.wholeWords >= m.smallest + tolerance(m.smallest)) broken.push(`words split although whole words fit at ${m.wholeWords}`);
  const below = m.H - m.paddingTop - m.textHeight;
  if (Math.abs(m.paddingTop - below) > 2) broken.push(`not centred: ${m.paddingTop} px above, ${below} px below`);
  if (m.size < m.smallest && m.status !== "Too long for this window, shown smaller") broken.push(`too small (${m.size} < ${m.smallest}) without saying so`);
  if (m.count !== `${m.value.length} / ${m.maxLength}`) broken.push(`counter "${m.count}" doesn't match ${m.value.length} / ${m.maxLength}`);
  return broken;
}

for (const engine of ENGINES) {
  describe(engine, () => {
    let browser;
    before(async () => { browser = await playwright[engine].launch(); });
    after(async () => { await browser?.close(); });

    test("every hand-picked text, in every window size, is as large as fits, centred and never cut off", async () => {
      let checked = 0;
      for (const [viewName, viewport] of Object.entries(VIEWPORTS)) {
        const { page, finish } = await openPage(browser, { viewport });
        for (const [textName, value] of Object.entries(TEXTS)) {
          const shown = await replaceText(page, value);
          const m = await page.evaluate(inspect, SMALLEST);
          assert.deepEqual(brokenRules(m), [], `${viewName}, ${textName}`);
          if (shown !== value) {
            // Refused or cut short: only allowed when the text didn't fit at a readable size.
            assert.ok(value.length > m.maxLength || /^Full/.test(m.status), `${viewName}, ${textName}: changed without reason`);
          }
          checked++;
        }
        const { problems } = await finish();
        assert.deepEqual(problems, []);
      }
      console.log(`    ${engine}: ${checked} layouts checked`);
    });

    test("random texts keep the same rules (700 cases)", async () => {
      const random = randomNumbers(20261214);
      let refused = 0;
      for (const viewport of Object.values(VIEWPORTS)) {
        const { page, finish } = await openPage(browser, { viewport });
        for (let i = 0; i < 100; i++) {
          const before = await page.evaluate(() => document.getElementById("text").value);
          const value = randomText(random);
          const shown = await replaceText(page, value);
          const m = await page.evaluate(inspect, SMALLEST);
          assert.deepEqual(brokenRules(m), [], `case ${i} at ${viewport.width}x${viewport.height} x${viewport.scale}: ${JSON.stringify(value)}`);
          if (shown !== value.slice(0, m.maxLength)) {
            refused++;
            assert.equal(shown, before, "a refused change must leave the previous text");
            assert.match(m.status, /^Full/, `case ${i}: ${JSON.stringify({ value, shown, before, maxLength: m.maxLength })}`);
          }
        }
        const { problems } = await finish();
        assert.deepEqual(problems, []);
      }
      console.log(`    ${engine}: 700 random texts checked, ${refused} refused as too long`);
    });

    test("the character limit is shown, enforced, and follows the window's size and resolution", async () => {
      for (const [name, viewport] of Object.entries(VIEWPORTS)) {
        const { page, finish } = await openPage(browser, { viewport });
        const started = Date.now();
        const shown = await replaceText(page, "x".repeat(20000));
        const m = await page.evaluate(inspect, SMALLEST);
        assert.ok(Date.now() - started < 5000, "a huge paste must not hang the page");
        assert.ok(m.maxLength > 0, `${name}: a limit is set`);
        assert.ok(shown.length <= m.maxLength, `${name}: ${shown.length} characters is over the limit ${m.maxLength}`);
        assert.deepEqual(brokenRules(m), [], name);
        console.log(`    ${engine}, ${name} ${viewport.width}x${viewport.height} x${viewport.scale}: limit ${m.maxLength}, smallest size ${m.smallest} px`);
        await finish();
      }
    });

    test("new lines are refused once the text would get too small, with a message", async () => {
      const { page, finish } = await openPage(browser, { viewport: VIEWPORTS["phone landscape"] });
      await page.focus("#text");
      await page.keyboard.insertText("x");
      let lines = 1;
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press("Enter");
        const value = await page.evaluate(() => document.getElementById("text").value);
        if (value.split("\n").length === lines) break; // the new line was refused
        lines = value.split("\n").length;
        await page.keyboard.insertText("x");
      }
      const m = await page.evaluate(inspect, SMALLEST);
      assert.ok(lines > 3 && lines < 60, `stopped after ${lines} lines`);
      assert.match(m.status, /^Full/);
      assert.ok(m.size >= m.smallest);
      assert.deepEqual(brokenRules(m), []);
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    test("after the window changes shape, too-long text is shown smaller, can be shortened, and can't grow", async () => {
      // Fill a phone held upright with as many lines as fit, then turn it sideways, where fewer lines fit.
      const { page, finish } = await openPage(browser, { viewport: VIEWPORTS["phone portrait"] });
      await page.focus("#text");
      await page.keyboard.insertText("Line");
      for (let i = 0; i < 100; i++) {
        const before = await page.evaluate(() => document.getElementById("text").value);
        await page.keyboard.press("Enter");
        await page.keyboard.insertText("Line");
        if (await page.evaluate((b) => document.getElementById("text").value === b + "\nLine", before) === false) break;
      }
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForFunction(() => document.getElementById("status").textContent.startsWith("Too long"));
      let m = await page.evaluate(inspect, SMALLEST);
      assert.ok(m.size < m.smallest && m.value.length < m.maxLength, "over the size limit, not the character limit");
      assert.deepEqual(brokenRules(m), []);
      const longValue = m.value;
      await page.evaluate(() => { const t = document.getElementById("text"); t.setSelectionRange(t.value.length, t.value.length); });
      await page.keyboard.press("Backspace");
      m = await page.evaluate(inspect, SMALLEST);
      assert.equal(m.value, longValue.slice(0, -1), "deleting is allowed");
      await page.keyboard.press("Enter");
      m = await page.evaluate(inspect, SMALLEST);
      assert.equal(m.value, longValue.slice(0, -1), "adding is refused");
      assert.equal(m.status, "Full: more text would be too small to read");
      const sizeBefore = m.size;
      await page.evaluate(() => document.getElementById("text").setSelectionRange(0, 1));
      await page.keyboard.insertText("W".repeat(300)); // wider than the window, so it would add lines
      m = await page.evaluate(inspect, SMALLEST);
      assert.equal(m.value, longValue.slice(0, -1), "a replacement that makes the text smaller is refused");
      await page.evaluate(() => document.getElementById("text").setSelectionRange(0, 1));
      await page.keyboard.insertText("l");
      m = await page.evaluate(inspect, SMALLEST);
      assert.equal(m.value, "l" + longValue.slice(1, -1), "a replacement that doesn't make it smaller is kept");
      assert.ok(m.size >= sizeBefore);
      assert.deepEqual(brokenRules(m), []);
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    test("in a small window the browser's own limit stops typing past the counter", async () => {
      // Fill a laptop window to 70% of its limit (whatever the device's font makes that), then shrink it.
      const { page, finish } = await openPage(browser, { viewport: VIEWPORTS.laptop });
      const laptopLimit = await page.evaluate(() => document.getElementById("text").maxLength);
      const value = "The quick brown fox jumps over the lazy dog. ".repeat(Math.ceil(laptopLimit / 45)).slice(0, Math.floor(laptopLimit * 0.7)).trim();
      assert.equal(await replaceText(page, value), value, "70% of the limit fits");
      await page.setViewportSize({ width: 320, height: 240 });
      await page.waitForFunction(() => document.getElementById("status").textContent !== "");
      const before = await page.evaluate(() => document.getElementById("text").value);
      await page.keyboard.insertText("more");
      const m = await page.evaluate(inspect, SMALLEST);
      assert.ok(m.value.length > m.maxLength, "the text is longer than the new limit");
      assert.equal(m.value, before, "nothing more can be typed");
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    test("the smallest size counts the screen's own pixels", async () => {
      // Zoomed out to 50%, a CSS pixel is half a screen pixel, so the smallest size doubles to keep enough pixels.
      for (const [name, expected] of [["laptop zoomed out to 50%", Math.ceil(DEVICE_PX / 0.5)], ["phone portrait", CSS_PX], ["laptop", CSS_PX]]) {
        const { page, finish } = await openPage(browser, { viewport: VIEWPORTS[name] });
        await page.focus("#text");
        await page.keyboard.insertText("x");
        for (let i = 0; i < 200; i++) {
          const before = await page.evaluate(() => document.getElementById("text").value);
          await page.keyboard.press("Enter");
          if (await page.evaluate((b) => document.getElementById("text").value === b, before)) break; // refused: full
          await page.keyboard.insertText("x");
        }
        const m = await page.evaluate(inspect, SMALLEST);
        assert.equal(m.smallest, Math.max(expected, CSS_PX), name);
        assert.match(m.status, /^Full/, `${name}: filled up`);
        assert.ok(m.size >= m.smallest && m.size < m.smallest + 4, `${name}: full at ${m.size} px, smallest ${m.smallest}`);
        assert.deepEqual(brokenRules(m), []);
        const { problems } = await finish();
        assert.deepEqual(problems, []);
      }
    });

    test("one mode: type straight away; a click in the margin returns the cursor; the counter stays clear of the text", async () => {
      const { page, finish } = await openPage(browser, { viewport: VIEWPORTS["phone portrait"] });
      await page.keyboard.insertText("Hello"); // the text box has the cursor when the page opens
      assert.equal(await page.evaluate(() => document.getElementById("text").value), "Hello");
      await page.evaluate(() => document.getElementById("text").blur());
      await page.mouse.click(3, 3); // the top-left corner is margin
      assert.equal(await page.evaluate(() => document.activeElement.id), "text");
      const boxes = await page.evaluate(() => [document.getElementById("text").getBoundingClientRect().bottom,
        document.getElementById("info").getBoundingClientRect().top, document.getElementById("info").getBoundingClientRect().bottom, innerHeight]);
      assert.ok(boxes[0] <= boxes[1] && boxes[2] <= boxes[3], `text box ends at ${boxes[0]}, counter from ${boxes[1]} to ${boxes[2]}, window ${boxes[3]}`);
      assert.equal(await page.isVisible("#count"), true);
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    test("loads nothing and sends nothing, from a file or a web server", async () => {
      for (const url of [FILE_URL, HTTP_URL]) {
        serverRequests.length = 0;
        const { page, finish } = await openPage(browser, { url });
        for (const value of Object.values(TEXTS)) await replaceText(page, value);
        await page.mouse.click(3, 3);
        const title = await page.title();
        const { problems, requests } = await finish();
        assert.deepEqual(problems, [], url);
        assert.deepEqual(requests, [url], `only the page itself is requested from ${url}`);
        assert.equal(title, "Full Screen Text", "HTML-looking text did not run");
        if (url === HTTP_URL) assert.deepEqual(serverRequests, ["/"]);
      }
    });

    test("works without what iPhone Lockdown Mode turns off, and in dark mode", async () => {
      const { page, finish } = await openPage(browser, { lockdown: true, colorScheme: "dark", viewport: VIEWPORTS["phone portrait"] });
      await replaceText(page, TEXTS["two lines"]);
      const m = await page.evaluate(inspect, SMALLEST);
      assert.deepEqual(brokenRules(m), []);
      const colours = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.getElementById("text")).color]);
      assert.notEqual(colours[0], colours[1]);
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    if (engine === "chromium") {
      test("an input method (as for Chinese) can finish its word before the check runs", async () => {
        const { page, finish } = await openPage(browser, { viewport: VIEWPORTS["small window"] });
        await page.focus("#text");
        await page.keyboard.insertText("x");
        for (let i = 0; i < 40; i++) { // fill with lines until full
          const before = await page.evaluate(() => document.getElementById("text").value);
          await page.keyboard.press("Enter");
          if (await page.evaluate((b) => document.getElementById("text").value === b, before)) break;
          await page.keyboard.insertText("x");
        }
        const full = await page.evaluate(() => document.getElementById("text").value);
        const cdp = await page.context().newCDPSession(page);
        const word = "\u6b22".repeat(30);
        await cdp.send("Input.imeSetComposition", { text: word, selectionStart: 30, selectionEnd: 30 });
        assert.equal(await page.evaluate(() => document.getElementById("text").value), full + word, "not undone while composing");
        await cdp.send("Input.insertText", { text: word });
        const m = await page.evaluate(inspect, SMALLEST);
        assert.equal(m.value, full, "undone once the word is finished, as it doesn't fit");
        assert.match(m.status, /^Full/);
        assert.deepEqual(brokenRules(m), []);
        const { problems } = await finish();
        assert.deepEqual(problems, []);
      });
    }
  });
}
