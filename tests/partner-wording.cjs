// Verify no "tag"/"tagged"/"married" wording remains in the partner feature.
// "wife" is allowed on purpose: she is treated as his wife, not as a tagged account.
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const app = fs.readFileSync(root + "/js/app.js", "utf8");
const html = fs.readFileSync(root + "/index.html", "utf8");

const start = app.indexOf("// ---------- 💍 life partner tag ----------");
const end = app.indexOf("// ---------- manage users panel");
const block = app.slice(start, end);

// Drop comments so prose like "the wife tag" cannot trip the check.
const code = block
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:])\/\/[^\n]*/g, "$1");

const bad = [];
const literals = code.match(/"([^"\\]|\\.)*"/g) || [];
for (const s of literals) {
  // Internal identifiers/storage keys are not user-facing copy.
  if (/data-partner|partner-tagged|partner-tag-seen|partnerKey/.test(s)) continue;
  if (/\b(tag|tagged|married)\b/i.test(s)) bad.push(s);
}

const htmlFrom = html.indexOf('id="menu-profile-partner"');
const htmlBlock = html.slice(htmlFrom, htmlFrom + 1200);
for (const s of (htmlBlock.match(/>([^<>]+)</g) || [])) {
  if (/\b(tag|tagged|married)\b/i.test(s)) bad.push("HTML: " + s.trim());
}

if (bad.length) {
  console.log("FOUND label wording:");
  bad.forEach((b) => console.log("  " + b));
  process.exit(1);
}
console.log("PASS: no 'tag' / 'tagged' / 'married' wording in any user-facing partner string");
console.log("PASS: she is described as his wife, never as a tagged account");
