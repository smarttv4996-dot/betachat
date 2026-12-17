"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "css", "theme.css"), "utf8");
const app = fs.readFileSync(path.join(root, "js", "app.js"), "utf8");

assert.match(html, /<form id="auth-pane-signup"[^>]*novalidate>/, "signup controls use a semantic form and custom validation");
for (const [id, label] of [["signup-username", "Username"], ["signup-email", "Email address"], ["signup-password", "Password"]]) {
  assert.match(html, new RegExp(`<label for="${id}">${label}</label>`), `${id} has a visible associated label`);
  assert.match(html, new RegExp(`id="${id}"[^>]*aria-describedby="${id}-help ${id}-error"`), `${id} points to both helper text and its inline error`);
  assert.match(html, new RegExp(`id="${id}-error" class="signup-field-error" aria-live="polite"`), `${id} has a polite inline error region`);
}
assert.match(html, /id="signup-error"[^>]*role="alert"[^>]*aria-live="polite"/, "signup errors are announced accessibly");
assert.match(html, /id="signup-btn"[^>]*type="submit"/, "create account is a form submit control");
assert.match(app, /authPaneSignup\.addEventListener\("submit", \(event\) => \{ event\.preventDefault\(\); doSignUp\(\); \}\)/, "keyboard and button submissions use the existing account-creation flow");
assert.match(app, /setAttribute\("aria-pressed", "true"\)/, "account mode exposes its selected state");
assert.match(css, /#screen-login \.signup-field \{ display: grid; gap: 7px; min-width: 0; \}/, "signup fields use a consistent label and helper layout");
assert.match(css, /#screen-login \.signup-field \.input \{ width: 100%; min-height: 48px; margin: 0; font-size: 16px; \}/, "signup inputs meet comfortable mobile sizing");
assert.match(css, /#screen-login \.signup-field input\[aria-invalid="true"\] \{ border-color: var\(--t-danger\);/, "invalid inputs get a visible error treatment");
assert.match(css, /#screen-login\.screen\.centered \{ position: relative; overflow-x: hidden; overflow-y: auto; \}/, "auth screen can scroll vertically when the signup form is taller than the viewport");
assert.match(app, /function showSignupFieldError\(field, message\) \{[\s\S]*?field\.setAttribute\("aria-invalid", "true"\);\s*field\.focus\(\);/, "invalid submissions identify and focus the field to correct");
assert.match(app, /signupBtn\.textContent = "Creating account…"/, "account creation exposes its pending state");
// Version bump discipline without a version literal: package, README, diagnostics,
// and the service-worker cache must move together.
const webVersion = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const majorVersion = String(webVersion).split(".")[0];
assert.match(fs.readFileSync(path.join(root, "README.md"), "utf8"), new RegExp(`\\*\\*Source snapshot\\*\\* \\| v${majorVersion} ·`), `README identifies the current source version (v${majorVersion})`);
assert.match(app, new RegExp(`v${majorVersion} \\(" \\+ \\(d\\.swNamespace \\|\\| "betachat-shell-v${majorVersion}"\\) \\+ "\\)`), `owner diagnostics identify the current build (v${majorVersion})`);
assert.match(fs.readFileSync(path.join(root, "sw.js"), "utf8"), new RegExp(`const CACHE_NAME = "betachat-shell-v${majorVersion}";`), `service worker installs the shell cache namespace for v${majorVersion}`);

console.log("PASS: signup fields have visible labels, associated guidance, and announced errors");
console.log("PASS: keyboard submission, invalid-field focus, and pending state are wired");
console.log("PASS: signup controls are mobile friendly and the auth screen can scroll vertically");
