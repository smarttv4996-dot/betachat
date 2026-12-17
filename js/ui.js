// ---------- BetaChat UI layer (theme v2) ----------
// Wires the new chrome (filter chips, phone bottom-nav, compose button, search
// toggle, settings profile card, in-bubble timestamps) to the existing app.js
// logic WITHOUT changing it: everything here proxies clicks to the original
// buttons or observes DOM state that app.js already maintains.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const sidebar = $("sidebar");
  const chatList = $("chat-list");
  const storiesBar = $("stories-bar");
  const chips = Array.from(document.querySelectorAll("#chat-filters .chip"));
  const navBtns = Array.from(document.querySelectorAll("#bottom-nav .bottom-nav-btn"));
  const nav = $("bottom-nav");
  const filterEmpty = $("chat-filter-empty");
  const menuBackdrop = $("modal-sidebar-menu-backdrop");
  const friendsBackdrop = $("modal-friends-backdrop");
  if (!sidebar || !chatList) return;

  const isPhone = () => window.matchMedia("(max-width: 720px)").matches;
  const isOpen = (elm) => elm && !elm.classList.contains("hidden");
  const click = (id) => { const b = $(id); if (b) b.click(); };

  // ---- filter chips (All / Chats / Groups / Stories) ----
  const EMPTY_COPY = {
    dm: "<strong>No direct chats yet</strong>Start one from the compose button.",
    group: "<strong>No groups yet</strong>Create a group or join one with an invite code.",
    unread: "<strong>You're all caught up</strong>New messages will show up here.",
  };
  function currentFilter() { return sidebar.dataset.filter || "all"; }
  function syncStoriesPanel(name) {
    if (!storiesBar) return;
    const active = name === "stories";
    if (active) {
      storiesBar.setAttribute("role", "tabpanel");
      storiesBar.setAttribute("aria-labelledby", "chat-filter-stories");
      storiesBar.removeAttribute("aria-label");
    } else {
      storiesBar.setAttribute("role", "region");
      storiesBar.setAttribute("aria-label", "Stories");
      storiesBar.removeAttribute("aria-labelledby");
    }
  }
  syncStoriesPanel(currentFilter());
  // The Unread chip carries a live count so it is obvious whether tapping it will
  // show anything. Zero unread keeps the chip quiet instead of showing "0".
  const unreadChipCount = $("unread-chip-count");
  function refreshUnreadCount() {
    if (!unreadChipCount) return;
    const n = chatList.querySelectorAll(".chat-row .chat-row-unread-dot").length;
    unreadChipCount.textContent = n > 99 ? "99+" : String(n);
    unreadChipCount.hidden = n === 0;
  }
  new MutationObserver(refreshUnreadCount).observe(chatList, { childList: true, subtree: true });
  refreshUnreadCount();
  function setFilter(name) {
    sidebar.dataset.filter = name;
    syncStoriesPanel(name);
    chatList.setAttribute("aria-labelledby", `chat-filter-${name === "stories" ? "all" : name}`);
    chips.forEach((c) => {
      const on = c.dataset.filter === name;
      c.classList.toggle("active", on);
      c.setAttribute("aria-selected", on ? "true" : "false");
      c.tabIndex = on ? 0 : -1;
    });
    updateFilterEmpty();
    syncNav();
  }
  function updateFilterEmpty() {
    if (!filterEmpty) return;
    const f = currentFilter();
    if (f !== "dm" && f !== "group" && f !== "unread") { filterEmpty.classList.add("hidden"); return; }
    const rows = chatList.querySelectorAll(".chat-row");
    const wanted = f === "dm" ? "dm" : f === "unread" ? "unread" : "group";
    let visible = 0;
    rows.forEach((r) => {
      const k = r.dataset.kind;
      if (wanted === "dm") { if (k === "dm" || k === "bot") visible++; }
      else if (wanted === "unread") { if (r.querySelector(".chat-row-unread-dot")) visible++; }
      else if (k === "group") visible++;
    });
    const show = rows.length > 0 && visible === 0;
    filterEmpty.innerHTML = show ? EMPTY_COPY[f] : "";
    filterEmpty.classList.toggle("hidden", !show);
  }
  chips.forEach((c) => {
    c.addEventListener("click", () => setFilter(c.dataset.filter));
    c.addEventListener("keydown", (event) => {
      const index = chips.indexOf(c);
      let next = index;
      if (event.key === "ArrowRight") next = (index + 1) % chips.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + chips.length) % chips.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = chips.length - 1;
      else return;
      event.preventDefault();
      const target = chips[next];
      setFilter(target.dataset.filter);
      target.focus();
    });
  });
  new MutationObserver(updateFilterEmpty).observe(chatList, { childList: true, subtree: true });

  // ---- phone bottom navigation ----
  function setNavActive(name) {
    navBtns.forEach((b) => {
      const on = b.dataset.nav === name;
      b.classList.toggle("active", on);
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }
  // Settings/Friends are "sheets" that intentionally leave the bottom-nav
  // visible/usable above them (z-index boost below, class "over-sheet").
  // But several Settings rows (Accent colour, Festive skin, Install app, ...)
  // open their OWN modal on top of that still-open sheet so the back button
  // returns you to the list instead of closing everything. Whichever
  // modal-backdrop is topmost (same z-index as all the others, so last one
  // open in DOM order wins) is the one that should decide the nav's state —
  // otherwise the boosted nav can end up covering buttons near the bottom of
  // that nested modal on small screens.
  const allBackdrops = Array.from(document.querySelectorAll(".modal-backdrop"));
  function topmostOpenBackdrop() {
    for (let i = allBackdrops.length - 1; i >= 0; i -= 1) {
      if (isOpen(allBackdrops[i])) return allBackdrops[i];
    }
    return null;
  }
  function syncNav() {
    if (!nav) return;
    const topmost = topmostOpenBackdrop();
    if (topmost === menuBackdrop) { setNavActive("settings"); nav.classList.add("over-sheet"); return; }
    if (topmost === friendsBackdrop) { setNavActive("people"); nav.classList.add("over-sheet"); return; }
    nav.classList.remove("over-sheet");
    setNavActive(currentFilter() === "group" ? "groups" : "chats");
  }
  function closeSheets() {
    if (isOpen(menuBackdrop)) click("sidebar-menu-close-btn");
    if (isOpen(friendsBackdrop)) click("friends-close-btn");
  }
  navBtns.forEach((b) => b.addEventListener("click", () => {
    const target = b.dataset.nav;
    if (target === "chats") { closeSheets(); setFilter("all"); chatList.scrollTo({ top: 0, behavior: "smooth" }); }
    else if (target === "groups") { closeSheets(); setFilter("group"); chatList.scrollTo({ top: 0, behavior: "smooth" }); }
    else if (target === "people") { if (isOpen(friendsBackdrop)) return; if (isOpen(menuBackdrop)) click("sidebar-menu-close-btn"); click("friends-btn"); }
    else if (target === "settings") { if (isOpen(menuBackdrop)) return; if (isOpen(friendsBackdrop)) click("friends-close-btn"); click("sidebar-menu-btn"); }
  }));
  allBackdrops.forEach((elm) => {
    new MutationObserver(syncNav).observe(elm, { attributes: true, attributeFilter: ["class"] });
  });
  // tapping the dimmed area behind a sheet closes it (feels native)
  [menuBackdrop, friendsBackdrop].forEach((elm) => {
    if (!elm) return;
    elm.addEventListener("click", (e) => { if (e.target === elm) closeSheets(); });
  });
  // friend-request dot mirrors the one app.js keeps on the Friends row
  const friendsBadge = $("friends-badge"), navPeopleBadge = $("bottom-nav-people-badge");
  if (friendsBadge && navPeopleBadge) {
    const mirror = () => navPeopleBadge.classList.toggle("hidden", friendsBadge.classList.contains("hidden"));
    new MutationObserver(mirror).observe(friendsBadge, { attributes: true, attributeFilter: ["class"] });
    mirror();
  }

  // ---- compose button + search toggle ----
  const fab = $("fab-new-chat");
  if (fab) fab.addEventListener("click", () => click("new-chat-btn"));
  const searchBtn = $("sidebar-search-btn"), searchWrap = $("chat-search-wrap"), searchInput = $("chat-list-search");
  if (searchBtn && searchWrap && searchInput) {
    searchBtn.addEventListener("click", () => {
      const open = searchWrap.classList.toggle("open");
      searchBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) { searchInput.focus(); }
      else if (searchInput.value) { searchInput.value = ""; searchInput.dispatchEvent(new Event("input", { bubbles: true })); }
    });
    searchInput.addEventListener("keydown", (e) => { if (e.key === "Escape") searchBtn.click(); });
  }

  // ---- settings sheet profile card (mirrors #avatar-me / #sidebar-user-name) ----
  const avatarMe = $("avatar-me"), nameMe = $("sidebar-user-name");
  const cardAvatar = $("menu-profile-avatar"), cardName = $("menu-profile-name"), cardHandle = $("menu-profile-handle"), card = $("menu-profile-card");
  function syncProfileCard() {
    if (avatarMe && cardAvatar) { cardAvatar.innerHTML = avatarMe.innerHTML; cardAvatar.style.background = avatarMe.style.background; }
    if (nameMe && cardName) cardName.innerHTML = nameMe.innerHTML || "You";
    if (cardHandle) {
      let handle = "";
      try { if (typeof username === "string" && username) handle = "@" + username; } catch (_) { /* app.js not loaded */ }
      cardHandle.textContent = handle;
      cardHandle.classList.toggle("hidden", !handle);
    }
  }
  if (avatarMe) new MutationObserver(syncProfileCard).observe(avatarMe, { childList: true, attributes: true, attributeFilter: ["style"] });
  if (nameMe) new MutationObserver(syncProfileCard).observe(nameMe, { childList: true, characterData: true, subtree: true });
  if (menuBackdrop) new MutationObserver(() => { if (isOpen(menuBackdrop)) syncProfileCard(); }).observe(menuBackdrop, { attributes: true, attributeFilter: ["class"] });
  if (card) card.addEventListener("click", () => click("edit-profile-btn"));
  syncProfileCard();

  // ---- timestamps inside bubbles ----
  // app.js renders <div class="msg-row"> [sender] <div class="msg-row-inner"><div class="msg-bubble">…</div>…</div> [reactions] <div class="msg-time-row">…</div>
  // We move the time row into the bubble so it floats to the bottom-right like every native messenger.
  const messages = $("messages");
  function tuckTime(row) {
    if (!row || row.nodeType !== 1 || !row.classList.contains("msg-row")) return;
    const bubble = row.querySelector(":scope > .msg-row-inner > .msg-bubble");
    const time = row.querySelector(":scope > .msg-time-row");
    if (!bubble || !time || bubble.classList.contains("deleted")) return;
    bubble.appendChild(time);
  }
  // 1:1 chats don't need a sender label above every bubble (the header already names the person)
  const chatView = $("chat-view");
  function flagDirectChat() {
    if (!chatView) return;
    let direct = false;
    try { const g = currentGroupsCache && currentGroupsCache[activeChatCode]; direct = !!(g && g.isDirect); } catch (_) { direct = false; }
    chatView.classList.toggle("is-dm", direct);
  }
  if (messages) {
    new MutationObserver((muts) => {
      muts.forEach((m) => m.addedNodes.forEach(tuckTime));
      flagDirectChat();
    }).observe(messages, { childList: true });
    messages.querySelectorAll(".msg-row").forEach(tuckTime);
    flagDirectChat();
  }

  // ---- browser chrome colour follows the theme ----
  const meta = document.querySelector('meta[name="theme-color"]');
  function syncThemeColor() {
    if (!meta) return;
    const light = document.documentElement.getAttribute("data-theme") === "light";
    const party = document.documentElement.getAttribute("data-skin") === "birthday";
    meta.setAttribute("content", light ? (party ? "#fff3f9" : "#f2f7f5") : (party ? "#1a1026" : "#0b1517"));
  }
  new MutationObserver(syncThemeColor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-skin"] });
  syncThemeColor();

  // keep nav state right after resize (desktop <-> phone) and on load
  window.addEventListener("resize", syncNav);
  syncNav();
})();
