"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
const saveStart = source.indexOf("function saveDraft() {");
const restoreStart = source.indexOf("function restoreDraft(code) {", saveStart);
const restoreEnd = source.indexOf("\n// ---------- the typing flag ----------", restoreStart);
assert(saveStart >= 0 && restoreStart > saveStart && restoreEnd > restoreStart, "draft persistence functions exist");
const saveCode = source.slice(saveStart, restoreStart);
const restoreCode = source.slice(restoreStart, restoreEnd);
const statusStart = source.indexOf("let draftSaveStatusTimer = null;");
const statusEnd = source.indexOf("\nfunction saveDraft()", statusStart);
assert(statusStart >= 0 && statusEnd > statusStart, "draft failure status helper exists");
const statusCode = source.slice(statusStart, statusEnd);

const values = new Map();
const pending = new Map();
let nextTimer = 1;
const status = {
  textContent: "",
  hidden: true,
  classList: { add() { status.hidden = true; }, remove() { status.hidden = false; } },
};
const context = {
  activeChatCode: "fixture",
  draftInput: { value: "unfinished message" },
  draftCount: { textContent: "", classList: { toggle() {} } },
  draftSaveStatus: status,
  draftStorageKey: (code) => "draft-" + code,
  safeStorageGet: (key) => values.get(key) || null,
  localStorage: {
    setItem(key, value) { values.set(key, String(value)); },
    getItem(key) { return values.has(key) ? values.get(key) : null; },
  },
  autosizeDraft() {},
  showDraftSaveStatus(message, delay) {
    if (!message) { status.textContent = ""; status.classList.add("hidden"); return; }
    const id = nextTimer++;
    pending.set(id, { message, delay });
  },
  setTimeout(callback, delay) { const id = nextTimer++; pending.set(id, { callback, delay }); return id; },
  clearTimeout(id) { pending.delete(id); },
};
vm.createContext(context);
vm.runInContext(statusCode, context);
vm.runInContext(saveCode, context);
vm.runInContext(restoreCode, context);

context.saveDraft();
assert.equal(values.get("draft-fixture"), "unfinished message", "typing still saves automatically");
assert.equal(pending.size, 0, "successful automatic saves schedule no notice");
context.draftInput.value = "";
context.restoreDraft("fixture");
assert.equal(context.draftInput.value, "unfinished message", "saved draft is restored silently");
assert.equal(pending.size, 0, "restoring a draft schedules no success notice");

context.localStorage.setItem = () => { throw new Error("storage blocked"); };
context.saveDraft();
assert.equal(pending.size, 1, "storage failure still schedules a visible failure message");
const failureId = pending.keys().next().value;
const failure = pending.get(failureId);
assert.equal(failure.delay, 600, "storage failure uses the existing brief feedback delay");
context.localStorage.setItem = (key, value) => values.set(key, String(value));
context.saveDraft();
assert.equal(pending.size, 0, "later successful save cancels the pending failure notice");
assert.equal(status.textContent, "", "successful save stays silent");

context.localStorage.setItem = () => { throw new Error("storage blocked"); };
context.saveDraft();
const shownFailure = pending.values().next().value;
pending.clear();
shownFailure.callback();
assert.equal(status.textContent, "Draft could not be saved on this device.", "storage failure remains visible to the user");
context.localStorage.setItem = (key, value) => values.set(key, String(value));
context.saveDraft();
assert.equal(status.textContent, "", "later successful save clears a displayed failure");
assert.equal(status.hidden, true, "cleared failure hides its status element");

context.localStorage.setItem = () => { throw new Error("storage blocked"); };
context.saveDraft();
const restoreAfterFailure = pending.values().next().value;
pending.clear();
restoreAfterFailure.callback();
context.restoreDraft("fixture");
assert.equal(context.draftInput.value, values.get("draft-fixture"), "later successful restore recovers the saved draft");
assert.equal(status.textContent, "", "successful restore clears an earlier save failure");

context.localStorage.getItem = () => { throw new Error("storage read blocked"); };
context.restoreDraft("fixture");
const blockedRead = pending.values().next().value;
assert.equal(blockedRead.delay, 500, "blocked restore read schedules the existing storage error feedback");
pending.clear();
blockedRead.callback();
assert.equal(status.textContent, "Draft storage is unavailable on this device.", "blocked restore read reports the storage failure");

console.log("PASS: automatic draft storage and recovery remain silent");
console.log("PASS: successful save and restore clear stale storage failure notices");
console.log("PASS: save and restore storage failures remain visible");
