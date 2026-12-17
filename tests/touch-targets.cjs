"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const theme = fs.readFileSync(path.join(__dirname, "..", "css", "theme.css"), "utf8");
const style = fs.readFileSync(path.join(__dirname, "..", "css", "style.css"), "utf8");

assert.match(theme, /html\[data-theme\] \.chat-filters \.chip \{ min-height: 44px; \}/, "conversation filter chips have a 44px touch height");
assert.match(style, /@media\(max-width:600px\)\{\.msg-actions\{gap:4px;padding:3px\}\.msg-action-btn\{width:40px;height:40px;min-width:40px;min-height:40px\}\}/, "phone message actions have a 40px target and spacing");
assert.match(style, /\.bot-answer-control \{ min-width: 44px; min-height: 44px; \}/, "phone Bot feedback controls have 44px targets");

console.log("PASS: conversation filters and Bot feedback meet 44px mobile target height");
console.log("PASS: message action buttons are enlarged to 40px with 4px spacing on phones");
