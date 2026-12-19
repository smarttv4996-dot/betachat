"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "css", "theme.css"), "utf8");
const app = fs.readFileSync(path.join(root, "js", "app.js"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");

assert.equal(packageJson.version, "132.0.0", "package version is v132");
assert.match(sw, /const CACHE_NAME = "betachat-shell-v132"/, "service worker cache is v132");
assert.match(app, /diagSet\("owner-diag-version", "v132 \("/, "owner diagnostics display v132");
assert.match(readme, /\| \*\*Source snapshot\*\* \| v132 · 18 December 2026 \|/, "README snapshot is v132");

assert.match(html, /<form id="auth-pane-signup"[^>]*novalidate>/, "signup controls use a semantic form and custom validation");
for (const [id, label] of [["signup-username", "Username"], ["signup-email", "Email address"], ["signup-password", "Password"]]) {
  assert.match(html, new RegExp(`<label for="${id}">${label}</label>`), `${id} has a visible associated label`);
  assert.match(html, new RegExp(`id="${id}"[^>]*aria-describedby="${id}-help ${id}-error"`), `${id} points to both helper text and its inline error`);
  assert.match(html, new RegExp(`id="${id}-error" class="signup-field-error" aria-live="polite"`), `${id} has a polite inline error region`);
}
assert.match(html, /id="signup-error"[^>]*role="alert"[^>]*aria-live="polite"/, "signup errors are announced accessibly");
assert.match(html, /id="signup-btn"[^>]*type="submit"/, "create account is a form submit control");
assert.match(app, /authPaneSignup\.addEventListener\("submit", \(event\) => \{ event\.preventDefault\(\); doSignUp\(\); \}\)/, "keyboard and button submissions use the existing account-creation flow");
assert.match(app, /signinUsername\.addEventListener\("keydown", \(e\) => \{ if \(e\.key === "Enter"\) doSignIn\(\); \}\)/, "username Enter submits sign in");
assert.match(app, /signinUsername\.addEventListener\("input", \(\) => clearFormFieldError\(signinError, signinUsername, \[signinUsername, signinPassword\]\)\)/, "editing the sign-in username clears only its shared error state");
assert.match(app, /signinPassword\.addEventListener\("input", \(\) => clearFormFieldError\(signinError, signinPassword, \[signinUsername, signinPassword\]\)\)/, "editing the sign-in password clears only its shared error state");
assert.match(app, /forgotUsername\.addEventListener\("input", \(\) => clearFormFieldError\(forgotError, forgotUsername\)\)/, "editing the reset username clears its invalid state");
assert.match(app, /googleUsername\.addEventListener\("input", \(\) => clearFormFieldError\(googleUsernameError, googleUsername\)\)/, "editing the Google username clears its invalid state");
assert.match(app, /function doSignIn\(\) \{[\s\S]*?beginAuthRequest\(\);[\s\S]*?\.finally\(finishAuthRequest\)/, "email sign-in keeps controls locked until the auth request and restoration settle");
assert.match(app, /function doGoogleSignIn\(\) \{[\s\S]*?beginAuthRequest\(\);[\s\S]*?\.finally\(finishAuthRequest\)/, "Google sign-in keeps controls locked until the auth request and restoration settle");
assert.match(app, /authFlowInProgress = true;\s*syncAuthControlState\(\);[\s\S]*?authFlowInProgress = false;\s*syncAuthControlState\(\);/, "account creation locks both competing sign-in flows until it settles");
assert.match(app, /\.finally\(finishAuthRequest\)/, "email and Google sign-in remain locked until account restoration completes");
assert.match(app, /\.finally\(\(\) => \{\s*if \(epoch === authSessionEpoch\) finishAuthRestoration\(user\);\s*\}\)/, "auth restoration releases controls only for the active session");
const authControlSource = app.slice(app.indexOf("function syncAuthControlState()"), app.indexOf("const avatarMe = el(", app.indexOf("function syncAuthControlState()")));
const authControlContext = {
  authFlowInProgress: false,
  authRequestInProgress: false,
  authRestorationInProgress: false,
  authRestoredUid: null,
  signinBtn: { disabled: false },
  signupBtn: { disabled: false },
  googleSigninBtn: { disabled: false },
  firebase: { auth: () => ({ currentUser: null }) },
};
vm.runInNewContext(authControlSource, authControlContext);
const authControlsLocked = () => [authControlContext.signinBtn, authControlContext.signupBtn, authControlContext.googleSigninBtn].every((button) => button.disabled);
authControlContext.beginAuthRequest();
assert.equal(authControlsLocked(), true, "starting auth disables every competing control");
const restoredUser = { uid: "test-user" };
authControlContext.firebase.auth = () => ({ currentUser: restoredUser });
authControlContext.finishAuthRequest();
assert.equal(authControlsLocked(), true, "controls stay disabled after provider success while restoration is pending");
authControlContext.finishAuthRestoration(restoredUser);
assert.equal(authControlsLocked(), false, "controls unlock after the active user's account restoration finishes");
authControlContext.beginAuthRequest();
authControlContext.firebase.auth = () => ({ currentUser: null });
authControlContext.finishAuthRequest();
assert.equal(authControlsLocked(), false, "failed or cancelled auth requests release controls");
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
