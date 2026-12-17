"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const style = fs.readFileSync(path.join(root, "css/style.css"), "utf8");

function extract(startText, endText) {
  const start = app.indexOf(startText);
  const end = app.indexOf(endText, start);
  assert(start >= 0 && end > start, `production source block found: ${startText}`);
  return app.slice(start, end);
}

const arrivalSource = extract("function messageIdsArriving(", "\nfunction openChat(");
const metaSource = extract("function setChatMetaText(", "\nfunction messageIdsArriving(");
const statusSource = extract("function setSendStatus(kind, text) {", "\nfunction updateConnectionUi()");
const renderSource = extract("function renderMessages(rawMsgs, arrivingMessageIds) {", "\n// ---------- reactions ----------");
const botWorkingSource = extract("function setBotWorking(code, working) {", "\nfunction renderTypingIndicator(");
const typingSource = extract("function renderTypingIndicator(", "\nfunction setChatMetaText(");
const draftSource = extract("let draftSaveStatusTimer = null;", "\n// ---------- the typing flag ----------");
const avatarSource = extract("const avatarPaintCache = new WeakMap();", "\n// ---------- state ----------");
const chatListSource = extract("function renderChatList() {", "\n// ---------- create / join ----------");
const headerSource = extract("function refreshComposerBlockedState() {", "\n// ---------- sidebar overflow menu");
const resetChromeSource = extract("function resetChatChrome(code) {", "\nfunction closeActiveChat()");
const partnerSource = extract("let partnerIndexSource = null;", "\n// ---------- manage users panel");
const context = {};
vm.createContext(context);
vm.runInContext(arrivalSource + "\n" + metaSource, context);

const firstBatch = context.messageIdsArriving([], [{ id: "old-1" }, { id: "old-2" }], true);
assert.equal(firstBatch.size, 0, "initial history does not animate as incoming messages");
const updates = context.messageIdsArriving(
  [{ id: "old-1" }, { id: "old-2" }],
  [{ id: "old-1" }, { id: "old-2" }, { id: "new-1" }],
  false,
);
assert.deepEqual(Array.from(updates), ["new-1"], "only newly received message IDs are marked to animate");
const repaint = context.messageIdsArriving(
  [{ id: "old-1" }, { id: "old-2" }],
  [{ id: "old-1" }, { id: "old-2" }],
  false,
);
assert.equal(repaint.size, 0, "read/reaction repaints do not replay entrance animation");
assert.deepEqual(
  JSON.parse(JSON.stringify(context.messageRowMotion("old-1", repaint))),
  { classSuffix: "", styleAttribute: ' style="animation:none"' },
  "existing rows explicitly disable their CSS entrance animation when reconstructed",
);
assert.deepEqual(
  JSON.parse(JSON.stringify(context.messageRowMotion("new-1", updates))),
  { classSuffix: " message-enter", styleAttribute: "" },
  "new rows retain the normal stylesheet entrance animation",
);

let textWrites = 0;
let htmlWrites = 0;
const chatMetaEl = {
  _text: "online",
  _html: '<span class="presence-dot online"></span>online',
  get textContent() { return this._text; },
  set textContent(value) { textWrites++; this._text = value; },
  get innerHTML() { return this._html; },
  set innerHTML(value) { htmlWrites++; this._html = value; },
};
context.chatMetaEl = chatMetaEl;
context.setChatMetaText("online");
context.setChatMetaText("typing…");
context.setChatMetaText("typing…");
context.setChatMetaHtml('<span class="presence-dot online"></span>online');
context.setChatMetaHtml('<span class="presence-dot"></span>offline');
context.setChatMetaHtml('<span class="presence-dot"></span>offline');
assert.equal(textWrites, 1, "repeated typing updates do not rewrite unchanged header DOM");
assert.equal(htmlWrites, 1, "repeated presence updates do not rewrite unchanged header DOM");

assert.match(app, /messageRowMotion\(m\.id, arrivingMessageIds\)/, "production renderer chooses row motion from the arrival set");
assert.match(app, /renderMessages\(msgs, arrivingMessageIds\)/, "live listener passes the set of arriving message IDs to the renderer");
assert.match(app, /sendStatus\.style\.visibility = text \? "" : "hidden"/, "empty send status remains in layout but is visually hidden");
assert.match(style, /\.send-status\s*\{[^}]*min-height:\s*17px/s, "send-status keeps its base minimum line height");
assert.match(fs.readFileSync(path.join(root, "css/theme.css"), "utf8"), /html\[data-theme\] \.send-status\s*\{[^}]*min-height:\s*32px; line-height:\s*17px/s, "theme status row reserves status height and fixes line height");
assert.match(html, /id="send-status" class="send-status" style="visibility:hidden"/, "initial idle state reserves the status row before the first send");
assert.doesNotMatch(html, /bot-stop-btn|Stop Bot/, "no Stop Bot control remains in the UI");
assert.doesNotMatch(app, /Bot is working|Stop Bot|botUserStoppedRequests|botRequestControllers|activeBotRequestId/, "bot work is shown in the header, not the status row");
assert.match(app, /setBotWorking\(code, true\)/, "bot request start switches the header to the typing state");
assert.match(app, /setBotWorking\(code, false\)/, "bot request end clears the header typing state");

