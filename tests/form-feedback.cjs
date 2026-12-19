"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
const ui = fs.readFileSync(path.join(root, "js/ui.js"), "utf8");
const css = fs.readFileSync(path.join(root, "css/theme.css"), "utf8");
let checks = 0;
function check(fn) { fn(); checks++; }

for (const tag of html.matchAll(/<(input|textarea|select)\b[^>]*>/g)) {
  if (/type="(?:file|hidden)"/.test(tag[0])) continue;
  const id = /\bid="([^"]+)"/.exec(tag[0]);
  const before = html.slice(0, tag.index);
  const wrappingLabel = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
  check(() => assert.ok(/aria-label(?:ledby)?="[^"]+"/.test(tag[0]) ||
    (id && html.includes(`for="${id[1]}"`)) || wrappingLabel, `named control: ${tag[0]}`));
}
for (const tag of html.matchAll(/<div\b[^>]*class="(?:error|form-error|input-error)(?: [^"]*)?"[^>]*>/g)) {
  check(() => assert.match(tag[0], /aria-live="polite"/, `announced feedback: ${tag[0]}`));
}
check(() => assert.match(html, /id="avatar-me"[^>]*role="button"[^>]*tabindex="0"[^>]*aria-label="Edit profile"/));
check(() => assert.match(html, /class="modal" role="dialog" aria-label="New chat"/));
for (const name of ["all", "dm", "group", "unread", "stories"]) {
  const tag = html.match(new RegExp(`<button[^>]*id="chat-filter-${name}"[^>]*>`))[0];
  const panelId = name === "stories" ? "stories-bar" : "chat-list";
  const panel = html.match(new RegExp(`<[^>]+id="${panelId}"[^>]*>`))[0];
  check(() => assert.ok(tag.includes(`aria-controls="${panelId}"`) &&
    (name === "stories" ? panel.includes('role="region"') && panel.includes('aria-label="Stories"') : panel.includes('role="tabpanel"') &&
      (name === "all" ? panel.includes('aria-labelledby="chat-filter-all"') : true)), `${name} filter has a valid panel relationship`));
  check(() => assert.ok(tag.includes(`tabindex="${name === "all" ? "0" : "-1"}"`)));
}
check(() => assert.match(html, /id="stories-bar"[^>]*role="region"[^>]*aria-label="Stories"/, "stories remain available as a named region outside the Stories tab"));
const initialStoriesSync = ui.slice(ui.indexOf("  function currentFilter()"), ui.indexOf("  // The Unread chip"));
const initialStoriesPanel = { attrs: { role: "region", "aria-label": "Stories" }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
vm.runInNewContext(initialStoriesSync, { sidebar: { dataset: {} }, storiesBar: initialStoriesPanel });
check(() => { assert.equal(initialStoriesPanel.attrs.role, "region"); assert.equal(initialStoriesPanel.attrs["aria-label"], "Stories"); assert.equal(initialStoriesPanel.attrs["aria-labelledby"], undefined); });

// Run the actual helper and keyboard handlers, not a rewritten implementation.
function makeField() { return { attrs: {}, handlers: {}, focus() { this.focused = true; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, getAttribute(k) { return this.attrs[k] || null; }, addEventListener(k, fn) { this.handlers[k] = fn; } }; }
const field = makeField();
const peerField = makeField();
const error = { textContent: "" };
const helper = app.slice(app.indexOf("function showFormFieldError("), app.indexOf("// ---------- forgot password ----------"));
check(() => assert.ok(helper.startsWith("function showFormFieldError("), "helper exists"));
const signinUsernameField = makeField(), signinPasswordField = makeField();
const forgotUsernameField = makeField(), googleUsernameField = makeField();
const helperContext = {
  document: { querySelectorAll: () => [] },
  signinUsername: signinUsernameField,
  signinPassword: signinPasswordField,
  signinError: { textContent: "" },
  forgotUsername: forgotUsernameField,
  forgotError: { textContent: "" },
  googleUsername: googleUsernameField,
  googleUsernameError: { textContent: "" },
  clearFormFieldError() {},
};
vm.runInNewContext(helper, helperContext);
check(() => {
  helperContext.showFormFieldError(error, field, "Required");
  assert.equal(error.textContent, "Required");
  assert.equal(field.attrs["aria-invalid"], "true");
  assert.equal(field.focused, true);
  helperContext.showFormFieldError(error, peerField, "Also required");
  helperContext.clearFormFieldError(error, field, [field, peerField]);
  assert.equal(error.textContent, "Also required", "editing one member keeps shared feedback while another member remains invalid");
  assert.equal(peerField.attrs["aria-invalid"], "true", "editing one member does not clear its peer's invalid state");
  helperContext.resetFormFieldGroup(error, [field, peerField]);
  assert.equal(error.textContent, "");
  assert.equal(field.attrs["aria-invalid"], undefined);
  assert.equal(peerField.attrs["aria-invalid"], undefined, "group reset clears every stale invalid state");
});
check(() => {
  helperContext.showFormFieldError(helperContext.signinError, signinUsernameField, "Enter your username.");
  helperContext.signinUsername.handlers.input();
  assert.equal(signinUsernameField.attrs["aria-invalid"], undefined, "editing sign-in username clears its invalid state");
  assert.equal(helperContext.signinError.textContent, "", "editing the only invalid sign-in field clears shared feedback");
});
check(() => assert.match(app, /function switchAuthTab\(mode\)[\s\S]*?resetFormFieldGroup\(signinError, \[signinUsername, signinPassword\]\)/, "auth tab changes reset invalid state"));
check(() => assert.match(app, /function openProfileModal\(\) \{\s*resetFormFieldGroup\(profileError, \[profileNameInput, profileStatusInput, profileBioInput, profileBirthdayMonth, profileBirthdayDay\]\)/, "opening the profile editor resets stale invalid state"));
check(() => assert.match(app, /function switchTab\(mode\) \{\s*resetFormFieldGroup\(createError[\s\S]*?resetFormFieldGroup\(dmError/, "new-chat tab changes reset each field group"));
check(() => assert.match(ui, /chatList\.setAttribute\("aria-labelledby", `chat-filter-\$\{name === "stories" \? "all" : name\}`\)/, "conversation tab panel label follows its active tab"));
const avatarHandlers = {};
let opened = 0;
vm.runInNewContext(app.slice(app.indexOf('avatarMe.addEventListener("click"'), app.indexOf('editProfileBtn.addEventListener("click"')), {
  avatarMe: { addEventListener: (type, fn) => { avatarHandlers[type] = fn; } },
  openProfileModal: () => { opened++; }
});
check(() => {
  for (const key of ["Enter", " ", "Escape"]) {
    let prevented = false;
    avatarHandlers.keydown({ key, preventDefault() { prevented = true; } });
    assert.equal(prevented, key !== "Escape");
  }
  avatarHandlers.click();
  assert.equal(opened, 3, "Enter, Space and pointer activate once each");
});

const chips = ["all", "dm", "group", "unread", "stories"].map((name) => ({
  id: `chat-filter-${name}`, dataset: { filter: name }, attrs: {}, handlers: {},
  classList: { toggle() {} }, setAttribute(k, v) { this.attrs[k] = v; },
  addEventListener(k, fn) { this.handlers[k] = fn; }, focus() { this.focused = true; }
}));
const panel = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
const storiesPanel = { attrs: { role: "region", "aria-label": "Stories" }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
const context = { chips, sidebar: { dataset: {} }, chatList: panel, storiesBar: storiesPanel,
  updateFilterEmpty() {}, syncNav() {} };
vm.runInNewContext(initialStoriesSync + ui.slice(ui.indexOf("  function setFilter("), ui.indexOf("  function updateFilterEmpty(")) +
  ui.slice(ui.indexOf("  chips.forEach((c) => {\n    c.addEventListener"), ui.indexOf("  new MutationObserver(updateFilterEmpty)")), context);
function key(index, keyName, expected) {
  check(() => {
    let prevented = false;
    chips[index].handlers.keydown({ key: keyName, preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(context.sidebar.dataset.filter, chips[expected].dataset.filter);
    assert.equal(chips.filter((c) => c.tabIndex === 0).length, 1);
    assert.equal(chips[expected].attrs["aria-selected"], "true");
    assert.equal(storiesPanel.attrs.role, expected === 4 ? "tabpanel" : "region");
    assert.equal(storiesPanel.attrs["aria-labelledby"], expected === 4 ? "chat-filter-stories" : undefined);
    assert.equal(storiesPanel.attrs["aria-label"], expected === 4 ? undefined : "Stories");
    assert.equal(chips[expected].focused, true);
  });
}
key(0, "ArrowLeft", 4); key(4, "ArrowRight", 0); key(0, "End", 4); key(4, "Home", 0);
check(() => { chips[4].handlers.click(); assert.equal(storiesPanel.attrs.role, "tabpanel"); assert.equal(storiesPanel.attrs["aria-labelledby"], "chat-filter-stories"); });
check(() => { chips[2].handlers.click(); assert.equal(context.sidebar.dataset.filter, "group"); assert.equal(chips[2].tabIndex, 0); assert.equal(storiesPanel.attrs.role, "region"); assert.equal(storiesPanel.attrs["aria-label"], "Stories"); });

const birthdayHandler = app.slice(app.indexOf("function clearResolvedBirthdayDayError()"), app.indexOf("const MONTH_NAMES", app.indexOf("function clearResolvedBirthdayDayError()")));
const birthdayMonth = makeField(), birthdayDay = makeField();
birthdayMonth.value = "02"; birthdayDay.value = "29";
const birthdayError = { textContent: "That month doesn't have that many days." };
const birthdayContext = { profileBirthdayMonth: birthdayMonth, profileBirthdayDay: birthdayDay, profileError: birthdayError,
  profileNameInput: makeField(), profileStatusInput: makeField(), profileBioInput: makeField(), daysInMonth(m) { return [31, 29, 31, 30][m - 1] || 31; },
  signinUsername: makeField(), signinPassword: makeField(), signinError: { textContent: "" },
  forgotUsername: makeField(), forgotError: { textContent: "" }, googleUsername: makeField(), googleUsernameError: { textContent: "" },
  clearFormFieldError: helperContext.clearFormFieldError };
vm.runInNewContext(helper + birthdayHandler, birthdayContext);
check(() => {
  birthdayDay.setAttribute("aria-invalid", "true");
  birthdayMonth.handlers.change();
  assert.equal(birthdayDay.attrs["aria-invalid"], undefined, "valid day clears resolved invalid state");
  assert.equal(birthdayError.textContent, "", "valid day clears the shared profile error");
});
check(() => {
  birthdayMonth.value = "04"; birthdayDay.value = "31";
  birthdayDay.setAttribute("aria-invalid", "true"); birthdayError.textContent = "That month doesn't have that many days.";
  birthdayMonth.handlers.change();
  assert.equal(birthdayDay.attrs["aria-invalid"], "true", "day invalidity remains when the selected month still cannot contain it");
  assert.equal(birthdayError.textContent, "That month doesn't have that many days.");
});
check(() => assert.match(app, /poll-option-input" aria-label="Option \$\{n\}"/));
check(() => assert.match(css, /forced-colors: active[\s\S]*?outline: 3px solid Highlight !important/));
check(() => assert.match(css, /html\[data-theme\]\[data-skin="love"\][\s\S]*?outline: 3px solid/));
console.log(`PASS: form-feedback → ${checks} assertions (names, live regions, validation, avatar, filters, focus CSS)`);
