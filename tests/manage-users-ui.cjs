"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const style = fs.readFileSync(path.join(root, "css/style.css"), "utf8");
const theme = fs.readFileSync(path.join(root, "css/theme.css"), "utf8");
const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
const start = html.indexOf('  <!-- MANAGE USERS (owner only) -->');
const end = html.indexOf('  <!-- v91: OWNER-ONLY USER DELETION WIZARD', start);
assert(start >= 0 && end > start, "Manage Users panel markup exists");
const panel = html.slice(start, end);
assert.match(panel, /class="modal manage-users-modal" aria-labelledby="manage-users-title"/, "Manage Users dialog is named by its heading");
assert.match(panel, /<h3 id="manage-users-title">Manage users<\/h3>/, "Manage Users dialog title has the referenced id");

const sampleUsers = {
  owner: "Example Owner",
  ALPHA: "Very Long Display Name That Should Wrap Nicely",
  blocked: "Unbroken".repeat(18),
  member: '<img src=x onerror="window.injected=true">',
};

function sourceBetween(first, last) {
  const from = app.indexOf(first);
  const to = app.indexOf(last, from);
  assert(from >= 0 && to > from, `source boundaries: ${first}`);
  return app.slice(from, to);
}

const loadHandlers = sourceBetween('let manageUsersLoadState = "idle";', "function closeOwnerDashboard()");
const renderHandlers = sourceBetween('modalManageUsersBackdrop.addEventListener("click",', "// =====================================================================\n// v91: OWNER-ONLY USER DELETION WIZARD");
const fixture = `
  const el = (id) => document.getElementById(id);
  const manageUsersBtn = el("manage-users-btn");
  const modalManageUsersBackdrop = el("modal-manageusers-backdrop");
  const manageUsersList = el("manageusers-list");
  const manageUsersSearch = el("manageusers-search");
  const manageUsersSearchClear = el("manageusers-search-clear");
  const manageUsersSummary = el("manageusers-summary");
  const manageUsersCloseBtn = el("manageusers-close-btn");
  const manageUsersCloseTopBtn = el("manageusers-close-top-btn");
  let allUsernamesCache = {};
  window.requests = [];
  window.presenceStarts = 0;
  window.isTestOwner = true;
  const db = { ref(path) {
    if (path !== "usernames") throw new Error("Unexpected database access: " + path);
    return { once() { return new Promise((resolve, reject) => window.requests.push({ resolve, reject })); } };
  } };
  function isOwner(key) { return key === undefined ? window.isTestOwner : key === "owner"; }
  function myKey() { return "owner"; }
  function isSiteAdmin(key) { return key === "ALPHA"; }
  function isVerified(key) { return key === "ALPHA" || key === "owner"; }
  function isBlocked(key) { return key === "blocked"; }
  function blockReasonFor(key) { return key === "blocked" ? "Repeated spam reports" : ""; }
  function isHiddenFromAdmins() { return false; }
  function birthdayForcedFor() { return false; }
  function loveGiftActive() { return false; }
  const loveGiftCache = {};
  function festiveForcedFor() { return false; }
  const birthdayPolicy = { mode: "off", users: {} };
  const manageUsersPresenceCache = { owner: { state: "online" } };
  function presenceLabel(p) { return p && p.state === "online" ? "online" : "offline"; }
  function escapeHtml(value) { const node = document.createElement("span"); node.textContent = value; return node.innerHTML.replace(/"/g, "&quot;"); }
  function canBlock() { return true; }
  function syncManageUsersPresenceListeners() { ++window.presenceStarts; }
  function stopManageUsersPresence() {}
`;

async function setup(page, themeName = "dark") {
  await page.route("**/*", (route) => route.abort());
  await page.setContent(`<!doctype html><html data-theme="${themeName}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${style}\n${theme}</style></head><body><button id="manage-users-btn">Manage users</button>${panel}</body></html>`);
  await page.addScriptTag({ content: fixture + loadHandlers + renderHandlers });
}

