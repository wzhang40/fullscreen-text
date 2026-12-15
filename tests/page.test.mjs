// Checks index.html's safety rules, and that the README and TUTORIAL still match the code. No browser needed.
// Run from the project folder: npm test  (or: node --test tests/page.test.mjs)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkPage } from "./page-check.mjs";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const html = read("index.html");
const readme = read("README.md");
const tutorial = read("TUTORIAL.md");

test("the page passes every page-check rule, with nothing allowed as an exception", () => {
  const failed = checkPage(html, []).filter((r) => !r.ok);
  assert.deepEqual(failed, []);
});

test("the script asks the browser for nothing beyond showing text: no full screen, screen lock, storage or clipboard", () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const found = script.match(/requestFullscreen|wakeLock|localStorage|sessionStorage|indexedDB|document\.cookie|clipboard|geolocation|Notification|getUserMedia/g);
  assert.equal(found, null);
});

test("both text boxes have spell-check and autocomplete off", () => {
  for (const id of ["text", "ruler"]) {
    const tag = html.match(new RegExp(`<textarea id="${id}"[^>]*>`))[0];
    assert.match(tag, /spellcheck="false"/, id);
    assert.match(tag, /autocomplete="off"/, id);
  }
});

test("the README states the limits the code enforces", () => {
  const cssPx = html.match(/const SMALLEST_CSS_PX = (\d+);/)[1];
  const devicePx = html.match(/const SMALLEST_DEVICE_PX = (\d+);/)[1];
  const margin = html.match(/#stage \{[^}]*padding: (\d+)vmin/)[1];
  assert.ok(readme.includes(`${cssPx} CSS pixels`), `README should say ${cssPx} CSS pixels`);
  assert.ok(readme.includes(`${devicePx} of the screen's own pixels`), `README should say ${devicePx} of the screen's own pixels`);
  assert.ok(readme.includes(`${margin}% of the window's shorter side`), `README should say a ${margin}% margin`);
  for (const message of html.match(/'(Window too small|Too long[^']*|Full:[^']*)'/g).map((m) => m.slice(1, -1))) {
    assert.ok(readme.includes(message), `README should quote the message "${message}"`);
  }
});

test("every code excerpt in TUTORIAL.md matches the lines of index.html it names", () => {
  // "..." alone on a line stands for any number of lines; inside a line, for anything on that line.
  const lines = html.split("\n");
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = /\*\*Lines (\d+)-(\d+)[^\n]*\*\*\n\n```\w*\n([\s\S]*?)\n```/g;
  let excerpts = 0;
  for (const [, from, to, code] of tutorial.matchAll(pattern)) {
    excerpts++;
    const actual = lines.slice(from - 1, to).join("\n");
    const expected = new RegExp("^" + code.split("\n").map((line) =>
      line === "..." ? "(?:[^\\n]*\\n)*?[^\\n]*" : line.split("...").map(escape).join("[^\\n]*")).join("\\n") + "$");
    assert.match(actual, expected, `TUTORIAL.md excerpt for lines ${from}-${to}`);
  }
  assert.ok(excerpts >= 10, `only ${excerpts} excerpts found`);
});
