"use strict";

// BUG-017: a Bot chat that exists but lost the account from its `members` map is
// unreadable and every send is refused by the rules. These checks prove that
// ensureBotDm() restores the membership instead of trusting that the group exists,
// that concurrent callers share one repair, that an open Bot chat re-listens, and
// that the refusal message names the real cause (and never claims a repair that
// did not happen) instead of the generic "you may no longer be able to post".

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
const botStart = source.indexOf('const BOT_KEY = "bot";');
const botEnd = source.indexOf("function botReplyFor(", botStart);
const explainStart = source.indexOf("function explainPermanentSendRefusal(code) {");
const alertStart = source.indexOf("function alertIfBlocked()", explainStart);
assert(botStart >= 0 && botEnd > botStart && explainStart > botEnd && alertStart > explainStart, "Bot DM and refusal explanation functions exist");
const botCode = source.slice(botStart, botEnd);
const explainCode = source.slice(explainStart, alertStart);

function createHarness(initialData, options) {
  const opts = options || {};
  const data = JSON.parse(JSON.stringify(initialData || {}));
  const log = { sets: [], listens: [], statuses: [], warnings: [] };
  const readPath = (p) => p.split("/").reduce((node, key) => (node && typeof node === "object" && key in node ? node[key] : undefined), data);
  const writePath = (p, value) => {
    const keys = p.split("/");
    let node = data;
    for (const key of keys.slice(0, -1)) {
      if (!node[key] || typeof node[key] !== "object") node[key] = {};
      node = node[key];
    }
    if (value === null) delete node[keys[keys.length - 1]];
    else node[keys[keys.length - 1]] = value;
  };
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const context = {
    username: opts.username || "tast",
    activeChatCode: "activeChatCode" in opts ? opts.activeChatCode : null,
    BOT_KEY: "bot",
    BOT_NAME: "BetaChat Bot",
    console: { warn: (...args) => log.warnings.push(args.join(" ")) },
    Date,
    myKey: () => ("myKey" in opts ? opts.myKey : "tast"),
    listenToMessages: (code) => log.listens.push(code),
    refreshComposerBlockedState: () => {},
    blockReasonFor: () => "",
    setSendStatus: (kind, text) => log.statuses.push({ kind, text }),
    firebase: { auth: () => ({ currentUser: { uid: "uid-tast" } }) },
    db: {
      ref(p) {
        return {
          once() {
            const snap = { exists: () => readPath(p) !== undefined, val: () => { const v = readPath(p); return v === undefined ? null : JSON.parse(JSON.stringify(v)); } };
            return Promise.resolve(snap);
          },
          set(value) {
            log.sets.push({ path: p, value });
            if (opts.failWritesTo && p.includes(opts.failWritesTo)) return Promise.reject(new Error("permission_denied"));
            writePath(p, JSON.parse(JSON.stringify(value === undefined ? null : value)));
            return Promise.resolve();
          },
          push(value) {
            log.sets.push({ path: p + " (push)", value });
            return Promise.resolve();
          },
        };
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(botCode, context);
  vm.runInContext(explainCode, context);
  return { context, data, log, settle };
}

const brokenBotGroup = () => ({ groups: { dm_bot_tast: { name: "BetaChat Bot", isDirect: true, isBotChat: true, members: { bot: "BetaChat Bot" } } } });

(async () => {
  // 1. Existing broken Bot chat: membership is restored, the welcome message is NOT re-sent,
  //    and the promise reports that a real repair happened.
  {
    const h = createHarness({
      groups: { dm_bot_tast: { name: "BetaChat Bot", isDirect: true, isBotChat: true, members: { bot: "BetaChat Bot" } } },
      usergroups: { tast: { dm_bot_tast: true } },
    }, { activeChatCode: "dm_bot_tast" });
    const repaired = await h.context.ensureBotDm();
    await h.settle();
    assert.equal(repaired, true, "a repaired chat resolves true");
    assert.equal(h.data.groups.dm_bot_tast.members.tast, "tast", "missing own membership is repaired");
    assert.equal(h.data.groups.dm_bot_tast.members.bot, "BetaChat Bot", "existing bot member is preserved");
    assert.equal(h.data.groups.dm_bot_tast.name, "BetaChat Bot", "group name is untouched");
    assert.deepEqual(h.log.sets.filter((s) => s.path.includes("/messages/")), [], "no duplicate welcome message is sent");
    assert.deepEqual(h.log.listens, ["dm_bot_tast"], "an open Bot chat re-listens after the repair");
  }

  // 2. Healthy Bot chat: no membership or group write happens, resolves false.
  {
    const h = createHarness({
      groups: { dm_bot_tast: { name: "BetaChat Bot", isDirect: true, isBotChat: true, members: { bot: "BetaChat Bot", tast: "tast" } } },
    });
    const repaired = await h.context.ensureBotDm();
    await h.settle();
    assert.equal(repaired, false, "a healthy chat resolves false");
    assert.deepEqual(h.log.sets.filter((s) => s.path.startsWith("groups/dm_bot_tast/members")), [], "healthy membership is left alone");
    assert.deepEqual(h.log.listens, [], "no needless re-listen");
  }

  // 2b. A member row that exists with an empty string still exists for the rules: no write.
  {
    const h = createHarness({
      groups: { dm_bot_tast: { name: "BetaChat Bot", isDirect: true, isBotChat: true, members: { bot: "BetaChat Bot", tast: "" } } },
    }, { activeChatCode: "dm_bot_tast" });
    const repaired = await h.context.ensureBotDm();
    await h.settle();
    assert.equal(repaired, false, "an empty-string member value counts as present");
    assert.deepEqual(h.log.sets.filter((s) => s.path.startsWith("groups/dm_bot_tast/members")), [], "no redundant member write");
    assert.deepEqual(h.log.listens, [], "no re-listen");
  }

  // 2c. Missing members map entirely: repaired like a missing own key.
  {
    const h = createHarness({
      groups: { dm_bot_tast: { name: "BetaChat Bot", isDirect: true, isBotChat: true } },
    });
    const repaired = await h.context.ensureBotDm();
    await h.settle();
    assert.equal(repaired, true, "a missing members map is repaired");
    assert.equal(h.data.groups.dm_bot_tast.members.tast, "tast");
  }

  // 3. Missing Bot chat: still created with both members and the welcome message; resolves false
  //    (no membership repair; the chat was newly created).
  {
    const h = createHarness({});
    const repaired = await h.context.ensureBotDm();
    await h.settle();
    assert.equal(repaired, false, "creating a fresh chat is not reported as a repair");
    assert.deepEqual(Object.keys(h.data.groups.dm_bot_tast.members).sort(), ["bot", "tast"], "new Bot chat includes the account and the bot");
    assert.ok(h.log.sets.some((s) => s.path === "messages/dm_bot_tast (push)"), "new Bot chat gets the welcome message");
  }

  // 3b. Concurrent callers share ONE ensure/repair (no duplicate write or refusal warning).
  {
    const h = createHarness(brokenBotGroup(), { activeChatCode: "dm_bot_tast" });
    const p1 = h.context.ensureBotDm();
    const p2 = h.context.ensureBotDm();
    assert.equal(p1, p2, "concurrent calls return the same in-flight promise");
    const results = await Promise.all([p1, p2]);
    await h.settle();
    assert.deepEqual(results, [true, true], "both callers see the repair");
    assert.equal(h.log.sets.filter((s) => s.path === "groups/dm_bot_tast/members/tast").length, 1, "only one member write happens");
    assert.deepEqual(h.log.warnings, [], "no spurious refusal warning");
    // After settling, a new call is allowed and sees the now-healthy group.
    const again = await h.context.ensureBotDm();
    assert.equal(again, false, "the in-flight slot is released after completion");
  }

  // 3c. No signed-in key: nothing is read or written.
  {
    const h = createHarness(brokenBotGroup(), { myKey: "" });
    const repaired = await h.context.ensureBotDm();
    await h.settle();
    assert.equal(repaired, false, "no key resolves false");
    assert.deepEqual(h.log.sets, [], "no key writes nothing");
  }

  // 4. Refusal in an open Bot chat with missing membership: repairs, then says repaired.
  {
    const h = createHarness({
      blocked: {},
      uids: { "uid-tast": "tast" },
      ...brokenBotGroup(),
    }, { activeChatCode: "dm_bot_tast" });
    h.context.explainPermanentSendRefusal("dm_bot_tast");
    await h.settle();
    assert.equal(h.data.groups.dm_bot_tast.members.tast, "tast", "refusal triggers the membership repair");
    assert.equal(h.log.statuses.length, 1, "exactly one status is shown");
    assert.match(h.log.statuses[0].text, /it’s been repaired/, "status confirms the repair only after it succeeded");
  }

  // 4b. Refusal when the automatic repair itself is refused: must NOT claim success.
  {
    const h = createHarness({
      blocked: {},
      uids: { "uid-tast": "tast" },
      ...brokenBotGroup(),
    }, { activeChatCode: "dm_bot_tast", failWritesTo: "groups/dm_bot_tast/members/" });
    h.context.explainPermanentSendRefusal("dm_bot_tast");
    await h.settle();
    assert.equal(h.log.statuses.length, 1, "exactly one status is shown");
    assert.match(h.log.statuses[0].text, /couldn’t be repaired automatically/, "failed repair says so honestly");
    assert.doesNotMatch(h.log.statuses[0].text, /it’s been repaired/, "failed repair never claims success");
    assert.ok(h.log.warnings.some((w) => /membership repair was refused/.test(w)), "failure is logged");
  }

  // 4c. Refusal for a chat that no longer exists.
  {
    const h = createHarness({ blocked: {}, uids: { "uid-tast": "tast" }, groups: {} }, { activeChatCode: "GONE" });
    h.context.explainPermanentSendRefusal("GONE");
    await h.settle();
    assert.deepEqual(h.log.statuses.map((s) => s.text), ["This chat no longer exists, so your message wasn’t sent."]);
  }

  // 4d. Refusal resolved after the person switched chats: no stale status paints the new chat.
  {
    const h = createHarness({
      blocked: {},
      uids: { "uid-tast": "tast" },
      ...brokenBotGroup(),
    }, { activeChatCode: "dm_bot_tast" });
    h.context.explainPermanentSendRefusal("dm_bot_tast");
    h.context.activeChatCode = "OTHER";
    await h.settle();
    assert.deepEqual(h.log.statuses, [], "status is not painted into another chat");
  }

  // 5. Refusal in another chat without membership: explains the real cause, no repair.
  {
    const h = createHarness({
      blocked: {},
      uids: { "uid-tast": "tast" },
      groups: { G123: { name: "Study", members: { aethon: "AETHON" } } },
    }, { activeChatCode: "G123" });
    h.context.explainPermanentSendRefusal("G123");
    await h.settle();
    assert.deepEqual(h.log.statuses.map((s) => s.text), ["Your account is no longer a member of this chat, so your message wasn’t sent."], "non-member refusal is named");
    assert.deepEqual(h.log.sets.filter((s) => s.path.startsWith("groups/")), [], "other chats are never modified");
  }

  // 6. Blocked account keeps its specific explanation, and it is guarded against stale chats too.
  {
    const h = createHarness({ blocked: { tast: true }, uids: { "uid-tast": "tast" }, groups: {} }, { activeChatCode: "dm_bot_tast" });
    h.context.explainPermanentSendRefusal("dm_bot_tast");
    await h.settle();
    assert.ok(h.log.statuses.some((s) => /blocked from posting/.test(s.text)), "blocked explanation still wins");
  }
  {
    const h = createHarness({ blocked: { tast: true }, uids: { "uid-tast": "tast" }, groups: {} }, { activeChatCode: "OTHER" });
    h.context.explainPermanentSendRefusal("dm_bot_tast");
    await h.settle();
    assert.deepEqual(h.log.statuses, [], "blocked status is not painted into another chat");
  }

  // 7. openChat only re-checks the signed-in account's OWN Bot chat when membership is missing.
  {
    const openStart = source.indexOf("function openChat(code) {");
    const openEnd = source.indexOf("function closeActiveChat()", openStart);
    assert(openStart >= 0 && openEnd > openStart, "openChat exists");
    const openCode = source.slice(openStart, openEnd);
    assert.match(openCode, /if \(meNow && code === botDmCodeFor\(meNow\)\) \{[\s\S]*if \(!openGroup\?\.members \|\| !\(meNow in openGroup\.members\)\) ensureBotDm\(\);/, "openChat is gated to own Bot chat with missing membership");
  }

  console.log("PASS: a Bot chat missing its member row is repaired without duplicating welcome");
  console.log("PASS: healthy, empty-string-member and new Bot chats are left as before");
  console.log("PASS: concurrent ensures share one repair and failures are reported honestly");
  console.log("PASS: send refusals name missing membership and repair only the Bot chat");
})().catch((err) => { console.error(err); process.exit(1); });