async function resolveRequest(page, index, users = sampleUsers) {
  await page.evaluate(({ index, users }) => { window.requests[index].resolve({ val: () => users }); }, { index, users });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  browser.on("page", (page) => page.on("pageerror", (error) => errors.push(error.message)));
  try {
    for (const viewport of [{ width: 320, height: 640 }, { width: 375, height: 812 }, { width: 568, height: 320 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      for (const themeName of ["dark", "light"]) {
        const page = await browser.newPage({ viewport });
        await setup(page, themeName);
        await page.locator("#manage-users-btn").click();
        await resolveRequest(page, 0);
        await page.locator(".manageusers-row").first().waitFor();
        await page.locator(".manage-users-modal").evaluate(async (modal) => {
          await Promise.all(modal.getAnimations().map((animation) => animation.finished));
        });

        const metrics = await page.evaluate(() => {
          const modal = document.querySelector(".manage-users-modal");
          const list = document.querySelector("#manageusers-list");
          const search = document.querySelector("#manageusers-search");
          const done = document.querySelector("#manageusers-close-btn");
          const rect = (element) => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom }; };
          return {
            viewport: [innerWidth, innerHeight],
            overflow: document.documentElement.scrollWidth - innerWidth,
            listOverflow: list.scrollWidth - list.clientWidth,
            modal: rect(modal), search: rect(search), done: rect(done),
            dialogLabel: modal.getAttribute("aria-labelledby"), dialogTitle: document.getElementById(modal.getAttribute("aria-labelledby"))?.textContent,
            searchTextLeft: search.getBoundingClientRect().left + parseFloat(getComputedStyle(search).paddingLeft),
            searchIconRight: document.querySelector(".manage-users-searchbox > svg").getBoundingClientRect().right,
            list: { ...rect(list), scrollHeight: list.scrollHeight, clientHeight: list.clientHeight },
            rows: Array.from(list.querySelectorAll(".manageusers-row")).map(rect),
            buttons: Array.from(list.querySelectorAll(".manageusers-row-actions button")).map(rect),
            focus: getComputedStyle(search, ":focus-visible").outlineStyle,
          };
        });
        assert.equal(metrics.overflow, 0, `${viewport.width}px ${themeName}: no horizontal overflow`);
        assert(metrics.modal.width <= viewport.width, `${viewport.width}px ${themeName}: modal fits viewport`);
        assert.equal(metrics.dialogTitle, "Manage users", `${viewport.width}px ${themeName}: dialog has an accessible name`);
        assert(metrics.search.width >= 200, `${viewport.width}px ${themeName}: search remains usable`);
        assert(metrics.searchTextLeft >= metrics.searchIconRight + 5, `${viewport.width}px ${themeName}: search text clears the icon`);
        assert.equal(metrics.rows.length, Object.keys(sampleUsers).length, `${viewport.width}px ${themeName}: real renderer creates all rows`);
        assert.equal(metrics.listOverflow, 0, `${viewport.width}px ${themeName}: long names do not overflow the list`);
        assert(metrics.list.scrollHeight > metrics.list.clientHeight, `${viewport.width}px ${themeName}: long user list scrolls inside panel`);
        assert(metrics.done.bottom <= viewport.height, `${viewport.width}px ${themeName}: Done remains visible`);
        assert(metrics.modal.y >= 0 && metrics.modal.bottom <= viewport.height, `${viewport.width}px ${themeName}: panel stays vertically within viewport`);
        assert(metrics.buttons.every((button) => button.width >= 24 && button.height >= 24), `${viewport.width}px ${themeName}: actions meet minimum target size`);
        if (process.env.MANAGE_USERS_SCREENSHOTS && [375, 1440].includes(viewport.width)) {
          fs.mkdirSync(process.env.MANAGE_USERS_SCREENSHOTS, { recursive: true });
          await page.screenshot({ path: path.join(process.env.MANAGE_USERS_SCREENSHOTS, `${viewport.width}-${themeName}.png`) });
        }
        console.log(`PASS ${viewport.width}x${viewport.height} ${themeName}: modal, search, rows, action targets, internal scroll and Done visibility`);
        await page.close();
      }
    }
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await setup(page);
    const search = page.getByRole("searchbox", { name: "Search users" });
    const summary = page.locator("#manageusers-summary");
    await page.locator("#manage-users-btn").click();
    await search.fill("alpha");
    assert.equal(await summary.textContent(), "Loading…", "search preserves pending state");
    assert.equal(await page.locator("#manageusers-list").getAttribute("aria-busy"), "true");
    await page.evaluate(() => window.requests[0].reject(new Error("Offline fixture")));
    await page.getByRole("button", { name: "Try again" }).waitFor();
    await search.fill("ALPHA");
    assert.equal(await page.getByRole("button", { name: "Try again" }).count(), 1, "search preserves recoverable error");
    await page.getByRole("button", { name: "Try again" }).click();
    await resolveRequest(page, 1);
    await page.locator(".manageusers-row").first().waitFor();
    assert.equal(await summary.textContent(), "1 of 4 users", "case-insensitive username search and count");
    await page.getByRole("button", { name: "Clear user search" }).click();
    assert.equal(await summary.textContent(), "4 users");
    assert.equal(await search.evaluate((input) => document.activeElement === input), true, "clear restores search focus");
    assert.equal(await page.locator(".manageusers-row img").count(), 0, "display names remain escaped");
    assert.equal(await page.locator(".manageusers-dangerzone").count(), 3, "destructive controls remain grouped for non-owner rows");
    await search.fill("VERY LONG");
    assert.equal(await summary.textContent(), "1 of 4 users", "display-name search");
    await search.fill("no matching account");
    assert.equal(await summary.textContent(), "0 of 4 users");
    assert.equal(await page.getByText("No matching users", { exact: true }).count(), 1);
    await page.getByRole("button", { name: "Clear user search" }).click();
    await page.locator("#manageusers-close-top-btn").click();
    await page.locator("#manage-users-btn").click();
    await page.locator("#manageusers-close-btn").click();
    const starts = await page.evaluate(() => window.presenceStarts);
    await resolveRequest(page, 2, { stale: "Stale account" });
    assert.equal(await page.evaluate(() => window.presenceStarts), starts, "closed request never starts presence listeners");
    await page.locator("#manage-users-btn").click();
    await page.locator("#manageusers-close-btn").click();
    await page.locator("#manage-users-btn").click();
    await resolveRequest(page, 4);
    await page.evaluate(() => window.requests[3].reject(new Error("Old request")));
    assert.equal(await summary.textContent(), "4 users", "stale error cannot replace a newer result");
    await page.locator("#manageusers-close-btn").click();
    await page.locator("#manage-users-btn").click();
    await resolveRequest(page, 5, {});
    assert.equal(await page.getByText("No users yet", { exact: true }).count(), 1);
    assert.equal(await summary.textContent(), "0 users");
    await page.locator("#manageusers-close-btn").click();
    await page.evaluate(() => { window.isTestOwner = false; });
    await page.locator("#manage-users-btn").click();
    assert.equal(await page.evaluate(() => window.requests.length), 6, "non-owner cannot load panel data");
    assert.deepEqual(errors, [], "no fixture JavaScript errors");
    console.log("PASS actual handlers: loading, retry, search, counts, clear/focus, empty states, escaping, action groups, stale requests and owner gate");
    await page.close();
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
