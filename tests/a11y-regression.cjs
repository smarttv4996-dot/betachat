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
const rowHandlerStart = app.indexOf('    row.addEventListener("keydown", (event) => {');
const rowHandlerEnd = app.indexOf("\n    });", rowHandlerStart);
assert(rowHandlerStart >= 0 && rowHandlerEnd > rowHandlerStart, "chat row keyboard handler exists");
const rowKeyboardHandler = app.slice(rowHandlerStart, rowHandlerEnd + "\n    });".length).trim();
const draftStart = app.indexOf("function draftStorageKey(code) {");
const draftEnd = app.indexOf("\n// ---------- the typing flag ----------", draftStart);
assert(draftStart >= 0 && draftEnd > draftStart, "draft persistence source block exists");
const draftPersistence = app.slice(draftStart, draftEnd);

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
      Object.defineProperty(window, "localStorage", { configurable: true, value: {
        getItem: (key) => values.get(key) || "",
        setItem: (key, value) => { if (failWrites) throw new Error("storage blocked"); values.set(key, String(value)); },
        removeItem: (key) => values.delete(key),
        set fail(value) { failWrites = value; },
      } });
      window.activeChatCode = "fixture";
      window.myKey = () => "test-user";
      window.draftInput = document.querySelector("#draft-input");
      window.draftCount = document.querySelector("#draft-count");
      window.draftSaveStatus = document.querySelector("#draft-save-status");
      window.autosizeDraft = () => {};
    });
    await page.addScriptTag({ content: draftPersistence });
    await page.locator("#draft-input").fill("unfinished message");
    await page.evaluate(() => saveDraft());
    await page.waitForFunction(() => document.querySelector("#draft-save-status").textContent === "Draft saved on this device.");
    await page.evaluate(() => { draftInput.value = ""; restoreDraft("fixture"); });
    await page.waitForFunction(() => document.querySelector("#draft-save-status").textContent === "Draft restored from this device.");
    assert.equal(await page.locator("#draft-input").inputValue(), "unfinished message", "stored draft is restored");
    await page.evaluate(() => { localStorage.fail = true; draftInput.value = "cannot persist"; saveDraft(); });
    await page.waitForFunction(() => document.querySelector("#draft-save-status").textContent === "Draft could not be saved on this device.");

    console.log("PASS: nested Escape order and focus restoration");
    console.log("PASS: Friends Escape dismissal");
    console.log("PASS: chat row role, tab stop, Enter and Space source/behavior checks");
    console.log("PASS: draft saved, restored, and storage failure feedback");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
