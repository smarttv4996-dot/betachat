// ---------- BetaChat — tabbed Owner dashboard (presentation layer) ----------
//
// js/app.js still owns every owner control (it binds each button by id and
// writes every result into #owner-dashboard-status). This file only adds the
// grouping the dashboard was missing, and never replaces app.js behaviour:
//
//   1. TABS      — shows one of six panels (Overview · Communications ·
//                  Appearance · Storage · AI · Administration), remembers
//                  the last one you used, keyboard-navigable (←/→/Home/End).
//   2. STATUS    — mirrors each section's live "summary" chip into the
//                  Overview's System status list, so one screen answers
//                  "what is switched on right now?".
//   3. ROSTER    — lists owners and admins in Administration, so the
//                  permission boundary is visible instead of remembered.
//
// If app.js changes a global we call (loadOwnerMetrics, loadAuditLog, …) the
// call is skipped silently — the panels still render, only the auto-refresh
// on tab switches is lost. Nothing here is required for the dashboard to work.
(function () {
  "use strict";

  var backdrop = document.getElementById("modal-owner-dashboard-backdrop");
  var root = document.getElementById("owner-dashboard");
  var tabsBar = document.getElementById("owner-tabs");
  var modalBox = backdrop.querySelector(".owner-dashboard-modal") || backdrop;
  if (!backdrop || !root || !tabsBar) return;

  var $ = function (id) { return document.getElementById(id); };
  var TAB_NAMES = ["overview", "communications", "appearance", "storage", "bot", "administration"];
  var STORE_KEY = "betachat-owner-tab";
  var REFRESH_THROTTLE_MS = 2500;

  // Panel → the loader functions in app.js that keep it accurate.
  // "__" entries are handled locally by this file.
  var REFRESH_PLAN = {
    overview: ["loadOwnerMetrics", "__cards"],
    communications: ["renderAnnouncementAdmin", "loadScheduledBroadcasts"],
    appearance: ["loadBirthdayAdmin", "loadFestiveAdmin", "loadLoveAdmin"],
    storage: ["loadMediaAdmin", "loadStoryCleanupAdmin"],
    bot: ["loadAiBotAdmin", "loadBotPersonaAdmin"],
    administration: ["loadAuditLog", "__helpRequests", "__roster", "__model"]
  };
  var lastRefreshAt = {};
  var current = "overview";
  var openSet = {};                      // accordion mode: which sections are expanded

  // ---------- layout mode: tabs (wide) vs accordion (phones) ----------
  // Same DOM, same ids, same handlers — on a phone each section becomes a row
  // that expands in place (the row is the tab button, the panel moves inside it),
  // which is what keeps a 6-section dashboard usable at 320px.
  var mq = (typeof window.matchMedia === "function")
    ? window.matchMedia("(max-width: 720px)")
    : { matches: false, addEventListener: null, addListener: null };
  var accordionOn = false;

  function callGlobal(name) {
    try {
      if (typeof window[name] === "function") { window[name](); return true; }
    } catch (e) { /* app.js threw — the panel keeps its current contents */ }
    return false;
  }

  // ---------- 1. tabs ----------
  function tabButton(name) { return modalBox.querySelector('[data-owner-tab="' + name + '"]'); }
  function panelFor(name) { return document.querySelector('[data-owner-panel="' + name + '"]'); }
  function isOpen() { return !backdrop.classList.contains("hidden"); }

  function paintButtons(activeName) {
    TAB_NAMES.forEach(function (n) {
      var btn = tabButton(n);
      var panel = panelFor(n);
      var on = n === activeName;
      if (btn) {
        btn.setAttribute("aria-selected", on ? "true" : "false");
        btn.tabIndex = on ? 0 : -1;
      }
      if (panel) panel.hidden = accordionOn ? !openSet[n] : !on;
      var item = accordionItem(n);
      if (item) {
        var expanded = accordionOn ? !!openSet[n] : on;
        item.setAttribute("aria-expanded", expanded ? "true" : "false");
        if (btn) btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      }
    });
  }

  function activate(name, opts) {
    opts = opts || {};
    if (TAB_NAMES.indexOf(name) === -1) name = "overview";
    current = name;
    if (accordionOn) {                    // a row was tapped: toggle it, leave the others alone
      if (Array.isArray(opts.open)) opts.open.forEach(function (n) { openSet[n] = true; });
      else if (opts.close === true) delete openSet[name];
      else openSet[name] = true;
    }
    paintButtons(name);
    // `focus`/`focusTab` were passed since v76 but never read: the arrow keys moved
    // aria-selected while the focus ring (and the screen-reader cursor) stayed on
    // the old tab button, which had just been given tabindex="-1".
    if (opts.focus) {
      var focusBtn = tabButton(name);
      if (focusBtn && typeof focusBtn.focus === "function") focusBtn.focus();
    }
    try { localStorage.setItem(STORE_KEY, name); } catch (e) { /* private mode */ }
    if (!accordionOn) keepTabVisible();
    else if (opts.scrollIntoView !== false) scrollRowIntoView(name);
    if (!accordionOn || openSet[name]) refreshPanel(name, opts.force === true);
  }

  function accordionItem(name) { return document.querySelector('.owner-acc-item[data-acc="' + name + '"]'); }

  function scrollRowIntoView(name) {
    var item = accordionItem(name);
    if (!item || typeof item.scrollIntoView !== "function") return;
    try { item.scrollIntoView({ block: "nearest" }); } catch (e) { /* older engines */ }
  }

  function keepTabVisible() {
    var btn = tabButton(current);
    if (!btn) return;
    var r = btn.getBoundingClientRect();
    var tr = tabsBar.getBoundingClientRect();
    if (r.left < tr.left + 4) tabsBar.scrollLeft -= (tr.left + 4 - r.left);
    else if (r.right > tr.right - 4) tabsBar.scrollLeft += (r.right - tr.right + 4);
  }

  function refreshPanel(name, force) {
    var now = Date.now();
    if (!force && lastRefreshAt[name] && now - lastRefreshAt[name] < REFRESH_THROTTLE_MS) return;
    lastRefreshAt[name] = now;
    (REFRESH_PLAN[name] || []).forEach(function (entry) {
      if (entry === "__cards") loadOwnerCards();      // the v82 headline counts
      else if (entry === "__helpRequests") loadHelpRequests();
      else if (entry === "__roster") paintRoster();
      else if (entry === "__model") paintModel();
      else callGlobal(entry);
    });
    foldLongHints();                     // phone layout only
    scheduleFoldPasses();
    armSkeletonDeadline();
  }

  modalBox.addEventListener("click", function (e) {
    var card = e.target && e.target.closest ? e.target.closest("[data-owner-goto]") : null;
    if (card) {                              // v84: a headline card opens its section
      activate(card.getAttribute("data-owner-goto"), { focus: false, force: true });
      if (root.scrollTop) root.scrollTop = 0;
      return;
    }
    var btn = e.target && e.target.closest ? e.target.closest("[data-owner-tab]") : null;
    if (!btn) return;
    var name = btn.getAttribute("data-owner-tab");
    if (accordionOn && openSet[name]) {
      activate(name, { focus: false, close: true });   // tapping the open row folds it away
    } else {
      activate(name, { focus: false });
    }
  });

  modalBox.addEventListener("keydown", function (e) {
    if (accordionOn) return;              // rows are ordinary buttons: Enter/Space toggles them
    var keys = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 };
    var i = TAB_NAMES.indexOf(current);
    var next = null;
    if (keys[e.key]) next = (i + keys[e.key] + TAB_NAMES.length) % TAB_NAMES.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TAB_NAMES.length - 1;
    else return;
    e.preventDefault();
    activate(TAB_NAMES[next], { focus: true, focusTab: true });
  });

  // Re-open on whatever tab was last used, and refresh it (app.js has already
  // kicked off the other loaders when the dashboard button was pressed).
  new MutationObserver(function () {
    if (!isOpen()) return;
    onViewportChange();                     // the phone may have been rotated/resized
    var remembered = "overview";
    try { remembered = localStorage.getItem(STORE_KEY) || "overview"; } catch (e) { /* ignore */ }
    if (accordionOn) openSet = { [remembered]: true };
    activate(remembered, { focus: false, force: true, scrollIntoView: false });
    paintConnection();
    paintModel();
    loadOwnerCards();                        // refresh the headline counts
    setTimeout(paintSystemCard, 1200);       // cards finish loading after this
    if (statusNode && statusNode.textContent.trim()) stampMetrics();  // already loaded once this session
    setTimeout(paintRoster, 1800);          // profiles often land a moment later
    setTimeout(reloadMirrors, 1200);
  }).observe(backdrop, { attributes: true, attributeFilter: ["class"] });

  // Closing: press the real close button (app.js listens to it) and, as a
  // safety net, hide the sheet ourselves — the two are idempotent.
  function closeDashboard() {
    var closeBtn = $("owner-dashboard-close-btn");
    if (closeBtn) closeBtn.click();
    backdrop.classList.add("hidden");
  }

  // Esc closes the dashboard (it is always the topmost sheet when open).
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !isOpen()) return;
    closeDashboard();
  });

  // ---------- 1b. build / tear down the phone layout ----------
  // Nothing is cloned: the real buttons and panels are moved, so every id,
  // every listener bound by app.js and every aria-controls keeps working.
  function buildAccordion() {
    if (accordionOn) return;
    TAB_NAMES.forEach(function (name) {
      var btn = tabButton(name);
      var panel = panelFor(name);
      if (!btn || !panel) return;
      var item = document.createElement("div");
      item.className = "owner-acc-item";
      item.setAttribute("data-acc", name);
      item.setAttribute("aria-expanded", openSet[name] ? "true" : "false");
      item.appendChild(btn);
      item.appendChild(panel);
      root.appendChild(item);                   // rows live in the scrolling body, in tab order
    });
    tabsBar.classList.add("owner-acc");
    backdrop.querySelector(".owner-dashboard-modal").classList.add("owner-accordion");
    accordionOn = true;
  }

  function destroyAccordion() {
    if (!accordionOn) return;
    TAB_NAMES.forEach(function (name) {
      var btn = tabButton(name);
      var panel = panelFor(name);
      if (btn) tabsBar.appendChild(btn);        // back into the horizontal tab bar
      if (panel) root.appendChild(panel);       // back into the scrolling body
    });
    Array.prototype.slice.call(modalBox.querySelectorAll(".owner-acc-item")).forEach(function (item) {
      item.remove();                            // the empty wrappers go with them
    });
    tabsBar.classList.remove("owner-acc");
    modalBox.classList.remove("owner-accordion");
    accordionOn = false;
  }

  function setAccordion(on) {
    if (on === accordionOn) return;
    if (on) buildAccordion(); else destroyAccordion();
    // whichever section the owner was looking at stays the open one
    if (on) openSet = { [current]: true };
    paintButtons(current);
  }

  // ---------- 1b. Phones: wordy explanations fold away ----------
  // The panels explain themselves in full sentences. That is right on a laptop and
  // three extra screens of scrolling at 320px, where the paragraphs push the actual
  // controls out of view. In the phone layout anything longer than ~3 lines is
  // clamped behind a "More" toggle; the markup is untouched, so the text is always
  // one tap away and the wide layout shows every word as before.
  var HINT_MIN = 150;                                  // characters — about 3 lines at 320px
  var HINT_INLINE_OK = /^(CODE|STRONG|EM|B|I|A|BR|SMALL|SPAN|U|MARK)$/;

  function isTextBlock(el) {
    if (!/^(P|DIV|SPAN|SMALL|LI)$/.test(el.tagName)) return false;
    for (var i = 0; i < el.children.length; i++) {      // inline styling is fine
      if (!HINT_INLINE_OK.test(el.children[i].tagName)) return false;
    }
    return true;
  }

  function foldLongHints() {
    if (!accordionOn) return;                           // wide layout: nothing folds
    Array.prototype.slice.call(root.querySelectorAll(".owner-card *")).forEach(function (el) {
      if (el.classList.contains("owner-hint-long")) return;
      if (!isTextBlock(el)) return;
      if ((el.textContent || "").trim().length < HINT_MIN) return;
      if (el.closest("label, button, .owner-tab, .owner-perm, #owner-audit-list")) return;
      el.classList.add("owner-hint-long", "is-folded");
      var more = document.createElement("button");
      more.type = "button";
      more.className = "owner-hint-more";
      more.textContent = "More";
      more.setAttribute("aria-expanded", "false");
      more.addEventListener("click", function () {
        var folded = el.classList.toggle("is-folded");
        more.textContent = folded ? "More" : "Less";
        more.setAttribute("aria-expanded", folded ? "false" : "true");
      });
      el.parentNode.insertBefore(more, el.nextSibling);
    });
  }

  // Loaders paint into the panels asynchronously, so folding gets a couple of
  // extra passes after each section opens — the last one catches a slow Firebase
  // answer. Cheap: it walks a panel's leaves and stops at the first fold.
  var foldPasses = [];
  function scheduleFoldPasses() {
    if (!accordionOn) return;
    foldPasses.forEach(clearTimeout);
    foldPasses = [400, 1400].map(function (ms) { return setTimeout(foldLongHints, ms); });
  }

  function onViewportChange() {
    var want = !!mq.matches;
    if (want !== accordionOn) setAccordion(want);
    foldLongHints();
  }
  if (mq.addEventListener) mq.addEventListener("change", onViewportChange);
  else if (mq.addListener) mq.addListener(onViewportChange);

  // ---------- 2. System status mirrors ----------
  // Each row copies the text of another section's summary chip. That way there
  // is exactly one source of truth per feature (the section that owns it).
  // NOTE: the v82 headline cards sit in #owner-status-cards, a *sibling* of
  // #owner-dashboard inside the modal, so they are not inside `root`.
  // Collecting from `root` silently skipped them.
  var mirrors = Array.prototype.slice.call((modalBox || document).querySelectorAll("[data-owner-mirror]"));
  var rafPending = false;

  function classify(el, text) {
    var t = (text || "").trim();
    var pending = !t || /^(—|-|checking…?|loading…?|waiting)/i.test(t);
    // A value we do not have yet shimmers instead of showing a dash: the bar is
    // the shape of the number that is coming, so the row does not read as broken.
    el.textContent = pending ? "" : t;
    el.classList.toggle("is-pending", pending);
    el.classList.toggle("is-off", /^(off|not set|none|no skin|not showing)/i.test(t));
    el.classList.toggle("is-warn", /unavailable|couldn't|failed|error|not set up/i.test(t));
  }

  // The owning section's chip reads "On · ft6zwh07". At card size that broke
  // mid-word, so a card may nominate a separate note element (data-owner-note)
  // and the detail moves there: value "On", note "ft6zwh07". Anything that is
  // not the "On · x" shape (Not set up, Unavailable, —) is shown verbatim.
  function splitOn(text) {
    var m = (text || "").trim().match(/^On\s*·\s*(.+)$/i);
    return m ? { value: "On", note: m[1].trim() } : null;
  }

  function syncMirror(row) {
    var source = $(row.getAttribute("data-owner-mirror"));
    if (!source) return;
    var raw = source.textContent;
    var noteId = row.getAttribute("data-owner-note");
    // never write a note back into the chip we read from
    var noteEl = (noteId && noteId !== source.id) ? $(noteId) : null;
    if (noteEl && noteEl.__defaultNote === undefined) noteEl.__defaultNote = noteEl.textContent;
    var split = splitOn(raw);
    if (split) {
      classify(row, split.value);
      if (noteEl) noteEl.textContent = split.note;
    } else {
      classify(row, raw);
      if (noteEl && noteEl.__defaultNote !== undefined) noteEl.textContent = noteEl.__defaultNote;
    }
  }

  // ---------- 2c. one plain-language line when a read failed ----------
  // It never names a database node, a function or a service. The owner only needs
  // to know the numbers are missing and that trying again is worthwhile, so the
  // line carries a Retry that re-runs the panel they are looking at.
  var ALERT_TEXT = "Dashboard data is temporarily unavailable. Please retry.";
  function failedValues() {
    var out = [];
    Array.prototype.slice.call((modalBox || document).querySelectorAll(
      ".owner-status-value, .owner-status-card-value")).forEach(function (el) {
      var t = (el.textContent || "").trim();
      if (/^(unavailable|couldn|failed|error|unknown|not reporting)/i.test(t) ||
          /didn.t report/i.test(t)) out.push(el);
    });
    return out;
  }
  function syncAlert() {
    var box = $("owner-sys-alert");
    if (!box) return;
    if (!failedValues().length) {
      box.hidden = true; box.textContent = ""; box.__shown = false;
      return;
    }
    box.hidden = false;
    if (box.__shown) return;                 // keep the button (and its focus)
    box.__shown = true;
    box.textContent = ALERT_TEXT + " ";
    var retry = document.createElement("button");
    retry.type = "button";
    retry.className = "owner-sys-alert-retry";
    retry.textContent = "Retry";
    retry.addEventListener("click", function () {
      box.__shown = false;
      reloadMirrors();
      loadOwnerCards();
      refreshPanel(current, true);
    });
    box.appendChild(retry);
  }

  function reloadMirrors() { mirrors.forEach(syncMirror); paintSystemCard(); syncAlert(); }
  function queueMirrorReload() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(function () { rafPending = false; reloadMirrors(); });
  }

  mirrors.forEach(function (row) {
    syncMirror(row);
    var source = $(row.getAttribute("data-owner-mirror"));
    if (!source || !window.MutationObserver) return;
    new MutationObserver(queueMirrorReload).observe(source, { childList: true, characterData: true, subtree: true });
  });

  // ---------- 2b. Headline summary cards ----------
  // Broadcasts and Moderation are real counts read straight from the database.
  // Storage and AI carry data-owner-mirror in the HTML, so the mirror loop above
  // fills them from the section that owns them; System is a rollup of those two.
  // Every card therefore has exactly one source of truth — no second guesses.
  var CARD_NOTES = {
    system:     "owner-card-system-note",
    broadcasts: "owner-card-broadcasts-note",
    moderation: "owner-card-moderation-note"
  };

  function setCard(id, value, note, opts) {
    var el = $(id);
    if (!el) return;
    el.textContent = value;
    el.classList.remove("is-pending");
    el.classList.toggle("is-warn", !!(opts && opts.warn));
    el.classList.toggle("is-off", !!(opts && opts.off));
    if (note) {
      var noteEl = $(CARD_NOTES[id.split("owner-card-")[1]] || "");
      if (noteEl) noteEl.textContent = note;
    }
  }

  function failCard(id, note) {
    // A read that failed is reported as unavailable, never as a zero. An empty
    // card and an untouched queue look identical otherwise.
    setCard(id, "Unavailable", note || "Couldn't read this", { warn: true });
  }

  function paintSystemCard() {
    var el = $("owner-card-system");
    var noteEl = $("owner-card-system-note");
    if (!el) return;
    var ids = ["owner-card-storage", "owner-card-ai"];
    var pending = 0, faulted = 0, unknown = 0;
    ids.forEach(function (id) {
      var c = $(id);
      if (!c || c.classList.contains("is-pending")) { pending++; return; }
      if (c.classList.contains("is-warn")) { faulted++; return; }
      // A card that gave up waiting shows an em dash: we know nothing, and
      // "operational" would be a claim we cannot back up.
      var t = (c.textContent || "").trim();
      if (!t || t === "\u2014" || t === "-") unknown++;
    });
    if (pending) {
      el.textContent = "Checking\u2026";
      el.classList.add("is-pending");
      el.classList.remove("is-warn");
      if (noteEl) noteEl.textContent = "Reading storage + AI";
      return;
    }
    el.classList.remove("is-pending");
    if (unknown) {
      el.textContent = "Unknown";
      el.classList.add("is-warn");
      if (noteEl) noteEl.textContent = unknown === 1 ? "1 service didn\u2019t report"
                                                     : unknown + " services didn\u2019t report";
    } else if (faulted) {
      el.textContent = "Needs attention";
      el.classList.add("is-warn");
      if (noteEl) noteEl.textContent = faulted === 1 ? "1 service needs a look" : faulted + " services need a look";
    } else {
      el.textContent = "Operational";
      el.classList.remove("is-warn");
      if (noteEl) noteEl.textContent = "Storage + AI responding";
    }
  }

  function loadOwnerCards() {
    if (typeof db === "undefined" || !db || !db.ref) return;
    var reads = [
      { node: "scheduledBroadcasts", id: "owner-card-broadcasts",
        count: function (snap) {
          var total = 0, pending = 0;
          snap.forEach(function (c) {
            var v = c.val() || {};
            total++;
            if ((v.status || "pending") === "pending") pending++;
          });
          return { value: String(pending),
            note: pending ? pending + " of " + total + " waiting to send"
                : total ? total + " already sent"
                : "Nothing scheduled" };
        } },
      { node: "reports", id: "owner-card-moderation",
        count: function (snap) {
          var open = 0;
          snap.forEach(function (c) {
            var v = c.val() || {};
            if ((v.status || "open") === "open") open++;
          });
          // Open reports are work to do, not a fault, so this never turns the
          // System card amber.
          // the value is the count, so the note names the unit rather than
          // repeating the number ("0" / "Nothing to review")
          return { value: String(open),
            note: open === 0 ? "Nothing to review"
                : open === 1 ? "report to review"
                : "reports to review" };
        } }
    ];
    reads.forEach(function (r) {
      var promise = null;
      try { promise = db.ref(r.node).once("value"); } catch (e) { /* fall through */ }
      // The note stays plain: no node names, no error text. The owner needs to
      // know the number is missing and that retrying is worth it, nothing more.
      if (!promise || typeof promise.then !== "function") { failCard(r.id, "Please retry"); syncAlert(); return; }
      promise.then(function (snap) {
        try { var out = r.count(snap); setCard(r.id, out.value, out.note); }
        catch (e) { failCard(r.id, "Please retry"); }
        syncAlert();
      }).catch(function () { failCard(r.id, "Please retry"); syncAlert(); });
    });
  }

  // "Dashboard data" row: when did the dashboard last receive fresh numbers?
  var metricsStamp = 0;
  var statusNode = $("owner-dashboard-status");
  function stampMetrics() {
    metricsStamp = Date.now();
    paintStamp();
  }
  function paintStamp() {
    var el = $("owner-sys-updated");
    if (!el) return;
    if (!metricsStamp) { el.textContent = ""; el.classList.add("is-pending"); return; }   // shimmer until the first numbers land
    var secs = Math.max(0, Math.round((Date.now() - metricsStamp) / 1000));
    var label = secs < 10 ? "Just now" :
      secs < 60 ? secs + "s ago" :
      secs < 3600 ? Math.round(secs / 60) + "m ago" :
      Math.round(secs / 3600) + "h ago";
    el.textContent = label;
    el.classList.remove("is-pending");
  }
  if (statusNode && window.MutationObserver) {
    new MutationObserver(stampMetrics).observe(statusNode, { childList: true, characterData: true, subtree: true });
  }
  setInterval(function () { if (isOpen()) paintStamp(); }, 15000);

  // ---------- 2b. nothing shimmers forever ----------
  // If the network never answers, a skeleton would animate for as long as the tab
  // is open — which is worse than the dash it replaced. After the deadline every
  // placeholder still waiting turns back into plain, honest text.
  var SKELETON_GIVE_UP_MS = 8000;
  var skeletonDeadline = 0;
  function giveUpOnSkeletons() {
    Array.prototype.slice.call((modalBox || document).querySelectorAll(
      ".owner-status-value.is-pending, .owner-status-card-value.is-pending")).forEach(function (el) {
      el.classList.remove("is-pending");
      el.textContent = "—";
    });
    paintSystemCard();                       // an unreported card must not leave System on "Checking…"
    syncAlert();
    Array.prototype.slice.call(root.querySelectorAll(".owner-stats.is-loading")).forEach(function (el) {
      el.classList.remove("is-loading");
    });
    Array.prototype.slice.call(document.querySelectorAll(".admin-tiles.is-loading")).forEach(function (el) {
      el.classList.remove("is-loading");
    });
    var audit = $("owner-audit-list");
    if (audit && audit.getAttribute("aria-busy") === "true") {
      audit.removeAttribute("aria-busy");
      audit.textContent = "Activity is taking too long to load — tap Refresh.";
    }
  }
  function armSkeletonDeadline() {
    clearTimeout(skeletonDeadline);
    skeletonDeadline = setTimeout(giveUpOnSkeletons, SKELETON_GIVE_UP_MS);
  }

  // Connection row: Firebase's own socket first, navigator.onLine as fallback.
  var firebaseConnected = null;
  function paintConnection() {
    var el = $("owner-sys-connection");
    if (!el) return;
    var online = firebaseConnected === true || (firebaseConnected === null && navigator.onLine !== false);
    el.textContent = online ? "Online" : (navigator.onLine === false ? "Offline" : "Reconnecting…");
    el.classList.toggle("is-warn", !online);
    el.classList.remove("is-pending");
  }
  window.addEventListener("online", paintConnection);
  window.addEventListener("offline", paintConnection);
  try {
    if (typeof db !== "undefined" && db && db.ref) {
      db.ref(".info/connected").on("value", function (snap) {
        firebaseConnected = snap.val() === true;
        paintConnection();
      });
    }
  } catch (e) { /* offline / SDK missing — navigator.onLine still answers */ }
  paintConnection();

  // ---------- 3. Administration: owners + admins roster ----------
  function safe(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }

  function keyList(names) {
    return names.map(function (n) { return safe(function () { return keyFor(n); }, n) || n; });
  }
  function displayName(key, fallback) {
    var name = safe(function () { return profileFor(key, fallback || key).name; }, null);
    return name || fallback || key;
  }
  function avatarMarkup(key, name) {
    var html = safe(function () { return avatarInnerHtml(key, name); }, null);
    if (typeof html === "string" && html) return html;
    var initials = (name || "?").trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase();
    return escapeSafe(initials);
  }
  function escapeSafe(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function paintRoster() {
    var box = $("owner-admin-roster");
    var count = $("owner-admin-count");
    if (!box) return;

    var ownerNames = safe(function () { return Array.isArray(OWNER_USERNAMES) ? OWNER_USERNAMES.slice() : []; }, []);
    var ownerKeys = keyList(ownerNames);
    var adminKeys = safe(function () {
      return (adminsCache && typeof adminsCache === "object") ? Object.keys(adminsCache) : [];
    }, null);

    if (adminKeys === null) {
      box.innerHTML = '<div class="owner-roster-empty">Sign in as the owner to load the team. You can also open Manage users below.</div>';
      if (count) count.textContent = ownerKeys.length ? ownerKeys.length + " owner" + (ownerKeys.length === 1 ? "" : "s") : "—";
      return;
    }
    adminKeys = adminKeys.filter(function (k) { return ownerKeys.indexOf(k) === -1; });

    if (count) {
      count.textContent = ownerKeys.length + (ownerKeys.length === 1 ? " owner" : " owners") +
        " · " + adminKeys.length + (adminKeys.length === 1 ? " admin" : " admins");
    }

    var rows = [];
    function rowFor(key, role) {
      var name = displayName(key, key);
      var badge = safe(function () { return verifiedBadgeHtml(key) || ""; }, "");
      var color = safe(function () { return colorFromName(key); }, "#2fa98c");
      var html = avatarMarkup(key, name);
      var isImg = html.indexOf("<img") === 0;
      rows.push(
        '<div class="owner-roster-row">' +
          '<span class="owner-roster-avatar"' + (isImg ? "" : ' style="background:' + color + '"') + '>' + html + "</span>" +
          '<span class="owner-roster-name">' + escapeSafe(name) + badge + "</span>" +
          '<span class="owner-role-chip ' + (role === "Owner" ? "role-owner" : "role-admin") + '">' + role + "</span>" +
        "</div>"
      );
    }
    ownerKeys.forEach(function (k) { rowFor(k, "Owner"); });
    adminKeys.sort().forEach(function (k) { rowFor(k, "Admin"); });

    box.innerHTML = rows.length ? rows.join("") : '<div class="owner-roster-empty">No admins yet — promote someone from Manage users below.</div>';
  }

  // ---------- 3b. Administration: the permission model ----------
  // Rendered by js/permissions.js straight from its CAPABILITIES table — this
  // file only asks for it, so the matrix can never disagree with the code.
  function paintModel() {
    var perms = window.BetaPermissions;
    if (!perms) return;                      // dashboard still works, just no matrix
    safe(function () { perms.sync(document); }, null);
    safe(function () { perms.renderScope("owner-admin-scope"); }, null);
    safe(function () { perms.renderMatrix("owner-permission-matrix"); }, null);
  }
  paintModel();

  // ---------- 4. Administration: pending help requests ----------
  function loadHelpRequests() {
    var el = $("owner-help-requests-summary");
    if (!el) return;
    el.textContent = "Checking…";
    var read = safe(function () {
      if (typeof db === "undefined" || !db || !db.ref) return null;
      return db.ref("appointments").once("value");
    }, null);
    if (!read || !read.then) { el.textContent = "Open the queue"; return; }
    read.then(function (snap) {
      var pending = 0, total = 0;
      snap.forEach(function (child) {
        total++;
        var v = child.val();
        if (v && v.status === "pending") pending++;
      });
      el.textContent = pending ? pending + " waiting" : (total ? "None waiting" : "None yet");
    }).catch(function () { el.textContent = "Unavailable"; });
  }

  // ---------- 5. Hand-offs to the existing owner screens ----------
  function handOff(buttonId) {
    var btn = $(buttonId);
    closeDashboard();                        // close this sheet first…
    if (btn) btn.click();                    // …then open the dedicated screen
  }
  var openUsers = $("owner-open-manage-users");
  if (openUsers) openUsers.addEventListener("click", function () { handOff("manage-users-btn"); });
  var openRequests = $("owner-open-bot-requests");
  if (openRequests) openRequests.addEventListener("click", function () { handOff("bot-requests-btn"); });

  // Shown before the dashboard is ever opened: hide every panel except the
  // remembered one so there is no flash of all six stacked up.
  var remembered = "overview";
  try { remembered = localStorage.getItem(STORE_KEY) || "overview"; } catch (e) { /* ignore */ }
  if (TAB_NAMES.indexOf(remembered) === -1) remembered = "overview";
  current = remembered;
  openSet = { [remembered]: true };
  setAccordion(!!mq.matches);              // matches the viewport we were loaded at
  paintButtons(remembered);
  foldLongHints();                          // phone layout only
  paintRoster();
})();
