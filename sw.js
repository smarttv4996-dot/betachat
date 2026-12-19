// Service worker for BetaChat — installable PWA + offline shell.
//
// v4 changes:
//  - HTML / JS / CSS / manifest are now NETWORK-FIRST (cache only as an
//    offline fallback). v3 served them cache-first, which meant every
//    user kept running the OLD app.js/style.css after a new deploy until
//    they manually cleared site data — bug fixes never reached them.
//  - Icons stay cache-first (they never change without a rename).
//  - Firebase / Google / Netlify-function requests are never cached.
//
// v24: added the tabbed Owner dashboard (css/owner-dashboard.css, js/owner-ui.js).
// v25: added the explicit permission model (js/permissions.js).
// v26: two new festive skins — 🌼 Pohela Falgun and 🕊️ Language Day (css/theme.css).
// v27: owner audit log card + phone accordion layout (js/audit-log.js, css/owner-dashboard.css).
// v28: FIX — the permission model could not see the signed-in name (js/app.js keeps
//      it in `let username`, which is never a window property), so it answered
//      "signed-out" for everyone and hid the Settings row that opens the Owner
//      dashboard. The owner was locked out of their own dashboard. js/permissions.js
//      now reads the real binding, refuses to hide anything while the identity is
//      unknown, and re-checks when the role becomes knowable.
// v29: Admin dashboard (js/admin-ui.js) — the moderation shell an Admin opens from
//      Settings: reports, help requests, a member lookup and their own scope. It
//      carries no owner control and reuses the owner dashboard's markup classes.
// v30: bug-hunt fixes — a stale shell (cached index.html + fresh js/app.js) could
//      stop app.js loading entirely (one unguarded element binding), and a chat
//      opened from the Admin dashboard's hosted queue used to open behind it.
// v31: phone layout — sections pin their header while you scroll them, long
//      explanations fold behind "More", and names/headers are no longer clipped.
// v32: labels match the mobile sketch exactly ("Owner Dashboard" title, "AI"
//      section) and the sheet title stays on one line at 320px.
// v33: skeleton loaders — dashes and "Loading activity…" become shimmering bars
//      that are always replaced by data, an error, or the 8s give-up sweep.
// v34: 💗 Love skin for the whole app, plus the owner's "Love surprise" — send it
//      to one person, privately, with a note and an optional expiry.
// v35: Love mode dresses every icon too (letters, hearts, roses) and puts them all
//      back, byte for byte, when the gift ends or is turned down.
// v49: three leaks closed: deleting a voice note now deletes the cloud copy (it did not,
//      so clips piled up in storage); a disappearing message now takes its media, its
//      reactions and its poll votes with it (removing the row outright left those behind
//      for good, because the rules only allow clearing them while the message is marked
//      deleted); and the audit log's action/actor/actorName are trimmed to the lengths
//      the rules enforce.
// v48: the typing flag now carries the time it was set, and readers ignore a stale one.
//      Before: a bare `true`, cleared two seconds after the last keystroke — if the app
//      was closed or the phone locked in that window the flag stayed for good, and the
//      other person saw "typing…" under the chat name indefinitely.
// v47: the three media functions now check their Cloudinary keys *before* asking who is
//      calling, so a deploy that has the functions but not yet the keys answers
//      "503 not_configured" — which the app reads as "store it inside the message" —
//      instead of a 500 it could only retry. Same app, same rules as v46.
// v46: 🎤 voice notes — tap the mic, talk, send. Plus the fix that made them possible:
//      the rules capped a message's image at 4,096 characters while the client sends up
//      to 700,000, so with cloud storage switched off (the functions are not deployed)
//      EVERY PHOTO was refused — and any message over 4,000 characters was refused too,
//      because the composer allowed 5,000. Both caps now agree with what the app sends.
//      Needs the matching rules file (media caps + the two voice-note fields).
// v45: 🎉 the day you joined is marked once a year — "Three years on BetaChat" in the
//      sidebar with a confetti burst and a toast (js/anniversaries.js). The join date
//      comes from Firebase Auth itself, so there is no new database field and no rules
//      change at all.
// v44: two more festival skins — 🐐 Eid-ul-Adha (indigo & gold, so it does not look like
//      the other Eid) and 🇧🇩 Independence Day (26 March, crimson-forward so it does not
//      look like Victory Day). Both are in the member picker and the owner's chooser, and
//      both carry their own confetti. Needs the matching rules file (nine skins allowed).
// v43: four small things you feel every day — (1) a new message now makes a soft chime
//      and a short vibration on the web, respecting the per-chat mute (js/notify.js);
//      (2) Owner → Overview shows the last seven days of messages as bars, built from
//      the daily counter the app already keeps (js/sparkline.js) — and that counter is
//      now keyed to the LOCAL day, so "messages today" no longer rolls over at 6am in
//      Dhaka; (3) the audit log downloads as CSV (js/audit-log.js); (4) a "birthdays
//      this week" card in the sidebar (js/birthdays.js). No rules change.
// v42: the unread count now shows as a badge on the app icon on the WEB too (the Badging
//      API) — installed PWA or supported browser — not just inside the Android/iOS shell.
// v41: deleting a message now clears its reactions and poll votes for real — the rows
//      were being left behind because the removal fired before the delete flag landed
//      (and the rules had no grant at the message level; both halves fixed).
// v40: friends — Add friend works end to end. Every friend action now says what happened
//      (the profile card was mute on both success and failure), accepting no longer loses
//      a request when a write fails, the "myKey without brackets" bug that left junk rows
//      in your sent list is fixed (and those rows are swept up), and the rules file's
//      friend validators match the objects the app actually writes.
// v39: the boot-time skin paint no longer honours a "love" pick from a member's own
//      storage — only the value the owner's policy forced — so a leftover pick from an
//      older build can never flash the theme for one load before it is dropped.
// v38: 💗 Love is owner-only — it is no longer offered in a member's own theme picker
//      (a pick stored from before this build is dropped), and the owner keeps it in
//      theirs. Members still get it from the surprise, or from the owner switching it on.
// v37: bug-hunt round 2 — a Love gift that expires while the app is open now comes off
//      on the next tick instead of at the next reload, and the story-reaction node the
//      database rules were missing is allowed again.
// v36: Love mode watches the page while it is on, so an icon the app repaints mid-
//      session (light/dark row, Birthday writer, a rebuilt empty state) is re-dressed
//      instead of sitting there raw; and when the gift ends the two slots the app
//      owns are handed back to their real painters rather than to a stale value.

