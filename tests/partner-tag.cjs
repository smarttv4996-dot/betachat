"use strict";
// Proves the 💍 partner tag rules:
//   1. the owner awards it on their own profile,
//   2. only an owner award produces a badge,
//   3. everyone can see the badge (it is drawn from public profile data),
//   4. the settings field is owner-only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const rules = JSON.parse(fs.readFileSync(path.join(root, "database.rules.json"), "utf8"));

function extract(startText, endText) {
  const start = app.indexOf(startText);
  const end = app.indexOf(endText, start);
  assert(start >= 0 && end > start, "production block found: " + startText);
  return app.slice(start, end);
}

const partnerSource = extract("let partnerIndexSource = null;", "\n// ---------- manage users panel");

function makeContext(profiles, me, owner) {
  const context = { Map, Object, String };
  vm.createContext(context);
  vm.runInContext(partnerSource, context);
  context.profilesCache = profiles;
  context.myKey = () => me;
  context.isOwner = () => owner;
  context.escapeHtml = (t) => String(t || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  context.escapeAttr = context.escapeHtml;
  return context;
}

// --- 1. a non-owner's "partner" field must not create a tag ---
const fakeAward = makeContext({
  wife: { name: "Wife" },
  notowner: { name: "Not owner", partner: "wife" }, // tries to award it themselves
}, "notowner", false);
assert.equal(fakeAward.partnerTaggedBy("wife"), "", "a non-owner award is ignored");
assert.equal(fakeAward.sweetheartNameHtml("wife"), "", "no mark comes from a non-owner award");

// --- 2. the owner's award tags the partner, and everyone can see it ---
const ownerView = makeContext({
  boss: { name: "Arifin", owner: true, partner: "wife" },
  wife: { name: "Wife" },
  stranger: { name: "Stranger" },
}, "boss", true);
assert.equal(ownerView.partnerTaggedBy("wife"), "boss", "the owner's award is recognised");
const ownerLine = ownerView.sweetheartNameHtml("wife");
assert.match(ownerLine, /sweetheart-line/, "her name gets the quiet sweetheart mark");
assert.match(ownerLine, /💗/, "the mark is a heart, not a ring or a label");
assert.match(ownerLine, /Arifin/, "the mark carries his name");
assert.doesNotMatch(ownerLine, /tag|married|wife/i, "no 'tag' or 'married' wording is shown to anyone");
assert.equal(ownerView.partnerBadgeHtml("wife"), "", "the old badge is gone");
assert.equal(ownerView.sweetheartNameHtml("stranger"), "", "an unmarked account gets nothing");

// --- 3. the bond is PRIVATE: a different signed-in user sees nothing ---
const strangerView = makeContext({
  boss: { name: "Arifin", owner: true, partner: "wife" },
  wife: { name: "Wife" },
  stranger: { name: "Stranger" },
}, "stranger", false);
assert.equal(strangerView.partnerTaggedBy("wife"), "boss", "the data is readable, so the refusal must happen at draw time");
assert.equal(strangerView.sweetheartNameHtml("wife"), "", "a stranger sees her name exactly as it always was");
assert.match(strangerView.sweetheartNameHtml("stranger"), /^$/, "and nothing appears beside anyone else either");

// --- 3b. ...but she still sees it, because it is about her ---
const wifeView = makeContext({
  boss: { name: "Arifin", owner: true, partner: "wife" },
  wife: { name: "Wife" },
  stranger: { name: "Stranger" },
}, "wife", false);
assert.match(wifeView.sweetheartNameHtml("wife"), /Arifin/, "she sees his name beside her own");
assert.equal(wifeView.sweetheartNameHtml("stranger"), "", "she sees nothing on anyone else");
assert.equal(wifeView.partnerTaggedBy("stranger"), "", "and no other account is marked for her");

// --- 4. a self-pointing award is ignored ---
const selfPoint = makeContext({
  boss: { name: "Arifin", owner: true, partner: "boss" },
}, "boss", true);
assert.equal(selfPoint.partnerTaggedBy("boss"), "", "an account cannot tag itself");

// --- 5. the settings field exists and is owner-gated in the UI ---
assert.match(html, /id="partner-username-input"/, "the partner field exists in Edit profile");
assert.match(html, /class="partner-section hidden"/, "the field starts hidden in the markup, so a non-owner never sees a flash of it");
assert.match(app, /section\.classList\.toggle\("hidden", !allowed\)/, "the section is hidden when not allowed");
assert.match(app, /const allowed = isOwner\(\);/, "the field is shown only to the owner");

// --- 6. every write is owner-gated in code, not just in the markup ---
assert.match(app, /if \(!isOwner\(\)\) \{\s*\n\s*if \(partnerError\) partnerError\.textContent = "Only the app owner can set this\.";/,
  "the save action refuses a non-owner");
assert.match(app, /if \(!isOwner\(\)\) \{\s*\n\s*if \(partnerError\) partnerError\.textContent = "Only the app owner can change this\.";/,
  "the remove action refuses a non-owner");

// --- 7. the write target is the owner's own profile ---
assert.match(app, /db\.ref\("profiles\/" \+ myKey\(\) \+ "\/partner"\)\.set\(targetKey\)/,
  "the tag is written on the owner's own profile (the only write the rules allow)");

// --- 8. the database rules enforce owner-only writes on the partner field ---
const partnerRule = rules.rules.profiles.$key.partner[".validate"];
assert.ok(partnerRule.includes("auth.token.owner === true"), "rules require an owner token");
assert.ok(partnerRule.includes("ownerUids"), "rules accept the seeded owner uid list");
assert.ok(partnerRule.includes("newData.val() !== $key"), "rules reject a self-pointing tag");

// --- 9. the mark is drawn on every surface that shows a name ---
assert.match(app, /profileviewName\.innerHTML = escapeHtml\(p\.name\) \+ verifiedBadgeHtml\(key\) \+ sweetheartNameHtml\(key\)/,
  "profile view shows the mark");
assert.match(app, /const nameHtml = escapeHtml\(p\.name\) \+ verifiedBadgeHtml\(otherKey \|\| g\.name\) \+ \(otherKey \? sweetheartNameHtml\(otherKey\) : ""\)/,
  "the chat header shows the mark");
assert.match(app, /sweetheartNameHtml\(otherMemberKeys\(g\)\[0\]\)/,
  "the chat list shows the mark");

// --- 10. the theme she gets: automatic, romantic, and dismissible by her ---
assert.match(app, /function sweetheartThemeWanted\(\)/, "her theme is decided by the bond, not a switch");
assert.match(app, /!sweetheartThemeDeclined\(\)/, "her own refusal is respected");
assert.match(app, /localStorage\.setItem\(SWEETHEART_SKIN_KEY, "off"\)/, "dismissing stores her choice");
assert.match(app, /document\.documentElement\.getAttribute\("data-skin"\) === "birthday"\) return;/, "her birthday theme still wins");

console.log("PASS: a non-owner cannot create the bond (code and rules)");
console.log("PASS: the bond is written on the owner's own profile, so only he can make it");
console.log("PASS: only the owner and she can see his name beside hers — nobody else");
console.log("PASS: no 'tag' or 'married' label is ever rendered");
console.log("PASS: an account cannot mark itself");
console.log("PASS: the Edit-profile field is owner-only, and both write paths re-check");
console.log("PASS: the mark is drawn in the chat list, chat header and profile view");
console.log("PASS: her Love theme starts automatically and she can dismiss it");