const harness = `<!doctype html>
<html data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BetaChat message stability harness</title><link rel="stylesheet" href="../css/style.css"><link rel="stylesheet" href="../css/theme.css">
<style>body{padding:12px}.harness{height:calc(100dvh - 24px);max-width:700px;margin:auto;display:flex;flex-direction:column}.chat-view{display:flex;flex:1;flex-direction:column;min-height:0}.chat-header{flex:none}.chat-meta{min-height:20px}.messages{flex:1;min-height:0;overflow:auto;padding:16px}.composer{position:static;flex:none}.send-status{flex:none}</style></head>
<body><main class="harness"><h1>Message and status stability</h1><p>Isolated synthetic fixture. No Firebase, authentication, external requests, or persistent writes.</p>
<section class="chat-view"><header class="chat-header"><strong>Fixture chat</strong><div id="chat-meta" class="chat-meta">online</div></header>
<div id="messages" class="messages"></div><div class="composer"><button id="send">Send synthetic message</button></div><div id="draft-save-status" class="draft-save-status hidden" aria-live="polite" aria-atomic="true"></div><div id="send-status" class="send-status" style="visibility:hidden" aria-live="polite"><span id="send-status-text"></span></div></section>
<button id="typing">Toggle typing</button><button id="presence">Toggle online/offline</button><output id="metrics"></output>
<div class="chat-header" id="header-fixture" style="display:none"><div id="avatar-chat" class="avatar"></div><div id="chat-name"></div></div>
<div id="sidebar" style="display:none"><div id="chat-list"></div></div></main>
<script>
window.messagesEl = document.getElementById("messages");
window.activeChatCode = "fixture";
window.currentGroupsCache = {fixture:{isDirect:true,members:{mine:"Me",other:"Fixture"}}};
window.__searchOn = false;
window.searchActive = () => window.__searchOn;
window.searchQuery = "";
window.searchMediaOnly = false;
window.searchSenderFilter = "";
window.searchDateFilter = "";
window.populateSearchSenders = () => {};
window.noResultsInnerHtml = (query) => "<strong>Nothing matches “" + escapeHtml(query) + "”</strong><span>Try again.</span>";
window.messagesMayHaveOlder = false;
window.myKey = () => "mine";
window.otherMemberKeys = () => ["other"];
window.messageSenderKey = (message) => message.sender;
window.colorFromName = () => "#228866";
window.escapeHtml = (text) => String(text || "").replace(/[&<>"']/g, (character) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
window.escapeAttr = window.escapeHtml;
window.dateDividerLabel = () => "Today";
window.fixtureProfile = {name:"Fixture",color:"#228866"};
window.profileFor = () => window.fixtureProfile;
window.initials = (name) => String(name || "").trim().slice(0, 2).toUpperCase();
window.safeImageSrc = (value) => value ? String(value) : "";
window.verifiedBadgeHtml = () => "";
window.messageTextHtml = (text) => escapeHtml(text);
window.reactionsCache = {};
window.otherReads = {};
window.isSiteAdmin = () => false;
window.timeLabel = () => "12:00";
window.renderPinnedBanner = () => {};
window.updateJumpLatestButton = () => {};
window.activeEdit = null;
window.parkedMessageRows = new Map();
window.suppressBottomScroll = false;
window.justOpenedChat = false;
window.loadingOlder = false;
window.BOT_NAME = "BetaChat Bot";
window.BOT_KEY = "betachat_bot";
window.typingSnapshot = {};
window.typingRecheckTimer = null;
window.TYPING_STALE_MS = 7000;
window.typingIsFresh = (value) => value && typeof value.at === "number" && Date.now() - value.at < 7000;
window.clearTyping = () => {};
window.lastPresenceForChat = {state:"online"};
window.presenceHiddenInDm = () => false;
window.presenceLabel = (presence) => presence && presence.state === "online" ? "online" : "offline";
window.birthdayHeaderSuffix = () => "";
window.chatListEl = document.getElementById("chat-list");
window.chatListSearch = {value:""};
window.chatListCount = null;
window.chatsLoadedOnce = true;
window.username = "Me";
window.myReadsCache = {};
window.joinRequestCounts = {};
window.membersBtn = { click() { window.membersClicked = (window.membersClicked || 0) + 1; } };
window.openChat = (code) => { window.openedChat = code; };
window.updateAppBadge = (value) => { window.badgeValue = value; };
window.renderAnnouncementBanner = () => {};
window.renderBirthdayBanner = () => {};
window.renderAnniversaryBanner = () => {};
window.renderBirthdayWeek = () => {};
window.renderInstallBanner = () => {};
window.avatarInnerHtml = () => "F";
window.isBirthdayToday = () => false;
window.avatarChat = document.getElementById("avatar-chat");
window.chatNameEl = document.getElementById("chat-name");
window.isBlocked = () => false;
window.blockReasonFor = () => "";
window.profilesCache = {};
window.isOwner = () => false;
${arrivalSource}
${metaSource}
${statusSource}
${renderSource}
${avatarSource}
${chatListSource}
${headerSource}
${resetChromeSource}
${partnerSource}
let botWorkingChatCode = null;
${botWorkingSource}
${typingSource}
${draftSource}
window.chatMetaEl = document.getElementById("chat-meta");
window.sendStatus = document.getElementById("send-status");
window.draftInput = document.createElement("textarea");
window.sendBtn = document.createElement("button");
window.draftCount = document.createElement("span");
window.draftSaveStatus = document.getElementById("draft-save-status");
window.myKey = () => "fixture-user";
window.draftStorageKey = (code) => "betachat-draft-fixture-user-" + code;
window.safeStorageGet = (key) => localStorage.getItem(key);
window.autosizeDraft = () => {};
window.messageIds = ["history-1", "history-2", "history-3"];
window.statusSequence = 0;
window.fixtureMessages = () => window.messageIds.map((id, index) => ({id,sender:index % 2 ? "fixture-user" : "other",text:id,ts:1800000000000 + index * 1000}));
window.renderFixture = function (arrivals) {
  renderMessages(fixtureMessages(), arrivals);
};
renderFixture(new Set());
document.getElementById("send").addEventListener("click", () => {
  setSendStatus("sending", "Sending…");
  const newId = "message-" + (++window.statusSequence);
  const arrivals = messageIdsArriving(window.messageIds.map((id) => ({id})), [...window.messageIds, newId].map((id) => ({id})), false);
  window.messageIds = [...window.messageIds, newId]; renderFixture(arrivals);
  setTimeout(() => setSendStatus("success", "Sent"), 220);
  setTimeout(() => setSendStatus("", ""), 900);
});
document.getElementById("typing").addEventListener("click", (event) => {
  const typing = event.currentTarget.dataset.on !== "1"; event.currentTarget.dataset.on = typing ? "1" : "0";
  window.typingSnapshot = typing ? {other:{at:Date.now()}} : {};
  renderTypingIndicator("fixture", currentGroupsCache.fixture, "");
});
document.getElementById("presence").addEventListener("click", (event) => {
  const online = event.currentTarget.dataset.on !== "1"; event.currentTarget.dataset.on = online ? "1" : "0";
  window.lastPresenceForChat = {state:online ? "online" : "offline"};
  renderTypingIndicator("fixture", currentGroupsCache.fixture, "");
});
new MutationObserver(() => {
  const rows = Array.from(document.querySelectorAll(".msg-row"));
  const metrics = " Rows: " + rows.length + "; animated: " + rows.filter((row) => getComputedStyle(row).animationName === "message-in").length + "; status box height: " + document.getElementById("send-status").getBoundingClientRect().height.toFixed(1) + "px";
  if (document.getElementById("metrics").textContent !== metrics) document.getElementById("metrics").textContent = metrics;
}).observe(document.body, {subtree:true, childList:true, attributes:true, characterData:true});
window.runChatStabilityChecks = async () => {
  const results = [];
  const check = (condition, label) => { results.push({pass:!!condition,label}); };
  const nextFrame = () => new Promise((resolve) => { let done = false; const finish = () => { if (done) return; done = true; resolve(); }; requestAnimationFrame(finish); setTimeout(finish, 50); });
  const historyIds = ["history-1", "history-2", "history-3"];
  window.messageIds = historyIds.slice();
  renderFixture(new Set());
  check(Array.from(messagesEl.querySelectorAll(".msg-row")).every((row) => getComputedStyle(row).animationName === "none"), "history rows remain opaque and motionless");
  const newIncomingId = "incoming-proof-" + (++window.statusSequence);
  const oldIds = messageIds.map((id) => ({id}));
  window.messageIds = [...messageIds, newIncomingId];
  renderFixture(messageIdsArriving(oldIds, messageIds.map((id) => ({id})), false));
  check(messagesEl.querySelector('[data-msg-id="' + newIncomingId + '"]').style.animation === "", "new incoming message retains stylesheet animation");
  check(Array.from(messagesEl.querySelectorAll('.msg-row:not([data-msg-id="' + newIncomingId + '"])')).every((row) => getComputedStyle(row).animationName === "none"), "incoming message does not animate history");
  const incomingProofBefore = messagesEl.querySelector('[data-msg-id="' + newIncomingId + '"]');
  renderFixture();
  check(Array.from(messagesEl.querySelectorAll('.msg-row:not([data-msg-id="' + newIncomingId + '"])')).every((row) => getComputedStyle(row).animationName === "none") && messagesEl.querySelector('[data-msg-id="' + newIncomingId + '"]') === incomingProofBefore, "read/reaction repaint does not replay or animate any row");

  // Incremental message list: unchanged rows keep their DOM nodes, and partial
  // updates only touch the affected part of the affected row.
  window.messageIds = ["history-1", "history-2", "history-3"];
  window.reactionsCache = {}; window.otherReads = {};
  renderFixture(new Set());
  await nextFrame();
  const row1 = messagesEl.querySelector('[data-msg-id="history-1"]');
  const row2 = messagesEl.querySelector('[data-msg-id="history-2"]');
  const bubble1 = row1.querySelector(".msg-bubble");
  const bubble2 = row2.querySelector(".msg-bubble");
  const text2 = row2.querySelector(".msg-text");
  const listRecords = [];
  const listObs = new MutationObserver((records) => listRecords.push(...records));
  listObs.observe(messagesEl, {childList:true, subtree:true, attributes:true, characterData:true});
  renderFixture(); await nextFrame();
  check(listRecords.length === 0, "unchanged message repaint performs zero DOM mutations");
  check(messagesEl.querySelector('[data-msg-id="history-1"]') === row1 && messagesEl.querySelector('[data-msg-id="history-2"]') === row2, "unchanged repaint preserves message row node identity");
  window.otherReads = {other: 9999999999999};
  renderFixture(); await nextFrame();
  const ticks2 = row2.querySelector(".read-ticks");
  check(messagesEl.querySelector('[data-msg-id="history-2"]') === row2 && row2.querySelector(".msg-bubble") === bubble2 && row2.querySelector(".msg-text") === text2, "read receipt update preserves row, bubble and text node identity");
  check(!!ticks2 && ticks2.classList.contains("read") && ticks2.textContent === "✓✓", "read receipt update patches ticks in place");
  window.reactionsCache["history-1"] = {"❤️": {other: true}};
  renderFixture(); await nextFrame();
  const addedPill = row1.querySelector(".reactions-row .reaction-pill");
  check(row1 === messagesEl.querySelector('[data-msg-id="history-1"]') && row1.querySelector(".msg-bubble") === bubble1 && !!addedPill && addedPill.textContent.includes("❤️"), "reaction update patches pills without rebuilding the row");
  window.reactionsCache["history-1"] = {};
  renderFixture(); await nextFrame();
  check(row1 === messagesEl.querySelector('[data-msg-id="history-1"]') && !row1.querySelector(".reactions-row") && row1.querySelector(".msg-bubble") === bubble1, "clearing reactions removes the pill row and keeps the row and bubble");
  listObs.disconnect();
  const incomingKeepId = "arrival-identity-" + (++window.statusSequence);
  const beforeKeepIds = messageIds.map((id) => ({id}));
  window.messageIds = [...messageIds, incomingKeepId];
  renderFixture(messageIdsArriving(beforeKeepIds, messageIds.map((id) => ({id})), false)); await nextFrame();
  const incomingRow = messagesEl.querySelector('[data-msg-id="' + incomingKeepId + '"]');
  check(messagesEl.querySelector('[data-msg-id="history-1"]') === row1 && messagesEl.querySelector('[data-msg-id="history-2"]') === row2 && !!incomingRow, "new incoming message keeps existing row nodes");
  check(incomingRow.style.animation === "", "new incoming message still gets the entrance animation");
  window.messageIds = messageIds.filter((id) => id !== "history-3");
  renderFixture(); await nextFrame();
  check(!messagesEl.querySelector('[data-msg-id="history-3"]') && messagesEl.querySelector('[data-msg-id="history-1"]') === row1 && messagesEl.querySelector('[data-msg-id="history-2"]') === row2, "removed message row is swept while survivors keep node identity");
  window.messageIds = ["history-1", "history-2", "history-3"];
  window.reactionsCache = {}; window.otherReads = {};
  renderFixture(); await nextFrame();
  const metaRecords = [];
  const observer = new MutationObserver((records) => metaRecords.push(...records)); observer.observe(chatMetaEl,{childList:true,subtree:true});
  typingSnapshot = {other:{at:Date.now()}}; renderTypingIndicator("fixture",currentGroupsCache.fixture,""); await nextFrame();
  check(chatMetaEl.textContent === "typing…", "fresh other typing flag is shown");
  metaRecords.length = 0; renderTypingIndicator("fixture",currentGroupsCache.fixture,""); await nextFrame();
  check(metaRecords.length === 0, "duplicate fresh typing causes no text DOM mutation");
  typingSnapshot = {}; lastPresenceForChat = {state:"online"}; renderTypingIndicator("fixture",currentGroupsCache.fixture,""); await nextFrame();
  check(chatMetaEl.textContent === "online" && !chatMetaEl.classList.contains("typing"), "typing stop restores current online presence");
  const dot = chatMetaEl.querySelector(".presence-dot"); metaRecords.length=0;
  renderTypingIndicator("fixture",currentGroupsCache.fixture,""); await nextFrame();
  check(metaRecords.length === 0 && chatMetaEl.querySelector(".presence-dot") === dot, "duplicate online value preserves presence node identity");
  observer.disconnect();
  const heights = [];
  for (const state of [["",""],["sending","Sending…"],["success","Sent"],["",""]]) {
    setSendStatus(...state); await nextFrame(); heights.push(sendStatus.getBoundingClientRect().height);
  }
  check(Math.max(...heights)-Math.min(...heights) < 1, "idle/sending/sent status height is stable: " + heights.join(","));
  check(getComputedStyle(sendStatus).visibility === "hidden" && getComputedStyle(sendStatus).display !== "none", "idle status is hidden visually but reserves space");
  const composerBox = document.querySelector(".composer");
  const messagesBox = document.querySelector(".messages");
  const layoutBefore = [composerBox.getBoundingClientRect().top, messagesBox.getBoundingClientRect().height];
  activeChatCode = "botfixture";
  currentGroupsCache.botfixture = {isBotChat:true, isDirect:true, members:{mine:"Me", bot:"BetaChat Bot"}};
  setBotWorking("botfixture", true); await nextFrame();
  check(chatMetaEl.textContent === "typing…" && chatMetaEl.classList.contains("typing"), "bot reply shows WhatsApp-style typing in the chat header");
  check(!document.getElementById("bot-stop-btn") && !sendStatus.querySelector("button"), "no Stop Bot control is rendered in the status row");
  check(sendStatus.textContent.trim() === "" && getComputedStyle(sendStatus).visibility === "hidden", "bot work leaves the status row empty and hidden");
  setBotWorking("botfixture", false); await nextFrame();
  check(chatMetaEl.textContent === "AI assistant" && !chatMetaEl.classList.contains("typing"), "bot reply end restores the AI assistant header");
  activeChatCode = "fixture";
  setSendStatus("error", "Couldn’t send that — check your connection, then tap Retry. ".repeat(4)); await nextFrame();
  const statusText = document.getElementById("send-status-text");
  const textRange = document.createRange(); textRange.selectNodeContents(statusText);
  const textRect = textRange.getBoundingClientRect();
  const statusRect = sendStatus.getBoundingClientRect();
  check(textRange.getClientRects().length > 1 && textRect.top >= statusRect.top - 1 && textRect.bottom <= statusRect.bottom + 1 && sendStatus.scrollHeight <= sendStatus.clientHeight + 1, "meaningful send errors wrap and remain fully readable");
  setSendStatus("", ""); await nextFrame();
  const layoutAfter = [composerBox.getBoundingClientRect().top, messagesBox.getBoundingClientRect().height];
  check(Math.abs(layoutBefore[0]-layoutAfter[0]) < 1 && Math.abs(layoutBefore[1]-layoutAfter[1]) < 1, "messages/composer return to identical geometry after status clears");

  // Header + avatar idempotence: refreshes triggered by live listeners must not
  // rewrite the chat name, avatar markup or presence/composer state when the
  // rendered values did not change.
  const savedFixtureProfile = fixtureProfile;
  activeChatCode = "g1";
  currentGroupsCache.g1 = {code:"g1", name:"Team", isDirect:false, isBotChat:false, members:{mine:"Me", other:"Other"}};
  refreshChatHeader(); await nextFrame();
  const headerRecords = [];
  const headerObs = new MutationObserver((records) => headerRecords.push(...records));
  headerObs.observe(chatNameEl, {childList:true, subtree:true, characterData:true, attributes:true});
  headerObs.observe(avatarChat, {childList:true, subtree:true, characterData:true, attributes:true});
  headerObs.observe(avatarChat.closest(".chat-header"), {attributes:true});
  headerObs.observe(draftInput, {attributes:true});
  refreshChatHeader(); refreshChatHeader(); await nextFrame();
  check(headerRecords.length === 0 && chatNameEl.textContent === "Team" && avatarChat.textContent === "TE", "repeated group header refresh performs zero DOM mutations");
  currentGroupsCache.g1.name = "Team Two";
  refreshChatHeader(); await nextFrame();
  check(chatNameEl.textContent === "Team Two" && avatarChat.textContent === "TE" && avatarChat.querySelector("img") === null, "changed group name updates the header without replacing the initials avatar");
  headerObs.disconnect();
  activeChatCode = "dm1";
  fixtureProfile = {name:"Fixture", color:"#228866"};
  currentGroupsCache.dm1 = {code:"dm1", name:"dm", isDirect:true, isBotChat:false, members:{mine:"Me", other:"Other"}};
  refreshChatHeader(); await nextFrame();
  const dmRecords = [];
  const dmObs = new MutationObserver((records) => dmRecords.push(...records));
  dmObs.observe(chatNameEl, {childList:true, subtree:true, characterData:true, attributes:true});
  dmObs.observe(avatarChat, {childList:true, subtree:true, characterData:true, attributes:true});
  dmObs.observe(avatarChat.closest(".chat-header"), {attributes:true});
  refreshChatHeader(); await nextFrame();
  check(dmRecords.length === 0 && chatNameEl.textContent === "Fixture" && avatarChat.textContent === "FI", "repeated DM header refresh performs zero DOM mutations");
  fixtureProfile = {name:"Renamed", color:"#112233"};
  refreshChatHeader(); await nextFrame();
  check(chatNameEl.textContent === "Renamed" && avatarChat.textContent === "RE", "DM profile change updates header name and initials");
  dmObs.disconnect();

  // v119: a brand-new conversation must never inherit the previous chat's chrome.
  activeChatCode = "dm2";
  currentGroupsCache.dm2 = {code:"dm2", name:"Old person & me", isDirect:true, isBotChat:false, members:{mine:"Me", other:"Old person"}};
  fixtureProfile = {name:"Old person", color:"#445566"};
  refreshChatHeader(); await nextFrame();
  check(chatNameEl.textContent === "Old person", "the first DM paints its own name");
  // Switch to a chat whose record has not loaded yet (exactly what happens when
  // "message a new person" creates the DM and opens it straight away).
  activeChatCode = "dm-new";
  delete currentGroupsCache["dm-new"];
  resetChatChrome("dm-new"); await nextFrame();
  check(chatNameEl.textContent === "" && chatNameEl.innerHTML === "" && avatarChat.textContent === "" && avatarChat.querySelector("img") === null,
    "an unloaded chat clears the previous name and avatar instead of keeping them");
  check(chatMetaEl.textContent === "" && !chatMetaEl.classList.contains("typing"),
    "an unloaded chat clears the previous presence/typing line");
  // When the new record finally arrives, the header must paint it (the stale
  // signature cache used to make this a no-op and leave the old person on screen).
  fixtureProfile = {name:"New person", color: "#112233"};
  currentGroupsCache["dm-new"] = {code:"dm-new", name:"New person & me", isDirect:true, isBotChat:false, members:{mine:"Me", other:"New person"}};
  refreshChatHeader(); await nextFrame();
  check(chatNameEl.textContent === "New person" && avatarChat.textContent === "NE",
    "the freshly loaded chat paints its own header, not the previous conversation");
  delete currentGroupsCache.dm2; delete currentGroupsCache["dm-new"];
  fixtureProfile = savedFixtureProfile; activeChatCode = "fixture";
  refreshChatHeader(); await nextFrame();

  delete currentGroupsCache.g1; delete currentGroupsCache.dm1;
  fixtureProfile = savedFixtureProfile; activeChatCode = "fixture";

  // Chat list reconciliation: rows keep identity across repaints, updates only
  // touch changed fields, and row click handlers read the current request count.
  const savedGroups = currentGroupsCache;
  const listGroups = {
    c1: {code:"c1", name:"Alpha", isDirect:false, members:{a:"A", b:"B"}, lastActivity:2000, lastMessage:"Hello", lastSender:"B", photo:"https://example.test/a.png"},
    c2: {code:"c2", name:"Beta", isDirect:false, members:{a:"A"}, lastActivity:1000, lastMessage:"Yo", lastSender:"B"}
  };
  currentGroupsCache = listGroups;
  joinRequestCounts = {}; myReadsCache = {}; activeChatCode = "c1";
  renderChatList(); await nextFrame();
  const chatRow1 = chatListEl.querySelector('.chat-row[data-code="c1"]');
  const chatRow2 = chatListEl.querySelector('.chat-row[data-code="c2"]');
  const chatRow1Avatar = chatRow1.querySelector(":scope > .avatar");
  const chatRow1AvatarImg = chatRow1Avatar.querySelector("img");
  const chatRow1Name = chatRow1.querySelector(".chat-row-name");
  const chatRow1Meta = chatRow1.querySelector(".chat-row-meta");
  const chatRow1Time = chatRow1.querySelector(".chat-row-time");
  const chatListRecords = [];
  const chatListObs = new MutationObserver((records) => chatListRecords.push(...records));
  chatListObs.observe(chatListEl, {childList:true, subtree:true, attributes:true, characterData:true});
  renderChatList(); await nextFrame();
  check(chatListRecords.length === 0, "unchanged chat list repaint performs zero DOM mutations");
  check(chatListEl.querySelector('.chat-row[data-code="c1"]') === chatRow1 && chatListEl.querySelector('.chat-row[data-code="c2"]') === chatRow2, "unchanged chat list preserves row node identity");
  listGroups.c1.lastMessage = "Updated";
  renderChatList(); await nextFrame();
  check(chatListEl.querySelector('.chat-row[data-code="c1"]') === chatRow1 && chatRow1.querySelector(":scope > .avatar") === chatRow1Avatar && chatRow1.querySelector("img") === chatRow1AvatarImg && chatRow1.querySelector(".chat-row-name") === chatRow1Name && chatRow1.querySelector(".chat-row-time") === chatRow1Time, "chat preview update keeps row, avatar image, name and time nodes");
  check(chatRow1Meta.textContent === "Updated" && chatRow1.querySelector(".chat-row-meta") === chatRow1Meta, "chat preview update patches only the meta text node");
  listGroups.c2.lastActivity = 5000;
  renderChatList(); await nextFrame();
  check(chatListEl.querySelector(".chat-row") === chatRow2 && chatListEl.querySelector('.chat-row[data-code="c1"]') === chatRow1 && chatRow1.querySelector("img") === chatRow1AvatarImg, "chat list reorder moves existing rows without rebuilding them");
  joinRequestCounts.c1 = 2;
  renderChatList(); await nextFrame();
  const requestBadge = chatRow1.querySelector(".chat-row-request-badge");
  check(!!requestBadge && requestBadge.textContent === "2", "pending join request badge is patched in place");
  window.membersClicked = 0; window.openedChat = "";
  chatRow1.click();
  check(window.openedChat === "c1" && window.membersClicked === 1, "chat row click uses the current pending request count");
  joinRequestCounts.c1 = 0;
  renderChatList(); await nextFrame();
  check(!chatRow1.querySelector(".chat-row-request-badge") && chatRow1.querySelector("img") === chatRow1AvatarImg, "clearing join requests removes the badge and keeps row imagery");
  window.openedChat = ""; chatRow1.click();
  check(window.openedChat === "c1" && window.membersClicked === 1, "chat row click does not open requests after they were cleared");
  chatListObs.disconnect();
  currentGroupsCache = savedGroups; activeChatCode = "fixture";
  joinRequestCounts = {}; myReadsCache = {};
  chatListEl.replaceChildren();

  // v118 regression guards for the bugs found after v117:
  // A/B: ending an edit must put the message text back and leave no input.
  window.messageIds = ["history-1", "history-2", "history-3"];
  window.reactionsCache = {}; window.otherReads = {}; window.__searchOn = false;
  renderFixture(new Set()); await nextFrame();
  const editRow = messagesEl.querySelector('[data-msg-id="history-2"]');
  const editBubble = editRow.querySelector(".msg-bubble");
  window.activeEdit = { msgId: "history-2", value: "typed but cancelled" };
  editBubble.innerHTML = '<input class="msg-edit-input" value="typed but cancelled" />';
  renderFixture(); await nextFrame();
  check(!!editBubble.querySelector(".msg-edit-input"), "an in-progress edit keeps its input across repaints");
  check(!editBubble.querySelector(".msg-time-row"), "no timestamp is injected into the bubble while editing");
  window.activeEdit = null;
  renderFixture(); await nextFrame();
  check(!editBubble.querySelector(".msg-edit-input") && editBubble.textContent.includes("history-2"), "cancelling an edit restores the message text");
  check(!!editBubble.querySelector(".msg-time-row"), "the timestamp returns after the edit ends");
  check(messagesEl.querySelector('[data-msg-id="history-2"]') === editRow, "ending an edit keeps the same row node");
  window.activeEdit = { msgId: "history-2", value: "history-2" };
  editBubble.innerHTML = '<input class="msg-edit-input" value="history-2" />';
  window.activeEdit = null;
  renderFixture(); await nextFrame();
  check(!editBubble.querySelector(".msg-edit-input") && editBubble.textContent.includes("history-2"), "committing an unchanged edit also restores the text");

  // C: searching hides rows but must not destroy them.
  window.messageIds = ["history-1", "history-2", "history-3"];
  renderFixture(new Set()); await nextFrame();
  const searchRow2 = messagesEl.querySelector('[data-msg-id="history-2"]');
  window.__searchOn = true; window.searchQuery = "history-1";
  renderFixture(); await nextFrame();
  check(!messagesEl.querySelector('[data-msg-id="history-2"]'), "search hides non-matching rows");
  window.__searchOn = false; window.searchQuery = "";
  renderFixture(); await nextFrame();
  check(messagesEl.querySelector('[data-msg-id="history-2"]') === searchRow2, "clearing the search restores the parked row node");
  window.__searchOn = true; window.searchQuery = "nothing-matches-this";
  renderFixture(); await nextFrame();
  check(!!messagesEl.querySelector(".search-no-results"), "an empty search result renders the no-results block");
  window.__searchOn = false; window.searchQuery = "";
  renderFixture(); await nextFrame();
  check(messagesEl.querySelector('[data-msg-id="history-2"]') === searchRow2, "clearing an empty search restores the parked rows");

  // D: loading an older page must not jump the reader to the bottom.
  suppressBottomScroll = true;
  renderFixture(); await nextFrame();
  check(suppressBottomScroll === false, "the older-page scroll suppression is consumed by one render");
  window.messageIds = ["history-1", "history-2", "history-3"];

  // F: pending join requests are counted across every chat, not just visible rows.
  const badgeGroups = {
    b1: {code:"b1", name:"Alpha", isDirect:false, members:{a:"A"}, lastActivity:1000, lastMessage:"hi", lastSender:"A"},
  };
  const badgeSaved = currentGroupsCache;
  currentGroupsCache = badgeGroups; joinRequestCounts = {b1: 2}; myReadsCache = {b1: 5000};
  renderChatList(); await nextFrame();
  check(window.badgeValue === 2, "pending join requests alone set the app badge");
  joinRequestCounts = {}; currentGroupsCache = badgeSaved;
  chatListEl.replaceChildren();
  window.messageIds = ["history-1", "history-2", "history-3"];
  renderFixture(new Set()); await nextFrame();

  const memory = new Map();
  let failDraftWrites = false;
  Object.defineProperty(window, "localStorage", {configurable:true,value:{
    getItem(key) { return memory.has(key) ? memory.get(key) : null; },
    setItem(key, value) { if (failDraftWrites) throw new Error("fixture storage disabled"); memory.set(key, String(value)); },
    removeItem(key) { memory.delete(key); },
  }});
  draftInput.value = "saved draft for fixture"; saveDraft();
  check(memory.get(draftStorageKey("fixture")) === "saved draft for fixture", "automatic draft save writes to isolated in-memory storage");
  check(draftSaveStatus.textContent === "" && draftSaveStatus.classList.contains("hidden"), "successful automatic save shows no success notice");
  draftInput.value = ""; restoreDraft("fixture");
  check(draftInput.value === "saved draft for fixture" && draftSaveStatus.textContent === "", "draft recovery restores text silently");
  failDraftWrites = true; draftInput.value = "unsaved fixture draft"; saveDraft();
  await new Promise((resolve) => setTimeout(resolve, 650));
  check(draftSaveStatus.textContent === "Draft could not be saved on this device.", "storage failure remains reported without a success notice");
  return {passed:results.filter((result)=>result.pass).length,failed:results.filter((result)=>!result.pass).length,results};
};
</script></body></html>`;
const harnessPath = path.join(root, ".proof", "chat-stability.html");
fs.mkdirSync(path.dirname(harnessPath), { recursive: true });
fs.writeFileSync(harnessPath, harness, "utf8");

console.log("PASS: initial history and non-message repaints do not replay row animation");
console.log("PASS: only newly arriving messages keep the existing entrance animation");
console.log("PASS: repeated typing/presence values do not rewrite header DOM");
console.log("PASS: send-status stays in layout across idle/sending/success states");
console.log("PASS: bot work shows header typing without a Bot-is-working status or Stop Bot control");
console.log("BROWSER HARNESS: " + harnessPath);