// v50: the measured quality pass. The chat list is on screen in about a third of the
//      time it was (1570 ms → 657 ms on a 4x-throttled phone profile) because friends,
//      stories, push registration and the bot DM wait for the first paint; opening a
//      chat is 115 ms instead of 811 ms because the reads/reactions/poll-vote listeners
//      no longer repaint a list that has not changed; typing costs 2 database writes
//      per burst instead of 70; a photo uploads 611 KB instead of 1008 KB and the phone
//      is told to retry an unsent message by itself; the message box has a name for
//      screen readers; and push registration happens exactly once. No feature changed
//      shape — this is the same app, measured.

// v51: bug-hunt round 8 — messages that could not be sent when they were written. The app
//      kept ONE waiting message with no memory of which chat it was written in, so a private
//      message written offline and then a switch to a group posted the private message into
//      the group on reconnect; a second message written offline silently replaced the first;
//      and a message written while another send was in flight was discarded without a trace.
//      Now a real queue holds every waiting message with its chat, sends them in order, and
//      the banner with the Retry button stays up while anything is waiting. No rules change.

// v52: bug-hunt round 9 — two more, both found by making the test harness behave like the
//      real service (it now fires listeners for the app's own writes, and resolves
//      ServerValue the way the server does; both gaps had been hiding a bug). Every message
//      arriving in an open chat repainted the whole conversation twice — the second repaint
//      was the app's own read receipt, which is never drawn. And a message the rules refuse
//      for good (you left the chat) used to sit behind a Retry button that could never work
//      with no way out; the words now come back to the box with an explanation. No rules
//      change.

// v53: bug-hunt round 10 — "it sent twice". A message that reached the server but whose
//      reply was lost on the way back offered a Retry; retrying made a fresh row, so the
//      same words appeared in the chat twice. A message now gets its key when it is written
//      and every retry writes to that same row. Two more faults in the same code: a message
//      written offline as a reply lost its quote if the reply was cancelled before the
//      signal returned, and its disappearing timer started when it was SENT rather than when
//      it was written. Both are decided once, at the moment the person presses send. No rules
//      change.

// v54: bug-hunt round 11 — two bugs from areas no round had hunted (and presence had never
//      been tested at all: the test harness never reported .info/connected, so the app never
//      wrote presence in any test). 1) With the same account open on two devices, closing one
//      flipped the whole account offline for everyone — the remaining device now puts it back
//      within a moment. 2) A story expiring while the app was open kept its ring (and its
//      "something new" highlight) until an unrelated update happened along; the bar now wakes
//      itself at the moment the next story runs out. No rules change.

