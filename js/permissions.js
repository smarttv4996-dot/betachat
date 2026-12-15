// ---------- BetaChat — explicit Owner / Admin / Member permission model ----------
//
// ONE place that says who may do what. Everything else reads from it:
//   • the Settings rows and the Owner dashboard show/hide through [data-cap]
//   • Administration → Permissions renders the matrix from CAPABILITIES
//   • js/owner-ui.js asks can() before it opens anything
//
// The three roles are a strict ladder:
//
//   member  (rank 0)  every signed-in person — chat, own profile, report, ask for help
//   admin   (rank 1)  member + moderation (reports, help requests, blocking ordinary members)
//   owner   (rank 2)  admin + every global switch (broadcast, themes, storage, bot, admins…)
//
// An Admin NEVER inherits an Owner capability. Admin capabilities are listed one
// by one below — nothing is granted implicitly, so adding a new global control
// gives it to the Owner only until somebody deliberately grants it to admins.
//
// Two kinds of gate, deliberately different:
//   data-cap        HIDE-ONLY. Used on sheets/modals. A closed panel can never be
//                   opened by this layer, so a stale role can't flash the Owner
//                   dashboard on screen. The owning code reveals it.
//   data-cap-show   TWO-WAY. Used on the Settings menu rows, whose only reason to
//                   be hidden is the role. The model is authoritative for them,
//                   in both directions, and agrees with app.js's own logic.
//
// Enforcement layers (the `by` field on every capability):
//   "ui"        hidden/shown in the interface — convenience, not security
//   "rules"     Firebase Realtime Database security rules
//   "function"  a Netlify function re-checks the caller's role server-side
//   "code"      decided by a value in the source (flagged — not changeable at run time)
//
// The interface layer here only ever HIDES. It never reveals anything: a control
// still has to be opened by the code that owns it, so a permission list that is
// temporarily stale can't flash an owner-only panel on screen.

