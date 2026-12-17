"use strict";

// Guards the three layout-clearance defects measured on 17 Dec 2026 with
// .proof/layout-probe.html (11 viewports x 4 skins x 2 states, 88 measurements):
//
//   1. Love skin kept an 18px .chat-list bottom reserve, so the last conversation
//      row sat 86-112px underneath the fixed bottom nav + FAB on every phone width
//      (320, 375, 414, 601, 661, 720).
//   2. In landscape (844x390, 932x430) the visible sidebar list ended 91.7px under
//      the fixed nav for every skin.
//   3. The message-action rescue was gated on max-width:900px, so a 932px-wide
//      landscape phone scrolled 14px sideways and 10 of 21 received-message
//      action bars were off-screen again.
//
// These are text-level assertions on purpose, like touch-targets.cjs: they fail
// the build if someone re-scopes the clearance to a subset of skins or narrows
// the rescue back to a width-only query.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const theme = fs.readFileSync(path.join(__dirname, "..", "css", "theme.css"), "utf8");
const style = fs.readFileSync(path.join(__dirname, "..", "css", "style.css"), "utf8");

// 1. The phone reserve must apply to every skin, including Love.
assert.match(
  theme,
  /@media \(max-width: 720px\) \{\s*html\[data-theme\] \.chat-list \{\s*padding-bottom: calc\(142px \+ env\(safe-area-inset-bottom\)\);/,
  "phone chat-list reserve is unscoped and clears the 64.7px nav + 56px FAB"
);
assert.doesNotMatch(
  theme,
  /html\[data-theme\]:not\(\[data-skin="love"\]\) \.chat-list/,
  "no skin is excluded from the chat-list clearance"
);

// 2. Landscape keeps 120px for the list and 60px for the sidebar pane that stays
//    visible next to the conversation.
assert.match(
  theme,
  /@media \(max-height: 500px\) and \(orientation: landscape\) and \(max-width: 1024px\) \{\s*html\[data-theme\] \.chat-list \{\s*padding-bottom: calc\(120px \+ env\(safe-area-inset-bottom\)\);/,
  "landscape chat-list reserve is unscoped"
);
assert.match(
  theme,
  /html\[data-theme\] \.sidebar\.hide-mobile \.chat-list \{ padding-bottom: calc\(60px \+ env\(safe-area-inset-bottom\)\); \}/,
  "the landscape sidebar list clears the fixed nav"
);

// 3. The action-bar rescue must key on the short landscape viewport too.
assert.match(
  style,
  /@media \(max-width: 900px\), \(max-height: 500px\) and \(orientation: landscape\) \{/,
  "the message-action rescue also covers landscape phones wider than 900px"
);

console.log("PASS: the phone chat-list reserve clears the fixed nav and FAB on every skin");
console.log("PASS: the landscape sidebar list clears the fixed nav");
console.log("PASS: landscape phones wider than 900px keep their message actions on-screen");
