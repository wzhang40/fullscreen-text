# Security

Full Screen Text shows what you type, and does nothing else with it.

## What it protects against

- **Typed or pasted text running as code.** The text is only read and written with `.value` and `.textContent`, never as HTML (`index.html`, lines 105-150). As a second lock, the Content Security Policy in line 5 lets only the page's own script and styles run, matched by SHA-256 fingerprint, and `require-trusted-types-for 'script'` makes Chrome and Edge refuse to turn text into HTML. The browser tests type HTML-looking text and check that nothing runs or loads.
- **Text leaving the device.** The policy's `default-src 'none'` blocks every request, `form-action 'none'` blocks form submission, and the page has no links. Spell-check is off, because Chrome's enhanced spell-check sends text to Google. Autocomplete and the browser's writing suggestions are off. The browser tests check that the only request is for the page itself.
- **Text left behind.** Nothing is saved: no storage, no cookies, no downloads, no clipboard. Text is not put in the address bar, so it doesn't end up in history or in links. `autocomplete="off"` also asks the browser not to fill the text back in after a reload, which Firefox otherwise does.
- **Freezing the device.** The character limit caps the text, and the browser cuts off longer pastes. The limit can be large (over 77,000 characters on a 4K screen at 100%), so each search starts from the size already shown and usually needs three measurements per key press. The browser tests paste 20,000 characters and check the page answers within 5 seconds; on the test computer, pasting 55,000 took 1.6 seconds.
- **Unwanted permissions.** The page asks the browser for nothing beyond showing text: no full screen, no screen lock, no storage, no clipboard. `npm test` checks the script for them.
- **Changed dependencies.** The page has none. The test tool (Playwright) is pinned to an exact version with an integrity hash in `package-lock.json`, and the GitHub workflow pins its actions to commit SHAs, with read-only permissions.

## What it can't protect against

- **Anyone who can see the screen.** Showing text is the point. Don't show what others shouldn't read.
- **The device's keyboard.** On phones, the on-screen keyboard (especially a third-party one) may learn from or send what you type. The page's `spellcheck` and `autocomplete` settings don't reach it.
- **The browser and everything with power over it:** extensions, screen recorders, a compromised computer, or a browser's crash recovery keeping open pages.
- **A changed copy.** Someone could host a modified `index.html`. When releases are published, compare the file's SHA-256 fingerprint with the published one.
- **Framing.** A web page can't forbid other sites from showing it inside a frame without a server header (`frame-ancestors`), which GitHub Pages doesn't send. A framing site could only show text, as the page has no actions worth tricking someone into.

## Reporting a problem

Please report security problems privately. On GitHub, open this repository's **Security** tab and choose **Report a vulnerability**. If that option isn't there, open an issue asking for a private contact, and leave out the details of the problem.
