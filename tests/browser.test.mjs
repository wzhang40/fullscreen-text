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

// The two settings that define "readable", read from the page itself so the test can't drift from it.
const SHARE = SOURCE.match(/const SMALLEST_SHARE = 1 \/ (\d+);/)[1];
const FLOOR = SOURCE.match(/const SMALLEST_PX = (\d+);/)[1];

// Window sizes in CSS pixels: phones, a tablet, a laptop, a 4K screen, and a very small window.
const VIEWPORTS = {
  "phone portrait": { width: 390, height: 844 },
  "phone landscape": { width: 844, height: 390 },
  tablet: { width: 820, height: 1180 },
  laptop: { width: 1440, height: 900 },
  "4K screen": { width: 3840, height: 2160 },
  "small window": { width: 320, height: 240 },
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
  const length = 1 + Math.floor(random() ** 2 * 400);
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

// Runs in the page before its own script: records policy violations, and can stand in for the
// screen wake lock or remove what iPhone Lockdown Mode turns off.
function initScript({ fakeWakeLock, lockdown }) {
  window.__problems = [];
  document.addEventListener("securitypolicyviolation", (e) => window.__problems.push("policy: " + e.violatedDirective));
  if (fakeWakeLock) {
    window.__wake = [];
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async (type) => {
          window.__wake.push("request " + type);
          const lock = { released: false, release: async () => { lock.released = true; window.__wake.push("release"); } };
          return lock;
        },
      },
    });
  }
  if (lockdown) {
    for (const name of ["WebAssembly", "WebGLRenderingContext", "WebGL2RenderingContext", "AudioContext", "webkitAudioContext", "FontFace"]) {
      delete window[name];
    }
  }
}

