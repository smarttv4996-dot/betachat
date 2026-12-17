"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
const modalStart = app.indexOf("(function setupModalAccessibility() {");
const modalEnd = app.indexOf("\n})();", modalStart);
assert(modalStart >= 0 && modalEnd > modalStart, "modal accessibility source block exists");
const modalAccessibility = app.slice(modalStart, modalEnd + "\n})();".length);
const rowHandlerStart = app.indexOf('        row.addEventListener("keydown", (event) => {');
const rowHandlerEnd = app.indexOf("\n        });", rowHandlerStart);
assert(rowHandlerStart >= 0 && rowHandlerEnd > rowHandlerStart, "chat row keyboard handler exists");
const rowKeyboardHandler = app.slice(rowHandlerStart, rowHandlerEnd + "\n        });".length).trim();
const draftStart = app.indexOf("function draftStorageKey(code) {");
const draftEnd = app.indexOf("\n// ---------- the typing flag ----------", draftStart);
assert(draftStart >= 0 && draftEnd > draftStart, "draft persistence source block exists");
const draftPersistence = app.slice(draftStart, draftEnd);
const pushStart = app.indexOf("function pushMessage(");
const pushEnd = app.indexOf("\n// Photo message:", pushStart);
assert(pushStart >= 0 && pushEnd > pushStart, "message send handler exists");
const pushMessage = app.slice(pushStart, pushEnd);
const mediaClearStart = app.indexOf("function clearDraftIfSameChat(code, snapshot) {");
const mediaClearEnd = app.indexOf("\nfunction sendImageFile(", mediaClearStart);
assert(mediaClearStart >= 0 && mediaClearEnd > mediaClearStart, "media draft clear guard exists");
const mediaDraftClear = app.slice(mediaClearStart, mediaClearEnd);