// v55: hardening round. 1) Database rules reworked. Reactions and poll votes
// are stored at reactions|pollVotes/{group}/{messageId}/{emoji|optionIndex}/{userKey}
// (four levels) — the old rules only modelled three, so a user's own
// reaction/vote on a LIVE message was refused by the rules (react/vote failed
// silently) while the clear-on-delete path was the only write that could pass.
// The new rules match the real path: members can add/remove their OWN
// reaction or vote on a live message, and a message's reactions/poll votes are
// cleared when that message is deleted or expires. Alongside that, writes to
// messages/groups/stories/bot are now scoped to the real sender/member/author
// (previously any signed-in user could write any row), and the bot-verified
// badge is owner-settable, not owner-locked. 2) App side: adding members,
// promoting admin and the group photo are group-admin actions now (UI + rules),
// with defensive checks in the handlers. Same shell files, new cache name so
// returning users pick this up.

// Bump CACHE_NAME whenever you want to force old caches to be thrown away.
// v58e: mobile feel — send haptic, no accidental pull-to-refresh, no double-tap zoom on
//       messages, and long-press a message to copy it. (v58d fixed spaced-username login.)
// v62: (1) CACHE_NAME bumped so any stale/corrupt cache copy is thrown away and
//       rebuilt from the network, and (2) the offline navigation fallback is now
//       re-emitted as explicit text/html. Together these stop the browser from
//       ever painting the raw HTML source for a beat on load (the cached
//       navigation response could come back from Cache Storage with a missing
//       Content-Type, which made the page render as plain text for ~2s).
// v63: the flash came back on devices. v62 only re-emitted the OFFLINE fallback;
//      the ONLINE network-first path still handed the browser the raw Response for
//      the main document, which on some Android Chrome builds is exactly what makes
//      the source paint as text. Now EVERY navigation — online or offline — is
//      re-emitted as explicit text/html (see the fetch handler), CACHE_NAME is
//      bumped again to throw out any stale/corrupt cached document, and app.js
//      registers with updateViaCache:"none" so this worker actually reaches devices
//      instead of a cached copy of the old one.
// v77: Professional palette/accent feedback and message-edit preview fixes.
// v83: owner dashboard headline cards wired to their real sources (mirror scope),
//      skeleton deadline covers the cards, keyboard tab focus, label fit.
// v88: the API base is host-agnostic, so /api/* (Cloudflare Pages Functions) is
//      excluded from the cache exactly like /.netlify/* always was. Same shell files.
// v89: adds the Cloudflare API proxy (server-side file); no client logic changed.
// v90: server-only upload-signature and verification-auth repair; client logic unchanged.
// v113: signup form labels, inline validation and short-viewport scrolling.
// v114: baby-pink Love palette; stable message and typing/presence updates,
//       reserved send feedback, and silent automatic draft save/recovery.
// v115: repair a Bot chat whose members map lost the account (empty thread,
//       every send refused), and name the real reason when a send is refused.
// v116: hide the "Bot is working…" / "Stop Bot" status row; show "typing…"
//       in the chat header while the Bot is replying, like WhatsApp.
// v117: incremental DOM patching for messages, chat list, header and avatars so
//       live updates stop rebuilding unchanged nodes and flickering the chat.
// v118: editing, search and scroll fixes on top of the incremental renderer —
//       an ending edit restores the message, search parks hidden rows instead of
//       destroying them, older pages no longer jump to the bottom, and a pinned
//       message that is gone is not re-fetched on every repaint.
// v119: never carry the previous conversation's name/avatar/presence into a new
//       chat (the header signature cache leaked across chats), open a new DM with
//       its record already in hand, and a phone-only comfort pass.
// v120: the Love theme becomes a full romantic palette — rose/blush surfaces,
//       champagne-gold secondary accents, warm glows, ribbon dividers, a rose
//       composer, a heartbeat on the empty state, and gold read ticks.
// v121: baby-pink Love bubbles, the owner-only 💍 partner tag (public badge,
//       owner-only write, enforced in code and in the database rules).
// v122: the tag becomes a felt moment — a one-time "you were tagged" card with
//       confetti and chime, a mutual mark on the owner's own name, and a private
//       gold ring plus "tagged by" line that only the tagged person sees.
// v123: she is his wife, not a tagged account — the label is gone, her name simply
//       carries his beside a small heart, her Love theme starts on its own, and the
//       moment card is a signed little love letter she can decline.
// v124: the moment becomes a keepsake — a sealed letter with a wax-stamp ring,
//       drifting petals, a breathing glow and a handwritten dedication.
// v125: the letter gains gold-foil shimmer, twinkling sparkles and a staged
//       entrance; the whole Love skin gets softer bubbles, a rose scrollbar,
//       a breathing avatar, a gentle typing pulse and a settling message arrival.
// v126: the bond becomes private — only the owner and she may draw it; every
//       other account sees her name exactly as it always was.
// v127: the nine festive skins stop being palettes. A shared depth layer gives
//       each one a companion colour, tinted bubbles, a companion-ringed avatar,
//       a skin-coloured scrollbar and a gentle entrance. Love is untouched.
// v128: three measured layout defects — the Love skin's list ended under the fixed
//       nav + FAB on every phone width, the landscape sidebar list ended under the
//       nav, and landscape phones wider than 900px pushed received-message actions
//       off-screen again.
// v130: accessible form feedback, keyboard navigation, and visible focus states.
// v131: auth flow locking, username Enter submission, and corrected-field feedback.
// v132: restrained chat, story, header-action, and attachment-menu motion polish.
const CACHE_NAME = "betachat-shell-v132";
const SHELL_URLS = [
  "./",
  "./index.html",
  "./css/style.css",
  "./css/theme.css",
  "./css/owner-dashboard.css",
  "./js/config.js",
  "./js/permissions.js",
  "./js/audit-log.js",
  "./js/notify.js",
  "./js/sparkline.js",
  "./js/birthdays.js",
  "./js/anniversaries.js",
  "./js/voicenotes.js",
  "./js/qrcode-lib.js",
  "./js/app.js",
  "./js/ui.js",
  "./js/owner-ui.js",
  "./js/admin-ui.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-180.png",
  "./icons/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // addAll would reject the whole install if ONE file 404s; add them
      // one by one so a missing icon can't keep the SW from installing.
      .then((cache) => Promise.all(SHELL_URLS.map((u) => cache.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isStaticIcon(url) {
  return /\.(png|ico|svg|webp|jpg|jpeg)$/i.test(url.pathname);
}

// Re-emit a cached navigation response as an explicit text/html document.
// A navigation response pulled back out of Cache Storage can carry a missing or
// wrong Content-Type; if the browser is handed that raw Response it paints the
// document's HTML SOURCE as plain text for a beat. Rebuilding it from the body
// with an explicit header means the shell always renders as a real page, even
// fully offline.
function asHtml(res) {
  return res.text().then(
    (text) =>
      new Response(text, {
        status: 200,
        statusText: "OK",
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    () => new Response("Offline", { status: 503, statusText: "Offline" })
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Never touch Firebase, Google, serverless API calls, or anything cross-origin / non-GET.
  // Both API layouts are excluded: /.netlify/functions/* (Netlify) and /api/*
  // (Cloudflare Pages Functions / a configured absolute base on another origin).
  if (
    req.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/.netlify/") ||
    url.pathname.startsWith("/api/")
  ) {
    return; // let the browser handle it normally
  }

  // Icons & images: cache-first (they're immutable).
  if (isStaticIcon(url)) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      }))
    );
    return;
  }

  // Everything else (HTML, JS, CSS, manifest): network-first, cache fallback.
  event.respondWith(
    fetch(req)
      .then((res) => {
        const ok = res && res.status === 200;
        if (ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        // A navigation must ALWAYS reach the browser as a fresh text/html document.
        // Returning the raw Response for the main document has, on some Android
        // Chrome versions, let the browser paint the HTML SOURCE as plain text for
        // a beat. Re-emitting with an explicit header (network OR offline) closes
        // it. Non-navigations pass straight through untouched.
        if (req.mode === "navigate" && ok) return asHtml(res);
        return res;
      })
      .catch(() =>
        (req.mode === "navigate"
          ? caches.match(req).then((hit) => hit || caches.match("./index.html"))
          : caches.match(req)
        ).then((cached) => {
          if (!cached) return new Response("Offline", { status: 503, statusText: "Offline" });
          // A navigation fallback must be a real HTML document, never a raw
          // Response the browser might treat as plain text (the "flash of source").
          if (req.mode === "navigate") return asHtml(cached);
          return cached;
        })
      )
  );
});