// Opens the page and collects anything that looks like a problem.
async function openPage(browser, { url = FILE_URL, viewport = VIEWPORTS.laptop, colorScheme = "light", fakeWakeLock = false, lockdown = false } = {}) {
  const context = await browser.newContext({ viewport, colorScheme });
  const page = await context.newPage();
  await page.addInitScript(initScript, { fakeWakeLock, lockdown });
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
  const [share, floor] = args;
  const t = document.getElementById("text");
  const W = t.clientWidth;
  const H = t.clientHeight;
  const size = parseFloat(t.style.fontSize);
  const split = t.style.overflowWrap === "anywhere";
  const paddingTop = parseFloat(t.style.paddingTop);
  const smallest = Math.ceil(Math.max(Number(floor), Math.min(innerWidth, innerHeight) / Number(share)));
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
  // Largest size that fits: drop in steps of 64 pixels until it fits, then climb one pixel at a time.
  const largest = (anywhere) => {
    let s = Math.floor(H);
    while (s > 1 && !fitsIn(s, anywhere)) s = Math.max(1, s - 64);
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
          const m = await page.evaluate(inspect, [SHARE, FLOOR]);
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

    test("random texts keep the same rules (600 cases)", async () => {
      const random = randomNumbers(20261214);
      let refused = 0;
      for (const viewport of Object.values(VIEWPORTS)) {
        const { page, finish } = await openPage(browser, { viewport });
        for (let i = 0; i < 100; i++) {
          const before = await page.evaluate(() => document.getElementById("text").value);
          const value = randomText(random);
          const shown = await replaceText(page, value);
          const m = await page.evaluate(inspect, [SHARE, FLOOR]);
          assert.deepEqual(brokenRules(m), [], `case ${i} at ${viewport.width}x${viewport.height}: ${JSON.stringify(value)}`);
          if (shown !== value.slice(0, m.maxLength)) {
            refused++;
            assert.equal(shown, before, "a refused change must leave the previous text");
            assert.match(m.status, /^Full/, `case ${i}: ${JSON.stringify({ value, shown, before, maxLength: m.maxLength })}`);
          }
        }
        const { problems } = await finish();
        assert.deepEqual(problems, []);
      }
      console.log(`    ${engine}: 600 random texts checked, ${refused} refused as too long`);
    });

    test("the character limit is shown, enforced, and scales with the window's shape", async () => {
      for (const [name, viewport] of Object.entries(VIEWPORTS)) {
        const { page, finish } = await openPage(browser, { viewport });
        const started = Date.now();
        const shown = await replaceText(page, "x".repeat(20000));
        const m = await page.evaluate(inspect, [SHARE, FLOOR]);
        assert.ok(Date.now() - started < 5000, "a huge paste must not hang the page");
        assert.ok(m.maxLength > 0, `${name}: a limit is set`);
        assert.ok(shown.length <= m.maxLength, `${name}: ${shown.length} characters is over the limit ${m.maxLength}`);
        assert.deepEqual(brokenRules(m), [], name);
        console.log(`    ${engine}, ${name} ${viewport.width}x${viewport.height}: limit ${m.maxLength}, smallest size ${m.smallest} px`);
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
      const m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.ok(lines > 3 && lines < 60, `stopped after ${lines} lines`);
      assert.match(m.status, /^Full/);
      assert.ok(m.size >= m.smallest);
      assert.deepEqual(brokenRules(m), []);
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    test("after the window changes shape, too-long text is shown smaller, can be shortened, and can't grow", async () => {
      // Fill a tall window with as many lines as fit, then make it wide and short, where fewer lines fit.
      const { page, finish } = await openPage(browser, { viewport: VIEWPORTS.tablet });
      await page.focus("#text");
      await page.keyboard.insertText("Line");
      for (let i = 0; i < 40; i++) {
        const before = await page.evaluate(() => document.getElementById("text").value);
        await page.keyboard.press("Enter");
        await page.keyboard.insertText("Line");
        if (await page.evaluate((b) => document.getElementById("text").value === b + "\nLine", before) === false) break;
      }
      await page.setViewportSize(VIEWPORTS.laptop);
      await page.waitForFunction(() => document.getElementById("status").textContent.startsWith("Too long"));
      let m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.ok(m.size < m.smallest && m.value.length < m.maxLength, "over the size limit, not the character limit");
      assert.deepEqual(brokenRules(m), []);
      const longValue = m.value;
      await page.evaluate(() => { const t = document.getElementById("text"); t.setSelectionRange(t.value.length, t.value.length); });
      await page.keyboard.press("Backspace");
      m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.equal(m.value, longValue.slice(0, -1), "deleting is allowed");
      await page.keyboard.press("Enter");
      m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.equal(m.value, longValue.slice(0, -1), "adding is refused");
      assert.equal(m.status, "Full: more text would be too small to read");
      const sizeBefore = m.size;
      await page.evaluate(() => document.getElementById("text").setSelectionRange(0, 1));
      await page.keyboard.insertText("W".repeat(40)); // wider than the window, so it would add a line
      m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.equal(m.value, longValue.slice(0, -1), "a replacement that makes the text smaller is refused");
      await page.evaluate(() => document.getElementById("text").setSelectionRange(0, 1));
      await page.keyboard.insertText("l");
      m = await page.evaluate(inspect, [SHARE, FLOOR]);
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
      const value = "The quick brown fox jumps over the lazy dog. ".repeat(20).slice(0, Math.floor(laptopLimit * 0.7)).trim();
      assert.equal(await replaceText(page, value), value, "70% of the limit fits");
      await page.setViewportSize(VIEWPORTS["small window"]);
      await page.waitForFunction(() => document.getElementById("status").textContent !== "");
      const before = await page.evaluate(() => document.getElementById("text").value);
      await page.keyboard.insertText("more");
      const m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.ok(m.value.length > m.maxLength, "the text is longer than the new limit");
      assert.equal(m.value, before, "nothing more can be typed");
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    test("Show hides the bar and enlarges the text; a key or a tap returns to editing", async () => {
      const { page, finish } = await openPage(browser, { viewport: VIEWPORTS.laptop, fakeWakeLock: true });
      await replaceText(page, "Please wait here.\nI will be right back.");
      const editing = await page.evaluate(inspect, [SHARE, FLOOR]);
      await page.click("#show");
      await page.waitForFunction(() => document.body.classList.contains("showing"));
      await page.waitForTimeout(200);
      let m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.equal(await page.isVisible("#bar"), false, "the bar is hidden");
      assert.equal(await page.evaluate(() => document.getElementById("text").readOnly), true, "the text can't change while showing");
      assert.ok(m.H > editing.H && m.size >= editing.size, "the text gets the bar's space");
      assert.deepEqual(brokenRules(m), []);
      assert.deepEqual(await page.evaluate(() => window.__wake), ["request screen"], "asks to keep the screen on");

      await page.keyboard.press("Control+c"); // shortcuts leave showing alone
      assert.equal(await page.evaluate(() => document.body.classList.contains("showing")), true);
      await page.keyboard.press("a"); // any other key goes back to editing, and is not typed
      await page.waitForFunction(() => !document.body.classList.contains("showing"));
      m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.equal(m.value, "Please wait here.\nI will be right back.");
      assert.equal(await page.evaluate(() => document.activeElement.id), "text", "the cursor is back in the text");
      assert.equal(await page.isVisible("#bar"), true);
      assert.deepEqual(await page.evaluate(() => window.__wake), ["request screen", "release"]);
      for (const key of ["Enter", "Backspace", "Escape"]) {
        await page.click("#show");
        await page.keyboard.press(key);
        await page.waitForFunction(() => !document.body.classList.contains("showing"));
        assert.equal(await page.evaluate(() => document.getElementById("text").value), "Please wait here.\nI will be right back.", `${key} only returns to editing`);
      }

      await page.click("#show");
      if (await page.evaluate(() => document.fullscreenElement !== null)) {
        await page.evaluate(() => document.exitFullscreen()); // like pressing Esc
      } else {
        await page.mouse.click(200, 300); // a click anywhere
      }
      await page.waitForFunction(() => !document.body.classList.contains("showing"));
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    test("loads nothing and sends nothing, from a file or a web server", async () => {
      for (const url of [FILE_URL, HTTP_URL]) {
        serverRequests.length = 0;
        const { page, finish } = await openPage(browser, { url });
        for (const value of Object.values(TEXTS)) await replaceText(page, value);
        await page.click("#show");
        await page.keyboard.press("a");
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
      const m = await page.evaluate(inspect, [SHARE, FLOOR]);
      assert.deepEqual(brokenRules(m), []);
      const colours = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.getElementById("text")).color]);
      assert.notEqual(colours[0], colours[1]);
      const { problems } = await finish();
      assert.deepEqual(problems, []);
    });

    if (engine === "chromium") {
      test("an input method (as for Chinese) can finish its word before the check runs", async () => {
        const { page, finish } = await openPage(browser, { viewport: VIEWPORTS["small window"] });
        await replaceText(page, "ok");
        const cdp = await page.context().newCDPSession(page);
        const long = "\u6b22".repeat(5);
        await cdp.send("Input.imeSetComposition", { text: long, selectionStart: 5, selectionEnd: 5 });
        assert.equal(await page.evaluate(() => document.getElementById("text").value), "ok" + long, "not undone while composing");
        await cdp.send("Input.insertText", { text: long });
        const m = await page.evaluate(inspect, [SHARE, FLOOR]);
        assert.deepEqual(brokenRules(m), []);
        assert.ok(m.value === "ok" + long ? m.size >= m.smallest : m.value === "ok", `after composing: ${JSON.stringify(m.value)}`);
        const { problems } = await finish();
        assert.deepEqual(problems, []);
      });
    }
  });
}
