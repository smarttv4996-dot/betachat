"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
const style = fs.readFileSync(path.join(root, "css/style.css"), "utf8");

const intentStart = app.indexOf("function messageSwipeIntent(");
const intentEnd = app.indexOf("\nlet replySwipe", intentStart);
assert(intentStart >= 0 && intentEnd > intentStart, "swipe intent helper exists in production source");
const context = {};
vm.createContext(context);
vm.runInContext(app.slice(intentStart, intentEnd), context);

assert.equal(context.messageSwipeIntent(64, 0, 64), true, "right swipe at threshold replies");
assert.equal(context.messageSwipeIntent(90, 70, 64), false, "diagonal movement preserves scroll intent");
assert.equal(context.messageSwipeIntent(120, -20, 64), true, "small vertical drift is tolerated");
assert.equal(context.messageSwipeIntent(-100, 0, 64), false, "left swipe never replies");
assert.equal(context.messageSwipeIntent(63, 0, 64), false, "short movement never replies");

assert.match(app, /if \(e\.pointerType !== "touch" \|\| e\.isPrimary === false\) return;/, "only a primary touch pointer starts a reply swipe");
assert.match(app, /e\.target\.closest\('button,a,input,textarea,select,\[contenteditable="true"\],[^']*\.msg-image,[^']*\.poll-option'\)/, "interactive and rich message content cannot start a reply swipe");
assert.match(app, /messagesEl\.addEventListener\("pointercancel", clearReplySwipe\)/, "pointer cancellation clears swipe state");
assert.match(app, /messagesEl\.addEventListener\("pointerup",[\s\S]*?messageSwipeIntent\(dx, dy, 64\)\) startReply\(swipe\.id\)/, "only a completed right swipe invokes the existing reply flow");
assert.match(app, /function closeAllMessageActions\(exceptRow\)/, "one message actions disclosure is open at a time");
assert.match(app, /document\.addEventListener\("keydown", \(e\) => \{[\s\S]*?e\.key !== "Escape"[\s\S]*?closeMessageActions\(actions\.closest\("\.msg-row"\), true\)/, "Escape closes the disclosure and restores trigger focus");
assert.match(app, /actions\.inert = true/, "closed message controls are removed from keyboard and accessibility navigation");
assert.match(app, /e\.target\.closest\("\.msg-actions-toggle"\)/, "the three-dot trigger owns disclosure interaction");
assert.match(style, /html:not\(\[data-skin="love"\]\) \.msg-actions\[hidden\][\s\S]*?html\[data-skin="love"\] \.msg-actions\[hidden\][\s\S]*?display:\s*none !important;/, "closed action row remains hidden for normal and Love skins");
assert.match(style, /html:not\(\[data-skin="love"\]\) \.msg-actions\.force-show[\s\S]*?html\[data-skin="love"\] \.msg-actions\.force-show[\s\S]*?opacity:\s*1[\s\S]*?pointer-events:\s*auto;/, "open action row is visible and clickable for normal and Love skins");
assert.match(style, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.msg-row\.swipe-reply-ready \.msg-bubble \{ transform: none;/, "swipe feedback removes movement under reduced motion");

console.log("PASS: swipe intent accepts only a rightward, mostly horizontal gesture at threshold");
console.log("PASS: gesture cancellation, interactive-target exclusion, existing reply flow, and reduced-motion feedback are wired");
console.log("PASS: message actions use a single keyboard-operable disclosure with hidden/inert closed controls and Escape focus return");
