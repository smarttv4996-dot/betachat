"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
const end = source.indexOf("\n\n// ---------- helpers ----------");
assert(end > 0, "early appearance bootstrap exists");
const bootstrap = source.slice(0, end);

function runBootstrap(storage) {
  const attributes = new Map();
  const styleValues = new Map();
  const root = {
    setAttribute: (key, value) => attributes.set(key, value),
    getAttribute: (key) => attributes.get(key) || null,
    hasAttribute: (key) => attributes.has(key),
    style: { setProperty: (key, value) => styleValues.set(key, value) },
  };
  const context = {
    localStorage: storage,
    document: { documentElement: root },
    window: {},
    Date,
    String,
    Math,
    parseInt,
  };
  vm.runInNewContext(bootstrap, context, { filename: "app.js appearance bootstrap" });
  return { attributes, styleValues, firstRun: context.window.__betachatStyleFirstRun };
}

const blocked = runBootstrap({ getItem() { throw new Error("SecurityError"); } });
assert.equal(blocked.attributes.get("data-theme"), "dark");
assert.equal(blocked.attributes.get("data-style"), "native");
assert.equal(blocked.attributes.has("data-skin"), false);
assert.equal(blocked.firstRun, true);

const values = new Map([
  ["betachat-theme", "light"],
  ["betachat-style", "native"],
  ["betachat-skin", "birthday"],
]);
const saved = runBootstrap({ getItem(key) { return values.get(key) || null; } });
assert.equal(saved.attributes.get("data-theme"), "light");
assert.equal(saved.attributes.get("data-style"), "native");
assert.equal(saved.attributes.get("data-skin"), "birthday");
assert.equal(saved.firstRun, true, "missing first-run preference preserves existing welcome behavior");

console.log("PASS: blocked localStorage falls back without aborting appearance bootstrap");
console.log("PASS: saved appearance preferences remain effective");
