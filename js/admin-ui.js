// ---------- BetaChat — Admin dashboard ----------
//
// A shell around the moderation tools an Admin already has. It adds no new data
// path and no new privilege: the Reports inbox and the bot-conversation queue are
// the SAME elements js/app.js renders (moved in when this sheet opens, put back
// when it closes), and blocking stays on the profile screen where the
// server-verified admin-block check lives.
//
// Deliberately absent, and asserted absent by tests/admin-dashboard.test.js:
// every owner-only control — broadcasts, scheduled broadcasts, the pinned
// announcement, birthday/festive themes, storage migration, story cleanup, the
// bot's personality, the admins roster, the permission matrix and the owner
// activity log. An Admin never inherits an Owner capability.
(function () {
  "use strict";

  var backdrop = document.getElementById("modal-admin-dashboard-backdrop");
  var modal = document.getElementById("admin-dashboard-modal");
  if (!backdrop || !modal) return;                  // older shell without the sheet

  var $ = function (id) { return document.getElementById(id); };
  var root = $("admin-dashboard");
  var tabsBar = $("admin-tabs");
  var statusEl = $("admin-dashboard-status");
  var TABS = ["overview", "reports", "help", "members", "scope"];
  var STORE_KEY = "betachat-admin-tab";
  var OPEN_BTN = "admin-dashboard-btn";

  var current = "overview";
  var lastRefresh = 0;
  var REFRESH_THROTTLE_MS = 2500;

  function safe(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }
  function tabButton(name) { return tabsBar.querySelector('[data-admin-tab="' + name + '"]'); }
  function panelFor(name) { return document.querySelector('[data-admin-panel="' + name + '"]'); }
  function isOpen() { return !backdrop.classList.contains("hidden"); }
  function say(text) { if (statusEl) statusEl.textContent = text || ""; }

  // Only an Admin or an Owner may open this. js/permissions.js is the single
  // source of truth for that; if it is missing we fall back to app.js's own
  // isSiteAdmin() rather than guessing.
  function mayOpen() {
    var perms = window.BetaPermissions;
    if (perms && typeof perms.can === "function") return !!perms.can("moderation.dashboard");
    return !!(typeof isSiteAdmin === "function" && safe(isSiteAdmin, false));
  }

  // ---------- the two relocated lists ----------
  // Recorded once, restored on close, so the standalone screens keep working.
  var moved = [];
  function adopt(elementId, hostId) {
    var el = $(elementId), host = $(hostId);
    if (!el || !host || !el.parentNode) return;
    if (el.parentNode === host) return;             // already in place
    moved.push({ el: el, parent: el.parentNode, next: el.nextSibling });
    host.appendChild(el);
  }
  function restore() {
    moved.forEach(function (m) {
      if (m.parent) {
        if (m.next && m.next.parentNode === m.parent) m.parent.insertBefore(m.el, m.next);
        else m.parent.appendChild(m.el);
      }
    });
    moved = [];
  }

  // ---------- painting ----------
  var paintButtons = function (active) {
    current = active;
    TABS.forEach(function (n) {
      var btn = tabButton(n), panel = panelFor(n);
      var on = n === active;
      if (btn) { btn.setAttribute("aria-selected", on ? "true" : "false"); btn.tabIndex = on ? 0 : -1; }
      if (panel) panel.hidden = !on;
    });
  };

  function countBadge() {
    // The Settings row shows a dot while reports are waiting — read from the same
    // cache the Reports screen uses, so the two can never disagree.
    var badge = $("admin-dashboard-badge");
    if (!badge) return;
    var read = safe(function () {
      if (typeof db === "undefined" || !db || !db.ref) return null;
      return db.ref("reports").once("value");
    }, null);
    if (!read || !read.then) return;
    read.then(function (snap) {
      var open = 0;
      safe(function () { snap.forEach(function (c) { var v = c.val(); if (v && (v.status || "open") === "open") open++; }); }, null);
      badge.classList.toggle("hidden", !open);
    }).catch(function () { /* keep whatever we had */ });
  }

  // The four tiles open with "—". While the three reads are in flight they shimmer
  // instead (css §17), and every exit from this function stops the shimmer — data,
  // "unavailable" or the give-up sweep in owner-ui.js.
  function tilesBusy(on) {
    var box = root.querySelector(".admin-tiles");
    if (box) box.classList.toggle("is-loading", !!on);
  }

  function paintOverview() {
    if (!mayOpen()) return;
    var read = safe(function () {
      if (typeof db === "undefined" || !db || !db.ref) return null;
      return Promise.all([
        db.ref("reports").once("value"),
        db.ref("appointments").once("value"),
        db.ref("botConversations").once("value"),
      ]);
    }, null);
    var listBox = $("admin-overview-reports");
    if (!read || !read.then) {
      tilesBusy(false);
      if (listBox) listBox.innerHTML = '<div class="member-row-status">Unavailable right now.</div>';
      return;
    }
    tilesBusy(true);
    if (listBox) listBox.innerHTML = '<div class="member-row-status">Loading…</div>';
    read.then(function (out) {
      var reports = [], open = 0, resolved = 0;
      safe(function () {
        out[0].forEach(function (c) {
          var v = c.val() || {};
          var status = v.status || "open";
          if (status === "open") { open++; reports.push({ id: c.key, v: v }); } else resolved++;
        });
      }, null);
      var waiting = 0, conversations = 0;
      safe(function () { out[1].forEach(function (c) { var v = c.val(); if (v && v.status === "pending") waiting++; }); }, null);
      safe(function () { out[2].forEach(function () { conversations++; }); }, null);

      var set = function (id, n) { var el = $(id); if (el) el.textContent = String(n); };
      set("admin-tile-reports-open", open);
      set("admin-tile-reports-resolved", resolved);
      set("admin-tile-help-waiting", waiting);
      set("admin-tile-bot-chats", conversations);
      tilesBusy(false);                          // numbers are in: stop shimmering

      if (!listBox) return;
      if (!reports.length) {
        listBox.innerHTML = '<div class="member-row-status">Nothing waiting — the inbox is clear.</div>';
        return;
      }
      reports.sort(function (a, b) { return (a.v.ts || 0) - (b.v.ts || 0); });   // oldest first
      var esc = (window.BetaAudit && BetaAudit.esc) ? BetaAudit.esc : function (t) {
        return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
          return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
      };
      listBox.innerHTML = reports.slice(0, 4).map(function (r) {
        var when = (typeof timeLabel === "function") ? safe(function () { return timeLabel(r.v.ts || Date.now()); }, "") : "";
        return '<button type="button" class="admin-mini-row" data-admin-goto="reports">' +
          "<strong>" + esc(r.v.targetName || r.v.targetKey || "A member") + "</strong>" +
          "<span>" + esc(r.v.reason || "No reason given") + "</span>" +
          "<small>" + esc(when) + "</small></button>";
      }).join("");
    }).catch(function () {
      tilesBusy(false);                          // the read failed: dashes, not a stuck shimmer
      if (listBox) listBox.innerHTML = '<div class="member-row-status">Couldn’t load reports.</div>';
    });
  }

  function paintReports(force) {
    // js/app.js owns this data; call its renderer so there is exactly one piece of
    // code fetching and one place the markup is decided.
    if (typeof window.renderReports !== "function") return;
    var now = Date.now();
    if (!force && now - lastRefresh < REFRESH_THROTTLE_MS) return;
    lastRefresh = now;
    safe(window.renderReports, null);
  }

  function paintHelp() {
    if (typeof window.renderBotRequestsList !== "function") return;
    safe(window.renderBotRequestsList, null);
  }

  function paintScope() {
    var box = $("admin-scope");
    var perms = window.BetaPermissions;
    if (!box || !perms || typeof perms.renderScope !== "function") return;
    safe(function () { perms.renderScope(box); }, null);
  }

  // ---------- members ----------
  var searchEl = $("admin-member-search");
  var memberList = $("admin-member-list");

  function memberRow(key, prof) {
    var name = (prof && prof.name) || key;
    var badges = "";
    if (typeof isSiteAdmin === "function" && safe(function () { return isSiteAdmin(key); }, false)) {
      if (typeof isOwner === "function" && safe(function () { return isOwner(key); }, false)) badges += '<span class="admin-tag admin-tag-owner">Owner</span>';
      else badges += '<span class="admin-tag admin-tag-admin">Admin</span>';
    }
    var esc = function (t) {
      return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    };
    return '<div class="admin-member-row" data-admin-member="' + esc(key) + '">' +
      '<div class="admin-member-who"><strong>' + esc(name) + "</strong>" + badges +
      '<span class="admin-member-key">@' + esc(key) + "</span></div>" +
      '<button type="button" class="button ghost small" data-admin-profile="' + esc(key) + '">Open profile</button></div>';
  }

  function paintMembers() {
    if (!memberList) return;
    var term = (searchEl && searchEl.value || "").trim().toLowerCase();
    var cache = window.profilesCache;
    var keys = cache ? Object.keys(cache) : [];
    if (!keys.length) {
      memberList.innerHTML = '<div class="member-row-status">Profiles haven’t loaded yet — try again in a moment.</div>';
      return;
    }
    var hits = keys.filter(function (k) {
      if (!term) return true;
      var name = String((cache[k] || {}).name || "").toLowerCase();
      return k.indexOf(term) !== -1 || name.indexOf(term) !== -1;
    }).sort(function (a, b) {
      var an = String((cache[a] || {}).name || a).toLowerCase(), bn = String((cache[b] || {}).name || b).toLowerCase();
      return an < bn ? -1 : an > bn ? 1 : 0;
    });
    memberList.innerHTML = hits.length
      ? hits.slice(0, 40).map(function (k) { return memberRow(k, cache[k]); }).join("")
      // v102: same shared "no results" look as the other searches (safe term —
      // local `<>&` strip above plus a fixed wrapper around it).
      : '<div class="no-results"><span class="no-results-icon" aria-hidden="true">🔍</span><strong>No one matches “' + String(term).replace(/[<>&]/g, "") + '”</strong><span>Try a name or a username (the @handle).</span></div>';
  }

  if (searchEl) searchEl.addEventListener("input", paintMembers);
  if (memberList) {
    memberList.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-admin-profile]") : null;
      if (!btn) return;
      var key = btn.getAttribute("data-admin-profile");
      if (typeof window.openProfileView === "function") safe(function () { window.openProfileView(key, key); }, null);
    });
  }

  // ---------- phone layout: the same accordion the owner dashboard uses ----------
  // Reuses the owner's classes (.owner-acc-item etc.) so §11 of the stylesheet
  // styles both sheets and there is only one look to maintain. Nothing is cloned:
  // the real tab buttons and panels are moved into the rows.
  var mq = (typeof window.matchMedia === "function")
    ? window.matchMedia("(max-width: 720px)")
    : { matches: false, addEventListener: null, addListener: null };
  var accordionOn = false;
  var openSet = {};

  function accItem(name) { return root.querySelector('.owner-acc-item[data-acc="' + name + '"]'); }

  function buildAccordion() {
    if (accordionOn) return;
    TABS.forEach(function (name) {
      var btn = tabButton(name), panel = panelFor(name);
      if (!btn || !panel) return;
      var item = document.createElement("div");
      item.className = "owner-acc-item";
      item.setAttribute("data-acc", name);
      item.setAttribute("aria-expanded", openSet[name] ? "true" : "false");
      item.appendChild(btn);
      item.appendChild(panel);
      root.appendChild(item);
    });
    tabsBar.classList.add("owner-acc");
    modal.classList.add("owner-accordion");
    accordionOn = true;
  }

  function destroyAccordion() {
    if (!accordionOn) return;
    TABS.forEach(function (name) {
      var btn = tabButton(name), panel = panelFor(name);
      if (btn) tabsBar.appendChild(btn);
      if (panel) root.appendChild(panel);
    });
    Array.prototype.slice.call(root.querySelectorAll(".owner-acc-item")).forEach(function (i) { i.remove(); });
    tabsBar.classList.remove("owner-acc");
    modal.classList.remove("owner-accordion");
    accordionOn = false;
  }

  function setAccordion(on) {
    if (on === accordionOn) return;
    if (on) buildAccordion(); else destroyAccordion();
    if (on) openSet = {}; openSet[current] = true;
    paintButtons(current);
  }

  // painting has to respect the accordion: a panel follows its row, not the tab
  paintButtons = function (active) {
    current = active;
    TABS.forEach(function (n) {
      var btn = tabButton(n), panel = panelFor(n);
      var on = n === active;
      if (btn) { btn.setAttribute("aria-selected", on ? "true" : "false"); btn.tabIndex = on ? 0 : -1; }
      if (panel) panel.hidden = accordionOn ? !openSet[n] : !on;
      var item = accItem(n);
      if (item) {
        var expanded = accordionOn ? !!openSet[n] : on;
        item.setAttribute("aria-expanded", expanded ? "true" : "false");
        if (btn) btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      }
    });
  };

  var onViewportChange = function () { setAccordion(!!mq.matches); };
  if (mq.addEventListener) mq.addEventListener("change", onViewportChange);
  else if (mq.addListener) mq.addListener(onViewportChange);

  // ---------- opening / closing ----------
  function openDashboard(name) {
    if (!mayOpen()) return;
    backdrop.classList.remove("hidden");
    setAccordion(!!mq.matches);      // the dashboard is open now; layout for this width
    adopt("reports-list", "admin-reports-host");
    adopt("botrequests-list", "admin-help-host");
    show(name || current || "overview");
    say("");
    paintOverview();
    countBadge();
  }

  function closeDashboard() {
    restore();                                       // lists go home before we hide
    backdrop.classList.add("hidden");
    say("");
  }

  var show = function (name, opts) {
    opts = opts || {};
    if (TABS.indexOf(name) === -1) name = "overview";
    if (accordionOn) {
      // A ROW TAP (opts.toggle) folds a row that is already open and unfolds it
      // otherwise; every other caller simply wants that row open. Getting this
      // wrong once made the opening paint fold the section it had just opened.
      current = name;
      if (opts.toggle && openSet[name]) delete openSet[name];
      else openSet[name] = true;
    }
    paintButtons(name);
    try { localStorage.setItem(STORE_KEY, name); } catch (e) { /* private mode */ }
    if (name === "overview") paintOverview();
    else if (name === "reports") paintReports(opts.force === true);
    else if (name === "help") paintHelp();
    else if (name === "members") paintMembers();
    else if (name === "scope") paintScope();
    if (accordionOn) {
      var item = accItem(name);
      if (item && typeof item.scrollIntoView === "function") {
        safe(function () { item.scrollIntoView({ block: "nearest" }); }, null);
      }
    }
  };

  // the Settings row that opens it
  var opener = $(OPEN_BTN);
  if (opener) opener.addEventListener("click", function () {
    var remembered = "overview";
    try { remembered = localStorage.getItem(STORE_KEY) || "overview"; } catch (e) { /* ignore */ }
    openDashboard(remembered);
  });

  // Delegated from the whole dialog, not from the tab bar: in accordion mode the
  // buttons are re-parented into the scrolling body, so a listener on #admin-tabs
  // would never hear their clicks (identical trap to the owner dashboard's).
  modal.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest("[data-admin-tab]") : null;
    if (btn) show(btn.getAttribute("data-admin-tab"), { toggle: true });   // tapping the open row folds it
  });
  modal.addEventListener("keydown", function (e) {
    if (accordionOn) return;              // rows are ordinary buttons: Enter/Space toggles them
    var keys = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 };
    var i = TABS.indexOf(current), next = null;
    if (keys[e.key]) next = (i + keys[e.key] + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    show(TABS[next], { force: true });
    var btn = tabButton(TABS[next]);
    if (btn) btn.focus();
  });

  ["admin-dashboard-close-btn", "admin-dashboard-close-bottom-btn"].forEach(function (id) {
    var btn = $(id);
    if (btn) btn.addEventListener("click", closeDashboard);
  });
  backdrop.addEventListener("click", function (e) { if (e.target === backdrop) closeDashboard(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen()) closeDashboard();
  });

  var refresh = $("admin-refresh-btn");
  if (refresh) refresh.addEventListener("click", function () { paintOverview(); countBadge(); });

  var scopeJump = $("admin-open-scope");
  if (scopeJump) scopeJump.addEventListener("click", function () { show("scope"); });

  if (root) {
    root.addEventListener("click", function (e) {
      var go = e.target && e.target.closest ? e.target.closest("[data-admin-goto]") : null;
      if (go) show(go.getAttribute("data-admin-goto"), { force: true });
    });
  }

  // Keep the badge honest after the reports inbox is worked, without touching app.js.
  document.addEventListener("click", function (e) {
    var el = e.target;
    if (el && el.closest && el.closest("#reports-list, #modal-reports-backdrop")) setTimeout(countBadge, 400);
  });

  // Refresh whatever is on screen when the sheet is reopened by anything else.
  new MutationObserver(function () {
    if (isOpen()) return;                       // only react to closing
    restore();                                  // belt and braces: never leave a list stranded
  }).observe(backdrop, { attributes: true, attributeFilter: ["class"] });

  // ---------- hook for app.js ----------
  // The lists this dashboard hosts keep their OWN click handlers (app.js binds
  // per row, not by delegation), and one of them opens a chat. If that happens
  // while the list is inside this sheet, the chat would open BEHIND it and look
  // like nothing happened — so app.js asks us to stand down first.
  window.BetaAdminDash = {
    close: closeDashboard,
    hosts: function (el) {
      return !!(el && el.closest && el.closest("#admin-dashboard"));
    },
  };

  // First paint: hide every panel but the remembered one so nothing flashes.
  var remembered = "overview";
  try { remembered = localStorage.getItem(STORE_KEY) || "overview"; } catch (e) { /* ignore */ }
  if (TABS.indexOf(remembered) === -1) remembered = "overview";
  current = remembered;
  openSet = {}; openSet[remembered] = true;
  // no accordion yet: it is built when the sheet actually opens
  paintButtons(remembered);
  countBadge();
})();