(function () {
  "use strict";

  var RANK = { "signed-out": -1, member: 0, admin: 1, owner: 2 };

  var CAPABILITIES = [
    // ---- everyone signed in -------------------------------------------------
    { id: "chat.use", role: "member", label: "Chat, groups, stories, polls", by: ["rules"],
      note: "Ordinary use of the app." },
    { id: "account.self", role: "member", label: "Own profile, own theme, notifications", by: ["rules"],
      note: "Each person's own settings — an owner cannot change these for someone else." },
    { id: "report.submit", role: "member", label: "Report a user or a message", by: ["rules"],
      note: "Feeds the Reports inbox that admins work from." },
    { id: "support.askAdmin", role: "member", label: "Ask the bot for a human (help request)", by: ["rules", "function"],
      note: "Creates a request that admins answer." },

    // ---- admin: moderation --------------------------------------------------
    { id: "moderation.reports", role: "admin", label: "Work the Reports inbox", by: ["rules"],
      note: "Open reports on a member or message and mark them resolved." },
    { id: "moderation.helpRequests", role: "admin", label: "Answer admin help requests", by: ["rules"],
      note: "Read the request queue and the bot conversations behind it, and reply as an Admin." },
    { id: "moderation.blockMembers", role: "admin", label: "Block / unblock ordinary members", by: ["function", "rules"],
      note: "Server verified. An admin can never block another admin or an owner." },
    { id: "moderation.dashboard", role: "admin", label: "Open the Admin dashboard", by: ["ui"],
      note: "One place for the three abilities above: the reports inbox, the help queue and a member lookup. It contains no global control — and no owner-only capability is reachable from it." },

    // ---- owner: global ------------------------------------------------------
    { id: "global.dashboard", role: "owner", label: "Open the Owner dashboard", by: ["ui"],
      note: "The whole dashboard is owner-only; admins never see the row in Settings." },
    { id: "global.stats", role: "owner", label: "View global statistics", by: ["function"],
      note: "Total users, messages today, active this week." },
    { id: "global.broadcast", role: "owner", label: "Send a broadcast to everyone", by: ["function"],
      note: "One message into every chat. Cannot be dismissed by the recipient." },
    { id: "global.broadcastSchedule", role: "owner", label: "Schedule and cancel broadcasts", by: ["function"],
      note: "Queued now, sent automatically when the time comes." },
    { id: "global.announcement", role: "owner", label: "Pin the site-wide announcement banner", by: ["rules"],
      note: "System-wide notice on everyone's chat list until they dismiss it." },
    { id: "global.themes", role: "owner", label: "Turn Birthday / festive skins on for everyone", by: ["rules"],
      note: "Global theme configuration — admins can still pick a theme for themselves only." },
    { id: "global.storage", role: "owner", label: "Manage photo & file storage", by: ["function"],
      note: "Move older photos to the cloud." },
    { id: "global.storyCleanup", role: "owner", label: "Clean expired story photos", by: ["function"],
      note: "Permanent and irreversible — deletes expired story photos and their records." },
    { id: "global.botConfig", role: "owner", label: "Configure the AI bot", by: ["rules", "function"],
      note: "Answers on/off, provider status, name, tone, emoji level and extra instructions." },
    { id: "global.activity", role: "owner", label: "Read global activity (audit log)", by: ["rules"],
      note: "Every owner action is recorded here automatically." },
    { id: "global.admins", role: "owner", label: "Manage admins and verified badges", by: ["rules"],
      note: "Promote/demote admins, grant or revoke the verified tick, open Manage users." },
    { id: "global.owners", role: "owner", label: "Owner identity management", by: ["code"],
      note: "Owner is a fixed list — there is no screen to add or remove an owner." },
    { id: "global.moderationOverride", role: "owner", label: "Block admins/owners, hide users from admins", by: ["rules"],
      note: "Owner-only moderation overrides; admins cannot use these on each other or on the owner." }
  ];

  var BY_LABEL = {
    ui: "shown in the app only",
    rules: "enforced by the database",
    function: "enforced on the server",
    code: "built into the app"
  };

  function capById(id) {
    for (var i = 0; i < CAPABILITIES.length; i++) if (CAPABILITIES[i].id === id) return CAPABILITIES[i];
    return null;
  }

  // ---------- who am I ----------
  // Reads the same answers js/app.js already computes (isOwner / isSiteAdmin),
  // so there is only one definition of "owner" in the browser.
  function currentUsername() {
    if (typeof window.username === "string" && window.username) return window.username;
    // js/app.js holds it in `let username` — a global lexical binding, which by
    // language rule never becomes a window property. Read the binding itself.
    // (typeof guard: reading an uninitialised let throws, hence the try/catch.)
    try { if (typeof username === "string" && username) return username; } catch (e) { /* not declared yet */ }
    return "";
  }

  function role() {
    if (!currentUsername()) return "signed-out";
    try { if (typeof window.isOwner === "function" && window.isOwner()) return "owner"; } catch (e) { /* not ready */ }
    try { if (typeof window.isSiteAdmin === "function" && window.isSiteAdmin()) return "admin"; } catch (e) { /* not ready */ }
    return "member";
  }

  // Fail closed: an unknown capability, or a permissions file that hasn't been
  // loaded yet, means "no".
  function can(capId) {
    var cap = capById(capId);
    if (!cap) return false;
    return RANK[role()] >= RANK[cap.role];
  }

  function capabilitiesFor(roleName) {
    return CAPABILITIES.filter(function (c) { return RANK[roleName] >= RANK[c.role]; });
  }

  // ---------- interface gate ----------
  // Every element carrying data-cap is removed from view when the current role
  // doesn't hold that capability. Hide-only by design (see the note at the top).
  function ids(el, attr) {
    return String(el.getAttribute(attr) || "").split(/[\s,]+/).filter(Boolean);
  }
  function applyVisibility(root) {          // hide-only (sheets, panels)
    var nodes = (root || document).querySelectorAll("[data-cap]");
    var hidden = 0;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!ids(el, "data-cap").some(can) && !el.classList.contains("hidden")) { el.classList.add("hidden"); hidden++; }
    }
    return hidden;
  }
  function applyRows(root) {                // two-way (menu rows)
    var unknown = role() === "signed-out";  // fail safe: no identity, no opinion
    var nodes = (root || document).querySelectorAll("[data-cap-show]");
    var changed = 0;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var ok = ids(el, "data-cap-show").some(can);
      if (!ok && unknown) continue;         // leave it to js/app.js, which knows
      if (ok && el.classList.contains("hidden")) { el.classList.remove("hidden"); changed++; }
      else if (!ok && !el.classList.contains("hidden")) { el.classList.add("hidden"); changed++; }
    }
    return changed;
  }
  function applyGates(root) {
    var n = applyVisibility(root);
    n += applyRows(root);
    return n;
  }

  // Re-run after the role caches land (app.js refreshes its UI then too).
  function sync(root) {
    var n = applyGates(root);
    renderAll();
    return n;
  }

  var rendered = { scope: null, matrix: null };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function markerHtml(cap) {
    var server = cap.by.indexOf("rules") !== -1 || cap.by.indexOf("function") !== -1;
    var title = "Kept in check by: " + cap.by.map(function (b) { return BY_LABEL[b] || b; }).join(" · ");
    return '<span class="perm-marker ' + (server ? "perm-locked" : "perm-soft") + '" title="' + esc(title) + '">' +
      (server ? "🔒" : "○") + "</span>";
  }

  function cellHtml(cap, column) {
    var need = RANK[cap.role];
    var have = RANK[column];
    if (need === 0) return '<span class="perm-yes" title="Everyone">✓</span>';
    if (have >= need) return '<span class="perm-yes" title="Allowed">✓</span>';
    if (column === "admin") return '<span class="perm-no" title="Explicitly not inherited from Owner">✕</span>';
    return '<span class="perm-none" title="Not applicable">—</span>';
  }

  function renderMatrix(container) {
    var box = typeof container === "string" ? document.getElementById(container) : container;
    if (!box) return false;
    var html = '<div class="owner-perm-row owner-perm-head" role="row">' +
      '<span role="columnheader">Capability</span>' +
      '<span role="columnheader">Member</span>' +
      '<span role="columnheader">Admin</span>' +
      '<span role="columnheader">Owner</span></div>';
    var lastRole = null;
    CAPABILITIES.forEach(function (cap) {
      if (cap.role !== lastRole) {
        var label = cap.role === "member" ? "Everyone" : cap.role === "admin" ? "Moderation — admin and owner" : "Global — owner only";
        html += '<div class="owner-perm-group" role="row"><span role="cell">' + esc(label) + "</span></div>";
        lastRole = cap.role;
      }
      html += '<div class="owner-perm-row" role="row" title="' + esc(cap.note) + '">' +
        '<span role="cell" class="perm-label">' + markerHtml(cap) + esc(cap.label) + "</span>" +
        '<span role="cell">' + cellHtml(cap, "member") + "</span>" +
        '<span role="cell">' + cellHtml(cap, "admin") + "</span>" +
        '<span role="cell">' + cellHtml(cap, "owner") + "</span></div>";
    });
    box.innerHTML = html;
    rendered.matrix = box;
    return true;
  }

  // The two lists that answer "what does an Admin actually get?" — generated
  // from the same CAPABILITIES table, so it cannot drift from the code.
  function renderScope(container) {
    var box = typeof container === "string" ? document.getElementById(container) : container;
    if (!box) return false;
    var adminOnly = CAPABILITIES.filter(function (c) { return c.role === "admin"; });
    var ownerOnly = CAPABILITIES.filter(function (c) { return c.role === "owner"; });

    function list(items, cls) {
      return items.map(function (c) {
        return '<li class="' + cls + '">' + markerHtml(c) + "<span>" + esc(c.label) +
          '<small>' + esc(c.note) + "</small></span></li>";
      }).join("");
    }
    box.innerHTML =
      '<div class="owner-scope-card can">' +
        "<h5>An Admin can</h5>" +
        '<ul class="owner-scope-list">' + list(adminOnly, "scope-yes") + "</ul>" +
        '<p class="owner-scope-foot">Everything a member can do, plus the three moderation abilities above. Admins act through the Reports inbox, and every block is verified on the server first.</p>' +
      "</div>" +
      '<div class="owner-scope-card cannot">' +
        "<h5>An Admin cannot <em>(never inherited)</em></h5>" +
        '<ul class="owner-scope-list">' + list(ownerOnly, "scope-no") + "</ul>" +
        '<p class="owner-scope-foot">Global actions stay with the Owner only. To give one of these to an admin you would add it to that admin\'s moderation list deliberately — nothing here is inherited by rank.</p>' +
      "</div>";
    rendered.scope = box;
    return true;
  }

  function renderAll() {
    if (rendered.scope || document.getElementById("owner-admin-scope")) renderScope("owner-admin-scope");
    if (rendered.matrix || document.getElementById("owner-permission-matrix")) renderMatrix("owner-permission-matrix");
  }

  function onChange(fn) {
    if (typeof fn !== "function") return;
    listeners.push(fn);
    fn(role());
  }
  var listeners = [];
  function notify() {
    var r = role();
    listeners.forEach(function (fn) { try { fn(r); } catch (e) { /* ignore */ } });
  }

  var MOD = { RANK: RANK, CAPABILITIES: CAPABILITIES, BY_LABEL: BY_LABEL, role: role, can: can,
    capabilitiesFor: capabilitiesFor, applyVisibility: applyVisibility, applyRows: applyRows,
    applyGates: applyGates, sync: sync,
    renderMatrix: renderMatrix, renderScope: renderScope, renderAll: renderAll, onChange: onChange };

  window.BetaPermissions = MOD;

  // ---------- when to re-check ----------
  // The role caches (admins/verified/blocked) arrive asynchronously, so app.js's
  // refreshRoleDependentUi is the natural "roles may have changed" signal. We
  // wrap it rather than editing app.js: the original still runs first.
  function boot() {
    applyGates(document);
    try {
      if (typeof window.refreshRoleDependentUi === "function" && !window.refreshRoleDependentUi.__betachatWrapped) {
        var original = window.refreshRoleDependentUi;
        var wrapped = function () {
          var out = original.apply(this, arguments);
          applyGates(document);
          renderAll();
          notify();
          return out;
        };
        wrapped.__betachatWrapped = true;
        window.refreshRoleDependentUi = wrapped;
      }
    } catch (e) { /* older build without that hook — visibility still ran once above */ }
  }

  // Cheap, idempotent re-checks. Any one of them is enough to reveal the Owner
  // row once the role is known; a missed signal can no longer hide it forever.
  function recheck() { try { applyGates(document); } catch (e) { /* never fatal */ } }
  window.addEventListener("focus", recheck);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) recheck(); });
  window.BetaPermissions.recheck = recheck;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  // The auth session resolves after first paint; give it a second look.
  setTimeout(recheck, 900);
  setTimeout(recheck, 2600);
})();
