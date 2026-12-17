# BetaChat — real-time chat app on Firebase

**BetaChat** is a free real-time chat app (web + Android) built with plain HTML, CSS and
JavaScript on top of Firebase Realtime Database. Message friends and groups, share
photos, voice notes and stories, and manage the whole community from a built-in
owner/admin dashboard. No build step: the folder is the app.

| | |
|---|---|
| **Live app** (main, production) | https://betachat.pages.dev |
| **Testing site** | https://betachatvt.pages.dev |
| **Download** | [Releases](../../releases) — `app-debug.apk` (Android) or `betachat-web.zip` |
| **Source snapshot** | v130 · 18 December 2026 |
| **Project page** | https://smarttv4996-dot.github.io/betachat/ |

Two Cloudflare Pages projects serve the same bundle:

- **`betachat` → `betachat.pages.dev`** is the **main / production** site. This is the address
  real users open. Only ship here when a build is ready for everyone.
- **`betachatvt` → `betachatvt.pages.dev`** is the **testing** site. Try a risky build here
  first, confirm it works, then deploy the same ZIP to `betachat`.

A release is only "live" once **both** projects carry it and the read-back hashes match.

## Features

- Real-time one-to-one and group chat on Firebase Realtime Database
- Per-chat draft autosave with clear saved, restored, and storage-unavailable feedback
- Stories, friends, username search and invite QR codes
- Photos, voice notes, polls, reactions and disappearing messages
- In-app + desktop notifications, and a help bot with optional AI answers
- Owner dashboard: usage charts, audit log, moderation, broadcast scheduling, bot settings
- Manage Users panel with responsive account cards, searchable status, and clearer action grouping
- Admin dashboard: reports, help requests and member lookup
- Installable PWA, plus an Android app built with Capacitor

---

## What's in this repo

```
index.html                 the whole UI shell (screens, sheets, panels)
css/style.css              base styles
css/theme.css              dark/light, accents, festive + birthday skins
css/owner-dashboard.css    owner dashboard
js/config.js               Firebase web config + API base resolution
js/app.js                  the app: auth, chats, groups, stories, presence, moderation
js/admin-ui.js             admin dashboard
js/owner-ui.js             owner dashboard
js/permissions.js          one capability table shared by UI and docs
js/audit-log.js            owner audit log
js/notify.js               in-app + desktop notifications
js/ui.js                   shared UI helpers
js/sanitize.js             output escaping
js/qrcode-lib.js           invite QR codes (bundled, no CDN)
js/voicenotes.js           voice notes
js/birthdays.js            birthday theme + wishes
js/anniversaries.js        anniversary cards
js/sparkline.js            dashboard mini-charts
sw.js                      service worker (installability + offline shell)
manifest.json              PWA manifest
icons/                     app icons
_worker.js                 Cloudflare Pages proxy to the functions host
database.rules.json        the real Firebase Realtime Database rules
```

## What is **not** in this repo

The serverless backend is deployed separately and is **not published here**. It is a
fixed set of functions (`media-sign`, `media-delete`, `media-migrate`, `bot-ai-reply`,
`send-notification`, `owner-tools`, `admin-block`, `link-preview`, and a few more) that
hold the Cloudinary and AI credentials. `_worker.js` is only a transport proxy — it
contains no secrets and performs no authorization by itself; every handler verifies the
caller's Firebase ID token.

A copy of this repo deployed on its own therefore gets the full chat experience
(auth, messages, groups, stories, presence, friends, moderation, owner panels that read
Firebase directly), while photo/file uploads, the AI bot's cloud answers and
push notifications stay unavailable until you point `js/config.js` at your own
functions host.

## Run it locally

```bash
python -m http.server 8080
# → http://localhost:8080
```

Opening `index.html` straight from disk (`file://`) will not work — Firebase auth and
the service worker both need a real origin.

`js/config.js` picks the API base from the hostname:

- `*.pages.dev` → `/api` (Cloudflare Pages Functions)
- anything else → `/.netlify/functions`

Override it before `js/config.js` loads if you host somewhere else:

```html
<script>window.BC_CONFIG = { apiBase: "https://example.com/api" };</script>
```

## Deploy your own copy

1. Drag this folder onto **Cloudflare Pages** (direct upload) or **Netlify Drop**.
2. Open the Firebase console → **Realtime Database → Rules** and paste
   `database.rules.json`. Never run in test mode: the default `auth != null` rules let
   any signed-in visitor rewrite other people's data.
3. Authentication → Sign-in method → enable **Email/Password** (and Google, if you want it).

## About the Firebase config in `js/config.js`

Those keys are **public by design** — every Firebase web app ships them to the browser.
They do not grant access on their own. The actual security boundary is:

1. `database.rules.json` (this repo) — per-path read/write rules, owner/admin checks
   resolved from `ownerUids`/`ownerKeys`, validation on message shape and size.
2. Firebase Authentication — passwords are never handled by this code.
3. Recommended extras: **App Check** (attestation for web + Android) and an API-key
   HTTP-referrer restriction in Google Cloud Console.

Owner identity is **not** decided by `js/app.js`. The rules read `ownerUids` and
`ownerKeys` from the database, so a crafted username cannot promote anyone.

## Building the Android app

`.github/workflows/release.yml` builds both artifacts on every push:

- **`betachat-web.zip`** — the deployable site, byte-for-byte what is served.
- **`app-debug.apk`** — a Capacitor 7 shell with `androidScheme: https` and
  `CapacitorHttp` enabled, so cross-origin calls to the functions host skip CORS.

The APK build injects `js/native-config.js` before `js/config.js`. On the web that file
is never loaded; inside the app it pins the absolute API base, because the WebView origin
is `https://localhost` and neither hostname branch would resolve.

Pushing a `v*` tag publishes a release with both files attached:

```bash
git tag v110 && git push origin v110
```

**Debug builds are signed with the throwaway Android debug key** — fine for sideloading
and testing, not acceptable for a Play Store release. A release build needs your own
keystore, kept out of this repo.

## Known limits

- Anyone with a group's invite code can join it.
- Invite codes and QR links are shared room keys, not per-person invitations.
- Disappearing messages are a client-side convenience, not a cryptographic guarantee.
- The free Firebase plan caps simultaneous connections and monthly transfer.

## FAQ

**Is BetaChat free?** Yes. The web app runs in any modern browser and the Android build
is free to download from the [Releases](../../releases) page.

**How do I install BetaChat on Android?** Download `app-debug.apk` from the latest
release, open it on the phone and allow installing from unknown sources when asked.
The APK is a debug-signed build meant for sideloading and testing.

**Which technologies does BetaChat use?** HTML, CSS and JavaScript with the Firebase
compat SDK (10.12), Firebase Realtime Database, Firebase Authentication, a service
worker for the installable PWA, Cloudflare Pages for hosting, and Capacitor 7 for the
Android build.

**Is the source code open?** The source is published here so people can read it and
download the app for personal use. Redistribution or hosting it as a competing service is
not permitted — see [LICENSE](LICENSE).

**Where do I report a problem?** Open an issue in this repository.

## Rights

© Ahsanul Arifin. Published for transparency, review and personal use.
No license is granted for redistribution, resale, or hosting as a competing service.
Third-party components keep their own licenses (bundled QR library, Firebase SDK from
Google's CDN).