assert.match(app, /row\.setAttribute\("role", "button"\)/, "chat rows expose button role");
assert.match(app, /row\.tabIndex = 0/, "chat rows are keyboard focusable");
assert.match(app, /event\.key !== "Enter" && event\.key !== " "/, "chat rows handle Enter and Space");

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><button id="settings-trigger">Settings</button>
      <section id="modal-sidebar-menu-backdrop" class="modal-backdrop hidden"><div class="modal"><button id="sidebar-menu-close-btn">Close settings</button><button id="accent-open">Accent</button></div></section>
      <section id="modal-accent-backdrop" class="modal-backdrop hidden"><div class="modal"><button id="accent-close-btn" aria-label="Close">Close</button></div></section>
      <section id="modal-friends-backdrop" class="modal-backdrop hidden"><div class="modal"><input id="friend-add-input"><button id="friends-close-btn">Close</button></div></section>`);
    await page.addScriptTag({ content: modalAccessibility });
    await page.evaluate(() => {
      document.querySelector("#settings-trigger").addEventListener("click", () => document.querySelector("#modal-sidebar-menu-backdrop").classList.remove("hidden"));
      document.querySelector("#accent-open").addEventListener("click", () => document.querySelector("#modal-accent-backdrop").classList.remove("hidden"));
      document.querySelector("#sidebar-menu-close-btn").addEventListener("click", () => document.querySelector("#modal-sidebar-menu-backdrop").classList.add("hidden"));
      document.querySelector("#accent-close-btn").addEventListener("click", () => document.querySelector("#modal-accent-backdrop").classList.add("hidden"));
      document.querySelector("#friends-close-btn").addEventListener("click", () => document.querySelector("#modal-friends-backdrop").classList.add("hidden"));
    });

    const settings = page.locator("#modal-sidebar-menu-backdrop");
    const nested = page.locator("#modal-accent-backdrop");
    const friends = page.locator("#modal-friends-backdrop");

    await page.locator("#settings-trigger").click();
    await page.locator("#accent-open").focus();
    await page.locator("#accent-open").click();
    await page.keyboard.press("Escape");
    assert.equal(await nested.evaluate((e) => e.classList.contains("hidden")), true, "Escape closes topmost nested modal");
    assert.equal(await settings.evaluate((e) => e.classList.contains("hidden")), false, "Escape preserves parent sheet");
    assert.equal(await page.evaluate(() => document.activeElement.id), "accent-open", "nested close restores focus to opener");
    await page.keyboard.press("Escape");
    assert.equal(await settings.evaluate((e) => e.classList.contains("hidden")), true, "Escape closes parent sheet");
    assert.equal(await page.evaluate(() => document.activeElement.id), "settings-trigger", "parent close restores focus to original trigger");

    await friends.evaluate((e) => e.classList.remove("hidden"));
    await page.keyboard.press("Escape");
    assert.equal(await friends.evaluate((e) => e.classList.contains("hidden")), true, "Escape closes Friends dialog");

    await page.setContent('<button id="before">Before</button><div id="row" role="button" tabindex="0" aria-label="Open chat: Example">Example</div><button id="after">After</button>');
    await page.locator("#row").focus();
    assert.equal(await page.evaluate(() => document.activeElement.id), "row", "chat row can receive keyboard focus");
    await page.evaluate((handlerSource) => {
      const row = document.querySelector("#row");
      window.rowActivations = 0;
      row.addEventListener("click", () => { window.rowActivations += 1; });
      new Function("row", "activateRow", handlerSource)(row, () => row.click());
    }, rowKeyboardHandler);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    assert.equal(await page.evaluate(() => window.rowActivations), 2, "Enter and Space each activate chat row once");

    await page.setContent('<textarea id="draft-input"></textarea><span id="draft-count" class="hidden"></span><div id="draft-save-status" class="hidden" aria-live="polite" aria-atomic="true"></div>');
    await page.evaluate(() => {
      const values = new Map();
      let failWrites = false;
      let failReads = false;
      let failRemoves = false;
      Object.defineProperty(window, "localStorage", { configurable: true, value: {
        getItem: (key) => { if (failReads) throw new Error("storage read blocked"); return values.has(key) ? values.get(key) : null; },
        setItem: (key, value) => { if (failWrites) throw new Error("storage blocked"); values.set(key, String(value)); },
        removeItem: (key) => { if (failRemoves) throw new Error("storage remove blocked"); values.delete(key); },
        set fail(value) { failWrites = value; },
        set failReads(value) { failReads = value; },
        set failRemoves(value) { failRemoves = value; },
      } });
      window.activeChatCode = "fixture";
      window.myKey = () => "test-user";
      window.draftInput = document.querySelector("#draft-input");
      window.draftCount = document.querySelector("#draft-count");
      window.draftSaveStatus = document.querySelector("#draft-save-status");
      window.autosizeDraft = () => {};
      window.activeChatCode = "fixture";
    });
    await page.addScriptTag({ content: draftPersistence });
    await page.addScriptTag({ content: mediaDraftClear });
    await page.locator("#draft-input").fill("unfinished message");
    await page.evaluate(() => saveDraft());
    assert.equal(await page.evaluate(() => localStorage.getItem(draftStorageKey("fixture"))), "unfinished message", "draft is stored automatically without a success notice");
    assert.equal(await page.locator("#draft-save-status").textContent(), "", "automatic save remains silent");
    await page.evaluate(() => { draftInput.value = ""; restoreDraft("fixture"); });
    assert.equal(await page.locator("#draft-input").inputValue(), "unfinished message", "stored draft is restored");
    await page.evaluate(() => { localStorage.fail = true; draftInput.value = "cannot persist"; saveDraft(); });
    await page.waitForFunction(() => document.querySelector("#draft-save-status").textContent === "Draft could not be saved on this device.");

    await page.evaluate(() => { localStorage.fail = false; draftInput.value = "message being sent"; markDraftChanged("fixture"); saveDraft(); });
    const inFlightDraft = await page.evaluate(() => captureDraftSnapshot("fixture"));
    const keptNewDraft = await page.evaluate((snapshot) => {
      draftInput.value = "new draft typed during send";
      markDraftChanged("fixture");
      saveDraft();
      clearDraftIfSameChat("fixture", snapshot);
      return clearSentDraft("fixture", snapshot);
    }, inFlightDraft);
    assert.equal(keptNewDraft, false, "an older send cannot clear a newer draft revision");
    assert.equal(await page.evaluate(() => localStorage.getItem(draftStorageKey("fixture"))), "new draft typed during send");
    assert.equal(await page.locator("#draft-input").inputValue(), "new draft typed during send", "new draft remains in the composer");

    const currentDraft = await page.evaluate(() => captureDraftSnapshot("fixture"));
    const clearedCurrentDraft = await page.evaluate((snapshot) => clearSentDraft("fixture", snapshot), currentDraft);
    assert.equal(clearedCurrentDraft, true, "a successful send clears the draft revision it consumed");
    assert.equal(await page.evaluate(() => localStorage.getItem(draftStorageKey("fixture"))), null);
    assert.match(pushMessage, /if \(msg\.text\) clearSentDraft\(code, draftSnapshot\)/, "send success uses revision-guarded draft cleanup");
    assert.match(app, /pushMessage\(\{ text \}, undefined, undefined, draftSnapshot\)/, "send handler passes its consumed draft revision");

    await page.setContent('<textarea id="draft-input"></textarea><span id="draft-count" class="hidden"></span><div id="draft-save-status" class="hidden" aria-live="polite" aria-atomic="true"></div>');
    await page.evaluate(() => {
      const values = new Map();
      window.values = values;
      window.pendingWrites = [];
      Object.defineProperty(window, "localStorage", { configurable: true, value: {
        getItem: (key) => { if (window.failStorageReads) throw new Error("storage read blocked"); return values.has(key) ? values.get(key) : null; },
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: (key) => values.delete(key),
        set failReads(value) { window.failStorageReads = value; },
      } });
      window.activeChatCode = "fixture";
      window.myKey = () => "test-user";
      window.username = "Fixture";
      window.messageSenderKey = (message) => message.sender;
      window.currentGroupsCache = {};
      window.draftInput = document.querySelector("#draft-input");
      window.draftCount = document.querySelector("#draft-count");
      window.draftSaveStatus = document.querySelector("#draft-save-status");
      window.autosizeDraft = () => {};
      window.sendBtn = { disabled: false };
      window.setSendStatus = () => {};
      window.alertIfBlocked = () => false;
      window.prepareMessage = (_code, extra) => Object.assign({ sender: "test-user", clientId: "fixture-message" }, extra);
      window.outgoingMessage = false;
      window.outgoingQueue = [];
      window.failedOutgoing = [];
      window.queueOutgoing = (_code, entry) => window.outgoingQueue.push(entry);
      window.drainOutgoingQueue = () => {};
      window.updateConnectionUi = () => {};
      window.triggerPushNotification = () => {};
      window.localDayKey = () => "2026-12-16";
      window.botDmCodeFor = () => "other-chat";
      window.firstUrlIn = () => null;
      window.firebase = { database: { ServerValue: { increment: () => 1 } } };
      window.db = { ref(path) {
        if (path === "messages/fixture") return { push: () => ({ key: "fixture-message" }) };
        if (path === "messages/fixture/fixture-message") return { set: () => new Promise((resolve, reject) => { window.pendingWrites.push({ resolve, reject }); }) };
        if (path === "groups/fixture") return { update: () => Promise.resolve() };
        if (path === "stats/daily/2026-12-16/messages") return { set: () => Promise.resolve() };
        throw new Error("Unexpected database path: " + path);
      } };
    });
    await page.addScriptTag({ content: draftPersistence });
    await page.addScriptTag({ content: pushMessage });
    await page.evaluate(() => {
      draftInput.value = "message A";
      markDraftChanged("fixture");
      saveDraft();
      const snapshot = captureDraftSnapshot("fixture");
      draftInput.value = "";
      window.pendingMessageWrite = pushMessage({ text: "message A" }, undefined, undefined, snapshot);
    });
    await page.waitForFunction(() => window.pendingWrites.length === 1);
    await page.evaluate(() => {
      draftInput.value = "draft B while A sends";
      markDraftChanged("fixture");
      saveDraft();
      window.pendingWrites[0].resolve();
    });
    await page.evaluate(() => window.pendingMessageWrite);
    assert.equal(await page.evaluate(() => localStorage.getItem(draftStorageKey("fixture"))), "draft B while A sends", "actual send completion preserves a newer saved draft");
    assert.equal(await page.locator("#draft-input").inputValue(), "draft B while A sends", "actual send completion preserves the newer composer value");

    await page.evaluate(() => {
      draftInput.value = "offline message";
      markDraftChanged("fixture");
      saveDraft();
      const snapshot = captureDraftSnapshot("fixture");
      Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
      pushMessage({ text: "offline message" }, undefined, undefined, snapshot);
    });
    assert.equal(await page.evaluate(() => outgoingQueue.length), 1, "offline send is queued with its draft snapshot");
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
      localStorage.failReads = true;
      const queued = outgoingQueue.shift();
      window.pendingMessageWrite = pushMessage(undefined, queued.code, queued);
    });
    await page.waitForFunction(() => window.pendingWrites.length === 2);
    await page.evaluate(() => window.pendingWrites[1].resolve());
    await page.evaluate(() => window.pendingMessageWrite);
    assert.equal(await page.locator("#draft-input").inputValue(), "", "offline text clears after success even if localStorage cannot be read");

    await page.evaluate(() => { localStorage.failReads = false; });
    await page.evaluate(() => {
      draftInput.value = "retry this message";
      markDraftChanged("fixture");
      saveDraft();
      const snapshot = captureDraftSnapshot("fixture");
      draftInput.value = "";
      window.pendingMessageWrite = pushMessage({ text: "retry this message" }, undefined, undefined, snapshot);
    });
    await page.waitForFunction(() => window.pendingWrites.length === 3);
    await page.evaluate(() => {
      draftInput.value = "";
      markDraftChanged("fixture");
      saveDraft();
      window.pendingWrites[2].reject(new Error("temporary network failure"));
    });
    await page.evaluate(() => window.pendingMessageWrite);
    assert.equal(await page.locator("#draft-input").inputValue(), "retry this message", "failed send restores its message into the composer");
    assert.equal(await page.evaluate(() => failedOutgoing.length), 1);
    await page.evaluate(() => {
      const retry = failedOutgoing.shift();
      window.pendingMessageWrite = pushMessage(undefined, retry.code, retry);
    });
    await page.waitForFunction(() => window.pendingWrites.length === 4);
    await page.evaluate(() => window.pendingWrites[3].resolve());
    await page.evaluate(() => window.pendingMessageWrite);
    assert.equal(await page.locator("#draft-input").inputValue(), "", "successful retry clears the message it restored");
    assert.equal(await page.evaluate(() => localStorage.getItem(draftStorageKey("fixture"))), null, "successful retry clears the matching saved revision");

    await page.evaluate(() => {
      draftInput.value = "snapshot read failure message";
      markDraftChanged("fixture");
      saveDraft();
      localStorage.failReads = true;
      const snapshot = captureDraftSnapshot("fixture");
      if (snapshot.storageValueKnown) throw new Error("snapshot unexpectedly reported storage value as known");
      draftInput.value = "";
      window.pendingMessageWrite = pushMessage({ text: "snapshot read failure message" }, undefined, undefined, snapshot);
    });
    await page.waitForFunction(() => window.pendingWrites.length === 5);
    await page.evaluate(() => {
      localStorage.failReads = false;
      window.pendingWrites[4].resolve();
    });
    await page.evaluate(() => window.pendingMessageWrite);
    assert.equal(await page.evaluate(() => localStorage.getItem(draftStorageKey("fixture"))), null, "successful send clears its saved draft when snapshot-time storage read failed then recovered");
    assert.equal(await page.locator("#draft-input").inputValue(), "", "snapshot-time storage failure does not restore the sent text");

    console.log("PASS: nested Escape order and focus restoration");
    console.log("PASS: Friends Escape dismissal");
    console.log("PASS: chat row role, tab stop, Enter and Space source/behavior checks");
    console.log("PASS: automatic draft save/restore is silent and storage failure remains visible");
    console.log("PASS: sent-draft cleanup preserves a newer revision and clears the consumed revision");
    console.log("PASS: deferred message-write completion preserves a newer draft in storage and composer");
    console.log("PASS: offline send clears its composer with unavailable storage; successful retry clears its restored draft");
    console.log("PASS: send snapshot records storage-read uncertainty and clears the matching value after recovery");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
