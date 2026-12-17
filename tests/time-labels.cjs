"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
const labelStart = source.indexOf("let timeLabelCache = new Map(), calendarDayCache = { at: 0, key: \"\" };");
const labelEnd = source.indexOf("\n// Was: one <div>", labelStart);
assert(labelStart >= 0 && labelEnd > labelStart, "message time-label implementation exists");
const timestampStart = source.indexOf("function messageTimestampMs(message) {");
const timestampEnd = source.indexOf("\n\n// First http(s) URL", timestampStart);
assert(timestampStart >= 0 && timestampEnd > timestampStart, "timestamp ordering/label helpers exist");

const now = new Date(2026, 11, 16, 12, 0, 0, 0);
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [now.getTime()])); }
  static now() { return now.getTime(); }
}
const context = { Date: FixedDate, Number, Math, Map };
vm.createContext(context);
assert(source.indexOf("function validTimestampMs(value) {", labelStart) < labelEnd, "timestamp validator exists in the time-label block");
vm.runInContext(source.slice(labelStart, labelEnd) + "\n" + source.slice(timestampStart, timestampEnd), context);

const yesterday = new Date(2026, 11, 15, 9, 30).getTime();
const threeDaysAgo = new Date(2026, 11, 13, 9, 30).getTime();
const lastYear = new Date(2025, 10, 9, 9, 30).getTime();
assert.equal(context.timeLabel(yesterday), "Yesterday");
assert.equal(context.timeLabel(threeDaysAgo), new Date(threeDaysAgo).toLocaleDateString([], { weekday: "short" }));
assert.equal(context.timeLabel(lastYear), new Date(lastYear).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }));
assert.equal(context.timeLabel(undefined), "Date unavailable");
assert.equal(context.timeLabel(true), "Date unavailable");
assert.equal(context.timeLabel([yesterday]), "Date unavailable");
assert.equal(context.dateDividerLabel(NaN), "Date unavailable");
assert.equal(context.dateDividerLabel(false), "Date unavailable");
assert.equal(context.messageTimestampMs({ ts: "not-a-timestamp" }), 0);
assert.equal(context.messageTimestampMs({ ts: true }), 0);
assert.equal(context.messageTimestampMs({ ts: [yesterday] }), 0);
assert.equal(context.messageTimestampMs({}), 0);
assert.equal(context.messageTimestampMs({ ts: 100 }), 100);

console.log("PASS: message times distinguish yesterday, recent weekdays, and earlier years");
console.log("PASS: missing or invalid timestamps get stable labels and deterministic oldest-first ordering");
