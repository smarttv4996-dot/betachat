function safeStorageGet(key) {
  try { return localStorage.getItem(key); } catch (_) { return null; }
}

// ---------- theme (applied immediately, before anything else renders) ----------
(function () {
  // Dark is the default look; light mode is remembered when the user picks it.
  const light = safeStorageGet("betachat-theme") === "light";
  document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
  // Professional / Native style (Settings → Style, or the one-time welcome picker).
  // Native (friendly green) is the default; Professional (clean corporate blue) is opt-in.
  document.documentElement.setAttribute("data-style", safeStorageGet("betachat-style") === "professional" ? "professional" : "native");
  if (!safeStorageGet("betachat-style-seen")) window.__betachatStyleFirstRun = true;
  // The Birthday theme is a skin on top of dark/light (see css/theme.css).
  // Either the user picked it, or the owner switched it on for them (remembered so there is no flash before the database answers).
  const d0 = new Date(), today0 = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
  if (safeStorageGet("betachat-skin") === "birthday" || safeStorageGet("betachat-skin-owner") === "on" || safeStorageGet("betachat-skin-auto") === today0) {
    document.documentElement.setAttribute("data-skin", "birthday");
  } else {
    // Festive skins (Eid, Pohela Boishakh, Victory Day, Winter) — same idea as the
    // Birthday theme, just no personal auto-trigger-by-date. Either the owner forced
    // one on for this person (remembered as the actual skin name), or they picked one
    // themselves last time.
    const FESTIVE_NAMES0 = ["eid", "eid-adha", "pohela-falgun", "language-day", "independence-day", "pohela-boishakh", "victory-day", "winter", "love", "neon", "glass", "midnight"];
    const forced0 = safeStorageGet("betachat-festive-skin-owner");
    const mine0 = safeStorageGet("betachat-festive-skin");
    // 💗 Love may only paint this early when an OWNER put it there — the forced slot is
    // written from festiveSkin/, which only an owner controls. A member's own stored pick
    // must never boot-paint Love: at this point the script cannot know who is signed in,
    // and a leftover "love" from an older build would otherwise flash the theme on load
    // before app.js drops it (see applyFestiveSkin).
    const pick0 = FESTIVE_NAMES0.includes(forced0) ? forced0
      : (FESTIVE_NAMES0.includes(mine0) && mine0 !== "love" ? mine0 : "");
    if (pick0) document.documentElement.setAttribute("data-skin", pick0);
  }
  // A personal accent colour (Settings → Accent colour) only shows when no skin is active —
  // Birthday/festive skins bring their own palette. Computed inline so there's no flash
  // of the default mint before the rest of the script runs.
  if (!document.documentElement.hasAttribute("data-skin")) {
    const accent0 = document.documentElement.getAttribute("data-style") === "professional" ? "#2563eb" : safeStorageGet("betachat-accent");
    if (accent0 && /^#[0-9a-fA-F]{6}$/.test(accent0)) {
      const m0 = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(accent0);
      const r0 = parseInt(m0[1], 16), g0 = parseInt(m0[2], 16), b0 = parseInt(m0[3], 16);
      const dk = (v) => Math.round(v * 0.85);
      const lum0 = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
      const ink0 = lum0 > 0.6 ? "#14151a" : "#ffffff";
      const strong0 = "#" + [dk(r0), dk(g0), dk(b0)].map((x) => x.toString(16).padStart(2, "0")).join("");
      const s0 = document.documentElement.style;
      s0.setProperty("--t-accent", accent0);
      s0.setProperty("--t-accent-strong", strong0);
      s0.setProperty("--t-accent-soft", `rgba(${r0},${g0},${b0},0.14)`);
      s0.setProperty("--t-accent-glow", `rgba(${r0},${g0},${b0},0.34)`);
      s0.setProperty("--t-accent-ink", ink0);
      s0.setProperty("--t-bubble-mine", accent0);
      s0.setProperty("--t-scroll", `rgba(${r0},${g0},${b0},0.35)`);
    }
  }
})();

// ---------- helpers ----------
function genCode() {
  // Twelve base32 characters provide 60 bits of entropy. Masking is unbiased
  // because the alphabet has exactly 32 characters.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
    throw new Error("Secure random number generation is unavailable.");
  }
  const bytes = cryptoApi.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => alphabet[byte & 31]).join("");
}
const colorCache = new Map();
function colorFromName(name) {
  const key = String(name || "");
  const hit = colorCache.get(key);
  if (hit) return hit;
  const palette = ["#2FA98C", "#3E8FD1", "#4FBFA0", "#5AA6D6", "#3F7F6B", "#6C93C4"];
  let h = 0;
  for (let i = 0; i < key.length; i++) h = key.charCodeAt(i) + ((h << 5) - h);
  const color = palette[Math.abs(h) % palette.length];
  if (colorCache.size > 300) colorCache.clear();
  colorCache.set(key, color);
  return color;
}
function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(w => w[0] ? w[0].toUpperCase() : "").join("");
}
// Date formatting is the expensive part of painting a long chat: toLocaleTimeString with
// options costs ~0.4 ms on a throttled phone, and it was called for every message on every
// repaint. The chat repaints in full each time a message arrives, and every timestamp except
// the newest is unchanged — so each distinct moment is formatted once and remembered.
let timeLabelCache = new Map(), calendarDayCache = { at: 0, key: "" };
// "Is this timestamp from today?" — deliberately NOT called todayKey(): the birthday and
// skin code already owns that name for the local "2026-10-04" day string, and two top-level
// functions with one name silently mean the last one wins for the whole script.
function calendarDay() {
  const now = Date.now();
  if (now - calendarDayCache.at > 60000) calendarDayCache = { at: now, key: new Date(now).toDateString() };
  return calendarDayCache.key;
}
function validTimestampMs(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0 || !Number.isFinite(new Date(timestamp).getTime())) return null;
  return timestamp;
}
function timeLabel(ts) {
  const timestamp = validTimestampMs(ts);
  if (timestamp === null) return "Date unavailable";
  const d = new Date(timestamp);
  const key = Math.floor(timestamp / 60000) + "|" + calendarDay();
  const hit = timeLabelCache.get(key);
  if (hit !== undefined) return hit;
  const now = new Date();
  const dayNumber = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  const daysAgo = dayNumber(now) - dayNumber(d);
  let label;
  if (daysAgo === 0) {
    label = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } else if (daysAgo === 1) {
    label = "Yesterday";
  } else if (daysAgo > 1 && daysAgo < 7) {
    label = d.toLocaleDateString([], { weekday: "short" });
  } else {
    const options = { month: "short", day: "numeric" };
    if (d.getFullYear() !== now.getFullYear()) options.year = "numeric";
    label = d.toLocaleDateString([], options);
  }
  if (timeLabelCache.size > 400) timeLabelCache.clear();     // bounded
  timeLabelCache.set(key, label);
  return label;
}
// Was: one <div>, one textContent assignment and one innerHTML read PER CALL — that is a
// DOM element allocated for every message body, every name and every label on screen, and
// renderMessages calls it several times per message. A string replace is the same escaping
// in a fraction of the time (and it now escapes quotes too, which is strictly safer).

// For embedding text inside an HTML attribute (e.g. download="..."), where
// unescaped quotes could break out of the attribute.

// Values that end up in src/href/url() come from the database, i.e. from other
// users. Only inline base64 data or https URLs are accepted, and the result is
// attribute-escaped, so a crafted value can never break out of the attribute or
// smuggle a javascript: URL. Anything else renders as "no image" / "no file".
const DATA_IMAGE_RE = /^data:image\/[a-z0-9.+-]+(;[a-z0-9=.-]+)*,[a-z0-9+\/=%._~-]*$/i;
const DATA_FILE_RE = /^data:[a-z0-9.+-]*(\/[a-z0-9.+-]+)?(;[a-z0-9=.-]+)*,[a-z0-9+\/=%._~-]*$/i;
const HTTPS_URL_RE = /^https:\/\/[^\s"'<>\\]+$/i;
function safeImageSrc(v, variant) {
  if (typeof v !== "string") return "";
  const val = v.trim();
  if (!(DATA_IMAGE_RE.test(val) || HTTPS_URL_RE.test(val))) return "";
  return escapeAttr(variant ? cloudVariant(val, variant) : val);
}
function safeFileHref(v) {
  if (typeof v !== "string") return "";
  const val = v.trim();
  return (DATA_FILE_RE.test(val) || HTTPS_URL_RE.test(val) || /^blob:https?:\/\/[^\s"'<>\\]+$/i.test(val)) ? escapeAttr(val) : "";
}
// A link preview's target page (unlike photos/files) may legitimately be
// plain http:, not just https: — same scheme rule the inline text linkifier
// already applies to pasted URLs. Still scheme-restricted (no javascript:).
const HTTP_URL_RE = /^https?:\/\/[^\s"'<>\\]+$/i;
function safeLinkHref(v) {
  if (typeof v !== "string") return "";
  const val = v.trim();
  return HTTP_URL_RE.test(val) ? escapeAttr(val) : "";
}
// For element.style.backgroundImage — quotes/parentheses can't appear in an accepted value.
function safeCssUrl(v) {
  if (typeof v !== "string") return "";
  const val = v.trim();
  return (DATA_IMAGE_RE.test(val) || HTTPS_URL_RE.test(val)) ? `url("${val.replace(/["\\()]/g, "")}")` : "";
}
function formatBytes(n) {
  if (!n) return "";
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(1) + " MB";
}

// The local calendar day, "2026-10-03" — the key every per-day counter is written
// under (and read back by the Owner dashboard's sparkline).
function localDayKey(date) {
  const d = date || new Date();
  const p = (n) => (n < 10 ? "0" : "") + n;
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

// ---------- profiles (display name + photo, layered on top of the fixed login username) ----------
let profilesCache = {}; // key -> { name, avatar }
let profilesListenerRef = null;

// BetaChat Bot's avatar is a static asset bundled with the site, not a
// database value — the "bot" key has no real Firebase Auth uid behind it
// (see profiles/$key write rule: auth.uid must map to $key), so no client
// could ever legitimately write to profiles/bot/avatar. Serving it as a
// same-origin https:// URL means it passes the normal safeImageSrc() check
// used everywhere avatars render, with zero database writes and zero rules
// changes needed.
const BOT_AVATAR_URL = (typeof location !== "undefined" ? location.origin : "") + "/icons/bot-avatar.png";

function profileFor(key, fallbackName) {
  const p = profilesCache[key];
  return {
    name: (p && p.name) || fallbackName || key,
    avatar: (p && p.avatar) || (key === "bot" ? BOT_AVATAR_URL : null),
    status: (p && p.status) || "",
    bio: (p && p.bio) || "",
    hideLastSeen: !!(p && p.hideLastSeen),
    birthday: (p && typeof p.birthday === "string") ? p.birthday : "",
    color: colorFromName(key) // colored by the stable key, so it never shifts when a display name changes
  };
}

// ---------- Cloud media (Cloudinary, signed uploads) ----------
// Photos and files used to be stored inside the database as base64 text
// (hard 700 KB cap, every chat open re-downloaded them). Now the app asks the
// media-sign function for a one-off signature, uploads straight to Cloudinary,
// and stores only the https://res.cloudinary.com/... URL. Old inline messages
// keep rendering exactly as before. If the Netlify env vars are not set yet,
// media-sign answers 503 not_configured and we quietly fall back to the old
// inline storage so nothing breaks in the meantime.
const MEDIA_SIGN_ENDPOINT = bcApiUrl("media-sign");
const MEDIA_DELETE_ENDPOINT = bcApiUrl("media-delete");
const MEDIA_MIGRATE_ENDPOINT = bcApiUrl("media-migrate");
const CLOUD_URL_RE = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/(image|raw|video)\/upload\/[^\s"'<>\\]+$/i;
const CLOUD_VARIANTS = {
  avatar: "c_fill,w_256,h_256,g_face,q_auto,f_auto",
  chat: "c_limit,w_900,h_900,q_auto,f_auto",
  preview: "c_limit,w_480,h_480,q_auto,f_auto",
  story: "c_limit,w_1080,h_1440,q_auto,f_auto"
};
// Cloudinary upload presets (Cloudinary → Settings → Upload presets). Each preset pins the
// folder/tags and (for image kinds) the allowed formats. SIZE LIMITS — be precise:
//   • the per-kind cap (10 MB images + raw — Cloudinary's FREE-plan ceiling for those
//     kinds; 50 MB video — free allows up to 100 MB) is enforced on the CLIENT via
//     cfg.maxBytes (instant UX, trivially bypassable), and heavy images are compressed
//     client-side first so ordinary phone photos always fit;
//   • the HARD server-side backstop is the Cloudinary ACCOUNT "Maximum file size" (Settings)
//     — set it to at least 50 MB so video uploads aren't refused; images/raw stay capped
//     by the FREE plan itself no matter what you set there.
// Cloudinary's docs do NOT promise a per-preset file-size limit, so do not rely on the preset
// for size. Preset names must match what the owner created (bc_chat / bc_story / bc_avatar /
// bc_group / bc_video / bc_file); folders are left open so media-sign's signed per-user folder
// (betachat/<kind>/<user>) is still used. See CLOUDINARY-UPLOAD-PRESETS.md.
const MEDIA_PRESET = { chat: "bc_chat", story: "bc_story", avatar: "bc_avatar", group: "bc_group", video: "bc_video", file: "bc_file" };
let cloudMediaState = "unknown"; // "on" | "off" (not configured → inline fallback) | "unknown"
function isCloudUrl(v) { return typeof v === "string" && CLOUD_URL_RE.test(v.trim()); }
// Insert a delivery transformation right after /image/upload/ (Cloudinary
// resizes on the fly and caches it on its CDN). Non-cloud values pass through.
function cloudVariant(url, variant) {
  const t = CLOUD_VARIANTS[variant];
  if (!t || !isCloudUrl(url)) return url;
  return url.replace(/\/image\/upload\/(?=v\d+\/)/, "/image/upload/" + t + "/");
}
function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(",");
  const head = dataUrl.slice(0, comma), body = dataUrl.slice(comma + 1);
  const mime = (/^data:([^;,]+)/.exec(head) || [])[1] || "application/octet-stream";
  if (!/;base64/i.test(head)) return new Blob([decodeURIComponent(body)], { type: mime });
  const bin = atob(body), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}
function mediaFetch(endpoint, payload) {
  const user = firebase.auth().currentUser;
  if (!user) return Promise.reject(new Error("You're signed out — sign in again."));
  return user.getIdToken().then((idToken) => fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Object.assign({ idToken }, payload))
  })).then((r) => r.json().catch(() => ({})).then((data) => ({ status: r.status, ok: r.ok, data: data || {} })));
}
// Ask the server for upload credentials. Resolves null when cloud storage is
// not configured (caller falls back to inline storage).
function cloudSign(kind) {
  return mediaFetch(MEDIA_SIGN_ENDPOINT, { kind }).then((res) => {
    if (res.status === 503 && res.data.error === "not_configured") { cloudMediaState = "off"; return null; }
    if (res.status === 404) { cloudMediaState = "off"; return null; } // functions not deployed at all
    if (!res.ok) throw new Error(res.data.error || ("Upload not allowed (" + res.status + ")"));
    cloudMediaState = "on";
    return res.data;
  }, () => { throw new Error("Can't reach the upload service — check your connection."); });
}
// Ask media-sign to confirm the stored asset is inside the per-kind cap. The
// server reads the real byte size back from Cloudinary and deletes anything
// oversized; it does not trust the size we report.
function verifyCloudUpload(kind, url) {
  return mediaFetch(MEDIA_SIGN_ENDPOINT, { action: "verify", kind, url }).then((res) => {
    if (!res.ok) return { ok: false, error: (res.data && res.data.error) || ("Upload not confirmed (" + res.status + ")") };
    return res.data || { ok: true };
  });
}
// Upload a Blob/File. Resolves {url, bytes} or null (cloud not configured).
// v103-r2: phone cameras routinely hand out 10-15 MB JPEGs, but Cloudinary's
// free plan refuses images over 10 MB — which is exactly why "good" profile
// pictures and story photos kept erroring. Rather than tell people to pick
// smaller photos, shrink heavy images CLIENT-SIDE (canvas -> JPEG ~0.85) so
// the upload lands well under the cap. Videos/raw files pass through untouched
// (they have their own lane), as do GIF/SVG (animation/vector must survive).
// On any failure the ORIGINAL blob goes through — never a silent data loss.
function maybeCompressImageForUpload(blob, kind) {
  const IMAGE_KINDS = { chat: 1600, story: 1920, avatar: 512, group: 512 };
  const maxSide = IMAGE_KINDS[kind];
  if (!maxSide || !blob || !/^image\//.test(blob.type || "") || /(gif|svg)/i.test(blob.type || "")) return Promise.resolve(blob);
  if (blob.size <= 3.5 * 1024 * 1024) return Promise.resolve(blob);   // already comfortably under the 10 MB cap
  return new Promise((resolve) => {
    try {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      const clean = () => { try { URL.revokeObjectURL(url); } catch (_) {} };
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          if (scale >= 1) { clean(); resolve(blob); return; }
          const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          clean();
          canvas.toBlob((b2) => resolve((b2 && b2.size < blob.size) ? new File([b2], "compressed.jpg", { type: "image/jpeg" }) : blob), "image/jpeg", 0.85);
        } catch (_) { clean(); resolve(blob); }
      };
      img.onerror = () => { clean(); resolve(blob); };   // unreadable locally (rare) — upload the source as-is
      img.src = url;
    } catch (_) { resolve(blob); }
  });
}
function uploadToCloud(blob, kind, filename, onProgress) {
  return maybeCompressImageForUpload(blob, kind).then((compressed) => uploadToCloudReal(compressed, kind, filename, onProgress));
}
function uploadToCloudReal(blob, kind, filename, onProgress) {
  return cloudSign(kind).then((cfg) => {
    if (!cfg) return null;
    if (blob.size > cfg.maxBytes) throw new Error("That file is too large (max " + formatBytes(cfg.maxBytes) + ").");
    return new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append("file", blob, filename || "upload");
      fd.append("api_key", cfg.apiKey);
      fd.append("upload_preset", MEDIA_PRESET[kind] || "bc_chat"); // pins folder/format; size is gated by cfg.maxBytes (client) + the Cloudinary account max-file-size (server)
      fd.append("timestamp", String(cfg.timestamp));
      fd.append("signature", cfg.signature);
      fd.append("folder", cfg.folder);
      fd.append("tags", cfg.tags);
      if (cfg.transformation) fd.append("transformation", cfg.transformation);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", cfg.uploadUrl);
      xhr.timeout = 180000;
      xhr.upload.onprogress = (e) => { if (onProgress && e.lengthComputable) onProgress(Math.min(99, Math.round(e.loaded / e.total * 100))); };
      xhr.onerror = () => reject(new Error("Upload failed — check your connection and try again."));
      xhr.ontimeout = () => reject(new Error("Upload timed out — try a smaller file or a better connection."));
      xhr.onload = () => {
        let res = {};
        try { res = JSON.parse(xhr.responseText); } catch (_) {}
        if (xhr.status >= 200 && xhr.status < 300 && isCloudUrl(res.secure_url)) {
          // Server-side size gate. The maxBytes check above is UX only: it runs
          // in the browser and is trivially bypassed. The server re-reads the
          // stored asset and removes it if it exceeds the per-kind cap.
          verifyCloudUpload(kind, res.secure_url).then((v) => {
            if (v && v.ok === false) { reject(new Error(v.error || "The server rejected that file.")); return; }
            resolve({ url: res.secure_url, bytes: (v && v.bytes) || res.bytes || blob.size });
          }, () => {
            deleteCloudMedia(res.secure_url);
            reject(new Error("We couldn't confirm that upload with the server. Please try again."));
          });
          return;
        }
        else {
          const msg = (res.error && res.error.message) || ("Upload failed (" + xhr.status + ")");
          // v103-r2: honestly name WHAT failed. A missing/misconfigured preset and an
          // oversized file used to collapse into one message — with no way to tell why
          // "that photo" refused. Now: preset trouble → set-up guidance; real size trouble
          // → the smaller-file advice; anything else → the provider's own words.
          reject(new Error(/preset/i.test(msg)
            ? "The cloud isn't set up for this upload type yet — the owner needs to add its preset (see CLOUDINARY-UPLOAD-PRESETS.md)."
            : /size|too large|exceeds|allowed/i.test(msg) ? "That file is too large for this type — try a smaller one." : msg));
        }
      };
      xhr.send(fd);
    });
  });
}
// Best-effort: remove a cloud file when the message/avatar/story using it goes away.
// Resolves true when the (cloud) copy is gone or there was nothing to delete, false when the
// deletion failed — callers that must not leave an unreferenced copy behind check it.
function deleteCloudMedia(url) {
  if (!isCloudUrl(url)) return Promise.resolve(true);
  return mediaFetch(MEDIA_DELETE_ENDPOINT, { url }).then(() => true).catch(() => false);
}
// Cross-origin <a download> is ignored by browsers, so fetch the file and save
// it under its real name. Falls back to opening the link if anything fails.
function downloadCloudFile(url, name) {
  showToast("Downloading " + (name || "file") + "…");
  return fetch(url).then((r) => { if (!r.ok) throw new Error("http" + r.status); return r.blob(); }).then((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name || "file"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }).catch(() => { window.open(url, "_blank", "noopener"); });
}

function avatarInnerHtml(key, fallbackName) {
  const p = profileFor(key, fallbackName);
  const src = safeImageSrc(p.avatar, "avatar");
  return src
    ? `<img src="${src}" class="avatar-img" alt="" />`
    : escapeHtml(initials(p.name));
}
const avatarPaintCache = new WeakMap();
function paintAvatarVisual(elm, src, color, initialsText) {
  if (!elm) return;
  const safeSrc = src || "";
  const text = safeSrc ? "" : String(initialsText == null ? "" : initialsText);
  const bg = safeSrc ? "transparent" : color;
  const sig = safeSrc ? "img:" + safeSrc : "txt:" + bg + ":" + text;
  // Skip identical repaints: replacing the <img> node reloads the picture and
  // makes the header/sidebar avatar flicker on every live update.
  if (avatarPaintCache.get(elm) === sig) {
    const matches = safeSrc
      ? (elm.childElementCount === 1 && elm.firstElementChild.tagName === "IMG" && elm.firstElementChild.className === "avatar-img" && elm.firstElementChild.getAttribute("src") === safeSrc.replace(/&amp;/g, "&"))
      : (elm.childElementCount === 0 && elm.textContent === text);
    if (matches) return;
  }
  if (safeSrc) {
    elm.style.background = "transparent";
    elm.innerHTML = `<img src="${safeSrc}" class="avatar-img" alt="" />`;
  } else {
    elm.style.background = bg;
    elm.innerHTML = "";
    elm.textContent = text;
  }
  avatarPaintCache.set(elm, sig);
}
function paintAvatar(elm, key, fallbackName) {
  if (!elm) return;
  const p = profileFor(key, fallbackName);
  paintAvatarVisual(elm, safeImageSrc(p.avatar, "avatar"), p.color, initials(p.name));
}

// ---------- state ----------
let username = null;
let hadAuthenticatedSession = false;
// Firebase signs the user in the instant createUserWithEmailAndPassword succeeds
// — before the server has finished registering usernames/uids/email/profile. onAuthStateChanged fires on that
// same instant too, and if it's left to run its normal fallback logic before
// those writes land, it grabs a wrong name and permanently saves it as the
// account's real username. This flag tells onAuthStateChanged to stand down
// while a signup/claim flow it is already in progress; the flow itself sets
// `username` and calls showApp() once its writes actually finish.
let authFlowInProgress = false;
let authRequestInProgress = false;
let authRestorationInProgress = false;
let authRestoredUid = null;
let authSessionEpoch = 0;
let activeChatCode = null;
let activeChatData = null;
let chatListListener = null; // ref for usergroups
let groupListeners = {}; // code -> unsubscribe fn
let messagesListener = null;
// Messages are loaded newest-first in pages of MESSAGE_PAGE (see listenToMessages / loadOlderMessages).
const MESSAGE_PAGE = 60;
let messagePageLimit = MESSAGE_PAGE;
let messagesMayHaveOlder = false;
let disappearingSweepTimer = null; // proactively fires messages off the screen right on schedule, instead of waiting for unrelated chat activity to trigger a re-check
let currentGroupsCache = {};
let lastPresenceForChat = null;

// ---------- elements ----------
const el = (id) => document.getElementById(id);

// Lightweight in-app feedback replaces disruptive browser alert dialogs.
const toastStack = el("toast-stack");
function showToast(message, tone) {
  if (!toastStack || !message) return;
  const toast = document.createElement("div");
  toast.className = "app-toast " + (tone || "info");
  toast.innerHTML = `<span class="toast-mark">${tone === "error" ? "!" : tone === "success" ? "✓" : "i"}</span><span></span>`;
  toast.querySelector("span:last-child").textContent = String(message);
  toastStack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("shown"));
  setTimeout(() => { toast.classList.remove("shown"); setTimeout(() => toast.remove(), 180); }, 3600);
}
// Existing feedback calls now receive the same message as a polished toast.
window.alert = (message) => showToast(message, /couldn.t|failed|error|blocked/i.test(String(message)) ? "error" : "success");

const screenLogin = el("screen-login");
const screenApp = el("screen-app");
const screenSplash = el("screen-splash");
const authTabSignin = el("auth-tab-signin");
const authTabSignup = el("auth-tab-signup");
const authPaneSignin = el("auth-pane-signin");
const authPaneSignup = el("auth-pane-signup");
const signinUsername = el("signin-username");
const signinPassword = el("signin-password");
const signinError = el("signin-error");
const signinBtn = el("signin-btn");
const signupUsername = el("signup-username");
const signupEmail = el("signup-email");
const signupPassword = el("signup-password");
const signupError = el("signup-error");
const signupBtn = el("signup-btn");
const forgotPasswordLink = el("forgot-password-link");
const backToSigninLink = el("back-to-signin-link");
const authPaneForgot = el("auth-pane-forgot");
const forgotUsername = el("forgot-username");
const forgotError = el("forgot-error");
const forgotSuccess = el("forgot-success");
const forgotBtn = el("forgot-btn");
const googleSigninBtn = el("google-signin-btn");
const authPaneGoogleUsername = el("auth-pane-google-username");
const googleUsername = el("google-username");
const googleUsernameError = el("google-username-error");
const googleUsernameBtn = el("google-username-btn");
const googleUsernameCancelLink = el("google-username-cancel-link");
const authGoogleRow = el("auth-google-row");
const authCardTitle = el("auth-card-title");
const authCardSubtitle = el("auth-card-subtitle");

function syncAuthControlState() {
  const disabled = authFlowInProgress || authRequestInProgress || authRestorationInProgress;
  signinBtn.disabled = disabled;
  signupBtn.disabled = disabled;
  googleSigninBtn.disabled = disabled;
}
function beginAuthRequest() {
  authRequestInProgress = true;
  authRestoredUid = null;
  syncAuthControlState();
}
function finishAuthRequest() {
  const user = firebase.auth().currentUser;
  if (user && authRestoredUid !== user.uid) {
    // Auth may resolve just before its state observer begins async account restore.
    authRestorationInProgress = true;
  } else {
    authRequestInProgress = false;
    authRestorationInProgress = false;
  }
  syncAuthControlState();
}
function finishAuthRestoration(user) {
  if (firebase.auth().currentUser !== user) return;
  authRestoredUid = user.uid;
  authRequestInProgress = false;
  authRestorationInProgress = false;
  syncAuthControlState();
}
function clearAuthRequest() {
  authRequestInProgress = false;
  authRestorationInProgress = false;
  authRestoredUid = null;
  syncAuthControlState();
}
const avatarMe = el("avatar-me");
const sidebarUserName = el("sidebar-user-name");
const editProfileBtn = el("edit-profile-btn");
const friendsBtn = el("friends-btn");
const friendsBadge = el("friends-badge");
const friendsModalBackdrop = el("modal-friends-backdrop");
const friendAddInput = el("friend-add-input");
const friendAddBtn = el("friend-add-btn");
const friendAddError = el("friend-add-error");
const friendsTabRequests = el("friends-tab-requests");
const friendsTabList = el("friends-tab-list");
const friendsPaneRequests = el("friends-pane-requests");
const friendsPaneList = el("friends-pane-list");
const friendRequestsListEl = el("friend-requests-list");
const friendSentListEl = el("friend-sent-list");
const friendsListEl = el("friends-list");
const friendsCloseBtn = el("friends-close-btn");
const themeToggleBtn = el("theme-toggle-btn");
const notifyToggleBtn = el("notify-toggle-btn");
const logoutBtn = el("logout-btn");
const profileModalBackdrop = el("modal-profile-backdrop");
const profileAvatarPreview = el("profile-avatar-preview");
const profilePhotoInput = el("profile-photo-input");
const profileRemovePhotoBtn = el("profile-remove-photo-btn");
const profileNameInput = el("profile-name-input");
const profileUsernameLocked = el("profile-username-locked");
const profileStatusInput = el("profile-status-input");
const profileError = el("profile-error");
const profileSaveBtn = el("profile-save-btn");
const profileCancelBtn = el("profile-cancel-btn");
const profileCloseTopBtn = el("profile-close-top-btn");
const partnerUsernameInput = el("partner-username-input");
const partnerLinkBtn = el("partner-link-btn");
const partnerClearBtn = el("partner-clear-btn");
const partnerCurrent = el("partner-current");
const partnerError = el("partner-error");
const appLockRow = el("app-lock-row");
const lastSeenPrivacyToggle = el("last-seen-privacy-toggle");
const appLockToggle = el("app-lock-toggle");
const screenApplock = el("screen-applock");
const applockStatus = el("applock-status");
const applockRetryBtn = el("applock-retry-btn");
const wallpaperBtn = el("wallpaper-btn");
const wallpaperModalBackdrop = el("modal-wallpaper-backdrop");
const wallpaperGrid = el("wallpaper-grid");
const wallpaperPreview = el("wallpaper-preview");
const wallpaperUploadInput = el("wallpaper-upload-input");
const wallpaperResetBtn = el("wallpaper-reset-btn");
const wallpaperCloseBtn = el("wallpaper-close-btn");
const pinnedBanner = el("pinned-banner");
const pinnedBannerText = el("pinned-banner-text");
const pinnedBannerUnpin = el("pinned-banner-unpin");
const replyPreviewBar = el("reply-preview-bar");
const replyPreviewSender = el("reply-preview-sender");
const replyPreviewText = el("reply-preview-text");
const replyPreviewCancel = el("reply-preview-cancel");
const disappearingBtn = el("disappearing-btn");
const muteChatBtn = el("mute-chat-btn");
const muteChatStatus = el("mute-chat-status");
const disappearingModalBackdrop = el("modal-disappearing-backdrop");
const disappearingOptions = document.querySelectorAll(".disappearing-option");
const disappearingCloseBtn = el("disappearing-close-btn");
const newChatBtn = el("new-chat-btn");
const chatListEl = el("chat-list");
const chatListCount = el("chat-list-count");
const emptyNewChatBtn = el("empty-new-chat-btn");
const emptyState = el("empty-state");
const chatView = el("chat-view");
const backBtn = el("back-btn");
const avatarChat = el("avatar-chat");
const chatNameEl = el("chat-name");
const chatMetaEl = el("chat-meta");
const membersBtn = el("members-btn");
const addMemberBtn = el("add-member-btn");
const groupEditBtn = el("group-edit-btn");
const groupEditBackdrop = el("modal-groupedit-backdrop");
const groupEditCloseBtn = el("groupedit-close-btn");
const groupEditNameInput = el("groupedit-name-input");
const groupEditDescriptionInput = el("groupedit-description-input");
const groupEditError = el("groupedit-error");
const groupEditSaveBtn = el("groupedit-save-btn");
const copyInviteLinkBtn = el("copy-invite-link-btn");
const showInviteQrBtn = el("show-invite-qr-btn");
const shareProfileBtn = el("share-profile-btn");
const qrBackdrop = el("modal-qr-backdrop");
const qrCloseBtn = el("qr-close-btn");
const qrModalTitle = el("qr-modal-title");
const qrCodeBox = el("qr-code-box");
const qrLinkText = el("qr-link-text");
const qrCopyBtn = el("qr-copy-btn");
const installBanner = el("install-banner");
const installAppBtn = el("install-app-btn");
const installAppStatus = el("install-app-status");
const installBackdrop = el("modal-install-backdrop");
const installModalTitle = el("install-modal-title");
const installModalBody = el("install-modal-body");
const installModalCloseBtn = el("install-modal-close-btn");
const installModalOkBtn = el("install-modal-ok-btn");
const leaveChatBtn = el("leave-chat-btn");
const groupPhotoInput = el("group-photo-input");
const membersModalBackdrop = el("modal-members-backdrop");
const membersListEl = el("members-list");
const membersCloseBtn = el("members-close-btn");
const searchBtn = el("search-btn");
const searchBar = el("search-bar");
const searchInput = el("search-input");
const searchCloseBtn = el("search-close-btn");
const chatSettingsBtn = el("chat-settings-btn");
const chatSettingsBackdrop = el("modal-chat-settings-backdrop");
const chatSettingsCloseBtn = el("chat-settings-close-btn");
const chatSettingsAvatar = el("chat-settings-avatar");
const chatSettingsName = el("chat-settings-name");
const chatSettingsMeta = el("chat-settings-meta");
const chatSettingsMembersLabel = el("chat-settings-members-label");
const disappearingStatusEl = el("disappearing-status");
const messagesEl = el("messages");
const jumpLatestBtn = el("jump-latest-btn");
const imageInput = el("image-input");
const fileInput = el("file-input");
const draftInput = el("draft-input");
const draftCount = el("draft-count");
const draftSaveStatus = el("draft-save-status");
const sendBtn = el("send-btn");
const mentionPicker = el("mention-picker");
const sendStatus = el("send-status");
const connectionBanner = el("connection-banner");
const connectionBannerText = el("connection-banner-text");
const connectionBannerIcon = el("connection-banner-icon");
const connectionRetryBtn = el("connection-retry-btn");
const chatListSearch = el("chat-list-search");
const chatListSearchClear = el("chat-list-search-clear");

const modalBackdrop = el("modal-backdrop");
const confirmBackdrop = el("modal-confirm-backdrop");
const confirmTitle = el("confirm-title");
const confirmText = el("confirm-text");
const confirmCancelBtn = el("confirm-cancel-btn");
const confirmOkBtn = el("confirm-ok-btn");

let confirmResolve = null;
function appConfirm(title, text, confirmLabel) { return new Promise((resolve) => { confirmResolve=resolve;confirmTitle.textContent=title;confirmText.textContent=text;confirmOkBtn.textContent=confirmLabel||"Confirm";confirmBackdrop.classList.remove("hidden");confirmCancelBtn.focus(); }); }
function finishConfirm(result){confirmBackdrop.classList.add("hidden");if(confirmResolve){confirmResolve(result);confirmResolve=null;}}
// In-app replacement for window.prompt(): resolves with the entered string, or
// null when cancelled. Built on the fly so index.html needs no change.
let promptResolve = null;
function appPrompt(title, text, options) {
  options = options || {};
  let bd = document.getElementById("modal-prompt-backdrop");
  if (!bd) {
    bd = document.createElement("div"); bd.id = "modal-prompt-backdrop"; bd.className = "modal-backdrop hidden";
    bd.innerHTML = '<div class="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="prompt-title">' +
      '<h3 id="prompt-title" class="modal-title"></h3><p id="prompt-text" class="confirm-text"></p>' +
      '<input id="prompt-input" class="input" type="text" maxlength="300" autocomplete="off" />' +
      '<div class="modal-gap"></div><div class="confirm-actions"><button id="prompt-cancel-btn" class="button ghost" type="button">Cancel</button>' +
      '<button id="prompt-ok-btn" class="button" type="button">OK</button></div></div>';
    document.body.appendChild(bd);
    const finish = (val) => { bd.classList.add("hidden"); if (promptResolve) { const r = promptResolve; promptResolve = null; r(val); } };
    bd.querySelector("#prompt-cancel-btn").addEventListener("click", () => finish(null));
    bd.querySelector("#prompt-ok-btn").addEventListener("click", () => finish(bd.querySelector("#prompt-input").value));
    bd.querySelector("#prompt-input").addEventListener("keydown", (e) => { if (e.key === "Enter") finish(bd.querySelector("#prompt-input").value); if (e.key === "Escape") finish(null); });
    bd.addEventListener("click", (e) => { if (e.target === bd) finish(null); });
  }
  return new Promise((resolve) => {
    if (promptResolve) promptResolve(null);
    promptResolve = resolve;
    bd.querySelector("#prompt-title").textContent = title || "";
    const p = bd.querySelector("#prompt-text"); p.textContent = text || ""; p.classList.toggle("hidden", !text);
    const input = bd.querySelector("#prompt-input"); input.value = options.value || ""; input.placeholder = options.placeholder || "";
    bd.querySelector("#prompt-ok-btn").textContent = options.okLabel || "OK";
    bd.classList.remove("hidden");
    setTimeout(() => { input.focus(); if (options.select) input.select(); }, 30);
  });
}
confirmCancelBtn.addEventListener("click",()=>finishConfirm(false));confirmOkBtn.addEventListener("click",()=>finishConfirm(true));confirmBackdrop.addEventListener("click",e=>{if(e.target===confirmBackdrop)finishConfirm(false);});

const forwardModalBackdrop = el("modal-forward-backdrop");
const forwardCloseBtn = el("forward-close-btn");
const forwardChatList = el("forward-chat-list");
const forwardSendBtn = el("forward-send-btn");
const pollBtn = el("poll-btn");
const composerAttachmentMenu = document.querySelector(".composer-attachment-menu");
function setupComposerAttachmentMenu(menu, documentRef, windowRef) {
  if (!menu) return;
  const toggle = menu.querySelector(".composer-attachment-toggle");
  if (!toggle) return;
  const setOpen = (open) => {
    menu.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (event) => {
    const button = event.target.closest("[data-attachment-input]");
    if (button) el(button.dataset.attachmentInput)?.click();
    if (event.target.closest(".attach-btn")) {
      setOpen(false);
      if (windowRef.matchMedia("(max-width: 720px)").matches && menu.contains(documentRef.activeElement)) toggle.focus();
    }
  });
  documentRef.addEventListener("click", (event) => {
    if (toggle.getAttribute("aria-expanded") === "true" && !menu.contains(event.target)) setOpen(false);
  });
  documentRef.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true") return;
    setOpen(false);
    toggle.focus();
  });
  const phone = windowRef.matchMedia("(max-width: 720px)");
  phone.addEventListener?.("change", () => { if (!phone.matches) setOpen(false); });
}
setupComposerAttachmentMenu(composerAttachmentMenu, document, window);
const pollModalBackdrop = el("modal-poll-backdrop");
const pollCloseBtn = el("poll-close-btn");
const pollQuestionInput = el("poll-question-input");
const pollOptionsList = el("poll-options-list");
const pollAddOptionBtn = el("poll-add-option-btn");
const pollMultiCheckbox = el("poll-multi-checkbox");
const pollErrorEl = el("poll-error");
const pollCreateBtn = el("poll-create-btn");
const tabCreate = el("tab-create");
const tabJoin = el("tab-join");
const tabDm = el("tab-dm");
const tabFriends = el("tab-friends");
const paneCreate = el("pane-create");
const paneJoin = el("pane-join");
const paneDm = el("pane-dm");
const createNameInput = el("create-name-input");
const createDescriptionInput = el("create-description-input");
const createError = el("create-error");
const createBtn = el("create-btn");
const joinCodeInput = el("join-code-input");
const joinError = el("join-error");
const joinBtn = el("join-btn");
const dmUsernameInput = el("dm-username-input");
const dmError = el("dm-error");
const dmBtn = el("dm-btn");
const modalCancel = el("modal-cancel");

// ---------- new elements: stories, profile view ----------
const storiesBar = el("stories-bar");
const storyPhotoInput = el("story-photo-input");
const profileBioInput = el("profile-bio-input");
const modalAddStoryBackdrop = el("modal-addstory-backdrop");
const storyAddPhotoBtn = el("story-add-photo-btn");
const storyAddTextBtn = el("story-add-text-btn");
const storyAddCancelBtn = el("story-add-cancel-btn");
const modalTextStoryBackdrop = el("modal-textstory-backdrop");
const textStoryPreview = el("textstory-preview");
const textStoryInput = el("textstory-input");
const textStoryColors = el("textstory-colors");
const textStoryError = el("textstory-error");
const textStoryPostBtn = el("textstory-post-btn");
const textStoryCancelBtn = el("textstory-cancel-btn");
const storyViewer = el("story-viewer");
const storyProgressBars = el("story-progress-bars");
const storyViewerAvatar = el("story-viewer-avatar");
const storyViewerName = el("story-viewer-name");
const storyViewerTime = el("story-viewer-time");
const storyViewerClose = el("story-viewer-close");
const storyViewerContent = el("story-viewer-content");
const storyNavPrev = el("story-nav-prev");
const storyNavNext = el("story-nav-next");
const storyViewerFooter = el("story-viewer-footer");
const storyDeleteBtn = el("story-delete-btn");
const storyReplyBtn = el("story-reply-btn");
const storyReactionBar = el("story-reaction-bar");
const storyViewersCount = el("story-viewers-count");
const modalProfileViewBackdrop = el("modal-profileview-backdrop");
const profileviewAvatar = el("profileview-avatar");
const profileviewName = el("profileview-name");
const profileviewUsername = el("profileview-username");
const profileviewStatus = el("profileview-status");
const profileviewBio = el("profileview-bio");
const profileviewFriendsCount = el("profileview-friends-count");
const profileviewActions = el("profileview-actions");
const profileviewGridTitle = el("profileview-grid-title");
const profileviewGrid = el("profileview-grid");
const profileviewCloseBtn = el("profileview-close-btn");
const reportBackdrop = el("modal-report-backdrop");
const reportCloseBtn = el("report-close-btn");
const reportUserLabel = el("report-user-label");
const reportReasonInput = el("report-reason-input");
const reportError = el("report-error");
const reportSendBtn = el("report-send-btn");

// ---------- auth helpers ----------
// Older accounts (created before real emails were collected) sign in with a
// synthetic email derived from the username, since Firebase's Email/Password
// provider needs *some* email. New accounts use the real email the person
// enters at signup instead, so a genuine password-reset flow works.
function emailForUsername(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "") + "@betachat.local";
}

// resolveEmail() is the single client entry point for the username → real-email lookup.
// The email itself lives at userEmails/{key}, but that node is no longer publicly
// readable — it's served by the resolve-email function (gated, rate-limited per IP, and
// audit-logged) so a username alone can't be bulk-enumerated for real addresses. It
// resolves to { status, email } where status is one of:
//   "ok"            an email was on file
//   "none"          the function answered, but no email is stored (old synthetic-email
//                   accounts) — caller falls back to the synthetic email
//   "rate_limited"  too many anonymous lookups from this IP right now
//   "error"         the function is unreachable / failed
const EMAIL_LOOKUP_ENDPOINT = bcApiUrl("resolve-email");
function resolveEmail(key) {
  if (!key) return Promise.resolve({ status: "none", email: null });
  return fetch(EMAIL_LOOKUP_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key }),
  })
    .then((r) => r.json().catch(() => ({})).then((d) => ({ status: r.status, d })))
    .then(({ status, d }) => {
      if (status === 429) return { status: "rate_limited", email: null };
      if (d && d.ok) return { status: d.email ? "ok" : "none", email: d.email || null };
      if (d && d.error) return { status: "error", email: null, error: d.error };
      return { status: "error", email: null };
    })
    .catch(() => ({ status: "error", email: null }));
}

// Looks up the real email on file for a username (stored at signup under
// userEmails/{key}) so signInWithEmailAndPassword has it. Falls back to the synthetic
// email for the old accounts that pre-date real emails. Runs before we're authenticated,
// so it goes through the gated resolve-email function — never a direct read of the
// (now private) userEmails node.
function resolveSigninEmail(name) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name.trim())) return Promise.resolve(name.trim());
  const key = encodeUsernameKey(name.trim().toLowerCase());
  return resolveEmail(key).then((res) => {
    if (res.status === "ok") return res.email;
    if (res.status === "none") return emailForUsername(name);
    if (res.status === "rate_limited") { const e = new Error("rate"); e.code = "betachat/rate_limited"; throw e; }
    const e = new Error("service"); e.code = "betachat/service_unavailable"; throw e;
  });
}

// Account identity is provisioned only by the authenticated claim-key function.
// Never infer ownership from a display name, an email-lookup value or a browser write.
const ACCOUNT_SETUP_ENDPOINT = bcApiUrl("claim-key");
function setupAccount(user, name) {
  if (!user || firebase.auth().currentUser !== user) return Promise.reject(new Error("Sign in again to finish setup."));
  return user.getIdToken().then((idToken) => fetch(ACCOUNT_SETUP_ENDPOINT, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Object.assign({ idToken }, name ? { name, key: keyFor(name.trim()) } : {})),
  })).then((r) => r.json().catch(() => ({})).then((data) => {
    if (!r.ok || !data.ok || !data.key || !data.name || keyFor(data.name) !== data.key) {
      const e = new Error(data.error || "setup_unavailable");
      e.code = "betachat/" + (data.error || "setup_unavailable");
      throw e;
    }
    if (firebase.auth().currentUser !== user) throw new Error("Your session changed. Sign in again.");
    return data;
  }));
}
function accountSetupMessage(err) {
  const code = err && err.code;
  if (code === "betachat/taken") return "That username is already registered. Choose another, or ask an Admin to repair an interrupted old account.";
  if (code === "betachat/already_mapped" || code === "betachat/account_needs_admin_repair") return "This account needs an Admin to check its identity mapping. No account records were overwritten.";
  if (code === "betachat/account_blocked") return "This account is blocked. Contact an Admin.";
  if (code === "betachat/privileged_key_requires_owner" || code === "betachat/reserved") return "That username is reserved. Contact the Owner for help.";
  return "Couldn't finish account setup. Your Auth account may already exist; sign in again to retry. No completed account was deleted.";
}
async function restoreAuthenticatedAccount(user, epoch) {
  const snap = await db.ref("uids/" + user.uid).once("value");
  if (epoch !== authSessionEpoch || firebase.auth().currentUser !== user) return;
  if (!snap.exists()) {
    // Missing mapping is ambiguous. Let this authenticated account claim a fresh
    // name; existing names must be repaired by an Admin, never guessed here.
    showGoogleUsernamePane();
    return;
  }
  const account = await setupAccount(user);
  if (epoch !== authSessionEpoch || firebase.auth().currentUser !== user) return;
  username = account.name;
  authPaneGoogleUsername.classList.add("hidden");
  authGoogleRow.classList.remove("hidden");
  showApp();
}

// ---------- init ----------
// ---------- QA helper: ?narrow=NNN constrains the main app to a narrow column (v61) ----------
// Off by default — has zero effect for normal users. Open the site with e.g. ?narrow or
// ?narrow=360 to eyeball the 320/360px layout on any browser without DevTools. Note: fixed
// overlays (modals, toasts) are not width-simulated here — use DevTools device mode for those.
(function setupQaNarrow() {
  var m = /[?&]narrow(?:=([0-9]+))?/.exec(location.search);
  if (!m) return;
  var w = (m[1] && +m[1] >= 280 && +m[1] <= 500) ? +m[1] : 320;
  document.documentElement.classList.add("qa-narrow");
  document.documentElement.style.setProperty("--qa-w", w + "px");
})();

// ---------- Accessibility: unified modal dialog semantics + focus trap (v61) ----------
// Every modal (static or created dynamically) gets the same behavior: role=dialog + aria-modal
// (labelled by its title), focus moves into it on open (unless a call site already did), Tab is
// trapped inside it, and focus returns to the trigger on close. Centralized so each of the
// ~15 call sites doesn't have to handle it individually.
(function setupModalAccessibility() {
  var FOCUSABLE = 'a[href], button:not([disabled]), textarea, input:not([type="hidden"]), select, [tabindex]:not([tabindex="-1"])';
  var lastFocused = null;
  var returnFocusByBackdrop = new WeakMap();

  function isOpen(b) { return !!b && !b.classList.contains("hidden"); }
  function topBackdrop() {
    var bs = Array.prototype.filter.call(document.querySelectorAll(".modal-backdrop"), isOpen);
    return bs.length ? bs[bs.length - 1] : null;
  }
  function focusables(scope) {
    return Array.prototype.filter.call(scope.querySelectorAll(FOCUSABLE), function (el) {
      var st = window.getComputedStyle(el);
      return st && st.display !== "none" && st.visibility !== "hidden" && (el.offsetWidth + el.offsetHeight > 0);
    });
  }
  function stampDialogs(root) {
    (root || document).querySelectorAll(".modal").forEach(function (m) {
      if (!m.getAttribute("role")) m.setAttribute("role", "dialog");
      if (!m.hasAttribute("aria-modal")) m.setAttribute("aria-modal", "true");
      if (!m.hasAttribute("aria-labelledby")) {
        var t = m.querySelector(".modal-title, .modal-header");
        if (t) { if (!t.id) t.id = "dlg-title-" + Math.random().toString(36).slice(2, 9); m.setAttribute("aria-labelledby", t.id); }
      }
    });
  }
  // Remember the last element focused OUTSIDE the topmost modal — that is the restore target.
  document.addEventListener("focusin", function (e) {
    var top = topBackdrop();
    if (!top || !top.contains(e.target)) lastFocused = e.target;
  }, true);
  // Tab trap: keep focus inside the open modal (wrap at the ends).
  document.addEventListener("keydown", function (e) {
    var bd = topBackdrop();
    if (!bd) return;
    if (e.key === "Escape") {
      var close = bd.querySelector('button[aria-label^="Close" i], button[id*="close" i], button[id*="cancel" i], button[id*="done" i]');
      var items = focusables(bd);
      if (close && items.indexOf(close) !== -1) {
        e.preventDefault();
        close.click();
      }
      return;
    }
    if (e.key !== "Tab") return;
    var items = focusables(bd);
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    var active = document.activeElement;
    var inside = bd.contains(active);
    if (e.shiftKey) { if (!inside || active === first) { e.preventDefault(); last.focus(); } }
    else { if (!inside || active === last) { e.preventDefault(); first.focus(); } }
  }, true);
  function onBackdropChange(bd) {
    if (isOpen(bd)) {
      if (!bd.contains(document.activeElement)) returnFocusByBackdrop.set(bd, document.activeElement);
      // opened: move focus in only if a call site hasn't already focused something inside
      if (!bd.contains(document.activeElement)) {
        var items = focusables(bd);
        if (items.length) items[0].focus();
      }
    } else {
      var parent = topBackdrop();
      var opener = returnFocusByBackdrop.get(bd);
      if (opener && document.contains(opener) && (!parent || parent.contains(opener))) {
        try { opener.focus(); } catch (_) {}
      } else if (!parent && lastFocused && document.contains(lastFocused)) {
        // Last modal closed: return focus to the control that opened the sheet.
        try { lastFocused.focus(); } catch (_) {}
        lastFocused = null;
      }
      returnFocusByBackdrop.delete(bd);
    }
  }
  // Watch each existing backdrop for open/close (cheap — few of them)…
  var bdObserver = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) { var t = muts[i].target; if (t.classList && t.classList.contains("modal-backdrop")) onBackdropChange(t); }
  });
  function observeBackdrop(bd) {
    if (bd.__a11yObserved) return; bd.__a11yObserved = true;
    bdObserver.observe(bd, { attributes: true, attributeFilter: ["class"] });
  }
  // …and (childList only, so no per-class noise) catch dynamically-created backdrops/modals.
  var newWatch = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      for (var j = 0; j < muts[i].addedNodes.length; j++) {
        var n = muts[i].addedNodes[j];
        if (!n || n.nodeType !== 1 || !n.matches) continue;
        if (n.matches(".modal-backdrop")) observeBackdrop(n);
        if (n.querySelector) {
          var bs = n.querySelectorAll(".modal-backdrop");
          for (var k = 0; k < bs.length; k++) observeBackdrop(bs[k]);
          if (n.matches(".modal") || n.querySelector(".modal")) stampDialogs(n);
        }
      }
    }
  });
  function start() {
    stampDialogs(document);
    document.querySelectorAll(".modal-backdrop").forEach(observeBackdrop);
    if (document.body) newWatch.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  setTimeout(function () { stampDialogs(document); }, 0);
})();

function init() {
  firebase.auth().onAuthStateChanged((user) => {
    screenSplash.classList.add("hidden");
    if (botMemoryDialogUid && (!user || user.uid !== botMemoryDialogUid)) {
      botMemoryDialogUid = null;
      botMemoryBackdrop.classList.add("hidden");
      document.getElementById("bot-memory-enabled").checked = false;
      document.getElementById("bot-memory-language").value = "auto";
      document.getElementById("bot-memory-style").value = "simple";
      document.getElementById("bot-memory-topics").value = "";
    }
    if (selectedBotAttachment && (!user || selectedBotAttachment.uid !== user.uid)) closeBotAttachment();
    if (authFlowInProgress) return; // doSignUp / claimGoogleUsername already owns this sign-in
    if (user) {
      hadAuthenticatedSession = true;
      refreshOwnerClaim().then(ensureOwnerIdentity);
      const epoch = ++authSessionEpoch;
      authRestorationInProgress = true;
      authRestoredUid = null;
      syncAuthControlState();
      restoreAuthenticatedAccount(user, epoch).catch((err) => {
        if (epoch !== authSessionEpoch || firebase.auth().currentUser !== user) return;
        const message = accountSetupMessage(err);
        username = null;
        screenApp.classList.add("hidden");
        screenLogin.classList.remove("hidden");
        return firebase.auth().signOut().then(() => { signinError.textContent = message; }).catch(() => { signinError.textContent = message; });
      }).finally(() => {
        if (epoch === authSessionEpoch) finishAuthRestoration(user);
      });
    } else {
      ++authSessionEpoch;
      clearAuthRequest();
      const sessionEnded = hadAuthenticatedSession;
      hadAuthenticatedSession = false;
      username = null;
      syncPermissions();                      // signed out: rows go back to app.js's rule
      switchAuthTab("signin");
      if (sessionEnded) signinError.textContent = "Your session ended. Please sign in again.";
      stopRolesListener();
      if (chatListListener) { chatListListener.off(); chatListListener = null; }
      Object.values(groupListeners).forEach((off) => off());
      Object.values(readListeners).forEach((off) => off());
      Object.values(joinRequestListeners).forEach((off) => off());
      groupListeners = {};
      readListeners = {};
      joinRequestListeners = {};
      joinRequestCounts = {};
      currentGroupsCache = {};
      myReadsCache = {};
      if (profilesListenerRef) { profilesListenerRef.off(); profilesListenerRef = null; }
      profilesCache = {};
      if (presenceConnectedOff) { presenceConnectedOff(); presenceConnectedOff = null; }
      presenceRef = null;
      if (friendsListenersOff) { friendsListenersOff(); friendsListenersOff = null; }
      friendRequestsCache = {};
      sentRequestsCache = {};
      friendsCache = {};
      teardownStoriesListeners();
      closeStoryViewer();
      // A signed-out browser must not keep the previous account's pending words or the chat it
      // was showing. The queue outlived sign-out before, so a message written by user A was
      // sent while user B was signed in and stored under B's name; the old conversation also
      // stayed in memory and on screen until the next sign-in happened to repaint it.
      outgoingQueue.length = 0;
      failedOutgoing.length = 0;
      activeChatCode = null;
      lastRenderedMsgs = [];
      activeEdit = null;
      try { sessionStorage.removeItem("betachat-open-chat"); } catch (_) {}
      try { messagesEl.innerHTML = ""; } catch (_) {}
      try { chatListEl.innerHTML = ""; } catch (_) {}
      try { draftInput.value = ""; autosizeDraft(); } catch (_) {}
      setSendStatus("", "");
      updateConnectionUi();
      screenApp.classList.add("hidden");
      screenLogin.classList.remove("hidden");
    }
  });
}

// Runs cb once the chat list has painted something — or after a short grace period, so a
// brand-new account with no chats still gets its background work started.
function afterFirstChatPaint(cb) {
  let done = false;
  const run = () => { if (done) return; done = true; try { cb(); } catch (_) {} };
  const list = document.getElementById("chat-list");
  if (list && list.querySelector(".chat-row")) { setTimeout(run, 0); return; }
  if (!list) { setTimeout(run, 0); return; }
  const obs = new MutationObserver(() => { if (list.querySelector(".chat-row")) { obs.disconnect(); run(); } });
  obs.observe(list, { childList: true, subtree: true });
  // The grace period is short on purpose: the point is to let the first paint happen, not to
  // postpone background work — a slow start there is worse than a slightly later chat list.
  setTimeout(() => { obs.disconnect(); run(); }, 250);
}

function showApp() {
  screenLogin.classList.add("hidden");
  screenApp.classList.remove("hidden");
  maybeShowFirstRunStylePicker(); // one-time welcome: let a first-time visitor pick a look
  // The role is finally knowable now (username was just set) — let the permission
  // model re-decide, so the Owner dashboard row appears on this pass rather than
  // waiting for a role cache to happen to arrive.
  syncPermissions();
  // Reopen the chat that was on screen before a refresh (same tab only).
  try {
    const remembered = sessionStorage.getItem("betachat-open-chat");
    if (remembered && !location.search.includes("join=")) openChatWhenReady(remembered, 24);
  } catch (_) {}
  paintAvatar(avatarMe, myKey(), username);
  sidebarUserName.innerHTML = escapeHtml(profileFor(myKey(), username).name) + verifiedBadgeHtml(myKey());
  applyPartnerTagChrome();
  applySweetheartThemeEarly();
  // Auth knows when this account was created — if today is the anniversary, celebrate
  // (guarded so a cached older shell without js/anniversaries.js still signs in).
  try { renderAnniversaryBanner(); } catch (_) {}
  startRolesListener();
  // showApp is reached only after server setup confirms the immutable UID
  // mapping and repairs missing registration records. No blind browser repair.
  Promise.resolve().then(() => {
    // (push registration used to run here as well as after the first paint — the two calls
    // added the plugin's listeners twice, so the token was written twice and the permission
    // prompt could be asked twice. It now happens once, in the batch below.)
    // accounts created before profiles existed won't have one yet
    db.ref("profiles/" + myKey()).once("value").then((snap) => {
      if (!snap.exists()) db.ref("profiles/" + myKey()).set({ name: username, avatar: null });
    });
    if (!profilesListenerRef) {
      profilesListenerRef = db.ref("profiles");
      profilesListenerRef.on("value", (snap) => {
        profilesCache = snap.val() || {};
        paintAvatar(avatarMe, myKey(), username);
        sidebarUserName.innerHTML = escapeHtml(profileFor(myKey(), username).name) + verifiedBadgeHtml(myKey());
        applyPartnerTagChrome();
        applySweetheartThemeEarly();
        maybeShowPartnerTagMoment();
        renderChatList();
        birthdayAutopilotTick();
        renderMessages(lastRenderedMsgs);
        if (activeChatCode) refreshChatHeader();
        if (isOwner()) syncStoriesListeners();
      });
    }
    setupPresence();
    listenToMyChats();
    // The chat list is what the person is waiting for; everything else can start after it
    // is on screen. On a throttled phone profile this is the difference between a list and
    // a spinner for the first second.
    afterFirstChatPaint(() => {
      setupFriendsListeners();
      setupStoriesListener();
      registerForPushNotifications();
      ensureBotDm();
    });
  });
}

// ---------- presence ----------
let presenceRef = null;
let presenceConnectedOff = null;

let presenceSelfHeal = null;   // off-switch for our own-presence listener (sign-out)
function setupPresence() {
  if (presenceConnectedOff) return; // already set up for this session
  presenceRef = db.ref("presence/" + myKey());
  const cref = db.ref(".info/connected");
  let connectedNow = false;
  const cb = cref.on("value", (snap) => {
    connectedNow = snap.val() === true;
    if (!connectedNow) return;
    presenceRef.onDisconnect().set({ state: "offline", last_changed: firebase.database.ServerValue.TIMESTAMP });
    presenceRef.set({ state: "online", last_changed: firebase.database.ServerValue.TIMESTAMP });
  });
  // Presence is one node per account, so a second device signing out — or simply closing its
  // tab, which makes ITS onDisconnect write "offline" — flipped the whole account offline for
  // everyone else while this device was still sitting in the app. Measured: the node read
  // "offline 0.4 s after the other device closed, and stayed that way.
  // Whoever is still connected puts it back. (The deeper fix — one presence entry per device,
  // with the readers treating the account as online if ANY device is — changes the stored
  // shape and every reader; that is a bigger change than this bug deserves today.)
  const ownRef = db.ref("presence/" + myKey());
  const ownCb = ownRef.on("value", (snap) => {
    if (!presenceSelfHeal) return;                 // signed out — leave it offline
    if (!connectedNow) return;                     // our own connection is down; onDisconnect is right
    const p = snap.val();
    // Only ever REPAIR an existing record: if there is none yet, the .info/connected callback
    // above is about to write the first one, and writing it here too just doubles the traffic.
    if (!p || p.state === "online") return;
    presenceRef.set({ state: "online", last_changed: firebase.database.ServerValue.TIMESTAMP });
  });
  presenceSelfHeal = () => { ownRef.off("value", ownCb); };
  presenceConnectedOff = () => { cref.off("value", cb); };
}
// Marks us offline right away — used on sign-out, where the tab (and its
// realtime connection) often stays open, so Firebase's own onDisconnect
// detection wouldn't fire until much later, if at all.
function goOffline() {
  if (presenceConnectedOff) { presenceConnectedOff(); presenceConnectedOff = null; }
  if (presenceSelfHeal) { presenceSelfHeal(); presenceSelfHeal = null; }   // signed out: stay offline
  if (presenceRef) {
    presenceRef.onDisconnect().cancel();
    presenceRef.set({ state: "offline", last_changed: firebase.database.ServerValue.TIMESTAMP });
    presenceRef = null;
  }
}
function presenceLabel(p) {
  if (!p) return "";
  if (p.state === "online") return "online";
  if (p.last_changed) return "last seen " + timeLabel(p.last_changed);
  return "offline";
}
// v103: the profile editor's "Last seen privacy" toggle used to store a flag
// (hideLastSeen) that no render ever read. Now it does exactly what the
// subtitle promises: hidden users show NO online status / last seen,
// EXCEPT to their friends and to the owner, who always sees the truth.
function presenceVisibleToMe(key) {
  if (!key || key === myKey() || isOwner()) return true;
  const prof = profilesCache[key];
  if (!prof || !prof.hideLastSeen) return true;
  return !!friendsCache[key];
}
function presenceHiddenInDm(g) {
  const keys = typeof otherMemberKeys === "function" ? otherMemberKeys(g) : [];
  return keys.length > 0 && !presenceVisibleToMe(keys[0]);
}

// ---------- auth tabs ----------
authTabSignin.addEventListener("click", () => switchAuthTab("signin"));
authTabSignup.addEventListener("click", () => switchAuthTab("signup"));
document.querySelectorAll(".password-toggle").forEach((btn) => btn.addEventListener("click", () => {
  const input = el(btn.dataset.passwordTarget);
  if (!input) return;
  const reveal = input.type === "password";
  input.type = reveal ? "text" : "password";
  btn.textContent = reveal ? "Hide" : "Show";
  btn.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
}));

function setAuthHeading(title, subtitle) {
  if (authCardTitle) authCardTitle.textContent = title;
  if (authCardSubtitle) authCardSubtitle.textContent = subtitle;
}
function switchAuthTab(mode) {
  screenLogin.classList.toggle("signup-mode", mode === "signup");
  resetFormFieldGroup(signinError, [signinUsername, signinPassword]);
  resetFormFieldGroup(forgotError, [forgotUsername]);
  signupError.textContent = "";
  ["signup-username", "signup-email", "signup-password"].forEach((id) => {
    const field = el(id), fieldError = el(id + "-error");
    if (field) field.removeAttribute("aria-invalid");
    if (fieldError) fieldError.textContent = "";
  });
  if (googleUsername) resetFormFieldGroup(googleUsernameError, [googleUsername]);
  authPaneForgot.classList.add("hidden");
  authPaneGoogleUsername.classList.add("hidden");
  authGoogleRow.classList.remove("hidden");
  if (mode === "signin") {
    setAuthHeading("Welcome back", "Sign in to pick up where you left off.");
    authTabSignin.classList.add("active");
    authTabSignup.classList.remove("active");
    authTabSignin.setAttribute("aria-pressed", "true");
    authTabSignup.setAttribute("aria-pressed", "false");
    authPaneSignin.classList.remove("hidden");
    authPaneSignup.classList.add("hidden");
  } else {
    setAuthHeading("Your space starts here", "Choose your details. You can sign in with your username or email.");
    authTabSignup.classList.add("active");
    authTabSignin.classList.remove("active");
    authTabSignup.setAttribute("aria-pressed", "true");
    authTabSignin.setAttribute("aria-pressed", "false");
    authPaneSignup.classList.remove("hidden");
    authPaneSignin.classList.add("hidden");
  }
}

// Local validation names the field to correct; service errors only announce feedback.
function showFormFieldError(error, field, message) {
  error.textContent = message;
  field.setAttribute("aria-invalid", "true");
  field.focus();
}
function clearFormFieldError(error, field, groupFields) {
  field.removeAttribute("aria-invalid");
  const peers = groupFields || [field];
  if (!peers.some((peer) => peer !== field && peer.getAttribute("aria-invalid") === "true")) error.textContent = "";
}
function resetFormFieldGroup(error, fields) {
  error.textContent = "";
  fields.forEach((field) => field.removeAttribute("aria-invalid"));
}

// Clear a shared auth error as soon as the field being corrected changes. Keep
// the peer invalid while it still needs attention; clearing the whole group on
// every keystroke makes a second invalid field look valid to assistive tech.
signinUsername.addEventListener("input", () => clearFormFieldError(signinError, signinUsername, [signinUsername, signinPassword]));
signinPassword.addEventListener("input", () => clearFormFieldError(signinError, signinPassword, [signinUsername, signinPassword]));
forgotUsername.addEventListener("input", () => clearFormFieldError(forgotError, forgotUsername));
googleUsername.addEventListener("input", () => clearFormFieldError(googleUsernameError, googleUsername));

// ---------- forgot password ----------
forgotPasswordLink.addEventListener("click", (e) => {
  e.preventDefault();
  resetFormFieldGroup(forgotError, [forgotUsername]);
  forgotSuccess.classList.add("hidden");
  forgotUsername.value = signinUsername.value.trim();
  setAuthHeading("Reset your password", "We’ll email you a secure reset link.");
  authPaneSignin.classList.add("hidden");
  authPaneForgot.classList.remove("hidden");
});
backToSigninLink.addEventListener("click", (e) => {
  e.preventDefault();
  resetFormFieldGroup(forgotError, [forgotUsername]);
  authPaneForgot.classList.add("hidden");
  setAuthHeading("Welcome back", "Sign in to pick up where you left off.");
  authPaneSignin.classList.remove("hidden");
});
forgotBtn.addEventListener("click", doForgotPassword);
forgotUsername.addEventListener("keydown", (e) => { if (e.key === "Enter") doForgotPassword(); });

function doForgotPassword() {
  const name = forgotUsername.value.trim();
  forgotError.textContent = "";
  forgotSuccess.classList.add("hidden");
  forgotUsername.removeAttribute("aria-invalid");
  if (!name) { showFormFieldError(forgotError, forgotUsername, "Enter your username."); return; }

  forgotBtn.disabled = true;
  const key = encodeUsernameKey(name.toLowerCase());
  resolveEmail(key)
    .then((res) => {
      if (res.status === "rate_limited") {
        forgotError.textContent = "Too many attempts — please wait a minute and try again.";
        return null;
      }
      if (res.status === "error") {
        forgotError.textContent = "Couldn't reach the reset service — check your connection and try again.";
        return null;
      }
      if (!res.email) {
        // Either an old account (synthetic email, can't receive real mail)
        // or the username doesn't exist. Either way we can't reset it
        // ourselves — say so without confirming which username exists.
        forgotError.textContent = "Couldn't find a resettable email for that username. Ask an Admin for help via the BetaChat Bot.";
        return null;
      }
      return firebase.auth().sendPasswordResetEmail(res.email);
    })
    .then((result) => {
      if (result !== null) {
        forgotSuccess.classList.remove("hidden");
      }
    })
    .catch((err) => {
      forgotError.textContent = "Couldn't send reset email: " + (err.message || "try again.");
    })
    .finally(() => { forgotBtn.disabled = false; });
}

// ---------- sign in ----------
signinBtn.addEventListener("click", doSignIn);
signinUsername.addEventListener("keydown", (e) => { if (e.key === "Enter") doSignIn(); });
signinPassword.addEventListener("keydown", (e) => { if (e.key === "Enter") doSignIn(); });

function doSignIn() {
  if (signinBtn.disabled || googleSigninBtn.disabled || authFlowInProgress || authRequestInProgress || authRestorationInProgress) return;
  const name = signinUsername.value.trim();
  const password = signinPassword.value;
  resetFormFieldGroup(signinError, [signinUsername, signinPassword]);
  if (!name || !password) {
    showFormFieldError(signinError, name ? signinPassword : signinUsername, "Enter your username or email and password.");
    return;
  }
  beginAuthRequest();
  // Email sign-in and Google popup must be mutually exclusive. Firebase can
  // emit auth-state changes while either flow is still resolving; allowing the
  // other button through here can make two account transitions race.
  resolveSigninEmail(name)
    .then((email) => firebase.auth().signInWithEmailAndPassword(email, password))
    .catch((err) => {
      const code = err && err.code;
      if (code === "betachat/rate_limited") {
        signinError.textContent = "Too many attempts — please wait a minute and try again.";
      } else if (code === "betachat/service_unavailable") {
        signinError.textContent = "We couldn't sign you in right now. Try your registered email, or check your connection and try again.";
      } else if (code === "auth/network-request-failed") {
        signinError.textContent = "We couldn't sign you in right now. Check your connection and try again.";
      } else {
        // Never identify an existing account, a rejected credential, or a raw provider error.
        signinError.textContent = "We couldn't sign you in with those details.";
      }
    })
    .finally(finishAuthRequest);
}

// ---------- sign up ----------
authPaneSignup.addEventListener("submit", (event) => { event.preventDefault(); doSignUp(); });
let signupErrorField = null;
function showSignupFieldError(field, message) {
  signupErrorField = field;
  signupError.textContent = "";
  const fieldError = el(field.id + "-error");
  if (fieldError) fieldError.textContent = message;
  field.setAttribute("aria-invalid", "true");
  field.focus();
  return false;
}
function clearSignupFieldError(field, isValid) {
  if (signupErrorField !== field || !isValid) return;
  const fieldError = el(field.id + "-error");
  if (fieldError) fieldError.textContent = "";
  field.removeAttribute("aria-invalid");
  signupErrorField = null;
}
signupUsername.addEventListener("input", () => clearSignupFieldError(signupUsername, /^[a-zA-Z0-9_. -]{2,24}$/.test(signupUsername.value.trim())));
signupEmail.addEventListener("input", () => clearSignupFieldError(signupEmail, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail.value.trim())));
signupPassword.addEventListener("input", () => clearSignupFieldError(signupPassword, signupPassword.value.length >= 6));

function doSignUp() {
  if (signupBtn.disabled || googleSigninBtn.disabled || authFlowInProgress || authRequestInProgress || authRestorationInProgress) return;
  const name = signupUsername.value.trim();
  const email = signupEmail.value.trim();
  const password = signupPassword.value;
  signupError.textContent = "";
  [signupUsername, signupEmail, signupPassword].forEach((field) => {
    field.removeAttribute("aria-invalid");
    const fieldError = el(field.id + "-error");
    if (fieldError) fieldError.textContent = "";
  });
  signupErrorField = null;
  if (!name) return showSignupFieldError(signupUsername, "Choose a username.");
  if (!/^[a-zA-Z0-9_. -]{2,24}$/.test(name)) return showSignupFieldError(signupUsername, "Use 2–24 letters, numbers, spaces, _, . or - only.");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showSignupFieldError(signupEmail, "Enter a valid email — it's needed to reset your password later.");
  if (!password || password.length < 6) return showSignupFieldError(signupPassword, "Password must be at least 6 characters.");
  const key = keyFor(name);
  if (RESERVED_USERNAMES.includes(key) || PROTECTED_USERNAMES.includes(key)) return showSignupFieldError(signupUsername, "That username is reserved.");
  const signupLabel = signupBtn.textContent;
  signupBtn.textContent = "Creating account…";
  authFlowInProgress = true;
  syncAuthControlState();
  let authCreated = false;
  // Do not use the anonymous email lookup as a registration authority. The
  // server reserves both UID and username; an interrupted attempt is retryable.
  firebase.auth().createUserWithEmailAndPassword(email, password)
    .then((cred) => {
      authCreated = true;
      return setupAccount(cred.user, name).then((account) =>
        cred.user.updateProfile({ displayName: account.name }).catch(() => {}).then(() => account));
    })
    .then((account) => {
      username = account.name;
      hadAuthenticatedSession = true;
      authFlowInProgress = false;
      showApp();
    })
    .catch((err) => {
      let message;
      if (err.code === "auth/email-already-in-use") message = "That email is already registered — sign in with your username, or with your email to finish an interrupted setup.";
      else if (err.code === "auth/weak-password") message = "Password is too weak — use at least 6 characters.";
      else message = authCreated ? accountSetupMessage(err) : "Couldn't create account: " + (err.message || "try again.");
      // Keep an already-created Auth account; deletion on an uncertain response
      // can destroy a registration whose server writes actually succeeded.
      const user = firebase.auth().currentUser;
      return (authCreated && user ? firebase.auth().signOut().catch(() => {}) : Promise.resolve()).then(() => {
        authFlowInProgress = false;
        signupErrorField = null;
        signupError.textContent = message;
      });
    })
    .finally(() => {
      authFlowInProgress = false;
      syncAuthControlState();
      signupBtn.textContent = signupLabel;
    });
}

// ---------- Google sign-in ----------
function isGoogleUser(user) {
  return user.providerData.some((p) => p.providerId === "google.com");
}

googleSigninBtn.addEventListener("click", doGoogleSignIn);

function doGoogleSignIn() {
  if (googleSigninBtn.disabled || signinBtn.disabled || authFlowInProgress || authRequestInProgress || authRestorationInProgress) return;
  signinError.textContent = "";
  signupError.textContent = "";
  beginAuthRequest();
  const provider = new firebase.auth.GoogleAuthProvider();
  firebase.auth().signInWithPopup(provider)
    .catch((err) => {
      const code = err && err.code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
      let msg;
      if (code === "auth/unauthorized-domain") {
        // Firebase only allows OAuth from domains listed in
        // Authentication → Settings → Authorized domains. Netlify domains
        // are NOT there by default — the site owner has to add this host.
        msg = "Google sign-in isn't enabled for " + location.hostname + " yet. Please use your username or email and password for now.";
        console.error("[betachat] Add \"" + location.hostname + "\" under Firebase console → Authentication → Settings → Authorized domains.");
      } else if (code === "auth/popup-blocked") {
        msg = "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.";
      } else if (code === "auth/operation-not-allowed") {
        msg = "Google sign-in isn't available right now. Please use your username or email and password.";
      } else if (code === "auth/network-request-failed") {
        msg = "We couldn't sign you in with Google right now. Check your connection and try again.";
      } else {
        msg = "We couldn't sign you in with those details.";
      }
      signinError.textContent = msg;
      signupError.textContent = msg;
    })
    .finally(finishAuthRequest);
}

function showGoogleUsernamePane() {
  resetFormFieldGroup(signinError, [signinUsername, signinPassword]);
  signupError.textContent = "";
  resetFormFieldGroup(googleUsernameError, [googleUsername]);
  const user = firebase.auth().currentUser;
  const suggestion = (user && user.displayName) ? user.displayName : "";
  screenLogin.classList.remove("hidden");
  screenApp.classList.add("hidden");
  if (suggestion) googleUsername.value = suggestion;
  setAuthHeading("Choose your username", "Choose a fresh name to finish setup. An existing name without a UID mapping needs Admin repair.");
  authTabSignin.classList.remove("active");
  authTabSignup.classList.remove("active");
  authPaneSignin.classList.add("hidden");
  authPaneSignup.classList.add("hidden");
  authPaneForgot.classList.add("hidden");
  authGoogleRow.classList.add("hidden");
  authPaneGoogleUsername.classList.remove("hidden");
}

googleUsernameCancelLink.addEventListener("click", (e) => {
  e.preventDefault();
  firebase.auth().signOut().then(() => {
    authGoogleRow.classList.remove("hidden");
    switchAuthTab("signin");
  });
});

googleUsernameBtn.addEventListener("click", claimGoogleUsername);
googleUsername.addEventListener("keydown", (e) => { if (e.key === "Enter") claimGoogleUsername(); });

function claimGoogleUsername() {
  if (googleUsernameBtn.disabled || authFlowInProgress || authRequestInProgress || authRestorationInProgress) return;
  const user = firebase.auth().currentUser;
  if (!user) { switchAuthTab("signin"); return; }
  const name = googleUsername.value.trim();
  resetFormFieldGroup(googleUsernameError, [googleUsername]);
  if (!/^[a-zA-Z0-9_. -]{2,24}$/.test(name)) { showFormFieldError(googleUsernameError, googleUsername, "Use 2–24 letters, numbers, spaces, _, . or - only."); return; }
  const key = keyFor(name);
  if (RESERVED_USERNAMES.includes(key) || PROTECTED_USERNAMES.includes(key)) { showFormFieldError(googleUsernameError, googleUsername, "That username is reserved."); return; }
  googleUsernameBtn.disabled = true;
  authFlowInProgress = true;
  syncAuthControlState();
  setupAccount(user, name)
    .then((account) => user.updateProfile({ displayName: account.name }).catch(() => {}).then(() => account))
    .then((account) => {
      username = account.name;
      hadAuthenticatedSession = true;
      authPaneGoogleUsername.classList.add("hidden");
      authGoogleRow.classList.remove("hidden");
      authFlowInProgress = false;
      showApp();
    })
    .catch((err) => { googleUsernameError.textContent = accountSetupMessage(err); })
    .finally(() => { authFlowInProgress = false; syncAuthControlState(); googleUsernameBtn.disabled = false; });
}

// Firebase keys can't contain ".", "#", "$", "[", "]", "/" — sanitize for use as a db key
function encodeUsernameKey(key) {
  return key.replace(/[.#$\[\]\/]/g, "_");
}
// Total on purpose: this is asked for the identity before sign-in resolves (and by
// any handler that fires before the app knows who is here — a stale shell, a tap on a
// row the permission model has not re-evaluated yet). `null.toLowerCase()` threw, so
// the Owner Dashboard handler crashed instead of quietly refusing. An unknown identity
// is "", which matches no username and is denied by every rule.
function keyFor(name) { return encodeUsernameKey(String(name == null ? "" : name).toLowerCase()); }
function myKey() { return keyFor(username); }
// v99: the rules require messages.sender to equal uids/<uid>, and uids rows hold
// the lowercase identity KEY — but this client wrote the DISPLAY name as sender.
// Accounts whose display name differs from their key in casing (e.g. usernames
// row "Hadiul Islam" vs key "hadiul islam") were refused every message write by
// the rules (PERMISSION_DENIED) the moment the hardened rules were pasted.
// New sends therefore write sender = myKey(); render code normalises BOTH
// legacy display-name senders and key senders via keyFor(), so nothing
// historical needs migrating and old bubbles stay correctly aligned/labelled.
function messageSenderKey(m) {
  const s = m && m.sender;
  if (s == null || s === "") return "";
  return s === username ? myKey() : keyFor(s);
}
function messageSenderLabel(m, g) {
  const s = (m && m.sender) || "?";
  const sk = messageSenderKey(m);
  if (sk && sk === myKey()) return "You";
  if (g && g.members) {
    const found = Object.keys(g.members).find((k) => k === sk || g.members[k] === s);
    if (found) return profileFor(found, s).name;
  }
  return s;
}
// One line, one meaning: "roles may have changed, re-apply the gates". Safe to
// call at any time and before js/permissions.js exists (older shells).
function syncPermissions() {
  try { if (window.BetaPermissions && BetaPermissions.recheck) BetaPermissions.recheck(); } catch (e) { /* never fatal */ }
}

// ---------- reserved usernames / owners / admins / verified / blocked ----------
// v97: the legacy hardcoded owner-name list is gone — owner identity is
// now derived solely from the verified Firebase ID token's `owner` custom
// claim (for me) and from the owner flag the claim-seed flow writes into the
// owner's own profile (for other users' badges). Any account can be named
// "owner" — names grant nothing anymore.
let ownerClaim = false;
function refreshOwnerClaim() {
  const user = firebase.auth().currentUser;
  if (!user || typeof user.getIdTokenResult !== "function") { ownerClaim = false; return Promise.resolve(false); }
  return user.getIdTokenResult(true).then((res) => {
    ownerClaim = !!(res && res.claims && res.claims.owner === true);
    return ownerClaim;
  }, () => { ownerClaim = false; return false; });
}
// v81: owner identity is now the permanent UID record + custom claim, not the
// username list. Ask the server to record this account once; the function is
// idempotent and runs with Admin rights, so it works even if the rules would
// otherwise deny reads. Ordinary accounts simply get a 403, which we ignore.
// After seeding, force a token refresh so the new claim is visible.
function ensureOwnerIdentity() {
  if (!firebase.auth().currentUser) return Promise.resolve(false);
  return ownerTools("seedOwnerIdentity", {}).catch(() => null).then(() => refreshOwnerClaim());
}
const RESERVED_USERNAMES = ["admin", "bot", "betachat bot"];
// v97: the former owner-named usernames stay reserved at signup so nobody can
// impersonate an owner name. Reservation != ownership: holding one of these
// keys grants no owner power — the claim does.
const PROTECTED_USERNAMES = ["ahsanul arifin", "founder", "owner"];
// v97: owner keys derived from the server-written profile flag (the only
// client-visible owner signal now that usernames carry no privilege).
function ownerKeysFromProfiles() {
  return Object.keys(profilesCache).filter((k) => profilesCache[k] && profilesCache[k].owner === true).map(keyFor);
}

// Live from the database — kept in sync by a listener started in showApp().
// { key: true } maps.
let adminsCache = {};
let verifiedCache = {};
let blockedCache = {};
let hiddenFromAdminsCache = {};
let rolesListenerOff = null;

function startRolesListener() {
  if (rolesListenerOff) return;
  const adminsRef = db.ref("admins");
  const verifiedRef = db.ref("verified");
  const blockedRef = isOwner() ? db.ref("blocked") : db.ref("blocked/" + myKey());
  const hiddenRef = isOwner() ? db.ref("hiddenFromAdmins") : null;
  const onAdmins = (snap) => { adminsCache = snap.val() || {}; refreshRoleDependentUi(); };
  const onVerified = (snap) => { verifiedCache = snap.val() || {}; refreshRoleDependentUi(); };
  const onBlocked = (snap) => { blockedCache = isOwner() ? (snap.val() || {}) : (snap.exists() ? { [myKey()]: snap.val() } : {}); refreshRoleDependentUi(); };
  const onHidden = (snap) => { hiddenFromAdminsCache = snap.val() || {}; refreshRoleDependentUi(); };
  adminsRef.on("value", onAdmins);
  verifiedRef.on("value", onVerified);
  blockedRef.on("value", onBlocked);
  if (hiddenRef) hiddenRef.on("value", onHidden);
  // The owner can switch the Birthday theme on for everyone / selected users (birthdayTheme/ in the database).
  const bdayRef = db.ref("birthdayTheme");
  const onBday = (snap) => {
    birthdayPolicy = normalizeBirthdayPolicy(snap.val());
    applyBirthdayPolicy();
    renderBirthdayAdmin();
    if (!modalManageUsersBackdrop.classList.contains("hidden")) renderManageUsersList();
  };
  bdayRef.on("value", onBday, () => { /* rules not published yet → behave as "off" */ });
  // Same idea for the festive skins (Eid / Pohela Boishakh / Victory Day / Winter).
  const festiveRef = db.ref("festiveSkin");
  const onFestive = (snap) => {
    festiveSkinPolicy = normalizeFestiveSkinPolicy(snap.val());
    applyBirthdayPolicy(); // re-derives the active skin; birthday still wins if it's on
    renderFestiveAdmin();
    if (!modalManageUsersBackdrop.classList.contains("hidden")) renderManageUsersList();
  };
  festiveRef.on("value", onFestive, () => { /* rules not published yet → behave as "off" */ });
  // 💗 Love surprise: my own gift (any user), plus every gift if I am the owner.
  const loveRef = db.ref("loveGift/" + myKey());
  const onMyLove = (snap) => {
    myLoveGift = snap.val() || null;
    applyBirthdayPolicy();                 // does my skin change?
    if (!modalManageUsersBackdrop.classList.contains("hidden")) renderManageUsersList();
  };
  loveRef.on("value", onMyLove, () => { loveGiftForMe(); });
  const allLoveRef = isOwner() ? db.ref("loveGift") : null;
  const onAllLove = (snap) => {
    loveGiftCache = snap.val() || {};
    renderLoveAdmin();
    if (!modalManageUsersBackdrop.classList.contains("hidden")) renderManageUsersList();
  };
  if (allLoveRef) allLoveRef.on("value", onAllLove, () => {});
  // The owner can pin a short site-wide announcement banner (siteAnnouncement/ in the database).
  const announcementRef = db.ref("siteAnnouncement");
  const onAnnouncement = (snap) => {
    siteAnnouncement = normalizeSiteAnnouncement(snap.val());
    renderAnnouncementBanner();
    renderAnnouncementAdmin();
  };
  announcementRef.on("value", onAnnouncement, () => { /* rules not published yet → behave as "off" */ });
  rolesListenerOff = () => {
    adminsRef.off("value", onAdmins);
    verifiedRef.off("value", onVerified);
    blockedRef.off("value", onBlocked);
    if (hiddenRef) hiddenRef.off("value", onHidden);
    bdayRef.off("value", onBday);
    festiveRef.off("value", onFestive);
    if (typeof loveRef !== "undefined") loveRef.off("value", onMyLove);
    if (typeof allLoveRef !== "undefined" && allLoveRef) allLoveRef.off("value", onAllLove);
    announcementRef.off("value", onAnnouncement);
  };
}
function stopRolesListener() {
  if (rolesListenerOff) { rolesListenerOff(); rolesListenerOff = null; }
  adminsCache = {}; verifiedCache = {}; blockedCache = {}; hiddenFromAdminsCache = {};
  birthdayPolicy = normalizeBirthdayPolicy(null);
  myLoveGift = null; loveGiftCache = {};
  festiveSkinPolicy = normalizeFestiveSkinPolicy(null);
  siteAnnouncement = normalizeSiteAnnouncement(null);
  applyBirthdayPolicy();
  renderAnnouncementBanner();
}
function refreshRoleDependentUi() {
  // User management is owner-only. Site admins moderate within their assigned
  // scope; they never receive owner-level user directory controls.
  manageUsersBtn.classList.toggle("hidden", !isOwner());
  ownerDashboardBtn.classList.toggle("hidden", !isOwner());
  botRequestsBtn.classList.toggle("hidden", !isSiteAdmin());
  reportsBtn.classList.toggle("hidden", !isSiteAdmin());
  // The Admin dashboard is moderation-only, so it appears for admins and owners.
  // js/permissions.js (moderation.dashboard) is the authority; this only keeps the
  // row in step with the rest of app.js's own role logic.
  if (adminDashboardBtn) adminDashboardBtn.classList.toggle("hidden", !isSiteAdmin());
  // 💗 Love is an owner power, so the Love row exists in the owner's own picker only.
  // js/permissions.js enforces the same through data-cap-show="global.themes"; this keeps
  // it right even in a stale shell that predates permissions.js (the v28 lesson).
  const lovePickBtn = el("skin-pick-love");
  if (lovePickBtn) lovePickBtn.classList.toggle("hidden", !isOwner());
  // v94: an admin promotion/demotion mid-session must re-lock/unlock any
  // open announcement-channel composer.
  applyBroadcastComposeState(currentGroupsCache[activeChatCode] || null);
  sidebarUserName.innerHTML = escapeHtml(profileFor(myKey(), username).name) + verifiedBadgeHtml(myKey());
  applyPartnerTagChrome();
  renderChatList();
  renderMessages(lastRenderedMsgs);
  if (activeChatCode) refreshChatHeader();
  if (!modalManageUsersBackdrop.classList.contains("hidden")) renderManageUsersList();
}

// isOwner/isSiteAdmin default to "me" when no key is given.
function isOwner(key) {
  const k = key || myKey();
  // v97: custom claim decides MY owner-ness; everyone else's owner-ness comes
  // from the owner flag the claim-seed wrote into their profile (server-
  // authored, rule-protected). No username checks anywhere.
  if (k === myKey()) return !!ownerClaim;
  const p = profilesCache[k];
  return !!(p && p.owner === true);
}
function isSiteAdmin(key) { const k = key || myKey(); return isOwner(k) || !!adminsCache[k]; }
function isVerified(key) { return isOwner(key) || !!adminsCache[key] || !!verifiedCache[key]; }
function isBlocked(key) { return !isOwner(key) && !!blockedCache[key]; }
function isHiddenFromAdmins(key) { return !isOwner(key) && !!hiddenFromAdminsCache[key]; }
function blockReasonFor(key) {
  const v = blockedCache[key];
  return (v && typeof v === "object" && v.reason) ? v.reason : "";
}
// Owner can block/unblock anyone (except other owners). Admins can only
// block/unblock ordinary (non-admin, non-owner) users — this stops admins
// from blocking each other or the owner.
function canBlock(actingKey, targetKey) {
  if (isOwner(targetKey)) return false;
  if (isOwner(actingKey)) return true;
  return isSiteAdmin(actingKey) && !isSiteAdmin(targetKey);
}
function setBlocked(key, blocked, reason) {
  if (isOwner()) {
    // Owner's direct writes are already covered by the database rules.
    if (blocked) {
      db.ref("blocked/" + key).set({ blocked: true, reason: (reason || "").trim(), by: myKey(), at: Date.now() })
        .then(() => logAudit("User blocked", "", { category: "administration", meta: { User: key, Reason: (reason || "").trim() } }).then(loadAuditLog))
        .catch((err) => window.alert("Couldn't block user: " + err.message));
    } else {
      db.ref("blocked/" + key).remove()
        .then(() => logAudit("User unblocked", "", { category: "administration", meta: { User: key } }).then(loadAuditLog))
        .catch((err) => window.alert("Couldn't unblock user: " + err.message));
    }
    return;
  }
  // Ordinary admins go through a server function that verifies their
  // identity server-side, since the database rules only trust the owner
  // directly (see admin-block.js for why).
  firebase.auth().currentUser.getIdToken().then((idToken) => {
    return fetch(ADMIN_BLOCK_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, targetKey: key, blocked, reason }),
    });
  }).then((res) => {
    if (!res.ok) return res.json().then((j) => { throw new Error(j.error || "Request failed"); });
  }).catch((err) => {
    window.alert("Couldn't update block status: " + err.message);
  });
}
function verifiedBadgeHtml(key) {
  if (!isVerified(key)) return "";
  return ` <svg class="verified-badge" viewBox="0 0 22 22" width="14" height="14" style="vertical-align:-2px" title="Verified">
    <path fill="#3E8FD1" d="M11 0l2.2 2 3-.6 1 2.9 2.9 1-.6 3L21.5 11l-2 2.2.6 3-2.9 1-1 2.9-3-.6L11 22l-2.2-2-3 .6-1-2.9-2.9-1 .6-3L0 11l2-2.2-.6-3 2.9-1 1-2.9 3 .6z"/>
    <path fill="#fff" d="M9.6 14.8L5.9 11l1.2-1.2 2.5 2.5 5.3-5.3 1.2 1.2z"/>
  </svg>`;
}

// ---------- 💍 life partner tag ----------
// The tag is an AWARD, not a claim. The owner writes it on their OWN profile:
//
//   profiles/{ownerKey}/partner = "<partnerKey>"
//
// That is the only write path that exists, and the existing rules already allow a
// person to write only their own profile — so "only I can give the wife tag" is
// enforced by the database, not by hiding a button. Everyone can READ profiles, so
// the badge is public: her name shows "💍 <owner name>" on every screen.
//
// Nobody can fake it: writing profiles/{someoneElse}/partner is denied by the
// rules, and a non-owner profile is ignored by the index below.
let partnerIndexSource = null;
let partnerIndexMap = null;

function partnerTagIndex() {
  if (partnerIndexSource === profilesCache && partnerIndexMap) return partnerIndexMap;
  const map = new Map(); // partnerKey -> ownerKey who awarded the tag
  Object.keys(profilesCache || {}).forEach((ownerKey) => {
    const p = profilesCache[ownerKey];
    if (!p) return;
    // The award only counts from an owner account. `myKey()` may be recognised by
    // the auth claim rather than the stored flag, so check both.
    const owningAccount = p.owner === true || (ownerKey === myKey() && isOwner());
    if (!owningAccount) return;
    if (typeof p.partner !== "string" || !p.partner) return;
    if (p.partner === ownerKey) return;              // pointed at themselves: ignore
    map.set(p.partner, ownerKey);
  });
  partnerIndexSource = profilesCache;
  partnerIndexMap = map;
  return map;
}

// The owner who tagged this account ("" when nobody did).
function partnerTaggedBy(key) {
  return partnerTagIndex().get(key) || "";
}
function partnerTaggerName(key) {
  const ownerKey = partnerTaggedBy(key);
  if (!ownerKey) return "";
  const p = profilesCache[ownerKey];
  return (p && p.name) || ownerKey;
}
// ---- 🔒 the bond belongs to two people, and nobody else ----
// Only two accounts may ever see the bond: the one who wrote it (the owner) and
// the one it names (she). Everyone else sees her name exactly as it has always
// been — no heart, no name beside it, nothing to screenshot, nothing to gossip
// about. This is checked at draw time, so it also covers a stranger opening her
// profile, the chat list of an unrelated account, or the chat header.
function bondVisibleToMe(ownerKey) {
  if (!ownerKey) return false;
  if (isOwner()) return true;                     // the one who wrote it
  return partnerTaggedBy(myKey()) === ownerKey;   // the one it names
}
// The partner the owner picked (owner's own profile field).
function myPartnerKey() {
  const p = profilesCache && profilesCache[myKey()];
  if (!p || typeof p.partner !== "string" || !p.partner) return "";
  return p.partner === myKey() ? "" : p.partner;
}
function myPartnerName() {
  const partner = myPartnerKey();
  if (!partner) return "";
  const p = profilesCache[partner];
  return (p && p.name) || partner;
}
function partnerBadgeHtml(key, short) {
  return "";
}

// ---- ② her side of the bond: no label, no "tag" — just the name she knows ----
// A wife is not a tagged account. Her name stays clean and her own; the only mark
// is the person she belongs to, written the way a letter is signed.
// It is private: drawn only for the two people in the bond (see bondVisibleToMe).
function myPartnerBadgeHtml() {
  return "";
}
function sweetheartNameHtml(key) {
  const of = partnerTaggedBy(key);
  if (!of) return "";
  if (!bondVisibleToMe(of)) return "";   // 🔒 nobody else ever sees this
  return '<span class="sweetheart-line" title="' + escapeAttr(partnerTaggerName(key)) + '">' +
    '<span class="sweetheart-heart" aria-hidden="true">💗</span>' +
    '<span class="sweetheart-text">' + escapeHtml(partnerTaggerName(key)) + "</span></span>";
}

// ---- ③ she carries no badge: a quiet rose ring and one line, only for her ----
function applyPartnerTagChrome() {
  const of = partnerTaggedBy(myKey());
  const bonded = !!of;
  if (avatarMe) avatarMe.classList.toggle("partner-tagged", bonded);
  const card = el("menu-profile-partner");
  if (card) {
    if (bonded) {
      card.classList.remove("hidden");
      card.innerHTML = '<span class="sweetheart-heart" aria-hidden="true">💗</span>' +
        '<span class="sweetheart-text">' + escapeHtml(partnerTaggerName(myKey())) + "’s wife</span>";
    } else {
      card.classList.add("hidden");
      card.innerHTML = "";
    }
  }
  const cardAvatar = el("menu-profile-avatar");
  if (cardAvatar) cardAvatar.classList.toggle("partner-tagged", bonded);
}

// ---- the one-time moment: she is called Sweetheart, and it should feel like a letter ----
let partnerMomentShown = false;
function maybeShowPartnerTagMoment() {
  if (partnerMomentShown) return;
  const tagger = partnerTaggedBy(myKey());
  if (!tagger || tagger === myKey()) return;
  // Already celebrated with this tagger on this device: never nag again.
  if (safeStorageGet("betachat-partner-tag-seen-" + tagger) === "1") return;
  partnerMomentShown = true;
  const taggerName = partnerTaggerName(myKey());
  const petals = Array.from({ length: 14 }, (_, i) => {
    const left = 4 + ((i * 7.3) % 92);
    const delay = (i * 0.63).toFixed(2);
    const dur = (7 + (i % 4) * 1.6).toFixed(2);
    const size = 9 + (i % 4) * 4;
    const glyph = ["💗", "🌸", "💕", "🤍", "💞"][i % 5];
    return '<span class="pm-petal" style="left:' + left + "%;animation-delay:" + delay +
      "s;animation-duration:" + dur + "s;font-size:" + size + 'px">' + glyph + "</span>";
  }).join("");
  const sparkles = Array.from({ length: 10 }, (_, i) => {
    const left = 6 + ((i * 9.7) % 88);
    const top = 8 + ((i * 13.3) % 78);
    return '<span class="pm-spark" style="left:' + left.toFixed(1) + "%;top:" + top.toFixed(1) +
      "%;animation-delay:" + (i * 0.47).toFixed(2) + "s;animation-duration:" + (2.6 + (i % 3) * 0.9).toFixed(2) + 's"></span>';
  }).join("");
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop partner-moment-backdrop";
  backdrop.id = "partner-moment-backdrop";
  backdrop.innerHTML =
    '<div class="modal partner-moment" role="dialog" aria-modal="true" aria-labelledby="partner-moment-title">' +
      '<div class="pm-glow" aria-hidden="true"></div>' +
      '<div class="pm-foil" aria-hidden="true"></div>' +
      '<div class="pm-sparkles" aria-hidden="true">' + sparkles + "</div>" +
      '<div class="pm-petals" aria-hidden="true">' + petals + "</div>" +
      '<div class="pm-frame">' +
        '<div class="pm-seal" aria-hidden="true">' +
          '<span class="pm-seal-ring"></span>' +
          '<span class="pm-seal-ring pm-seal-ring-2"></span>' +
          '<span class="pm-seal-heart">💍</span>' +
        "</div>" +
        '<p class="pm-eyebrow">For you, only you</p>' +
        '<h2 class="pm-title" id="partner-moment-title">Sweetheart</h2>' +
        '<div class="pm-rule" aria-hidden="true"><span></span><em>💗</em><span></span></div>' +
        '<p class="pm-dedication">Every ordinary day with you feels worth keeping.</p>' +
        '<div class="pm-letter">' +
          '<p class="pm-letter-line">Always yours.</p>' +
          '<p class="pm-letter-line">Always you.</p>' +
          '<span class="pm-sign">— ' + escapeHtml(taggerName) + "</span>" +
        "</div>" +
        '<div class="pm-actions">' +
          '<button type="button" class="button full" id="partner-moment-ok">Keep this in my heart 💗</button>' +
          '<button type="button" class="button full ghost" id="partner-moment-love">Maybe later</button>' +
        "</div>" +
      "</div>" +
    "</div>";
  document.body.appendChild(backdrop);
  try { if (window.BetaNotify && BetaNotify.soundOn()) BetaNotify.chime("receive"); } catch (_) {}
  if (typeof confettiBurst === "function") { try { confettiBurst(110); } catch (_) {} }

  const dismiss = () => {
    try { localStorage.setItem("betachat-partner-tag-seen-" + tagger, "1"); } catch (_) {}
    // A soft exit instead of a hard cut: the card fades up and the hearts drift off.
    backdrop.classList.add("partner-moment-closing");
    setTimeout(() => backdrop.remove(), 260);
  };
  const okBtn = backdrop.querySelector("#partner-moment-ok");
  const loveBtn = backdrop.querySelector("#partner-moment-love");
  if (okBtn) okBtn.addEventListener("click", () => {
    acceptSweetheartTheme();   // her theme is already on — this just keeps it
    dismiss();
  });
  if (loveBtn) loveBtn.addEventListener("click", () => {
    declineSweetheartTheme();  // her call, remembered on this device
    dismiss();
  });
  backdrop.addEventListener("click", (e) => { if (e.target === backdrop) dismiss(); });
  document.addEventListener("keydown", function onEsc(e) {
    if (e.key !== "Escape") return;
    document.removeEventListener("keydown", onEsc);
    dismiss();
  });
}

// ---------- manage users panel (owner only) ----------
const manageUsersBtn = el("manage-users-btn");
const ownerDashboardBtn = el("owner-dashboard-btn");
const adminDashboardBtn = el("admin-dashboard-btn");
const ownerDashboardBackdrop = el("modal-owner-dashboard-backdrop");
const ownerDashboardCloseBtn = el("owner-dashboard-close-btn");
const ownerDashboardCloseBottomBtn = el("owner-dashboard-close-bottom-btn");
const modalManageUsersBackdrop = el("modal-manageusers-backdrop");
const manageUsersList = el("manageusers-list");
const manageUsersSearch = el("manageusers-search");
const manageUsersSearchClear = el("manageusers-search-clear");
const manageUsersSummary = el("manageusers-summary");
const manageUsersCloseBtn = el("manageusers-close-btn");
const manageUsersCloseTopBtn = el("manageusers-close-top-btn");
const ownerDashboard = el("owner-dashboard");
const ownerMetricsRefresh = el("owner-metrics-refresh");
const ownerStatsBox = document.querySelector("#owner-dashboard .owner-stats");   // skeleton state lives here
const ownerStatUsers = el("owner-stat-users");
const ownerStatMessages = el("owner-stat-messages");
const ownerStatActive = el("owner-stat-active");
const broadcastInput = el("broadcast-input");
const broadcastBtn = el("broadcast-btn");
const broadcastScheduleInput = el("broadcast-schedule-input");
const broadcastNoteInput = el("broadcast-note-input");
const broadcastScheduleBtn = el("broadcast-schedule-btn");
const scheduledBroadcastsAdmin = el("scheduled-broadcasts-admin"), scheduledBroadcastsSummary = el("scheduled-broadcasts-summary"), scheduledBroadcastsList = el("scheduled-broadcasts-list");
const ownerDashboardStatus = el("owner-dashboard-status");
const announcementBanner = el("announcement-banner");
const announcementAdmin = el("announcement-admin"), announcementAdminSummary = el("announcement-admin-summary"),
  announcementInput = el("announcement-input"), announcementSaveBtn = el("announcement-save-btn"),
  announcementClearBtn = el("announcement-clear-btn"), announcementAdminStatus = el("announcement-admin-status");
let siteAnnouncement = { text: "", enabled: false, updatedAt: 0, updatedBy: "" };
const ownerAuditList = el("owner-audit-list");
const ownerAuditRefresh = el("owner-audit-refresh");
const ownerAuditFilters = el("owner-audit-filters");
const ownerAuditMoreBtn = el("owner-audit-more");
const ownerAuditCopyBtn = el("owner-audit-copy");
if (ownerAuditFilters) ownerAuditFilters.addEventListener("click", (e) => {
  const chip = e.target && e.target.closest ? e.target.closest("[data-audit-filter]") : null;
  if (!chip) return;
  const next = chip.getAttribute("data-audit-filter");
  if (next === auditFilter) return;
  ownerAuditFilters.querySelectorAll("[data-audit-filter]").forEach((b) => b.setAttribute("aria-selected", String(b === chip)));
  setAuditFilter(next);
});
if (ownerAuditMoreBtn) ownerAuditMoreBtn.addEventListener("click", () => loadAuditLog(60));
if (ownerAuditCopyBtn) ownerAuditCopyBtn.addEventListener("click", copyAuditLog);
const ownerAuditCsvBtn = el("owner-audit-csv");
function downloadAuditCsv() {
  if (!window.BetaAudit) { showToast("Couldn't build the file — use Copy log instead"); return; }
  const rows = BetaAudit.filterRows(auditRows, auditFilter);   // same rows Copy log gives you
  try {
    const blob = new Blob([BetaAudit.toCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "betachat-audit-" + localDayKey() + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(rows.length ? "Downloaded " + rows.length + " entries as CSV" : "Downloaded an empty log", "success");
  } catch (e) {
    showToast("Couldn't build the file — use Copy log instead");
  }
}
if (ownerAuditCsvBtn) ownerAuditCsvBtn.addEventListener("click", downloadAuditCsv);
const OWNER_TOOLS_ENDPOINT = bcApiUrl("owner-tools");
let allUsernamesCache = {}; // key -> display name, loaded from db.ref("usernames")
// Only the owner can read every user's presence (see database.rules.json) —
// this cache is only ever populated for the owner. The presence rule only
// grants access per exact key, not a broad "read everything" query, so we
// open one small listener per known user rather than one listener on
// presence/ as a whole (that would just get denied outright).
let manageUsersPresenceCache = {};
let manageUsersPresenceListeners = {}; // key -> off()

function syncManageUsersPresenceListeners() {
  if (!isOwner()) return;
  const wanted = new Set(Object.keys(allUsernamesCache));
  Object.keys(manageUsersPresenceListeners).forEach((key) => {
    if (!wanted.has(key)) {
      manageUsersPresenceListeners[key]();
      delete manageUsersPresenceListeners[key];
      delete manageUsersPresenceCache[key];
    }
  });
  wanted.forEach((key) => {
    if (manageUsersPresenceListeners[key]) return;
    const ref = db.ref("presence/" + key);
    const cb = ref.on("value", (snap) => {
      manageUsersPresenceCache[key] = snap.val();
      renderManageUsersList();
    });
    manageUsersPresenceListeners[key] = () => ref.off("value", cb);
  });
}
function stopManageUsersPresence() {
  Object.values(manageUsersPresenceListeners).forEach((off) => off());
  manageUsersPresenceListeners = {};
  manageUsersPresenceCache = {};
}

let manageUsersLoadState = "idle";
let manageUsersLoadRequest = 0;
manageUsersBtn.addEventListener("click", () => {
  if (!isOwner()) return;
  const request = ++manageUsersLoadRequest;
  stopManageUsersPresence();
  manageUsersLoadState = "loading";
  modalManageUsersBackdrop.classList.remove("hidden");
  manageUsersList.setAttribute("aria-busy", "true");
  manageUsersSummary.textContent = "Loading…";
  manageUsersList.innerHTML = '<div class="manage-users-empty" role="listitem"><span class="manage-users-loading" aria-hidden="true"></span><strong>Loading users…</strong></div>';
  db.ref("usernames").once("value").then((snap) => {
    if (request !== manageUsersLoadRequest || modalManageUsersBackdrop.classList.contains("hidden") || !isOwner()) return;
    allUsernamesCache = snap.val() || {};
    manageUsersLoadState = "ready";
    manageUsersList.setAttribute("aria-busy", "false");
    renderManageUsersList();
    syncManageUsersPresenceListeners();
  }).catch(() => {
    if (request !== manageUsersLoadRequest || modalManageUsersBackdrop.classList.contains("hidden") || !isOwner()) return;
    manageUsersLoadState = "error";
    manageUsersList.setAttribute("aria-busy", "false");
    manageUsersSummary.textContent = "Couldn’t load users";
    manageUsersList.innerHTML = '<div class="manage-users-empty" role="listitem"><span class="manage-users-empty-icon" aria-hidden="true">!</span><strong>Users could not be loaded</strong><span>Check your connection and try again.</span><button type="button" class="manage-users-retry">Try again</button></div>';
  });
});
function closeManageUsers() {
  ++manageUsersLoadRequest;
  modalManageUsersBackdrop.classList.add("hidden");
  stopManageUsersPresence();
}
manageUsersCloseBtn.addEventListener("click", closeManageUsers);
manageUsersCloseTopBtn.addEventListener("click", closeManageUsers);
function closeOwnerDashboard() { ownerDashboardBackdrop.classList.add("hidden"); }
ownerDashboardBtn.addEventListener("click", () => { if (!isOwner()) return; loadOwnerMetrics(); loadOwnerSpark(); loadOwnerDiagnostics(); loadAuditLog(); loadBirthdayAdmin(); loadFestiveAdmin(); loadLoveAdmin(); loadMediaAdmin(); loadStoryCleanupAdmin(); loadAiBotAdmin(); loadBotPersonaAdmin(); renderAnnouncementAdmin(); loadScheduledBroadcasts(); refreshScheduleMin(); startScheduledBroadcastPoll(); loadManualReview(); loadDeletionRequests(); sweepDeletionRequests(); ownerDashboardBackdrop.classList.remove("hidden"); });
// ---------- v106: owner dashboard — group deletion requests ----------
const ownerDelreqListEl = el("owner-delreq-list");
const ownerDelreqStatusEl = el("owner-delreq-status");
const ownerDelreqRefreshBtn = el("owner-delreq-refresh");
const ownerDelreqSweepBtn = el("owner-delreq-sweep");
function delreqWhen(ts) {
  if (!ts) return "—";
  try { return new Date(ts).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (_) { return "—"; }
}
function renderDeletionRequests(d) {
  if (!ownerDelreqListEl) return;
  const rows = (d && d.requests) || [];
  const pending = rows.filter((r) => r.status === "pending");
  if (!rows.length) {
    ownerDelreqListEl.innerHTML = '<div class="owner-empty">✓ No deletion requests — nothing is waiting on a group admin.</div>';
    return;
  }
  const statusLine = { pending: "⏳ waiting", expired: "🗑 auto-deleted", blocked: "✅ kept", approved: "🗑 deleted" };
  ownerDelreqListEl.innerHTML = rows.map((r) => {
    const label = statusLine[r.status] || r.status;
    const overdue = r.overdue ? ' · <b class="delreq-overdue">deadline passed</b>' : (r.status === "pending" ? ` · until ${escapeHtml(delreqWhen(r.deadlineAt))}` : "");
    return `<div class="audit-line delreq-item" data-code="${escapeAttr(r.code)}">
      <b>${escapeHtml(label)}</b> — ${escapeHtml(r.groupName)}
      <div class="review-meta">asked by ${escapeHtml(r.requestedByName || r.requestedBy || "someone")} · ${escapeHtml(delreqWhen(r.requestedAt))}${overdue}</div>
      ${r.status === "pending" ? `<span class="delreq-actions" data-code="${escapeAttr(r.code)}" data-name="${escapeAttr(r.groupName)}">
        <button type="button" class="link-btn delreq-now" data-code="${escapeAttr(r.code)}" data-name="${escapeAttr(r.groupName)}">Delete now</button>
        <button type="button" class="link-btn delreq-withdraw" data-code="${escapeAttr(r.code)}">Withdraw request</button>
      </span>` : ""}
    </div>`;
  }).join("");
  if (ownerDelreqStatusEl) ownerDelreqStatusEl.textContent = `${d.pending || 0} waiting on a group admin · ${rows.length} record${rows.length === 1 ? "" : "s"} in total.`;
}
function loadDeletionRequests() {
  if (!isOwner() || !ownerDelreqListEl) return;
  ownerTools("deletion-list").then(renderDeletionRequests).catch((err) => {
    if (ownerDelreqListEl) ownerDelreqListEl.innerHTML = '<div class="owner-empty">Couldn\'t load requests — ' + escapeHtml((err && err.message) || "owner tools unreachable") + '.</div>';
  });
}
function sweepDeletionRequests(code) {
  if (!isOwner()) return;
  if (ownerDelreqStatusEl) ownerDelreqStatusEl.textContent = "Running the sweep…";
  ownerTools("deletion-sweep", code ? { code } : {}).then((r) => {
    if (ownerDelreqStatusEl) ownerDelreqStatusEl.textContent = `${r.swept || 0} group${(r.swept || 0) === 1 ? "" : "s"} deleted · ${r.cleared || 0} orphan request${(r.cleared || 0) === 1 ? "" : "s"} cleared.`;
    loadDeletionRequests();
    loadManualReview();
  }).catch((err) => {
    if (ownerDelreqStatusEl) ownerDelreqStatusEl.textContent = "Sweep failed — " + ((err && err.message) || "owner tools unreachable");
  });
}
if (ownerDelreqRefreshBtn) ownerDelreqRefreshBtn.addEventListener("click", () => { loadDeletionRequests(); sweepDeletionRequests(); });
if (ownerDelreqSweepBtn) ownerDelreqSweepBtn.addEventListener("click", () => sweepDeletionRequests());
if (ownerDelreqListEl) ownerDelreqListEl.addEventListener("click", (e) => {
  const nowBtn = e.target.closest(".delreq-now");
  if (nowBtn) {
    const code = nowBtn.dataset.code, name = nowBtn.dataset.name || code;
    appConfirm("Delete now?", `“${name}” will be deleted for every member right away, without waiting for the group admin. This cannot be undone.`, "Delete group").then((ok) => {
      if (ok) sweepDeletionRequests(code);
    });
    return;
  }
  const wdBtn = e.target.closest(".delreq-withdraw");
  if (wdBtn) {
    const code = wdBtn.dataset.code;
    appConfirm("Withdraw the request?", "The group stays as it is and the admin no longer sees the request.", "Withdraw").then((ok) => {
      if (!ok) return;
      deletionRef(code).update({ status: "blocked", decidedBy: myKey(), decidedByName: String(username || "").slice(0, 40), decidedAt: Date.now(), withdrawnByOwner: true })
        .then(() => { showToast("Request withdrawn — the group stays.", "success"); loadDeletionRequests(); })
        .catch(() => showToast("Couldn't withdraw the request.", "error"));
    });
  }
});

// ---------- v97: manual review (uncertain-ownership leftovers) ----------
const ownerReviewListEl = el("owner-review-list");
const ownerReviewRefreshBtn = el("owner-review-refresh");
function loadManualReview() {
  if (!ownerReviewListEl || !isOwner()) return;
  ownerReviewListEl.innerHTML = '<div class="owner-empty">Loading…</div>';
  db.ref("manualReview").once("value").then((snap) => {
    const rows = snap.exists() ? Object.entries(snap.val()) : [];
    const pending = rows.filter(([, r]) => r && r.status === "pending").sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
    if (!pending.length) {
      ownerReviewListEl.innerHTML = '<div class="owner-empty">✓ Nothing to review — every deletion has a clean ownership trail.</div>';
      return;
    }
    ownerReviewListEl.innerHTML = pending.map(([id, r]) => {
      const when = r.ts ? new Date(r.ts).toLocaleString() : "";
      return `<div class="audit-line review-item" data-id="${escapeAttr(id)}">
        <b>🟡 pending</b> — ${escapeHtml(r.reason || "")}
        <div class="review-meta">${escapeHtml(r.groupCode || "")} · by ${escapeHtml(r.deletedBy || "")} · ${escapeHtml(when)}</div>
        <button type="button" class="link-btn review-dismiss" data-id="${escapeAttr(id)}">Mark reviewed</button>
      </div>`;
    }).join("");
  }).catch(() => { ownerReviewListEl.innerHTML = '<div class="owner-empty">Couldn’t load the review list.</div>'; });
}
if (ownerReviewRefreshBtn) ownerReviewRefreshBtn.addEventListener("click", loadManualReview);
if (ownerReviewListEl) ownerReviewListEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".review-dismiss");
  if (!btn) return;
  const id = btn.getAttribute("data-id");
  btn.disabled = true;
  db.ref("manualReview/" + id).update({ status: "resolved", resolvedBy: myKey(), resolvedAt: Date.now() })
    .then(() => loadManualReview())
    .catch(() => { showToast("Couldn't mark that as reviewed — try again."); btn.disabled = false; });
});
// v94: one-time privacy sweep for announcement groups created before v94.
// Server-verified owner action; idempotent; audited as broadcast_sanitized.
const sanitizeBroadcastsBtn = el("owner-sanitize-broadcasts");
if (sanitizeBroadcastsBtn) sanitizeBroadcastsBtn.addEventListener("click", () => {
  if (!isOwner()) return;
  sanitizeBroadcastsBtn.disabled = true;
  ownerTools("sanitize-broadcasts").then((r) => {
    showToast(r && r.fixed
      ? `Members are now hidden in ${r.fixed} past announcement group(s).`
      : "Nothing to do — every announcement group already has its members hidden.", "success");
  }).catch((e) => {
    showToast("Couldn't finish: " + ((e && e.message) || "try again in a moment."), "error");
  }).finally(() => { sanitizeBroadcastsBtn.disabled = false; });
});
// v95: v95 moves every new announcement into ONE persistent group
// ("announcement"); this sweep deletes the legacy announcement_* chats
// (group node + messages) created before the change. Idempotent; audited.
const purgeLegacyBtn = el("owner-purge-legacy-announcements");
if (purgeLegacyBtn) purgeLegacyBtn.addEventListener("click", () => {
  if (!isOwner()) return;
  appConfirm("Delete old announcement groups?", "Every announcement_* group created before this update — and its messages — will be permanently deleted for all users. The current “BetaChat announcement” chat is kept.", "Delete them").then((ok) => {
    if (!ok) return;
    purgeLegacyBtn.disabled = true;
    ownerTools("purge-legacy-announcements").then((r) => {
      showToast(r && r.removed
        ? `${r.removed} old announcement group(s) deleted.`
        : "Nothing to delete — only the current announcement chat exists.", "success");
    }).catch((e) => {
      showToast("Couldn't finish: " + ((e && e.message) || "try again in a moment."), "error");
    }).finally(() => { purgeLegacyBtn.disabled = false; });
  });
});
ownerDashboardCloseBtn.addEventListener("click", closeOwnerDashboard);
ownerDashboardCloseBottomBtn.addEventListener("click", closeOwnerDashboard);
ownerDashboardBackdrop.addEventListener("click", (e) => { if (e.target === ownerDashboardBackdrop) closeOwnerDashboard(); });
modalManageUsersBackdrop.addEventListener("click", (e) => { if (e.target === modalManageUsersBackdrop) closeManageUsers(); });
manageUsersSearch.addEventListener("input", () => {
  manageUsersSearchClear.classList.toggle("hidden", !manageUsersSearch.value);
  renderManageUsersList();
});
manageUsersSearchClear.addEventListener("click", () => {
  manageUsersSearch.value = "";
  manageUsersSearchClear.classList.add("hidden");
  renderManageUsersList();
  manageUsersSearch.focus();
});
manageUsersList.addEventListener("click", (event) => {
  if (event.target.closest(".manage-users-retry")) manageUsersBtn.click();
});

function renderManageUsersList() {
  if (!isOwner() || manageUsersLoadState === "loading" || manageUsersLoadState === "error") return;
  const q = manageUsersSearch.value.trim().toLowerCase();
  manageUsersList.innerHTML = "";
  const visibleKeys = Object.keys(allUsernamesCache)
    // Non-owner admins never see users the owner has hidden from the panel.
    .filter((k) => isOwner() || !isHiddenFromAdmins(k))
    .sort();
  const keys = visibleKeys.filter((k) => !q || k.toLowerCase().includes(q) || String(allUsernamesCache[k]).toLowerCase().includes(q));
  manageUsersSummary.textContent = q
    ? `${keys.length} of ${visibleKeys.length} users`
    : `${keys.length} ${keys.length === 1 ? "user" : "users"}`;
  if (keys.length === 0) {
    manageUsersList.innerHTML = q
      ? `<div class="manage-users-empty" role="listitem"><span class="manage-users-empty-icon" aria-hidden="true">⌕</span><strong>No matching users</strong><span>Try a different name or username.</span></div>`
      : `<div class="manage-users-empty" role="listitem"><span class="manage-users-empty-icon" aria-hidden="true">♙</span><strong>No users yet</strong><span>Accounts will appear here when they join.</span></div>`;
    return;
  }
  keys.forEach((key) => {
    const rawName = allUsernamesCache[key];
    const name = (typeof rawName === "string" && rawName.trim()) ? rawName : key;
    const owner = isOwner(key);
    const admin = isSiteAdmin(key);
    const verified = isVerified(key);
    const blocked = isBlocked(key);
    const reason = blockReasonFor(key);
    const hiddenFromAdmins = isHiddenFromAdmins(key);
    // Live status is only meaningful (and only readable at the db level —
    // see the presence rule) for the owner. Non-owner admins are limited to
    // seeing their friends' status, same as everyone else, via the normal
    // friends list / open DMs — not from this all-users panel.
    const presenceHtml = isOwner()
      ? (() => {
          const p = manageUsersPresenceCache[key];
          const online = p && p.state === "online";
          return `<span class="manageusers-status"><span class="presence-dot ${online ? "online" : ""}"></span>${escapeHtml(presenceLabel(p) || "offline")}</span>`;
        })()
      : "";
    const row = document.createElement("div");
    row.className = "manageusers-row";
    row.setAttribute("role", "listitem");
    row.innerHTML = `
      <div class="manageusers-row-name"><span class="manageusers-row-namestring">${escapeHtml(name)}</span>${presenceHtml}
        <div class="manageusers-row-tags">
          ${owner ? '<span class="manageusers-tag owner">Owner</span>' : ""}
          ${!owner && admin ? '<span class="manageusers-tag admin">Admin</span>' : ""}
          ${verified ? '<span class="manageusers-tag verified">Verified</span>' : ""}
          ${blocked ? `<span class="manageusers-tag blocked" title="${escapeHtml(reason)}">Blocked${reason ? ": " + escapeHtml(reason) : ""}</span>` : ""}
          ${hiddenFromAdmins ? '<span class="manageusers-tag hidden">Hidden from admins</span>' : ""}
          ${birthdayForcedFor(key) ? '<span class="manageusers-tag bday">🎂 Birthday theme</span>' : ""}
          ${loveGiftActive(loveGiftCache[key]) ? '<span class="manageusers-tag love">💗 Love surprise</span>' : ""}
          ${festiveForcedFor(key) && festiveSkinPolicy.skin ? `<span class="manageusers-tag festive">${FESTIVE_SKINS[festiveSkinPolicy.skin].emoji} ${escapeHtml(FESTIVE_SKINS[festiveSkinPolicy.skin].name)}</span>` : ""}
        </div>
      </div>
      <div class="manageusers-row-actions"></div>
    `;
    const actions = row.querySelector(".manageusers-row-actions");
    // Owner and admin can both message any user directly from here —
    // ordinary DM already isn't friend-gated, this just saves the trip
    // through the New chat modal.
    if (!owner && key !== myKey()) {
      const messageBtn = document.createElement("button");
      messageBtn.textContent = "Message";
      messageBtn.addEventListener("click", () => {
        modalManageUsersBackdrop.classList.add("hidden");
        stopManageUsersPresence();
        openOrCreateDm(key, name);
      });
      actions.appendChild(messageBtn);
    }
    if (owner) {
      const tag = document.createElement("div");
      tag.className = "member-row-status";
      tag.textContent = "Permanent owner";
      actions.appendChild(tag);
    } else {
      // Only the owner can promote/demote admins or grant/revoke verified badges.
      if (isOwner()) {
        const adminBtn = document.createElement("button");
        adminBtn.textContent = admin ? "Remove admin" : "Make admin";
        adminBtn.addEventListener("click", () => {
          db.ref("admins/" + key).set(admin ? null : true);
          logAudit(admin ? "Admin demoted" : "Admin promoted", "", { category: "administration", meta: { User: key, Changed: admin ? "admin → member" : "member → admin" } }).then(loadAuditLog);
          sendAutoMessageTo(key, name, admin ? adminRemovedMessage(name) : adminCongratsMessage(name));
        });
        actions.appendChild(adminBtn);

        const verifiedBtn = document.createElement("button");
        verifiedBtn.textContent = verified ? "Unverify" : "Verify";
        verifiedBtn.addEventListener("click", () => {
          db.ref("verified/" + key).set(verified ? null : true);
          logAudit(verified ? "Verified badge revoked" : "Verified badge granted", "", { category: "administration", meta: { User: key } }).then(loadAuditLog);
          sendAutoMessageTo(key, name, verified ? verifiedRemovedMessage(name) : verifiedCongratsMessage(name));
        });
        actions.appendChild(verifiedBtn);

        const hideBtn = document.createElement("button");
        hideBtn.textContent = hiddenFromAdmins ? "Unhide from admins" : "Hide from admins";
        hideBtn.addEventListener("click", () => {
          db.ref("hiddenFromAdmins/" + key).set(hiddenFromAdmins ? null : true);
        });
        actions.appendChild(hideBtn);

        // Birthday theme for this one user (the dashboard has the "everyone" switch).
        if (birthdayPolicy.mode === "everyone") {
          const t = document.createElement("div");
          t.className = "member-row-status";
          t.textContent = "🎂 Birthday theme is on for everyone";
          actions.appendChild(t);
        } else {
          const has = !!birthdayPolicy.users[key];
          const bdayBtn = document.createElement("button");
          bdayBtn.textContent = has ? "🎂 Birthday theme off" : "🎂 Birthday theme on";
          bdayBtn.addEventListener("click", () => setBirthdayUser(key, !has, name));
          actions.appendChild(bdayBtn);
        }

        // v91: two visually separated irreversible actions. The buttons only
        // OPEN the wizard — the server re-verifies the owner and the target
        // before anything is deleted.
        const dangerZone = document.createElement("div");
        dangerZone.className = "manageusers-dangerzone";
        const delContentBtn = document.createElement("button");
        delContentBtn.className = "warn";
        delContentBtn.textContent = "Delete content…";
        delContentBtn.title = "Delete all content created by this user — the account stays active and can still log in";
        delContentBtn.addEventListener("click", () => openDeleteUserFlow("content", key, name));
        const delAccountBtn = document.createElement("button");
        delAccountBtn.className = "danger";
        delAccountBtn.textContent = "Delete account…";
        delAccountBtn.title = "Permanently delete this account and everything it owns — cannot be undone";
        delAccountBtn.addEventListener("click", () => openDeleteUserFlow("account", key, name));
        dangerZone.appendChild(delContentBtn);
        dangerZone.appendChild(delAccountBtn);
        actions.appendChild(dangerZone);
      }

      // Owner can block anyone; admins can only block ordinary (non-admin) users.
      if (canBlock(myKey(), key)) {
        const blockBtn = document.createElement("button");
        blockBtn.textContent = blocked ? "Unblock" : "Block";
        blockBtn.className = blocked ? "" : "danger";
        blockBtn.addEventListener("click", () => {
          if (blocked) {
            setBlocked(key, false);
            return;
          }
          appPrompt(`Block ${name}?`, "Reason (optional, shown to them):", { placeholder: "Reason", okLabel: "Block" }).then((reasonInput) => {
            if (reasonInput === null) return; // cancelled
            setBlocked(key, true, reasonInput);
          });
        });
        actions.appendChild(blockBtn);
      }
    }
    manageUsersList.appendChild(row);
  });
}

// =====================================================================
// v91: OWNER-ONLY USER DELETION WIZARD
// Triggered by "Delete account…" / "Delete content…" in Manage Users.
// These two flows are visually separated (red = permanent account, orange
// = content only) and strictly typed (exact DELETE / DELETE CONTENT).
// This is UI ceremony only: the owner-delete function re-verifies the
// caller's verified token + owner claim/ownerUids, re-resolves the target
// identity from server-owned nodes, and re-applies every deny rule
// (owner/self) on EVERY action. The browser never sends roles or uids.
// =====================================================================
const OWNER_DELETE_ENDPOINT = bcApiUrl("owner-delete");
const deleteUserBackdrop = el("modal-delete-user-backdrop");
const duTitle = el("delete-user-title"), duClose = el("delete-user-close");
const duStep1 = el("delete-user-step1"), duStep2 = el("delete-user-step2"), duStep3 = el("delete-user-step3"), duProgress = el("delete-user-progress");
const duBanner = el("delete-user-banner"), duTarget = el("delete-user-target"), duIdentityErr = el("delete-user-identity-error");
const duReason = el("delete-user-reason"), duReasonOther = el("delete-user-reason-other");
const duStep1Err = el("delete-user-step1-error"), duStep1Cancel = el("delete-user-step1-cancel"), duStep1Continue = el("delete-user-step1-continue");
const duStep2Box = el("delete-user-step2-box"), duConfirmInput = el("delete-user-confirm-input"), duConfirmHint = el("delete-user-confirm-hint");
const duStep2Cancel = el("delete-user-step2-cancel"), duStep2Final = el("delete-user-step2-final");
const duSummary = el("delete-user-summary"), duStep3Err = el("delete-user-step3-error"), duStep3Cancel = el("delete-user-step3-cancel"), duStep3Go = el("delete-user-step3-go");
const duProgressTitle = el("delete-user-progress-title"), duProgressStage = el("delete-user-progress-stage"), duProgressCounts = el("delete-user-progress-counts");
const duResult = el("delete-user-result"), duResultIcon = el("delete-user-result-icon"), duResultTitle = el("delete-user-result-title"),
  duResultText = el("delete-user-result-text"), duResultCounts = el("delete-user-result-counts"),
  duResultClose = el("delete-user-result-close"), duResultRetry = el("delete-user-result-retry"), duResultDone = el("delete-user-result-done");

// v102: the in-flight view used to be three lines of text. Now the five server
// stages light up as the job passes through them, and both endings get a real
// screen (counts of what was removed / what was removed so far + safe resume).
const DU_STAGE_ORDER = ["content", "media", "identity", "auth", "verify"];
function duStageOf(status, stage) {
  const s = stage || (status === "deleting_media" ? "media" : status === "deleting_identity" ? "identity"
    : status === "deleting_auth" ? "auth" : status === "verifying" ? "verify" : status === "deleting_content" ? "content" : "");
  return DU_STAGE_ORDER.indexOf(s);
}
function duUpdateStageRail(status, stage) {
  const rail = el("delete-user-stage-rail"); if (!rail) return;
  const cur = duStageOf(status, stage);
  rail.querySelectorAll(".du-stage-pip").forEach((pip) => {
    const idx = DU_STAGE_ORDER.indexOf(pip.getAttribute("data-du-stage"));
    pip.classList.toggle("is-done", cur > idx);
    pip.classList.toggle("is-active", cur === idx);
  });
}
function duResultCountsText(counters) {
  const c = counters || {};
  return (c.messages | 0) + " messages · " + (c.stories | 0) + " stories · " + (c.mediaAssets | 0) + " media files removed";
}

const DU_REASON_LABELS = { spam: "Spam", abuse: "Abuse", user_requested: "User requested deletion", security: "Security issue", duplicate: "Duplicate account", test: "Test account", other: "Other" };
function deleteUserConfirmWord(kind) { return kind === "account" ? "DELETE" : "DELETE CONTENT"; }
function deleteUserTypedOk(typed, kind) {
  // EXACT, case-sensitive match only — deliberately NO lowercasing/trimming.
  return String(typed) === deleteUserConfirmWord(kind);
}
function deleteUserReasonOk(code, text) {
  if (!code) return false;
  if (code === "other") { const t = String(text == null ? "" : text).trim(); return t.length >= 1 && t.length <= 140; }
  return !!DU_REASON_LABELS[code];
}
let deleteUserState = null; // { kind, key, displayName, target, running }

function duShow(stepEl) {
  [duStep1, duStep2, duStep3, duProgress, duResult].forEach(s => { if (s) s.classList.add("hidden"); });
  if (stepEl) stepEl.classList.remove("hidden");
}
function duRefreshGates() {
  const st = deleteUserState;
  if (!st || st.running) return;
  if (duReasonOther) duReasonOther.classList.toggle("hidden", duReason.value !== "other");
  if (duStep1Continue) duStep1Continue.disabled = !st.target || !deleteUserReasonOk(duReason.value, duReasonOther.value);
  if (duStep2Final) duStep2Final.disabled = !deleteUserTypedOk(duConfirmInput.value, st.kind);
}
function duSetBusy(b) {
  if (deleteUserState) deleteUserState.running = !!b;
  [duStep1Cancel, duStep1Continue, duStep2Cancel, duStep2Final, duStep3Cancel, duStep3Go, duClose].forEach(btn => { if (btn) btn.disabled = !!b; });
  if (!b) duRefreshGates();
}
function duStageLabel(status, stage) {
  if (stage === "content" || status === "deleting_content") return "Deleting messages, stories and other content…";
  if (stage === "media" || status === "deleting_media") return "Deleting user-uploaded media…";
  if (stage === "identity" || status === "deleting_identity") return "Removing account identity…";
  if (stage === "auth" || status === "deleting_auth") return "Deleting the old sign-in account…";
  if (stage === "verify" || status === "verifying") return "Verifying everything is gone…";
  return "Preparing…";
}
async function duApi(action, extra) {
  const user = firebase.auth().currentUser;
  if (!user) { const e = new Error("You are not signed in."); e.status = 401; throw e; }
  const idToken = await user.getIdToken();
  const res = await fetch(OWNER_DELETE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Object.assign({ idToken, action }, extra || {}))
  });
  let j = null;
  try { j = await res.json(); } catch (e0) { /* non-json body */ }
  if (!res.ok) {
    const err = new Error((j && (j.reason || j.error)) || ("Request failed (" + res.status + ")"));
    err.status = res.status;
    err.job = (j && j.job) || null;
    throw err;
  }
  return j || {};
}

function duRenderWarning(kind) {
  duBanner.className = "du-banner " + (kind === "account" ? "danger" : "warn");
  // Static strings only — no user data is interpolated into this markup.
  duBanner.innerHTML = kind === "account"
    ? "<h4>⚠️ DANGER — PERMANENT ACCOUNT DELETION</h4>"
      + "<p>This action will permanently remove the account and user-owned data associated with this user.</p>"
      + "<p>The user will no longer be able to log into this old account.</p>"
      + "<p>If the same email is used later, it will create a <b>NEW</b> account with a new UID. Nothing from the old account is restored.</p>"
      + "<div class=\"du-forever\">THIS ACTION CANNOT BE UNDONE.</div>"
    : "<h4>⚠️ DELETE ALL USER CONTENT</h4>"
      + "<p>This may permanently remove:</p>"
      + "<ul><li>messages</li><li>files</li><li>stories</li><li>uploaded media</li><li>other user-created content</li></ul>"
      + "<p>The account itself <b>WILL</b> remain. The user will still be able to log in afterward.</p>"
      + "<div class=\"du-forever\">THIS ACTION CANNOT BE UNDONE.</div>";
}

function duRenderTarget(t, fallbackName, key) {
  const name = (t && t.name) || fallbackName || key;
  const email = t && t.email ? t.email : "(no email on record)";
  const uid = t && t.uid ? t.uid : "(no sign-in account)";
  duTarget.innerHTML =
    "<li><b>Name</b><span></span></li>" +
    "<li><b>Username</b><span></span></li>" +
    "<li><b>Email</b><span></span></li>" +
    "<li><b>UID</b><span></span></li>";
  const spans = duTarget.querySelectorAll("span");
  spans[0].textContent = name;
  spans[1].textContent = key;
  spans[2].textContent = email;
  spans[3].textContent = uid;
}

function duReasonSummary() {
  const code = duReason.value;
  if (code === "other") return "Other — “" + duReasonOther.value.trim() + "”";
  return DU_REASON_LABELS[code] || code || "(none)";
}

function duRenderSummary() {
  const st = deleteUserState;
  const t = st.target || {};
  const name = t.name || st.displayName || st.key;
  const email = t.email ? t.email : "(no email on record)";
  const uid = t.uid ? t.uid : "(no sign-in account)";
  const li = (txt, okMark) => "<li>" + (okMark ? "✓ " : "✗ ") + txt + "</li>";
  let html = "<h4>Target: <span class=\"du-sum-target\"></span></h4>";
  if (st.kind === "account") {
    html += "<h4>Removed FOREVER:</h4><ul>"
      + li("Firebase sign-in account (<span class=\"du-sum-uid\"></span>)", true)
      + li("Profile, username and email registry", true)
      + li("All messages and files sent by this user", true)
      + li("Stories, story views and reactions", true)
      + li("Media uploaded by this user, where ownership is verifiable", true)
      + li("Appointments and reports filed by this user", true)
      + li("Friend links, follow requests and personal settings", true)
      + "</ul><h4>Untouched:</h4><ul>"
      + li("Other users' content and accounts", false)
      + li("Owner accounts", false)
      + li("Moderation history (the audit log keeps this action)", false)
      + "</ul>";
  } else {
    html += "<h4>Kept — the account stays fully usable:</h4><ul>"
      + li("Profile, username and email registry", false)
      + li("Login access — the user keeps signing in normally", false)
      + li("Roles, verified status and block status", false)
      + li("Friends and membership indexes", false)
      + "</ul><h4>Removed FOREVER:</h4><ul>"
      + li("All messages and files sent by this user", true)
      + li("All stories and story reactions by this user", true)
      + li("Media uploaded by this user, where ownership is verifiable", true)
      + li("Appointments and reports filed by this user", true)
      + "</ul>";
  }
  html += "<h4>Reason: <span class=\"du-sum-reason\"></span></h4>";
  duSummary.innerHTML = html;
  const q = (sel) => duSummary.querySelector(sel);
  if (q(".du-sum-target")) q(".du-sum-target").textContent = name + " (" + email + ")";
  if (q(".du-sum-uid")) q(".du-sum-uid").textContent = uid;
  if (q(".du-sum-reason")) q(".du-sum-reason").textContent = duReasonSummary();
}

function openDeleteUserFlow(kind, key, displayName) {
  if (!isOwner() || isOwner(key)) return;      // convenience guard only; the server is the real gate
  if (kind !== "account" && kind !== "content") return;
  deleteUserState = { kind, key, displayName: displayName || key, target: null, running: false };
  const st = deleteUserState;
  duTitle.textContent = kind === "account" ? "Delete account permanently" : "Delete all user content";
  duRenderWarning(kind);
  duRenderTarget(null, st.displayName, st.key);
  duIdentityErr.textContent = "";
  duStep1Err.textContent = ""; duStep3Err.textContent = "";
  duReason.value = ""; duReasonOther.value = "";
  duConfirmInput.value = "";
  duConfirmInput.placeholder = "Type " + deleteUserConfirmWord(kind) + " exactly";
  duConfirmHint.textContent = "";
  duStep2Box.className = "du-banner " + (kind === "account" ? "danger" : "warn");
  duStep2Box.innerHTML = "<p>Type <b>" + deleteUserConfirmWord(kind) + "</b> to continue.</p>"
    + "<p class=\"du-hint\">Exact spelling, capitals only. Anything else (lowercase, extra words) will not work.</p>";
  duStep2Final.textContent = kind === "account" ? "DELETE ACCOUNT PERMANENTLY" : "DELETE ALL USER CONTENT";
  duStep3Go.textContent = kind === "account" ? "DELETE PERMANENTLY" : "DELETE CONTENT";
  duStep3Go.classList.toggle("warn-solid", kind === "content");
  duShow(duStep1);
  deleteUserBackdrop.classList.remove("hidden");
  duSetBusy(true);
  // Authoritative identity (uid/email) comes from the server — dashboard
  // caches only hold display names, never uids.
  duApi("deletion-lookup", { kind, targetKey: st.key }).then((res) => {
    if (deleteUserState !== st) return;
    st.target = res.target || null;
    duRenderTarget(st.target, st.displayName, st.key);
    const ex = res.existingJob;
    if (ex && ex.status && ex.status !== "completed" && ex.status !== "cancelled") {
      duIdentityErr.textContent = "A " + kind + " deletion already exists for this user (status: " + ex.status + "). Continuing will RESUME it — nothing will be deleted twice.";
    }
  }).catch((e) => {
    if (deleteUserState !== st) return;
    st.target = null;
    duIdentityErr.textContent = e.message || "Could not load this user's details.";
  }).finally(() => {
    if (deleteUserState === st) { duSetBusy(false); duStep1Continue.disabled = !st.target || !deleteUserReasonOk(duReason.value, duReasonOther.value); }
  });
}

function closeDeleteUserModal() {
  if (deleteUserState && deleteUserState.running) return; // cannot close mid-run (the button is disabled too)
  deleteUserState = null;
  if (deleteUserBackdrop) deleteUserBackdrop.classList.add("hidden");
}

function duFinishSuccess(st, r) {
  deleteUserState = null;
  if (deleteUserBackdrop) deleteUserBackdrop.classList.add("hidden");
  const already = !!(r && r.alreadyCompleted);
  if (st.kind === "account") {
    if (allUsernamesCache && Object.prototype.hasOwnProperty.call(allUsernamesCache, st.key)) delete allUsernamesCache[st.key];
    if (typeof renderManageUsersList === "function" && modalManageUsersBackdrop && !modalManageUsersBackdrop.classList.contains("hidden")) renderManageUsersList();
    showToast(already ? "This account was already deleted — nothing more was changed." : "Account permanently deleted successfully.", "success");
  } else {
    showToast(already ? "The content for this user was already deleted — nothing more was changed." : "User content deleted successfully. The account remains active and the user can log in normally.", "success");
  }
  const note = r && r.result && r.result.mediaNote;
  if (!already && note) setTimeout(() => showToast("Note: " + note, "info"), 2600);
  // v102: also show the proper success screen (the toast is transient — the
  // screen stays until the owner presses DONE and carries the final counts).
  if (duResult && deleteUserBackdrop) {
    const stName = st.displayName || st.key;
    // run-flag must clear BEFORE the DONE/CLOSE buttons can close the wizard
    // (closeDeleteUserModal refuses to close while running).
    deleteUserState = st;
    duSetBusy(false);
    deleteUserBackdrop.classList.remove("hidden");
    duResultIcon.classList.remove("is-fail"); duResultIcon.textContent = "✓";
    duResultTitle.textContent = already ? "Already deleted — nothing more to do" : "Deletion complete";
    duResultText.textContent = st.kind === "account"
      ? (already ? stName + " was already fully deleted — we checked again and changed nothing."
                 : stName + " and everything they posted is gone. Their sign-in no longer works.")
      : (already ? "Everything " + stName + " posted was already deleted — we checked again and changed nothing. The account itself is untouched."
                 : "Everything " + stName + " posted is gone. The account itself stays active and they can sign in normally.");
    const jc = (r && r.job && r.job.counters) || (r && r.result && r.result.counters) || null;
    duResultCounts.textContent = already ? "No new items were removed." : duResultCountsText(jc);
    duResultRetry.classList.add("hidden"); duResultDone.classList.remove("hidden");
    duShow(duResult);
  }
}

function duRunFailure(st, e) {
  duSetBusy(false);
  const mediaNote = e.job && e.job.mediaNote ? " " + e.job.mediaNote : "";
  duStep3Err.textContent = (e.status && e.status >= 500)
    ? "Deletion could not be completed. Nothing was reported as deleted. You can press the final button again to retry safely — every step is repeatable." + mediaNote
    : (e.message || "Deletion could not be completed.");
  // v102: show the failure as its own screen instead of only a red line under
  // the summary — it carries the counters so far and a single RETRY/RESUME
  // button (every step is idempotent, so resuming is always safe).
  if (duResult && deleteUserBackdrop) {
    deleteUserBackdrop.classList.remove("hidden");
    duResultIcon.classList.add("is-fail"); duResultIcon.textContent = "!";
    duResultTitle.textContent = "Deletion couldn't finish";
    duResultText.textContent = "It stopped safely part-way — everything already removed stays removed, and nothing else was touched. RETRY / RESUME continues exactly where it stopped." + mediaNote;
    duResultCounts.textContent = duResultCountsText(e.job && e.job.counters);
    duResultRetry.classList.remove("hidden"); duResultDone.classList.remove("hidden");
    duShow(duResult);
    return;
  }
  duShow(duStep3);
}
if (duResultRetry) {
  duResultRetry.addEventListener("click", () => {
    const st = deleteUserState;
    if (!st || st.running) return;                // running runs can't double-fire
    duResultRetry.classList.add("hidden");
    void duRunNow();                              // resumes the checkpointed job
  });
}
if (duResultDone) duResultDone.addEventListener("click", () => closeDeleteUserModal());
if (duResultClose) duResultClose.addEventListener("click", () => closeDeleteUserModal());

async function duRunNow() {
  const st = deleteUserState;
  if (!st || st.running) return;               // double-click / mousedown-repeat guard
  duSetBusy(true);
  duShow(duProgress);
  duProgressTitle.textContent = "Deletion in progress…";
  duProgressStage.textContent = "Preparing…";
  duProgressCounts.textContent = "";
  duUpdateStageRail("", "");
  try {
    // Creates (or resumes) the audited job server-side.
    await duApi("deletion-preview", {
      kind: st.kind,
      targetKey: st.key,
      reasonCode: duReason.value,
      reasonText: duReason.value === "other" ? duReasonOther.value.trim() : undefined
    });
    for (let i = 0; i < 2400; i++) {
      if (deleteUserState !== st) return; // wizard closed/reset mid-run
      const r = await duApi("deletion-run", { kind: st.kind, targetKey: st.key, confirm: deleteUserConfirmWord(st.kind) });
      const job = r.job || {};
      duProgressStage.textContent = duStageLabel(job.status, job.stage);
      duUpdateStageRail(job.status, job.stage);
      const c = job.counters || {};
      duProgressCounts.textContent = (c.messages | 0) + " messages · " + (c.stories | 0) + " stories · " + (c.mediaAssets | 0) + " media files deleted so far";
      if (r.alreadyCompleted || job.status === "completed") { duFinishSuccess(st, r); return; }
      if (job.status === "failed") throw Object.assign(new Error("Deletion could not be completed."), { status: 500, job });
      await new Promise((res) => setTimeout(res, 350));
    }
    throw Object.assign(new Error("Timed out while deleting. You can safely retry."), { status: 500 });
  } catch (e) {
    if (deleteUserState !== st) return;
    if (st.running) duRunFailure(st, e);
  }
}

if (deleteUserBackdrop) {
  duClose.addEventListener("click", () => closeDeleteUserModal());
  [duStep1Cancel, duStep2Cancel, duStep3Cancel].forEach(btn => { if (btn) btn.addEventListener("click", () => closeDeleteUserModal()); });
  duReason.addEventListener("change", duRefreshGates);
  duReasonOther.addEventListener("input", duRefreshGates);
  duConfirmInput.addEventListener("input", duRefreshGates);
  // No keyboard Enter anywhere in this wizard: the only paths forward are the
  // three deliberately-worded buttons, and every one is disabled while underway.
  [duConfirmInput, duReasonOther].forEach(inp => {
    if (inp) inp.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
  });
  duStep1Continue.addEventListener("click", () => {
    const st = deleteUserState;
    if (!st || st.running) return;
    if (!deleteUserReasonOk(duReason.value, duReasonOther.value)) { duStep1Err.textContent = "Please choose a reason first."; return; }
    duStep1Err.textContent = "";
    duConfirmInput.value = "";
    duShow(duStep2); duRefreshGates(); duConfirmInput.focus();
  });
  duStep2Final.addEventListener("click", () => {
    const st = deleteUserState;
    if (!st || st.running) return;
    if (!deleteUserTypedOk(duConfirmInput.value, st.kind)) return; // the button is already disabled; belt and braces
    duRenderSummary();
    duStep3Err.textContent = "";
    duShow(duStep3);
  });
  duStep3Go.addEventListener("click", () => { void duRunNow(); });
}

// Every owner action worth remembering writes one row here. v60: the row is written by the
// audit-log FUNCTION, which stamps actor (from the verified uid via uids/), actorName (from
// usernames/), actorRole and ts (server clock) — so the log can no longer be forged from the
// browser. The client supplies only the description (action + meta); it is the function that
// decides who/what/when. `extra` carries category + the meta lines ("Target: All users") that
// the card renders under the title. The row shape still matches js/audit-log.js entry() (the
// function shapes it identically) so the Administration card, Copy log and stored data agree.
const AUDIT_ENDPOINT = bcApiUrl("audit-log");
function logAudit(action, detail, extra) {
  if (!isOwner()) return Promise.resolve();
  const ex = extra || {};
  const user = firebase.auth().currentUser;
  if (!user) return Promise.resolve();
  return user.getIdToken().then((idToken) => fetch(AUDIT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, action, detail, category: ex.category, meta: ex.meta }),
  }))
    .then((r) => r.json().catch(() => ({})))
    .then((d) => {
      if (d && d.ok) { if (auditWriteBlocked) { auditWriteBlocked = false; paintAuditLog(); } return; }
      throw new Error((d && d.error) || "audit service failed");
    })
    .catch(() => clientAuditFallback(action, detail, ex));
}
// Best-effort fallback, used ONLY when the audit-log function is unreachable. It is the prior
// client-side write, kept so a row is never silently lost. It is the one browser-stamped path —
// the function path above is server-authoritative. A refused write says so (below) instead of
// making the log look merely empty; this is the one page you open when something has gone wrong.
function clientAuditFallback(action, detail, ex) {
  const base = Object.assign({ actor: myKey(), actorName: username, actorRole: "owner", ts: Date.now(), action, detail }, ex || {});
  const payload = (window.BetaAudit && BetaAudit.entry) ? BetaAudit.entry(base) : base;
  return db.ref("auditLog").push(payload).then(() => {
    if (auditWriteBlocked) { auditWriteBlocked = false; paintAuditLog(); }   // writes work again
  }).catch(() => {
    if (!auditWriteBlocked) { auditWriteBlocked = true; paintAuditLog(); }
  });
}
// Shown above the entries when the database refuses to store them (rules not
// published, offline, signed out mid-session). Silence here would be misleading.
let auditWriteBlocked = false;
function auditWarningHtml() {
  return auditWriteBlocked
    ? '<div class="audit-warn" role="status">These actions are not being saved — the database is refusing audit writes. Check the <code>auditLog</code> rules.</div>'
    : "";
}
// ---------- owner audit log (Owner dashboard → Administration) ----------
// 12 rows first, "Show older entries" pulls 60. Filtering happens here, on the
// rows already fetched, so switching chips never re-reads the database.
let auditRows = [], auditFilter = "all", auditLimit = 12;
// The three shimmering rows the card opens with (markup kept in index.html too,
// so the skeleton is there before a single script runs).
function auditSkeletonHtml() {
  return [[78, 52], [64, 38], [78, 52]].map(([a, b]) =>
    `<div class="owner-skel-entry"><span class="owner-skel-bar w-${a}"></span><span class="owner-skel-bar w-${b}"></span></div>`).join("");
}
function auditBusy(on) {
  if (!ownerAuditList) return;
  if (on) ownerAuditList.setAttribute("aria-busy", "true");
  else ownerAuditList.removeAttribute("aria-busy");
}
function loadAuditLog(limit) {
  if (!isOwner() || !ownerAuditList) return;      // older shell: no card to fill
  if (typeof limit === "number") auditLimit = limit;
  ownerAuditList.innerHTML = auditSkeletonHtml();   // shimmer, not "Loading activity…"
  auditBusy(true);
  db.ref("auditLog").orderByChild("ts").limitToLast(auditLimit).once("value").then((snap) => {
    const rows=[]; snap.forEach((c)=>{ rows.push(c.val()); }); rows.reverse(); // (a truthy return from forEach stops the loop — push() returns the length)
    auditRows = rows;
    paintAuditLog();
  }).catch(()=>{ auditBusy(false); ownerAuditList.textContent = "Activity log unavailable. Publish the new Firebase rules."; });
}
function paintAuditLog() {
  if (!ownerAuditList) return;
  auditBusy(false);                                  // rows are arriving: stop shimmering
  if (!window.BetaAudit) {   // older build without the module: keep the log readable
    ownerAuditList.innerHTML = auditWarningHtml() + (auditRows.length ? auditRows.map((row) => `<div><strong>${escapeHtml(row.actorName || row.actor || "Owner")}</strong> ${escapeHtml(row.action || "updated settings")}<span>${escapeHtml(row.detail || "")} · ${timeLabel(row.ts || Date.now())}</span></div>`).join("") : "No activity recorded yet.");
    return;
  }
  const counts = BetaAudit.countsByCategory(auditRows);
  BetaAudit.renderFilters("owner-audit-filters", counts, auditFilter);
  const shown = BetaAudit.filterRows(auditRows, auditFilter);
  ownerAuditList.innerHTML = auditWarningHtml() + BetaAudit.renderEntries(shown, { category: auditFilter });
  if (ownerAuditMoreBtn) {
    const more = auditRows.length >= auditLimit && auditLimit < 60;
    ownerAuditMoreBtn.classList.toggle("hidden", !more);
    ownerAuditMoreBtn.textContent = more ? `Show older entries (${auditRows.length} loaded)` : "";
  }
}
function setAuditFilter(category) {
  auditFilter = category || "all";
  auditRows = auditRows.slice();   // same rows, new view
  paintAuditLog();
}
function copyAuditLog() {
  if (!window.BetaAudit) return;
  const text = BetaAudit.toPlainText(BetaAudit.filterRows(auditRows, auditFilter));
  if (!text) { showToast("Nothing to copy yet"); return; }
  const done = () => showToast("Audit log copied — " + text.split("\n\n").length + " entries");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopyAudit(text, done));
    return;
  }
  fallbackCopyAudit(text, done);
}
function fallbackCopyAudit(text, done) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    done();
  } catch (e) { showToast("Couldn't copy — select the log and copy manually"); }
}

function ownerTools(action, payload) {
  return firebase.auth().currentUser.getIdToken().then((idToken) => fetch(OWNER_TOOLS_ENDPOINT, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign({idToken,action},payload||{}))})).then(async res => { const data=await res.json(); if(!res.ok) throw new Error(data.error||"Request failed"); return data; });
}
function loadOwnerMetricsFallback() {
  // Security: no silent direct DB read for owner-only statistics. When the owner-verified
  // metrics function is unreachable, the dashboard reports "owner tools unavailable" (the
  // caller shows this) instead of falling back to a browser read of usernames/presence.
  return Promise.reject(new Error("owner tools unavailable"));
}
// ---------- Owner → Overview: the last seven days of messages ----------
// stats/daily/<day>/messages is written by every message the app sends; the
// dashboard used to show only today's number. This draws the same counter as bars.
const ownerSparkWrap = el("owner-spark-wrap");
const ownerSparkEl = el("owner-spark");
const ownerSparkCaption = el("owner-spark-caption");
function loadOwnerSpark() {
  if (!isOwner() || !ownerSparkEl || !window.BetaSpark) return;
  db.ref("stats/daily").once("value").then((snap) => {
    const entries = BetaSpark.series(snap.val() || {}, new Date(), 7);
    ownerSparkEl.innerHTML = BetaSpark.render(entries);
    ownerSparkEl.setAttribute("aria-label", BetaSpark.ariaLabel(entries));
    if (ownerSparkCaption) ownerSparkCaption.textContent = BetaSpark.caption(entries);
    if (ownerSparkWrap) ownerSparkWrap.classList.remove("hidden");
    // The same counter behind the "Messages today" tile — a real number even when
    // the optional serverless metrics function isn't deployed.
    if (ownerStatMessages) ownerStatMessages.textContent = BetaSpark.todayCount(entries);
  }).catch(() => { if (ownerSparkWrap) ownerSparkWrap.classList.add("hidden"); });
}

function paintOwnerMetrics(data, note) {
  ownerDashboard.classList.remove("metrics-loading");
  if (ownerStatsBox) ownerStatsBox.classList.remove("is-loading");
  ownerStatUsers.textContent = data.users == null ? "—" : data.users;
  // Only ever fill this tile in — the optional metrics function may not be deployed,
  // and the daily counter the sparkline reads is a perfectly real source for today.
  // (The old code wrote "—" here, which could land *after* the sparkline and blank it.)
  if (data.messagesToday != null) ownerStatMessages.textContent = data.messagesToday;
  ownerStatActive.textContent = data.activeWeek == null ? "—" : data.activeWeek;
  ownerDashboardStatus.textContent = note || "Updated just now";
}
function loadOwnerMetrics() {
  if (!isOwner()) return;
  ownerDashboardStatus.textContent = "Loading dashboard…";
  ownerDashboard.classList.add("metrics-loading");
  if (ownerStatsBox) ownerStatsBox.classList.add("is-loading");
  let functionError = null;
  ownerTools("metrics").then(data => paintOwnerMetrics(data)).catch((err) => {
    functionError = err;
    return loadOwnerMetricsFallback().then(data => paintOwnerMetrics(data, "Live overview loaded. Message totals come from the app's own daily counter.")).catch(() => {
      ownerDashboard.classList.remove("metrics-loading");
      if (ownerStatsBox) ownerStatsBox.classList.remove("is-loading");   // plain "—", not a shimmer that never ends
      ownerDashboardStatus.textContent = "Couldn't load dashboard data: " + functionError.message;
    });
  });
}
ownerMetricsRefresh.addEventListener("click", () => { loadOwnerMetrics(); loadOwnerSpark(); });
// ---------- Owner → Overview: Diagnostics card (v100) ----------
// Everything on this card comes from one owner-tools call. The function reads only
// bounded counters (never a whole-database scan) and asks Cloudinary for its free
// usage report, so pressing Refresh is cheap on the free tier.
const ownerDiagRefresh = el("owner-diag-refresh");
const ownerDiagStatus = el("owner-diag-status");
const DIAG_VALUE_IDS = ["owner-diag-version","owner-diag-rules","owner-diag-backend","owner-diag-resources","owner-diag-requests","owner-diag-users","owner-diag-groups","owner-diag-today","owner-diag-sched","owner-diag-review"];
function diagSet(id, text) {
  const n = el(id);
  if (!n) return;
  n.textContent = text;
  // Painting a real value (or an error dash) always clears the skeleton shimmer;
  // owner-ui.js also sweeps any straggler after SKELETON_GIVE_UP_MS, so nothing
  // can shimmer forever.
  n.classList.remove("is-pending");
}
function diagBar(id, textId, used, limit, format) {
  const ratio = (used != null && limit) ? used / limit : 0;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const bar = el(id);
  if (bar) {
    bar.style.width = (used != null && limit ? pct : 0) + "%";
    bar.classList.toggle("is-warn", ratio >= 0.7 && ratio < 0.9);
    bar.classList.toggle("is-danger", ratio >= 0.9);
  }
  const label = used == null ? "—" : (limit ? format(used) + " of " + format(limit) + " (" + pct + "%)" : format(used));
  diagSet(textId, label);
}
function fmtBytes(n) {
  if (n == null || !isFinite(n)) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0, v = Number(n);
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return (v >= 100 ? Math.round(v) : v.toFixed(v >= 10 ? 0 : 1)) + " " + u[i];
}
function loadOwnerDiagnostics() {
  if (!isOwner()) return;
  DIAG_VALUE_IDS.forEach((id) => { const n = el(id); if (n) n.classList.add("is-pending"); });
  if (ownerDiagStatus) { ownerDiagStatus.hidden = false; ownerDiagStatus.textContent = "Checking live usage…"; }
  ownerTools("diagnostics-summary").then((d) => {
    diagSet("owner-diag-version", "v132 (" + (d.swNamespace || "betachat-shell-v132") + ")");
    diagSet("owner-diag-rules", d.rulesShaExpected ? d.rulesShaExpected.slice(0, 12) + "…" : "—");
    diagSet("owner-diag-backend", d.bundle || "—");
    const c = d.counts || {};
    diagSet("owner-diag-users", c.users == null ? "—" : String(c.users));
    diagSet("owner-diag-groups", c.groups == null ? "—" : String(c.groups));
    diagSet("owner-diag-today", c.messagesToday == null ? "—" : String(c.messagesToday));
    diagSet("owner-diag-sched", c.scheduledBroadcastsPending == null ? "—" : String(c.scheduledBroadcastsPending));
    diagSet("owner-diag-review", c.manualReviewPending == null ? "—" : String(c.manualReviewPending));
    if (d.cloudinary) {
      diagBar("owner-diag-storage-bar", "owner-diag-storage-text", d.cloudinary.storageBytes, d.cloudinary.storageLimit, fmtBytes);
      diagBar("owner-diag-bandwidth-bar", "owner-diag-bandwidth-text", d.cloudinary.bandwidthBytes, d.cloudinary.bandwidthLimit, fmtBytes);
      const files = d.cloudinary.resources != null ? d.cloudinary.resources : (d.cloudinary.objects || 0);
      diagSet("owner-diag-resources", String(files));
      diagSet("owner-diag-requests", d.cloudinary.requests != null ? String(d.cloudinary.requests) : "—");
      if (ownerDiagStatus) { ownerDiagStatus.hidden = false; ownerDiagStatus.textContent = d.cloudinary.plan ? "Cloudinary plan: " + d.cloudinary.plan + " — usage is live." : "Usage is live."; }
    } else {
      diagBar("owner-diag-storage-bar", "owner-diag-storage-text", null, null, fmtBytes);
      diagBar("owner-diag-bandwidth-bar", "owner-diag-bandwidth-text", null, null, fmtBytes);
      diagSet("owner-diag-resources", "—");
      diagSet("owner-diag-requests", "—");
      if (ownerDiagStatus) {
        ownerDiagStatus.hidden = false;
        ownerDiagStatus.textContent = d.cloudinaryError
          ? "Cloudinary usage couldn't load: " + d.cloudinaryError + " — counters above are still live."
          : "Cloudinary isn't configured on the server yet — counters above are live; storage bars will fill once its keys are set.";
      }
    }
  }).catch((err) => {
    ["owner-diag-version","owner-diag-rules","owner-diag-backend","owner-diag-storage-text","owner-diag-bandwidth-text","owner-diag-resources","owner-diag-requests","owner-diag-users","owner-diag-groups","owner-diag-today","owner-diag-sched","owner-diag-review"].forEach((id) => diagSet(id, "—"));
    if (ownerDiagStatus) { ownerDiagStatus.hidden = false; ownerDiagStatus.textContent = "Temporarily unavailable — " + (err && err.message || "owner tools unreachable") + ". No fallback read is done for these numbers."; }
  });
}
if (ownerDiagRefresh) ownerDiagRefresh.addEventListener("click", loadOwnerDiagnostics);

// ---------- Owner → Overview → Diagnostics: "see ALL the groups" (v101) ----------
// The Total-groups counter spans the whole database (every DM pair + every group +
// announcement channels — 15 users' chats), not just the chats the owner is in.
// Tapping the row expands the live list; message contents are never fetched here.
const ownerDiagGroupsRow = el("owner-diag-groups-toggle");
const ownerDiagGroupsPanel = el("owner-diag-groups-panel");
const ownerDiagGroupsList = el("owner-diag-groups-list");
function ownerDiagGroupType(t2) {
  if (t2 === "dm") return ["is-dm", "DM"];
  if (t2 === "announcement") return ["is-announcement", "Announcement"];
  if (t2 === "legacy-announcement") return ["is-legacy-announcement", "Old announcement"];
  return ["", "Group"];
}
function ownerDiagGroupsRender(d) {
  if (!ownerDiagGroupsList) return;
  const esc = (s2) => escapeHtml(String(s2 == null ? "" : s2));
  const dateOf = (ts) => ts ? new Date(ts).toISOString().slice(0, 10) : "—";
  const html = (d.groups || []).map((g) => {
    const [cls, label] = ownerDiagGroupType(g.type);
    const members = g.members === 1 ? "1 member" : (g.members || 0) + " members";
    const names = g.memberNames && g.memberNames.length
      ? esc(g.memberNames.slice(0, 3).join(", ")) + (g.memberNames.length > 3 ? "…" : "") + " · " : "";
    return '<div class="owner-group-row" data-code="' + esc(g.code) + '"><div class="owner-group-head"><span class="owner-group-type ' + cls + '">' + label + '</span>' +
      '<span class="owner-group-name" title="' + esc(g.name) + '">' + esc(g.name) + '</span><span class="owner-group-meta">' + members + '</span>' +
      (g.type === "group" ? '<button type="button" class="link-btn owner-group-del" data-code="' + esc(g.code) + '" data-name="' + esc(g.name) + '">Delete</button>' : "") +
      '</div>' +
      '<div class="owner-group-sub">' + names + 'created ' + dateOf(g.createdAt) + ' · active ' + dateOf(g.lastActivity) + (g.lastSender ? ' · last message by ' + esc(g.lastSender) : "") + '</div></div>';
  }).join("");
  ownerDiagGroupsList.innerHTML = html || '<div class="owner-group-sub">No group records found.</div>';
  if (d.truncated) ownerDiagGroupsList.insertAdjacentHTML("beforeend", '<div class="owner-group-sub">Showing the 400 most recently active.</div>');
}
function loadOwnerGroupsSummary() {
  if (!isOwner() || !ownerDiagGroupsList) return;
  ownerDiagGroupsList.innerHTML = '<div class="owner-group-sub">Loading the group list…</div>';
  ownerTools("groups-summary").then((d) => {
    ownerDiagGroupsRender(d);
    diagSet("owner-diag-groups", String(d.total != null ? d.total : (d.groups || []).length));
  }).catch((err) => {
    ownerDiagGroupsList.innerHTML = '<div class="owner-group-sub">Temporarily unavailable — ' + escapeHtml(err && err.message || "owner tools unreachable") + '. No fallback read is done for this list.</div>';
  });
}
// v107: the owner asked "where is delete?" and the answer was three taps deep inside
// a modal. A real group can now be deleted straight from this list — server-side
// (owner-tools "group-delete"), so it works even when the owner is not a member.
if (ownerDiagGroupsList) ownerDiagGroupsList.addEventListener("click", (e) => {
  const btn = e.target.closest(".owner-group-del");
  if (!btn || !isOwner()) return;
  const code = btn.dataset.code, name = btn.dataset.name || code;
  appConfirm("Delete this group?", `“${name}” and its whole message history will be removed for every member. This cannot be undone.`, "Delete group").then((ok) => {
    if (!ok) return;
    btn.disabled = true;
    ownerTools("group-delete", { code }).then(() => {
      showToast(`“${name}” deleted.`, "success");
      loadOwnerGroupsSummary();
      loadManualReview();
      loadDeletionRequests();
      loadOwnerMetrics();
    }).catch((err) => {
      btn.disabled = false;
      showToast("Couldn't delete it — " + ((err && err.message) || "owner tools unreachable"), "error");
    });
  });
});

if (ownerDiagGroupsRow) ownerDiagGroupsRow.addEventListener("click", () => {  if (!ownerDiagGroupsPanel) return;
  const open = ownerDiagGroupsPanel.hidden;
  ownerDiagGroupsPanel.hidden = !open;
  ownerDiagGroupsRow.setAttribute("aria-expanded", open ? "true" : "false");
  const caret = ownerDiagGroupsRow.querySelector(".owner-diag-caret");
  if (caret) caret.classList.toggle("is-open", open);
  if (open) loadOwnerGroupsSummary();
  ownerDashboardStatus.textContent = open ? "Group list opened — every chat record in the database." : "";
});

// guard every binding for elements added after v26: a stale shell (cached
// index.html + fresh js/app.js) must not be able to stop this file from loading.
if (ownerAuditRefresh) ownerAuditRefresh.addEventListener("click", loadAuditLog);
// (removed) Owner broadcasts are sent ONLY through the owner-verified owner-tools
// Netlify Function. There is deliberately no client-side direct-write fallback — a
// silent, less-secure privileged write. If the function is unreachable, the UI says
// "owner tools unavailable" and the announcement is NOT sent.
broadcastBtn.addEventListener("click", () => {
  const text=broadcastInput.value.trim(); if(!text) return; appConfirm("Send announcement?", "This goes to every BetaChat user.", "Send").then((ok)=>{ if(!ok) return; sendBroadcastConfirmed(text); });
});
function sendBroadcastConfirmed(text){
  broadcastBtn.disabled=true; ownerDashboardStatus.textContent="Sending announcement…";
  // Owner broadcasts go ONLY through the owner-verified Netlify Function — no client
  // direct-write fallback. If it's unreachable, report "owner tools unavailable"; do not send.
  ownerTools("broadcast",{text}).then(data=>{broadcastInput.value="";ownerDashboardStatus.textContent=`Sent to ${data.recipients} users.`; logAudit("Broadcast sent", "", { category: "communications", meta: { Target: "All users", Recipients: data.recipients, Message: text.replace(/\s*\n\s*/g, " ").slice(0, 140) } }).then(loadAuditLog);}).catch(err=>{ownerDashboardStatus.textContent="Broadcast failed — owner tools unavailable. The announcement was NOT sent (" + (err.message || "unknown error") + ").";}).finally(()=>{broadcastBtn.disabled=false;});
}

// ---- Owner "Schedule for later" broadcasts (Owner dashboard → "Scheduled broadcasts") ----
// Same message, same "goes to every chat" outcome as the instant Broadcast
// button above — the only difference is *when* it goes out. Netlify's cron
// (see netlify.toml) checks every ~10 minutes for anything whose time has
// come; there's no way to run that check from inside the browser, so unlike
// most other owner toggles this one only works through the real function
// (no client-side fallback — there's nothing a browser tab left open could
// reliably do while the owner is away).
function localDatetimeValue(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function refreshScheduleMin() {
  if (broadcastScheduleInput) broadcastScheduleInput.min = localDatetimeValue(Date.now() + 2.5 * 60 * 1000);
}
if (broadcastScheduleBtn) broadcastScheduleBtn.addEventListener("click", () => {
  const text = broadcastInput.value.trim();
  if (!text) { ownerDashboardStatus.textContent = "Write the announcement first."; return; }
  const raw = broadcastScheduleInput.value;
  if (!raw) { ownerDashboardStatus.textContent = "Pick a date and time first."; return; }
  const when = new Date(raw).getTime();
  if (!Number.isFinite(when)) { ownerDashboardStatus.textContent = "That date/time doesn't look right."; return; }
  if (when < Date.now() + 2 * 60 * 1000) { ownerDashboardStatus.textContent = "Pick a time at least a couple of minutes from now."; return; }
  appConfirm("Schedule this announcement?", `It will be sent to everyone around ${new Date(when).toLocaleString()}.`, "Schedule").then((ok) => {
    if (!ok) return;
    broadcastScheduleBtn.disabled = true; ownerDashboardStatus.textContent = "Scheduling…";
    ownerTools("schedule-broadcast", { text, sendAt: when, note: broadcastNoteInput ? broadcastNoteInput.value.trim() : "" }).then((data) => {
      broadcastInput.value = ""; broadcastScheduleInput.value = ""; if (broadcastNoteInput) broadcastNoteInput.value = "";
      ownerDashboardStatus.textContent = `Scheduled for ${new Date(data.sendAt).toLocaleString()}.`;
      logAudit("Broadcast scheduled", "", { category: "communications", meta: { When: new Date(data.sendAt).toLocaleString(), Message: text.replace(/\s*\n\s*/g, " ").slice(0, 140) } }).then(loadAuditLog);
      loadScheduledBroadcasts();
    }).catch((err) => { ownerDashboardStatus.textContent = "Couldn't schedule: " + (err.message || "unknown error"); })
      .finally(() => { broadcastScheduleBtn.disabled = false; });
  });
});
function loadScheduledBroadcasts() {
  if (!isOwner() || !scheduledBroadcastsAdmin) return;
  scheduledBroadcastsList.textContent = "Loading…";
  db.ref("scheduledBroadcasts").limitToLast(30).once("value").then((snap) => {
    const rows = [];
    snap.forEach((c) => { rows.push(Object.assign({ id: c.key }, c.val())); });
    rows.sort((a, b) => (Number(a.sendAt) || 0) - (Number(b.sendAt) || 0));
    renderScheduledBroadcasts(rows);
  }).catch(() => { scheduledBroadcastsList.textContent = "Couldn't load. Publish the new Firebase rules."; });
}
// v102: "3:30 PM" forces timezone math; "in about 2 h" is what the owner needs.
function schedRelTime(sendAt, now) {
  const ms = (Number(sendAt) || 0) - now;
  if (ms <= 0) return "due — it goes out on the next check (every ~10 min while you're signed in)";
  const min = Math.round(ms / 60000);
  if (min < 60) return "in about " + min + " min";
  const h = Math.floor(min / 60), m = min % 60;
  return "in about " + h + " h" + (m ? " " + m + " min" : "");
}
function renderScheduledBroadcasts(rows) {
  const nowTs = Date.now();
  const pending = rows.filter((r) => r.status === "pending");
  scheduledBroadcastsSummary.textContent = pending.length ? `${pending.length} pending` : "None scheduled";
  scheduledBroadcastsList.innerHTML = "";
  if (!rows.length) {
    const empty = document.createElement("div"); empty.className = "scheduled-broadcasts-empty"; empty.textContent = "Nothing scheduled yet.";
    scheduledBroadcastsList.appendChild(empty);
    return;
  }
  rows.forEach((r) => {
    const row = document.createElement("div"); row.className = "scheduled-broadcast-row";
    const fmt = (ms) => ms ? new Date(ms).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
    // v102: "sending" (claim-lease held mid-send) and "failed" used to fall
    // through to "Cancelled" — a lie. Every state now says what it is.
    const statusLabel = r.status === "pending" ? `Scheduled for ${fmt(r.sendAt)} — ${schedRelTime(r.sendAt, nowTs)}`
      : r.status === "sending" ? "Sending now…"
      : r.status === "sent" ? `Sent ${fmt(r.sentAt)}`
      : r.status === "failed" ? "Failed — press Refresh to see current state, or cancel and schedule again"
      : "Cancelled";
    if (r.note) { const noteEl = document.createElement("div"); noteEl.className = "scheduled-broadcast-note"; noteEl.textContent = "📌 " + r.note; row.appendChild(noteEl); }
    const textEl = document.createElement("div"); textEl.className = "scheduled-broadcast-text"; textEl.textContent = r.text || "";
    const meta = document.createElement("div"); meta.className = "scheduled-broadcast-meta";
    const statusEl = document.createElement("span"); statusEl.className = "scheduled-broadcast-status status-" + (r.status || "pending"); statusEl.textContent = statusLabel;
    meta.appendChild(statusEl);
    if (r.status === "pending") {
      const cancelBtn = document.createElement("button"); cancelBtn.type = "button"; cancelBtn.className = "link-btn"; cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", () => cancelScheduledBroadcast(r.id));
      meta.appendChild(cancelBtn);
    }
    row.appendChild(textEl); row.appendChild(meta);
    scheduledBroadcastsList.appendChild(row);
  });
}
function cancelScheduledBroadcast(id) {
  appConfirm("Cancel this scheduled announcement?", "It won't be sent.", "Cancel it").then((ok) => {
    if (!ok) return;
    ownerDashboardStatus.textContent = "Cancelling…";
    ownerTools("cancel-scheduled-broadcast", { id }).then(() => {
      ownerDashboardStatus.textContent = "Cancelled.";
      logAudit("Scheduled broadcast cancelled", "", { category: "communications", meta: { Broadcast: String(id).slice(0, 24) } }).then(loadAuditLog);
      loadScheduledBroadcasts();
    })
      .catch((err) => { ownerDashboardStatus.textContent = "Couldn't cancel: " + (err.message || "unknown error"); });
  });
}

// ---------- scheduled broadcasts: owner-authorized execution ----------
// The executor is a Netlify Function that REQUIRES a verified owner idToken (it rejects
// unauthenticated calls, ordinary users, and admins). There is no server cron and no
// client direct write; the owner's own session is the trigger. While the owner is signed
// in (after opening the dashboard once) we check every ~10 minutes, exactly as the UI
// promises — and only the owner's session can ever run it.
const SCHEDULED_BROADCAST_ENDPOINT = bcApiUrl("send-scheduled-broadcasts");
let scheduledBroadcastPollTimer = null;
function runScheduledBroadcastsCheck() {
  const user = firebase.auth().currentUser;
  if (!isOwner() || !user) return Promise.resolve();
  return user.getIdToken().then((idToken) =>
    fetch(SCHEDULED_BROADCAST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    })
  ).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return; // not the owner's / not deployed / error — leave the list as-is
    if (data && data.processed) {
      ownerDashboardStatus.textContent = `Sent ${data.processed} scheduled announcement${data.processed === 1 ? "" : "s"}.`;
      if (ownerAuditRefresh) loadAuditLog();
    }
    loadScheduledBroadcasts();
  }).catch(() => { /* endpoint not deployed yet — nothing to do */ });
}
function startScheduledBroadcastPoll() {
  if (scheduledBroadcastPollTimer) return; // already polling for this session
  runScheduledBroadcastsCheck();
  scheduledBroadcastPollTimer = setInterval(runScheduledBroadcastsCheck, 10 * 60 * 1000);
}

// ---------- push notifications (native app only — no-op on website/Chrome) ----------
// Netlify function endpoint that actually sends the push. Empty until the
// serverless function is deployed; sends are silently skipped until then.
const PUSH_SEND_ENDPOINT = bcApiUrl("send-notification");
const ADMIN_BLOCK_ENDPOINT = bcApiUrl("admin-block");
const BOT_AI_ENDPOINT = bcApiUrl("bot-ai-reply");
const LINK_PREVIEW_ENDPOINT = bcApiUrl("link-preview");

function isNativeApp() {
  return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}
// Inside the Android/iOS app (Capacitor WebView) Google blocks its OAuth
// pages ("disallowed_useragent") and the WebView can't open the sign-in
// popup, so the "Continue with Google" row is hidden there via CSS
// (html.native-app #auth-google-row). Username & password still work.
if (isNativeApp()) document.documentElement.classList.add("native-app");

// ---------- chat wallpaper (works on web + native — purely local/device-side) ----------
const WALLPAPER_THEME_IDS = ["theme-1", "theme-2", "theme-3", "theme-4", "theme-5", "theme-6"];

function wallpaperStorageKey(code) { return "wallpaper_" + code; }

function getWallpaperFor(code) {
  try {
    const raw = localStorage.getItem(wallpaperStorageKey(code));
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

const WALLPAPER_THEME_BACKGROUNDS = {
  "theme-1": "linear-gradient(135deg, #2FA98C, #3E8FD1)",
  "theme-2": "linear-gradient(135deg, #1B2528, #10181B)",
  "theme-3": "linear-gradient(135deg, #7A5CFA, #3E8FD1)",
  "theme-4": "linear-gradient(135deg, #E2897D, #7A5CFA)",
  "theme-5": "linear-gradient(135deg, #2FA98C, #ECF3F1)",
  "theme-6": "repeating-linear-gradient(45deg, #10181B, #10181B 10px, #1B2528 10px, #1B2528 20px)",
};

function applyWallpaper(code) {
  const w = getWallpaperFor(code);
  messagesEl.style.backgroundImage = "";
  if (!w) return;
  if (w.type === "theme" && WALLPAPER_THEME_BACKGROUNDS[w.value]) {
    messagesEl.style.backgroundImage = WALLPAPER_THEME_BACKGROUNDS[w.value];
  } else if (w.type === "custom") {
    messagesEl.style.backgroundImage = safeCssUrl(w.value);
  }
}

function renderWallpaperGrid(code) {
  const current = getWallpaperFor(code);
  wallpaperPreview.style.backgroundImage = "";
  if (current && current.type === "theme" && WALLPAPER_THEME_BACKGROUNDS[current.value]) wallpaperPreview.style.backgroundImage = WALLPAPER_THEME_BACKGROUNDS[current.value];
  else if (current && current.type === "custom") wallpaperPreview.style.backgroundImage = safeCssUrl(current.value);
  wallpaperGrid.innerHTML = "";
  const defaultSwatch = document.createElement("div");
  defaultSwatch.className = "wallpaper-swatch theme-default" + (!current ? " selected" : "");
  defaultSwatch.title = "Default";
  defaultSwatch.addEventListener("click", () => {
    localStorage.removeItem(wallpaperStorageKey(code));
    applyWallpaper(code);
    renderWallpaperGrid(code);
  });
  wallpaperGrid.appendChild(defaultSwatch);

  WALLPAPER_THEME_IDS.forEach((themeId) => {
    const isSelected = current && current.type === "theme" && current.value === themeId;
    const swatch = document.createElement("div");
    swatch.className = "wallpaper-swatch " + themeId + (isSelected ? " selected" : "");
    swatch.addEventListener("click", () => {
      localStorage.setItem(wallpaperStorageKey(code), JSON.stringify({ type: "theme", value: themeId }));
      applyWallpaper(code);
      renderWallpaperGrid(code);
    });
    wallpaperGrid.appendChild(swatch);
  });
}

wallpaperBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  renderWallpaperGrid(activeChatCode);
  wallpaperModalBackdrop.classList.remove("hidden");
});
wallpaperCloseBtn.addEventListener("click", () => wallpaperModalBackdrop.classList.add("hidden"));
wallpaperResetBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  localStorage.removeItem(wallpaperStorageKey(activeChatCode));
  applyWallpaper(activeChatCode);
  renderWallpaperGrid(activeChatCode);
});
wallpaperUploadInput.addEventListener("change", () => {
  const file = wallpaperUploadInput.files[0];
  if (!file || !activeChatCode) return;
  resizeFitDataUrl(file, 1000, 0.6).then((dataUrl) => {
    if (dataUrl.length > 900000) { window.alert("That image is too large — try a smaller photo."); return; }
    localStorage.setItem(wallpaperStorageKey(activeChatCode), JSON.stringify({ type: "custom", value: dataUrl }));
    applyWallpaper(activeChatCode);
    renderWallpaperGrid(activeChatCode);
  });
  wallpaperUploadInput.value = "";
});

// ---------- app lock (native only — fingerprint/face unlock) ----------
const APP_LOCK_STORAGE_KEY = "appLockEnabled";

function isAppLockEnabled() { return isNativeApp() && localStorage.getItem(APP_LOCK_STORAGE_KEY) === "true"; }

function attemptAppUnlock(onSuccess) {
  if (!isAppLockEnabled()) { screenApplock.classList.add("hidden"); if (onSuccess) onSuccess(); return; }
  const NativeBiometric = window.Capacitor.Plugins.NativeBiometric;
  screenApplock.classList.remove("hidden");
  applockStatus.textContent = "Unlock with your fingerprint or face to continue.";
  if (!NativeBiometric) { screenApplock.classList.add("hidden"); if (onSuccess) onSuccess(); return; } // plugin missing — don't lock the person out
  NativeBiometric.verifyIdentity({
    reason: "Unlock BetaChat",
    title: "BetaChat is locked",
  }).then(() => {
    screenApplock.classList.add("hidden");
    if (onSuccess) onSuccess();
  }).catch(() => {
    applockStatus.textContent = "Unlock failed or cancelled. Tap below to try again.";
  });
}
applockRetryBtn.addEventListener("click", () => attemptAppUnlock(window.__appLockBootCallback));

function setupAppLockToggleUi() {
  if (!isNativeApp()) { appLockRow.classList.add("hidden"); return; }
  appLockRow.classList.remove("hidden");
  appLockToggle.checked = isAppLockEnabled();
}
appLockToggle.addEventListener("change", () => {
  const NativeBiometric = window.Capacitor.Plugins.NativeBiometric;
  if (!appLockToggle.checked) {
    localStorage.removeItem(APP_LOCK_STORAGE_KEY);
    return;
  }
  if (!NativeBiometric) {
    window.alert("Biometric unlock isn't available on this build.");
    appLockToggle.checked = false;
    return;
  }
  NativeBiometric.isAvailable().then((result) => {
    if (!result.isAvailable) {
      window.alert("No fingerprint/face unlock is set up on this device.");
      appLockToggle.checked = false;
      return;
    }
    return NativeBiometric.verifyIdentity({ reason: "Confirm to enable app lock", title: "Enable app lock" })
      .then(() => { localStorage.setItem(APP_LOCK_STORAGE_KEY, "true"); })
      .catch(() => { appLockToggle.checked = false; });
  });
});

// Android back closes the current layer first, then returns to the chat list.
if (isNativeApp() && window.Capacitor.Plugins.App) {
  window.Capacitor.Plugins.App.addListener("backButton", () => {
    const openModal = document.querySelector(".modal-backdrop:not(.hidden)");
    if (openModal) { openModal.classList.add("hidden"); return; }
    if (activeChatCode) { backBtn.click(); return; }
    window.Capacitor.Plugins.App.exitApp();
  });
}
// Re-lock whenever the app comes back from the background.
if (isNativeApp() && window.Capacitor.Plugins.App) {
  window.Capacitor.Plugins.App.addListener("appStateChange", (state) => {
    if (state.isActive) attemptAppUnlock();
  });
}

// ---------- app icon unread badge (native only) ----------
let lastAppBadge = null;   // the number we last handed to the OS (null = never set)
function updateAppBadge(count) {
  const n = Math.max(0, Number(count) || 0);
  // Several listeners re-render the chat list during one update, and each render used to
  // poke the badge again. Only speak when the number actually changed.
  if (n === lastAppBadge) return;
  lastAppBadge = n;
  // Inside the Android/iOS app: the Capacitor Badge plugin (unchanged).
  if (isNativeApp()) {
    const Badge = window.Capacitor.Plugins.Badge;
    if (!Badge) return;
    if (n > 0) Badge.set({ count: n }).catch(() => {});
    else Badge.clear().catch(() => {});
    return;
  }
  // On the web: the Badging API. Chrome/Edge show the number on the installed app's icon
  // (and on the taskbar/dock icon on desktop); Android shows it on the home-screen icon,
  // sometimes as a dot. Safari ignores it unless the site is installed. Feature-detected,
  // and every rejection is swallowed — an unsupported browser must never break the list.
  try {
    if (n > 0 && typeof navigator.setAppBadge === "function") Promise.resolve(navigator.setAppBadge(n)).catch(() => {});
    else if (n === 0 && typeof navigator.clearAppBadge === "function") Promise.resolve(navigator.clearAppBadge()).catch(() => {});
  } catch (e) { /* not supported here — nothing to do */ }
}

const PUSH_CHANNEL_ID = "betachat_messages";
let pushListenersAttached = false;
let pushRegistrationActive = false;
let lastPushToken = "";

function createPushChannel(PushNotifications) {
  if (!PushNotifications.createChannel) return;
  PushNotifications.createChannel({
    id: PUSH_CHANNEL_ID,
    name: "Messages",
    description: "New chat messages",
    importance: 5,
    visibility: 1,
    vibration: true,
  }).catch(() => {});
}

function registerForPushNotifications() {
  if (!isNativeApp()) return; // website / "Add to Home screen" version has no push token
  const PushNotifications = window.Capacitor.Plugins.PushNotifications;
  if (!PushNotifications) return;
  pushRegistrationActive = true;

  PushNotifications.requestPermissions().then((result) => {
    if (result.receive !== "granted") return;
    createPushChannel(PushNotifications);
    return PushNotifications.register();
  }).catch(() => {});

  if (pushListenersAttached) return;
  pushListenersAttached = true;

  PushNotifications.addListener("registration", (token) => {
    if (!pushRegistrationActive || !token || !token.value) return;
    lastPushToken = token.value;
    const key = myKey();
    if (!key) return;
    db.ref("profiles/" + key + "/fcmToken").set(token.value).catch(() => {});
  });

  PushNotifications.addListener("registrationError", () => {
    // Non-fatal — app keeps working without push, just silently skip.
  });

  // Tapping a notification (app already open/backgrounded) jumps straight to that chat.
  PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
    const code = action && action.notification && action.notification.data && action.notification.data.code;
    if (code) openChatWhenReady(code);
  });

  // Cold start: the app was fully closed and the notification tap is what
  // launched it. Ask the plugin for the notification that triggered launch.
  if (PushNotifications.getLaunchNotification) {
    PushNotifications.getLaunchNotification().then((result) => {
      const code = result && result.notification && result.notification.data && result.notification.data.code;
      if (code) openChatWhenReady(code);
    }).catch(() => {});
  }
}

function clearPushRegistration() {
  if (!isNativeApp()) return;
  pushRegistrationActive = false;
  const PushNotifications = window.Capacitor.Plugins.PushNotifications;
  const token = lastPushToken;
  const key = typeof myKey === "function" ? myKey() : "";
  lastPushToken = "";
  if (key && token) db.ref("profiles/" + key + "/fcmToken").remove().catch(() => {});
  if (!PushNotifications) return;
  if (PushNotifications.unregister) PushNotifications.unregister().catch(() => {});
  if (PushNotifications.removeAllDeliveredNotifications) PushNotifications.removeAllDeliveredNotifications().catch(() => {});
}

// Opens a chat by code once the app/chat-list is actually ready — handles
// the case where a notification launches the app before login/data has
// finished loading.
function openChatWhenReady(code, attemptsLeft) {
  if (attemptsLeft === undefined) attemptsLeft = 40; // ~10s at 250ms intervals
  if (username && currentGroupsCache && currentGroupsCache[code]) {
    openChat(code);
    return;
  }
  if (attemptsLeft <= 0) return;
  setTimeout(() => openChatWhenReady(code, attemptsLeft - 1), 250);
}

// Called after a message is saved, to ask the server to push a notification
// to the other participant(s). Fails silently if the endpoint isn't set up
// yet, or if this is the website/Chrome version (no server round-trip needed
// there since Firebase's live listener already updates the UI instantly).
function triggerPushNotification(code, senderName, text) {
  if (!PUSH_SEND_ENDPOINT) return;
  const user = firebase.auth().currentUser;
  if (!user) return; // signed out mid-send — nothing to notify with
  user.getIdToken().then((idToken) => fetch(PUSH_SEND_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, code, senderName, text: (text || "").slice(0, 120) }),
  })).catch(() => {
    // Notification delivery is best-effort — never block or break the chat UI.
  });
}

logoutBtn.addEventListener("click", () => {
  hadAuthenticatedSession = false;
  clearPushRegistration();
  goOffline();
  firebase.auth().signOut();
});
// best-effort: catch plain tab/browser closes too (not fully reliable, but
// Firebase's onDisconnect already covers that case server-side; this just
// makes the local state flip a little faster when it does work)
window.addEventListener("beforeunload", () => {
  if (presenceRef) presenceRef.set({ state: "offline", last_changed: firebase.database.ServerValue.TIMESTAMP });
});

// ---------- connectivity, session & graceful recovery ----------
let outgoingMessage = false;
// Messages written while offline — or while another send was still in flight — wait here,
// each with the chat it belongs to. The slot this replaces held the message body alone, so
// the retry posted it into whatever chat happened to be open when the signal came back, and
// a second message written offline silently replaced the first. Both were ways for a
// person's words to end up somewhere they did not put them.
const outgoingQueue = [];      // [{ code, msg, key, dedupeOn, draftSnapshot }] — oldest first
const failedOutgoing = [];     // retryable sends, including the draft revision each one consumed
function queueOutgoing(code, entry) {
  const tail = outgoingQueue[outgoingQueue.length - 1];
  // Tapping send twice on the same text is one message: online the first tap clears the box,
  // so the second does nothing. Offline the box is kept (so the text survives a closed app),
  // which would otherwise queue the same words twice.
  if (tail && tail.code === code && JSON.stringify(tail.dedupeOn) === JSON.stringify(entry.dedupeOn)) return;
  outgoingQueue.push(entry);
}
function drainOutgoingQueue() {
  if (!navigator.onLine || outgoingMessage || !outgoingQueue.length) return;
  const next = outgoingQueue.shift();
  pushMessage(undefined, next.code, next);     // .finally() calls back here for the next one
}
function setSendStatus(kind, text) {
  if (!sendStatus) return;
  const className = "send-status" + (kind ? " " + kind : "");
  if (sendStatus.className !== className) sendStatus.className = className;
  // Keep the single-line slot in flow so Sending / Sent / idle never resize the chat.
  sendStatus.style.visibility = text ? "" : "hidden";
  const statusText = document.getElementById("send-status-text");
  const target = statusText || sendStatus;
  if (target.textContent !== (text || "")) target.textContent = text || "";
}
function updateConnectionUi() {
  const online = navigator.onLine;
  // The banner carries the only Retry button, and a message the server refused is exactly
  // when one is needed — so it stays up when something is waiting, not only when the phone
  // is offline. ("Message not sent. Tap Retry" while the banner is hidden was advice with
  // nothing to tap.)
  const waitingCount = failedOutgoing.length + outgoingQueue.length;
  const waiting = waitingCount > 0;
  connectionBanner.classList.toggle("hidden", online && !waiting);
  if (!online) {
    connectionBannerText.textContent = "You’re offline. Messages will send when you reconnect.";
    connectionBannerIcon.textContent = "◌";
  } else if (waiting) {
    connectionBannerText.textContent = waitingCount > 1 ? waitingCount + " messages haven’t been sent yet." : "A message hasn’t been sent yet.";
    connectionBannerIcon.textContent = "!";
  }
}
window.addEventListener("online", () => {
  updateConnectionUi();
  // The banner promises "Messages will send when you reconnect" — keep that promise
  // instead of waiting for the person to notice a Retry button.
  if (failedOutgoing.length) outgoingQueue.unshift(...failedOutgoing.splice(0));
  if (outgoingQueue.length) {
    setSendStatus("sending", outgoingQueue.length === 1 ? "Back online — sending your message…" : "Back online — sending " + outgoingQueue.length + " messages…");
    drainOutgoingQueue();
    return;
  }
  setSendStatus("success", "Back online");
  setTimeout(() => setSendStatus("", ""), 1800);
});
window.addEventListener("offline", updateConnectionUi);
connectionRetryBtn.addEventListener("click", () => {
  if (navigator.onLine) {
    if (failedOutgoing.length) outgoingQueue.unshift(...failedOutgoing.splice(0));
    if (outgoingQueue.length) { setSendStatus("sending", "Sending…"); drainOutgoingQueue(); }
  }
  updateConnectionUi();
});
updateConnectionUi();

// ---------- theme toggle ----------
const themeToggleIcon = el("theme-toggle-icon");
function updateNativeBars() {
  if (!isNativeApp()) return;
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const party = document.documentElement.getAttribute("data-skin") === "birthday";
  const bar = dark ? (party ? "#1a1026" : "#0b1517") : (party ? "#fff3f9" : "#f2f7f5");
  const plugins = window.Capacitor.Plugins || {};
  if (plugins.StatusBar) {
    plugins.StatusBar.setBackgroundColor({ color: bar }).catch(() => {});
    plugins.StatusBar.setStyle({ style: dark ? "DARK" : "LIGHT" }).catch(() => {});
  }
  if (plugins.NavigationBar) plugins.NavigationBar.setColor({ color: dark ? bar : "#ffffff" }).catch(() => {});
}
function updateThemeBtn() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  themeToggleIcon.textContent = isDark ? "☀️" : "🌙";
  updateNativeBars();
}
updateThemeBtn();

// ---------- Birthday theme (skin) + confetti ----------
const birthdayToggleBtn = el("birthday-toggle-btn");
const birthdayToggleStatus = el("birthday-toggle-status");
const CONFETTI_COLORS = ["#ff4f9a", "#ffb347", "#ffe74c", "#7be0a4", "#6fb7ff", "#c77dff", "#ff6b6b"];
let lastConfettiAt = 0;
function reducedMotion() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
function confettiBurst(count) {
  if (reducedMotion()) return;
  const now = Date.now();
  if (now - lastConfettiAt < 1500) return; // never stack bursts
  lastConfettiAt = now;
  let layer = document.getElementById("confetti-layer");
  if (!layer) { layer = document.createElement("div"); layer.id = "confetti-layer"; layer.setAttribute("aria-hidden", "true"); document.body.appendChild(layer); }
  const n = Math.min(count || 70, 120);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const piece = document.createElement("i");
    const size = 6 + Math.random() * 7;
    piece.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size * (Math.random() < .5 ? 1 : .45)}px;background:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]};animation-duration:${2.4 + Math.random() * 1.8}s;animation-delay:${Math.random() * .6}s;--drift:${(Math.random() * 160 - 80).toFixed(0)}px;--spin:${(Math.random() * 720 - 360).toFixed(0)}deg;border-radius:${Math.random() < .3 ? "50%" : "2px"}`;
    frag.appendChild(piece);
  }
  layer.appendChild(frag);
  setTimeout(() => { if (layer.childElementCount <= n) layer.remove(); else Array.from(layer.children).slice(0, n).forEach((c) => c.remove()); }, 5000);
}
function birthdayOn() { return document.documentElement.getAttribute("data-skin") === "birthday"; }

// ---- the owner's say: birthdayTheme/ in the database ----
//   mode: "off" (each user decides) | "everyone" | "selected" (users/{key}: true)
//   allowOptOut: when true a user may still switch it off in their own Settings
// A user's own choice lives in localStorage "betachat-skin": "birthday" | "none" | unset.
let birthdayPolicy = { mode: "off", allowOptOut: false, users: {}, updatedAt: 0 };
function normalizeBirthdayPolicy(v) {
  v = v && typeof v === "object" ? v : {};
  const mode = ["off", "everyone", "selected"].includes(v.mode) ? v.mode : "off";
  const users = (v.users && typeof v.users === "object") ? v.users : {};
  return { mode, allowOptOut: v.allowOptOut === true, users, updatedAt: Number(v.updatedAt) || 0 };
}
function birthdayForcedFor(key) {
  return birthdayPolicy.mode === "everyone" || (birthdayPolicy.mode === "selected" && !!birthdayPolicy.users[key]);
}
function birthdayOwnerSaysOn() { return !!username && birthdayForcedFor(myKey()); }
// ---- 🎂 Birthday on autopilot: profiles/{key}/birthday = "MM-DD" (set in Edit profile) ----
function todayKey() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function todayMMDD() { return todayKey().slice(5); }
function isLeapYear(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
function daysInMonth(m) { return [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] || 31; }
function birthdayOf(key) { const p = profilesCache[key]; return (p && typeof p.birthday === "string" && /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(p.birthday)) ? p.birthday : ""; }
function isBirthdayToday(key) {
  const b = birthdayOf(key);
  if (!b) return false;
  const t = todayMMDD();
  if (b === t) return true;
  return b === "02-29" && t === "02-28" && !isLeapYear(new Date().getFullYear()); // Feb 29 babies celebrate on the 28th
}
function isMyBirthdayToday() { return !!username && isBirthdayToday(myKey()); }
function birthdayHeaderSuffix(g) {
  if (!g || !g.isDirect || g.isBotChat) return "";
  const k = otherMemberKeys(g)[0];
  return k && isBirthdayToday(k) ? ' <span class="chat-meta-bday">· 🎂 birthday today</span>' : "";
}
function birthdayShouldBeOn() {
  if (birthdayOwnerSaysOn()) return !(birthdayPolicy.allowOptOut && safeStorageGet("betachat-skin") === "none");
  if (safeStorageGet("betachat-skin") === "birthday") return true;
  if (isMyBirthdayToday()) return safeStorageGet("betachat-skin-bday-skip") !== todayKey(); // on for your own birthday unless you switched it off today
  return false;
}
function applyBirthdayPolicy() {
  const wasOn = birthdayOn();
  const on = birthdayShouldBeOn() && !loveGiftForMe();   // a Love surprise outranks the birthday skin
  // Birthday always wins over a festive skin (Eid/Pohela Boishakh/Victory Day/Winter) —
  // it's personal and rare, so it shouldn't get quietly overridden by a site-wide skin.
  if (on) document.documentElement.setAttribute("data-skin", "birthday");
  else applyFestiveSkin();
  applyAccentColor(); // a personal accent colour only shows when no skin (birthday/festive) is active
  // remembered so the next page load paints the right skin before the database answers
  localStorage.setItem("betachat-skin-owner", on && birthdayOwnerSaysOn() ? "on" : "off");
  if (on && isMyBirthdayToday()) localStorage.setItem("betachat-skin-auto", todayKey()); else localStorage.removeItem("betachat-skin-auto");
  updateBirthdayBtn();
  // your own birthday: one greeting per day per device
  if (on && isMyBirthdayToday() && !birthdayOwnerSaysOn() && safeStorageGet("betachat-bday-greeted-day") !== todayKey()) {
    localStorage.setItem("betachat-bday-greeted-day", todayKey());
    showToast(`🎂 Happy birthday, ${profileFor(myKey(), username).name}! Your theme is on for your special day 🎉`);
    confettiBurst(120);
  }
  // a little surprise the first time the owner's setting switches it on for this person
  if (on && birthdayOwnerSaysOn()) {
    const stamp = String(birthdayPolicy.updatedAt || 0);
    if (sessionStorage.getItem("betachat-bday-greeted") !== stamp) {
      sessionStorage.setItem("betachat-bday-greeted", stamp);
      if (!wasOn || birthdayPolicy.updatedAt > Date.now() - 60000) {
        showToast(birthdayPolicy.mode === "everyone" ? "🎂 The owner switched on the Birthday theme for everyone!" : "🎂 Surprise! The owner switched on the Birthday theme for you!");
        confettiBurst(100);
      }
    }
  }
  // Last, so no renderer above can undo it: the Birthday writer owns the chat-list
  // empty icon, the theme toggle owns its own, and Love mode outranks both while a
  // gift is active. Anything still showing a non-heart icon keeps it (see LOVE_ICONS).
  syncLoveIcons(activeFestiveSkin() === "love");
}
function updateBirthdayBtn() {
  if (!birthdayToggleBtn) return;
  const on = birthdayOn();
  const byOwner = on && birthdayOwnerSaysOn();
  const byBirthday = on && !byOwner && isMyBirthdayToday() && safeStorageGet("betachat-skin") !== "birthday";
  birthdayToggleStatus.textContent = !on ? "Off" : byOwner ? (birthdayPolicy.mode === "everyone" ? "On · everyone" : "On · by owner") : byBirthday ? "On · your birthday 🎂" : "On";
  birthdayToggleBtn.setAttribute("aria-pressed", on ? "true" : "false");
  birthdayToggleBtn.title = byOwner && !birthdayPolicy.allowOptOut ? "Switched on by the owner" : "Birthday theme";
  const emptyIcon = document.querySelector("#empty-state .empty-icon");
  if (emptyIcon) emptyIcon.textContent = on ? "🎂" : "💬";
  updateNativeBars();
}
function setBirthdayTheme(on, silent) {
  if (!on && birthdayOwnerSaysOn() && !birthdayPolicy.allowOptOut) {
    showToast(isOwner() ? "🎂 You switched the Birthday theme on for users — change that in the Owner dashboard."
      : birthdayPolicy.mode === "everyone" ? "🎂 The owner has switched the Birthday theme on for everyone right now."
      : "🎂 The owner has switched the Birthday theme on for you — enjoy it!");
    return;
  }
  localStorage.setItem("betachat-skin", on ? "birthday" : "none");
  if (isMyBirthdayToday()) { if (on) localStorage.removeItem("betachat-skin-bday-skip"); else localStorage.setItem("betachat-skin-bday-skip", todayKey()); }
  applyBirthdayPolicy();
  if (silent) return;
  if (on) { showToast("🎉 Birthday theme on — let's celebrate!"); confettiBurst(90); }
  else showToast("Birthday theme off");
}
updateBirthdayBtn();
if (birthdayToggleBtn) birthdayToggleBtn.addEventListener("click", () => setBirthdayTheme(!birthdayOn()));

// ---- owner controls (Owner dashboard → "Birthday theme for users", and Manage users rows) ----
const bdayAdmin = el("bday-admin"), bdayAdminSummary = el("bday-admin-summary"), bdaySelectedWrap = el("bday-selected-wrap"),
  bdayChips = el("bday-chips"), bdayAddInput = el("bday-add-input"), bdayAddBtn = el("bday-add-btn"), bdayUserOptions = el("bday-user-options"),
  bdayAllowOptOut = el("bday-allow-optout"), bdayAdminStatus = el("bday-admin-status");
function bdayDisplayName(key) {
  const n = allUsernamesCache[key];
  if (typeof n === "string" && n.trim()) return n;
  const prof = profileFor(key, key);
  return (prof && prof.name) || key;
}
function saveBirthdayPolicy(patch, auditAction, auditDetail, auditExtra) {
  if (!isOwner()) return Promise.resolve();
  const update = Object.assign({}, patch, { updatedAt: firebase.database.ServerValue.TIMESTAMP, updatedBy: myKey() });
  if (bdayAdminStatus) bdayAdminStatus.textContent = "";
  return db.ref("birthdayTheme").update(update).then(() => {
    if (auditAction) logAudit(auditAction, auditDetail || "", auditExtra).then(loadAuditLog);
    return true;
  }).catch((e) => {
    const msg = "Couldn't save the Birthday theme setting" + (e && e.message ? " (" + e.message + ")" : "") + ". Are the latest database rules published?";
    if (bdayAdminStatus) bdayAdminStatus.textContent = msg; else showToast(msg);
    return false;
  });
}
function setBirthdayMode(mode) {
  const label = mode === "everyone" ? "everyone" : mode === "selected" ? "selected users" : "off";
  return saveBirthdayPolicy({ mode }, "Birthday theme changed", "", { category: "appearance", meta: { Scope: label } }).then((ok) => {
    if (!ok) return;
    showToast(mode === "off" ? "Birthday theme: back to each user's own choice" : mode === "everyone" ? "🎂 Birthday theme is now on for everyone!" : "🎂 Birthday theme: on for the selected users");
  });
}
function birthdayGiftMessage(name) { return `🎂🎈 Surprise, ${name}! The owner has switched on the Birthday theme for you — enjoy the celebration! 🎉`; }
function setBirthdayUser(key, on, name) {
  const patch = { ["users/" + key]: on ? true : null };
  if (on && birthdayPolicy.mode === "off") patch.mode = "selected"; // "on for carol" while everything is off means: selected users
  return saveBirthdayPolicy(patch, on ? "Birthday theme switched on for a user" : "Birthday theme switched off for a user", "", { category: "appearance", meta: { User: name || key } }).then((ok) => {
    if (!ok) return;
    const shown = name || bdayDisplayName(key);
    showToast(on ? `🎂 Birthday theme on for ${shown}` : `Birthday theme off for ${shown}`);
    if (on && key !== myKey()) sendAutoMessageTo(key, shown, birthdayGiftMessage(shown));
  });
}
function loadBirthdayAdmin() {
  if (!isOwner() || !bdayAdmin) return;
  renderBirthdayAdmin();
  db.ref("usernames").once("value").then((snap) => { allUsernamesCache = snap.val() || {}; renderBirthdayAdmin(); }).catch(() => {});
}
function renderBirthdayAdmin() {
  if (!bdayAdmin || !username || !isOwner()) return;
  const pol = birthdayPolicy;
  const keys = Object.keys(pol.users || {}).sort();
  bdayAdmin.querySelectorAll(".bday-mode-btn").forEach((b) => b.setAttribute("aria-checked", b.dataset.bdayMode === pol.mode ? "true" : "false"));
  bdaySelectedWrap.classList.toggle("hidden", pol.mode !== "selected");
  bdayAllowOptOut.checked = !!pol.allowOptOut;
  bdayAdminSummary.textContent = pol.mode === "everyone" ? "On for everyone" : pol.mode === "selected" ? `On for ${keys.length} user${keys.length === 1 ? "" : "s"}` : "Off — each user decides";
  bdayChips.innerHTML = "";
  if (!keys.length) {
    const empty = document.createElement("span"); empty.className = "bday-chips-empty";
    empty.textContent = "No one yet — add a username below, or use “🎂 Birthday theme on” next to a user in Manage users.";
    bdayChips.appendChild(empty);
  }
  keys.forEach((key) => {
    const shown = bdayDisplayName(key);
    const chip = document.createElement("span"); chip.className = "bday-chip";
    chip.appendChild(document.createTextNode(shown));
    const x = document.createElement("button"); x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "Remove " + shown);
    x.addEventListener("click", () => setBirthdayUser(key, false, shown));
    chip.appendChild(x); bdayChips.appendChild(chip);
  });
  bdayUserOptions.innerHTML = "";
  Object.keys(allUsernamesCache).filter((k) => !pol.users[k]).sort().slice(0, 300).forEach((k) => {
    const o = document.createElement("option"); o.value = bdayDisplayName(k); bdayUserOptions.appendChild(o);
  });
}
function addBirthdayUserFromInput() {
  const raw = bdayAddInput.value.trim();
  if (!raw) return;
  const key = keyFor(raw);
  const finish = (exists) => {
    if (!exists) { bdayAdminStatus.textContent = `No user called “${raw}”.`; return; }
    bdayAdminStatus.textContent = ""; bdayAddInput.value = "";
    setBirthdayUser(key, true, bdayDisplayName(key));
  };
  if (Object.prototype.hasOwnProperty.call(allUsernamesCache, key)) finish(true);
  else db.ref("usernames/" + key).once("value").then((snap) => { if (snap.exists()) allUsernamesCache[key] = snap.val(); finish(snap.exists()); }).catch(() => finish(false));
}
if (bdayAdmin) {
  bdayAdmin.querySelectorAll(".bday-mode-btn").forEach((b) => b.addEventListener("click", () => { if (b.dataset.bdayMode !== birthdayPolicy.mode) setBirthdayMode(b.dataset.bdayMode); }));
  bdayAllowOptOut.addEventListener("change", () => saveBirthdayPolicy({ allowOptOut: bdayAllowOptOut.checked }, (bdayAllowOptOut.checked ? "Birthday theme opt-out allowed" : "Birthday theme opt-out removed"), "", { category: "appearance" }, bdayAllowOptOut.checked ? "birthday theme: users may switch it off" : "birthday theme: users can't switch it off"));
  bdayAddBtn.addEventListener("click", addBirthdayUserFromInput);
  bdayAddInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addBirthdayUserFromInput(); } });
}

// ---------- Festive skins (Eid / Pohela Boishakh / Victory Day / Winter) ----------
// Same owner "everyone / selected users" switch as the Birthday theme (see above), just
// without a personal per-user auto-trigger date — the owner picks which one is live.
// A user can still pick one for themselves in Settings when the owner hasn't forced one
// (or has, but allowed opting out). Birthday always takes priority when it's on.
const FESTIVE_SKINS = {
  eid: { emoji: "🌙", name: "Eid" },
  // The two Eids move with the lunar calendar and land weeks apart, so they get their
  // own skins (indigo & gold vs green & gold) rather than one shared "Eid" look.
  "eid-adha": { emoji: "🐐", name: "Eid-ul-Adha" },
  "pohela-falgun": { emoji: "🌼", name: "Pohela Falgun" },
  "language-day": { emoji: "🕊️", name: "Language Day" },
  "independence-day": { emoji: "🇧🇩", name: "Independence Day" },
  "pohela-boishakh": { emoji: "🪅", name: "Pohela Boishakh" },
  "victory-day": { emoji: "🎖️", name: "Victory Day" },
  winter: { emoji: "❄️", name: "Winter" },
  // Not a festival: the one skin an owner can send to a single person as a
  // surprise (loveGift/ below). It behaves like the others everywhere else.
  love: { emoji: "💗", name: "Love" },
  // v58: modern, non-festive themes anyone can pick (each also has its own send-sound).
  neon: { emoji: "⚡", name: "Neon" },
  glass: { emoji: "🫧", name: "Glass" },
  midnight: { emoji: "🌌", name: "Midnight" },
};
// Ekushey (21 February) is observed quietly, so its skin gets the theme without the
// confetti shower. Remove a name from this list to let that skin celebrate like the
// others — nothing else changes.
const QUIET_SKINS = ["language-day"];
function confettiOnForSkin(skin) { return !QUIET_SKINS.includes(skin); }
const FESTIVE_SKIN_NAMES = Object.keys(FESTIVE_SKINS);
const festiveSkinToggleBtn = el("festive-skin-toggle-btn"), festiveSkinStatus = el("festive-skin-toggle-status");
const festiveModalBackdrop = el("modal-festive-skin-backdrop"), festiveModalCloseBtn = el("festive-skin-close-btn"), festiveModalList = el("festive-skin-list");

// ---- the owner's say: festiveSkin/ in the database ----
//   skin: "" | "eid" | "eid-adha" | "pohela-falgun" | "language-day" | "independence-day" | "pohela-boishakh" | "victory-day" | "winter" — which one is live
//   mode: "off" (each user decides) | "everyone" | "selected" (users/{key}: true)
//   allowOptOut: when true a user may still pick a different one (or none) for themselves
let festiveSkinPolicy = { skin: "", mode: "off", allowOptOut: false, users: {}, updatedAt: 0 };
function normalizeFestiveSkinPolicy(v) {
  v = v && typeof v === "object" ? v : {};
  const mode = ["off", "everyone", "selected"].includes(v.mode) ? v.mode : "off";
  const skin = FESTIVE_SKIN_NAMES.includes(v.skin) ? v.skin : "";
  const users = (v.users && typeof v.users === "object") ? v.users : {};
  return { mode, skin, allowOptOut: v.allowOptOut === true, users, updatedAt: Number(v.updatedAt) || 0 };
}
function festiveForcedFor(key) {
  return festiveSkinPolicy.mode === "everyone" || (festiveSkinPolicy.mode === "selected" && !!festiveSkinPolicy.users[key]);
}
function festiveOwnerSaysOn() { return !!username && !!festiveSkinPolicy.skin && festiveForcedFor(myKey()); }
function activeFestiveSkin() { const s = document.documentElement.getAttribute("data-skin"); return FESTIVE_SKIN_NAMES.includes(s) ? s : ""; }
// Called from applyBirthdayPolicy() whenever the Birthday theme itself is off.
// ---------- 💗 Love surprise (Owner dashboard → Appearance → "Love surprise") ----------
//   loveGift/{userKey}: {
//     skin: "love", note, fromName, anonymous, sentAt, expiresAt (0 = until the owner ends it),
//     openedAt (0 until the recipient has seen the reveal), offAt (set if they say no thanks)
//   }
// Read by that one recipient and by the owner; written by the owner. The recipient may
// stamp openedAt/offAt on their own row and nothing else (see the love-gift rules patch).
let loveGiftCache = {};                 // owner's view: every gift, keyed by user key
let myLoveGift = null;                  // the recipient's own row
function loveGiftActive(g, now) {
  if (!g || typeof g !== "object") return false;
  if (g.offAt) return false;                                  // they turned it down / switched it off
  if (g.expiresAt && Number(g.expiresAt) <= (now || Date.now())) return false;   // the surprise ran out
  return true;
}
function loveGiftForMe() { return loveGiftActive(myLoveGift) ? myLoveGift : null; }

// ---------- 💗 Love mode: the icons themselves ----------
// The skin repaints the app; this changes what you actually look at. It is a
// curated map rather than a blanket find-and-replace, because some emoji ARE the
// meaning: the skin pickers (each skin's own face), flags, reaction pills and the
// moderation flag are all left exactly as they are. Everything else an owner or a
// member sees as an icon becomes a heart of some kind.
//
// Reversible by construction: the original character is remembered on the element
// itself, and syncLoveIcons(false) puts every one of them back byte for byte.
const LOVE_ICONS = {
  // talking → letters
  "💬": "💌", "💭": "💌", "✉️": "💌", "📨": "💌", "📣": "💌", "📌": "💌", "↑": "💌",
  // people, places, the everyday buttons → a heart
  "📊": "💗", "📋": "💗", "🛡️": "💗", "🔔": "💗", "🔕": "💗", "👤": "💗", "✏️": "💗",
  "🔍": "💗", "🧹": "💗", "🚪": "💗", "⎋": "💗", "➕": "💗", "🔗": "💗", "🌐": "💗",
  "📱": "💗", "📲": "💗", "🔒": "💗", "🏠": "💗", "☰": "💗", "🔳": "💗", "⏱": "💗",
  "⚙️": "💞", "👥": "💏", "CLOCK": "x",
  // light and dark
  "☀️": "🤍", "🌙": "💗",
  // a bit of colour where it means something
  "🎨": "💐", "🖼️": "🌹", "📷": "🌹",
  "🗄️": "🎁", "📁": "🎁",
  "🤖": "😍", "🎂": "💝", "🎉": "💖", "⭐": "💖",
  // a sad heart reads as "something is wrong here" — reports and breakups
  "⚑": "💔", "💔": "💔",
};
delete LOVE_ICONS.CLOCK;
// Where an icon may be swapped. Deliberately a list of known icon containers, not
// "every element with an emoji" — a stray swap inside a message body or a username
// would be rewriting somebody's words.
const LOVE_ICON_SELECTORS = ".chat-settings-row-icon, .owner-tab-icon, .empty-icon, .pinned-icon, .admin-tile-icon, #send-btn";
const LOVE_ICON_SKIP = ".skin-pick-btn, .festive-skin-choose-btn, .skin-pick-emoji, .reactions-row, .botpersona-emoji-btn, #owner-permission-matrix";
// While Love mode is on, watch the page. The app's own writers repaint icons as you
// use it — the light/dark row, the Birthday writer's chat-list icon, an empty state
// rebuilt after a render — and each repaint would otherwise leave one raw emoji
// sitting in the middle of a heart-dressed screen until the next policy apply, which
// can be minutes away. Ignore unrelated text edits (including the live draft counter),
// debounce real icon changes, and stay alive only while the gift is active.
let loveIconObserver = null, loveIconTimer = 0;
function manageLoveIconObserver(on) {
  if (!window.MutationObserver || !document.body) return;
  if (on) {
    if (loveIconObserver) return;
    loveIconObserver = new MutationObserver((records) => {
      const touchesLoveIcon = records.some((record) => {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (target && (target.matches(LOVE_ICON_SELECTORS) || target.closest(LOVE_ICON_SELECTORS))) return true;
        if (record.type !== "childList") return false;
        return Array.prototype.some.call(record.addedNodes, hasLoveIcon)
          || Array.prototype.some.call(record.removedNodes, hasLoveIcon);
      });
      if (!touchesLoveIcon) return;
      clearTimeout(loveIconTimer);
      loveIconTimer = setTimeout(() => {
        if (activeFestiveSkin() !== "love") return;   // the gift ended; the observer goes with it
        syncLoveIcons(true);
      }, 200);
    });
    loveIconObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  } else if (loveIconObserver) {
    clearTimeout(loveIconTimer);
    loveIconObserver.disconnect();
    loveIconObserver = null;
  }
}
function hasLoveIcon(node) {
  return node.nodeType === 1
    && (node.matches(LOVE_ICON_SELECTORS) || !!node.querySelector(LOVE_ICON_SELECTORS));
}
function syncLoveIcons(on) {
  manageLoveIconObserver(on);
  let restored = 0;
  const nodes = document.querySelectorAll(LOVE_ICON_SELECTORS);
  Array.prototype.forEach.call(nodes, (el) => {
    if (el.closest(LOVE_ICON_SKIP)) return;
    const current = el.textContent.trim();
    const orig = el.getAttribute("data-love-orig");
    if (on) {
      if (orig === null) {
        const swap = LOVE_ICONS[current];
        if (!swap) return;                             // not one we touch
        el.setAttribute("data-love-orig", current);
        el.textContent = swap;
        return;
      }
      // Already dressed — but another renderer may have repainted it since (the
      // Birthday writer owns the chat-list icon, the theme row rewrites its own when
      // you switch light/dark), so map whatever it shows NOW and remember THAT as the
      // original: when the gift ends this slot goes back to the app's latest value,
      // not to the one it happened to have when the gift arrived. Idempotent — a
      // heart is not a key of the map, so an already-dressed icon is left alone.
      const want = LOVE_ICONS[current];
      if (want && current !== want) { el.setAttribute("data-love-orig", current); el.textContent = want; }
    } else if (orig !== null) {
      // Put back exactly what was there before — but only while the element is still
      // showing OUR swap. If another writer repainted it during the gift (you flipped
      // light/dark, the Birthday writer took the chat-list icon), that newer value is
      // the truth and is left alone rather than being overwritten with a stale one.
      const swap = LOVE_ICONS[orig];
      if (!swap || current === swap) el.textContent = orig;
      el.removeAttribute("data-love-orig");
      restored++;
    }
  });
  // Only when something actually came off, and only then: ask the app's own painters
  // to re-assert, so the two slots they own show the app's state NOW rather than the
  // state they had when the gift arrived (the theme row flips with light/dark, the
  // chat-list icon flips with the Birthday skin). A normal page load restores
  // nothing and so touches nothing.
  if (!on && restored) {
    if (typeof updateThemeBtn === "function") updateThemeBtn();
    if (typeof updateBirthdayBtn === "function") updateBirthdayBtn();
  }
}
function giftsActiveList() {
  const now = Date.now();
  return Object.keys(loveGiftCache).filter((k) => loveGiftActive(loveGiftCache[k], now)).sort();
}

function applyFestiveSkin() {
  const prev = activeFestiveSkin();
  // A Love gift is addressed to one person, so it outranks every site-wide skin
  // (birthday included — see applyBirthdayPolicy, which checks this first).
  if (loveGiftForMe()) {
    if (prev !== "love") {
      document.documentElement.setAttribute("data-skin", "love");
      const stamp = String(myLoveGift.sentAt || 0);
      if (sessionStorage.getItem("betachat-love-greeted") !== stamp) {
        sessionStorage.setItem("betachat-love-greeted", stamp);
        if (!myLoveGift.openedAt) openLoveReveal();      // the surprise moment
        else showToast("💗 Love mode is on for you");
      }
    }
    if (confettiOnForSkin("love")) confettiBurst(80);
    syncLoveIcons(true);
    updateFestiveSkinBtn();
    return;
  }
  const minePick = safeStorageGet("betachat-festive-skin"); // "", "none", or a skin name
  const ownerOn = festiveOwnerSaysOn();
  const optedOut = ownerOn && festiveSkinPolicy.allowOptOut && minePick && minePick !== festiveSkinPolicy.skin;
  const forced = ownerOn && !optedOut ? festiveSkinPolicy.skin : "";
  // 💗 Her sweetheart theme outranks a site-wide festive skin: it is personal, it is
  // hers, and she never asked to be repainted. It does NOT outrank her own birthday,
  // and her own "off" switch always wins (sweetheartThemeWanted checks that).
  if (sweetheartThemeWanted()) {
    if (activeFestiveSkin() !== "love") document.documentElement.setAttribute("data-skin", "love");
    localStorage.setItem("betachat-festive-skin-owner", forced || "");
    syncLoveIcons(true);
    updateFestiveSkinBtn();
    return;
  }
  // 💗 Love is not a member's to pick. Only an owner switches it on — for themselves from
  // their picker, for everyone/a person from the Owner dashboard — or sends it as the
  // surprise (that path is loveGiftForMe() above and never reaches here). A "love" stored
  // in a member's browser from before this rule existed is dropped, not honoured.
  const mineUsable = FESTIVE_SKIN_NAMES.includes(minePick) && (minePick !== "love" || isOwner());
  if (minePick === "love" && !isOwner()) { try { localStorage.setItem("betachat-festive-skin", "none"); } catch (e) {} }
  const mine = !forced && mineUsable ? minePick : "";
  const skin = forced || mine;
  if (skin) document.documentElement.setAttribute("data-skin", skin); else document.documentElement.removeAttribute("data-skin");
  // remembered so the next page load paints the right skin before the database answers
  localStorage.setItem("betachat-festive-skin-owner", forced || "");
  updateFestiveSkinBtn();
  if (skin && forced && skin !== prev) {
    const stamp = String(festiveSkinPolicy.updatedAt || 0);
    if (sessionStorage.getItem("betachat-festive-greeted") !== stamp) {
      sessionStorage.setItem("betachat-festive-greeted", stamp);
      const info = FESTIVE_SKINS[skin];
      showToast(festiveSkinPolicy.mode === "everyone" ? `${info.emoji} The owner switched on the ${info.name} theme for everyone!` : `${info.emoji} Surprise! The owner switched on the ${info.name} theme for you!`);
      if (confettiOnForSkin(skin)) confettiBurst(100);
    }
  }
}
function updateFestiveSkinBtn() {
  if (!festiveSkinToggleBtn) return;
  const skin = activeFestiveSkin();
  const byOwner = !!skin && festiveOwnerSaysOn() && skin === festiveSkinPolicy.skin;
  festiveSkinStatus.textContent = !skin ? "Off" : `${FESTIVE_SKINS[skin].emoji} ${FESTIVE_SKINS[skin].name}` + (byOwner ? (festiveSkinPolicy.mode === "everyone" ? " · everyone" : " · by owner") : "");
  renderFestivePickerList();
}
// ---- 💗 her automatic Love theme ----
// When the owner names her as his wife, the Love theme should already be on the
// first time she opens the app — no switch to find, no label to read. It is her
// theme though, so her own "off" always wins and is remembered.
const SWEETHEART_SKIN_KEY = "betachat-sweetheart-skin";     // "off" = she declined
const SWEETHEART_SEEN_KEY = "betachat-sweetheart-seen";     // <ownerKey> she said okay to
const SWEETHEART_MOMENT_KEY = "betachat-sweetheart-moment"; // <ownerKey> she has been greeted

function sweetheartThemeDeclined() {
  return safeStorageGet(SWEETHEART_SKIN_KEY) === "off";
}
function sweetheartThemeWanted() {
  return !!partnerTaggedBy(myKey()) && !sweetheartThemeDeclined();
}
// Applied before the first paint (and after sign-in) so she never sees a mint flash.
function applySweetheartThemeEarly() {
  if (!sweetheartThemeWanted()) return;
  if (document.documentElement.getAttribute("data-skin") === "love") return;
  if (document.documentElement.getAttribute("data-skin") === "birthday") return; // her birthday still wins
  document.documentElement.setAttribute("data-skin", "love");
}
function acceptSweetheartTheme() {
  try {
    localStorage.removeItem(SWEETHEART_SKIN_KEY);
    localStorage.setItem("betachat-festive-skin", "love");
  } catch (_) {}
  applySweetheartThemeEarly();
  syncLoveIcons(true);
  updateFestiveSkinBtn();
}
function declineSweetheartTheme() {
  try {
    localStorage.setItem(SWEETHEART_SKIN_KEY, "off");
    const mine = safeStorageGet("betachat-festive-skin");
    if (mine === "love") localStorage.setItem("betachat-festive-skin", "none");
  } catch (_) {}
  if (document.documentElement.getAttribute("data-skin") === "love") {
    document.documentElement.removeAttribute("data-skin");
  }
  syncLoveIcons(false);
  updateFestiveSkinBtn();
}

function setFestiveSkin(pick) { // pick: "" for none, or one of FESTIVE_SKIN_NAMES
  // 💗 Love cannot be chosen by a member. The button is hidden from them, and this is the
  // belt-and-braces behind it for anything that reaches the function anyway (an old shell,
  // the console, a stale button already painted before the role was known).
  if (pick === "love" && !isOwner()) {
    showToast("💗 Love mode is the owner's to send — it will come to you as a surprise.");
    return;
  }
  // Turning Love off from the picker == saying no to the gift: remember it, so the
  // next load does not put the skin straight back on.
  if (loveGiftForMe() && pick !== "love") {
    // .catch, not try/catch: the rules may not be published yet, and an unhandled
    // rejection would print an error in the console for something that is harmless.
    try { db.ref("loveGift/" + myKey()).update({ offAt: firebase.database.ServerValue.TIMESTAMP }).catch(() => {}); } catch (e) { /* ignore */ }
    myLoveGift = Object.assign({}, myLoveGift, { offAt: Date.now() });
  }
  // Her own choice about her sweetheart theme is logger-private to this device.
  try {
    if (pick === "love") localStorage.removeItem(SWEETHEART_SKIN_KEY);
    else if (document.documentElement.getAttribute("data-skin") === "love" && sweetheartThemeWanted()) {
      localStorage.setItem(SWEETHEART_SKIN_KEY, "off");
    }
  } catch (_) {}
  if (festiveOwnerSaysOn() && !festiveSkinPolicy.allowOptOut) {
    const info = FESTIVE_SKINS[festiveSkinPolicy.skin];
    showToast(isOwner() ? `${info.emoji} You switched this on for users — change that in the Owner dashboard.`
      : festiveSkinPolicy.mode === "everyone" ? `${info.emoji} The owner has switched the ${info.name} theme on for everyone right now.`
      : `${info.emoji} The owner has switched the ${info.name} theme on for you — enjoy it!`);
    return;
  }
  localStorage.setItem("betachat-festive-skin", pick || "none");
  applyBirthdayPolicy(); // recomputes the active skin (birthday still wins if it's on)
  closeFestiveSkinModal();
  if (pick) { showToast(`${FESTIVE_SKINS[pick].emoji} ${FESTIVE_SKINS[pick].name} theme on!`); if (confettiOnForSkin(pick)) confettiBurst(90); }
  else showToast("Festive theme off");
}
function renderFestivePickerList() {
  if (!festiveModalList) return;
  const current = activeFestiveSkin();
  festiveModalList.querySelectorAll(".skin-pick-btn").forEach((b) => b.setAttribute("aria-checked", b.dataset.skinPick === current ? "true" : "false"));
}
function openFestiveSkinModal() { if (festiveModalBackdrop) { renderFestivePickerList(); festiveModalBackdrop.classList.remove("hidden"); } }
function closeFestiveSkinModal() { if (festiveModalBackdrop) festiveModalBackdrop.classList.add("hidden"); }
if (festiveSkinToggleBtn) festiveSkinToggleBtn.addEventListener("click", openFestiveSkinModal);
if (festiveModalCloseBtn) festiveModalCloseBtn.addEventListener("click", closeFestiveSkinModal);
if (festiveModalBackdrop) festiveModalBackdrop.addEventListener("click", (e) => { if (e.target === festiveModalBackdrop) closeFestiveSkinModal(); });
if (festiveModalList) festiveModalList.querySelectorAll(".skin-pick-btn").forEach((b) => b.addEventListener("click", () => setFestiveSkin(b.dataset.skinPick === "none" ? "" : b.dataset.skinPick)));
updateFestiveSkinBtn();

// ---- owner controls (Owner dashboard → "Festive skin for users") ----
const festiveAdmin = el("festive-admin"), festiveAdminSummary = el("festive-admin-summary"), festiveSelectedWrap = el("festive-selected-wrap"),
  festiveChips = el("festive-chips"), festiveAddInput = el("festive-add-input"), festiveAddBtn = el("festive-add-btn"), festiveUserOptions = el("festive-user-options"),
  festiveAllowOptOut = el("festive-allow-optout"), festiveAdminStatus = el("festive-admin-status");
function saveFestiveSkinPolicy(patch, auditAction, auditDetail, auditExtra) {
  if (!isOwner()) return Promise.resolve();
  const update = Object.assign({}, patch, { updatedAt: firebase.database.ServerValue.TIMESTAMP, updatedBy: myKey() });
  if (festiveAdminStatus) festiveAdminStatus.textContent = "";
  return db.ref("festiveSkin").update(update).then(() => {
    if (auditAction) logAudit(auditAction, auditDetail || "", auditExtra).then(loadAuditLog);
    return true;
  }).catch((e) => {
    const msg = "Couldn't save the festive skin setting" + (e && e.message ? " (" + e.message + ")" : "") + ". Are the latest database rules published?";
    if (festiveAdminStatus) festiveAdminStatus.textContent = msg; else showToast(msg);
    return false;
  });
}
function setFestiveSkinPick(skin) {
  const patch = { skin };
  if (festiveSkinPolicy.mode === "off") patch.mode = "selected"; // picking a skin while off means: pick who gets it next
  return saveFestiveSkinPolicy(patch, "Festive skin changed", "", { category: "appearance", meta: { Skin: FESTIVE_SKINS[skin] ? FESTIVE_SKINS[skin].name : skin } });
}
function setFestiveSkinMode(mode) {
  const label = mode === "everyone" ? "everyone" : mode === "selected" ? "selected users" : "off";
  return saveFestiveSkinPolicy({ mode }, "Festive skin changed", "", { category: "appearance", meta: { Scope: label, Skin: FESTIVE_SKINS[festiveSkinPolicy.skin] ? FESTIVE_SKINS[festiveSkinPolicy.skin].name : festiveSkinPolicy.skin } }).then((ok) => {
    if (!ok) return;
    const info = FESTIVE_SKINS[festiveSkinPolicy.skin];
    showToast(mode === "off" ? "Festive skin: back to each user's own choice" : mode === "everyone" ? `${info ? info.emoji : "🎉"} Festive skin is now on for everyone!` : `${info ? info.emoji : "🎉"} Festive skin: on for the selected users`);
  });
}
function setFestiveSkinUser(key, on, name) {
  const patch = { ["users/" + key]: on ? true : null };
  if (on && festiveSkinPolicy.mode === "off") patch.mode = "selected";
  return saveFestiveSkinPolicy(patch, on ? "Festive skin switched on for a user" : "Festive skin switched off for a user", "", { category: "appearance", meta: { User: name || key, Skin: FESTIVE_SKINS[festiveSkinPolicy.skin] ? FESTIVE_SKINS[festiveSkinPolicy.skin].name : "" } }).then((ok) => {
    if (!ok) return;
    const shown = name || bdayDisplayName(key);
    showToast(on ? `Festive skin on for ${shown}` : `Festive skin off for ${shown}`);
  });
}
// ---- the owner's Love surprise card ----
const loveAdmin = el("love-admin"), loveRecipient = el("love-recipient"), loveNote = el("love-note"),
  loveSecret = el("love-secret"), loveDuration = el("love-duration"), loveSendBtn = el("love-send-btn"),
  loveGiftList = el("love-gift-list"), loveAdminStatus = el("love-admin-status"), loveUserOptions = el("love-user-options");
function loveGiftDurationLabel(g) {
  if (!g.expiresAt) return "until you end it";
  const left = Math.max(0, Number(g.expiresAt) - Date.now());
  if (left < 3600e3) return Math.max(1, Math.round(left / 60e3)) + " min left";
  if (left < 864e5) return Math.round(left / 3600e3) + "h left";
  return Math.round(left / 864e5) + "d left";
}
function renderLoveAdmin() {
  if (!loveAdmin || !isOwner()) return;
  const keys = giftsActiveList();
  const expired = Object.keys(loveGiftCache).filter((k) => loveGiftCache[k] && !loveGiftActive(loveGiftCache[k]));
  loveAdmin.querySelector("#love-admin-summary").textContent =
    keys.length === 0 ? "Nobody yet" : keys.length === 1 ? `💗 ${bdayDisplayName(keys[0])} — ${loveGiftDurationLabel(loveGiftCache[keys[0]])}`
      : `💗 ${keys.length} people right now`;
  if (!loveGiftList) return;
  const rows = keys.map((k) => {
    const g = loveGiftCache[k];
    const who = escapeHtml(bdayDisplayName(k));
    const note = g.note ? `<div class="love-gift-note">“${escapeHtml(String(g.note).slice(0, 140))}”</div>` : "";
    const seen = g.openedAt ? "seen" : "not opened yet";
    const from = g.anonymous === false && g.fromName ? `from ${escapeHtml(g.fromName)}` : "from a secret admirer";
    return `<div class="love-gift-item"><div class="love-gift-who">💗 ${who}<span class="love-gift-meta">${from} · ${loveGiftDurationLabel(g)} · ${seen}</span></div>${note}
      <button type="button" class="button ghost small" data-love-end="${escapeHtml(k)}">End it</button></div>`;
  });
  const dead = expired.length ? `<div class="member-row-status">${expired.length} finished gift${expired.length === 1 ? "" : "s"} (they can be cleared by ending them again).</div>` : "";
  loveGiftList.innerHTML = rows.join("") + dead;
  loveGiftList.querySelectorAll("[data-love-end]").forEach((b) => b.addEventListener("click", () => endLoveGift(b.dataset.loveEnd)));
}
function fillLoveUserOptions() {
  if (!loveUserOptions) return;
  const used = new Set(Object.keys(loveGiftCache).map((k) => bdayDisplayName(k).toLowerCase()));
  const names = Object.keys(allUsernamesCache || {}).map((k) => bdayDisplayName(k)).filter((n) => !used.has(n.toLowerCase()));
  loveUserOptions.innerHTML = names.sort().map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
}
function findUserKeyByInput(raw) {
  const want = String(raw || "").trim().toLowerCase();
  if (!want) return "";
  const keys = Object.keys(allUsernamesCache || {});
  const hit = keys.find((k) => k.toLowerCase() === want) || keys.find((k) => bdayDisplayName(k).toLowerCase() === want)
    || keys.find((k) => bdayDisplayName(k).toLowerCase().replace(/\s+/g, "") === want.replace(/\s+/g, ""));
  return hit || "";
}
function sendLoveGift() {
  if (!isOwner() || !loveSendBtn) return;
  const raw = (loveRecipient && loveRecipient.value || "").trim();
  const key = findUserKeyByInput(raw);
  const say = (msg) => { if (loveAdminStatus) loveAdminStatus.textContent = msg; else showToast(msg); };
  if (!key) { say("Type a username first — pick one from the list so it matches exactly."); return; }
  if (isOwner(key)) { say("That is an owner account — the Love theme is the same one you can switch on for everyone."); return; }
  const hours = Number((loveDuration && loveDuration.value) || 0);
  const note = (loveNote && loveNote.value || "").trim().slice(0, 140);
  const anon = !loveSecret || loveSecret.checked;
  const payload = {
    skin: "love", note, anonymous: anon, fromName: anon ? "" : (profileFor(myKey(), username).name || username || ""),
    sentAt: firebase.database.ServerValue.TIMESTAMP, expiresAt: hours ? Date.now() + hours * 3600e3 : 0,
    openedAt: 0, offAt: 0,
  };
  loveSendBtn.disabled = true;
  say("Sending…");
  db.ref("loveGift/" + key).set(payload).then(() => {
    loveSendBtn.disabled = false;
    if (loveRecipient) loveRecipient.value = "";
    if (loveNote) loveNote.value = "";
    say(`💗 Sent to ${bdayDisplayName(key)}. They will see it the next time their app loads.`);
    showToast(`💗 Love surprise sent to ${bdayDisplayName(key)}`);
    // the gift is already saved at this point — a hiccup in the audit write must not
    // report the send as failed (logAudit has its own "couldn't store it" notice)
    Promise.resolve(logAudit("Love surprise sent", "", { category: "appearance", meta: {
      User: bdayDisplayName(key), For: hours ? (hours >= 24 ? Math.round(hours / 24) + " days" : hours + " hours") : "until ended",
      From: anon ? "secret admirer" : "you",
    } })).then(loadAuditLog).catch(() => {});
    renderLoveAdmin();
  }).catch((e) => {
    loveSendBtn.disabled = false;
    say("Couldn't send it" + (e && e.message ? " (" + e.message + ")" : "") + ". Publish the new database rules (loveGift) and try again.");
  });
}
function endLoveGift(key) {
  if (!isOwner() || !key) return;
  const done = () => {
    showToast(`💗 Love surprise ended for ${bdayDisplayName(key)}`);
    Promise.resolve(logAudit("Love surprise ended", "", { category: "appearance", meta: { User: bdayDisplayName(key) } }))
      .then(loadAuditLog).catch(() => {});
    renderLoveAdmin();
  };
  // Keep the row as a record (openedAt/offAt stay), just take the theme away.
  db.ref("loveGift/" + key).update({ offAt: firebase.database.ServerValue.TIMESTAMP }).then(done)
    .catch((e) => showToast("Couldn't end it" + (e && e.message ? ": " + e.message : "")));
}
function loadLoveAdmin() {
  if (!isOwner() || !loveAdmin) return;
  renderLoveAdmin();
  if (!Object.keys(allUsernamesCache || {}).length) {
    db.ref("usernames").once("value").then((snap) => { allUsernamesCache = snap.val() || {}; renderLoveAdmin(); fillLoveUserOptions(); }).catch(() => {});
  } else {
    fillLoveUserOptions();
  }
}
if (loveSendBtn) loveSendBtn.addEventListener("click", sendLoveGift);
if (loveRecipient) loveRecipient.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); sendLoveGift(); } });

// ---- the recipient's reveal ----
const loveBackdrop = el("modal-love-backdrop");
function openLoveReveal() {
  if (!loveBackdrop || !myLoveGift) return;
  const from = el("love-reveal-from"), note = el("love-reveal-note");
  const named = myLoveGift.anonymous === false && myLoveGift.fromName;
  if (from) from.textContent = named ? `${myLoveGift.fromName} turned on Love mode for you` : "A secret admirer turned on Love mode for you";
  if (note) {
    const text = String(myLoveGift.note || "").trim();
    note.textContent = text ? `“${text}”` : "";
    note.classList.toggle("hidden", !text);
  }
  loveBackdrop.classList.remove("hidden");
  if (confettiOnForSkin("love")) confettiBurst(120);
  markLoveSeen();
}
function closeLoveReveal() { if (loveBackdrop) loveBackdrop.classList.add("hidden"); }
// The recipient is allowed to stamp exactly two fields on their own row: openedAt
// (so the reveal shows once) and offAt (so "no thanks" sticks). A failure here is
// harmless — the theme still shows, the note is just not marked as read.
function markLoveSeen(patch) {
  if (!myKey() || !myLoveGift) return;
  const update = Object.assign({ openedAt: firebase.database.ServerValue.TIMESTAMP }, patch || {});
  db.ref("loveGift/" + myKey()).update(update)
    .then(() => { myLoveGift = Object.assign({}, myLoveGift, update, { openedAt: myLoveGift.openedAt || Date.now() }); })
    .catch(() => { /* the rules patch may not be published yet */ });
}
if (loveBackdrop) {
  const keep = el("love-keep-btn"), off = el("love-off-btn");
  if (keep) keep.addEventListener("click", () => {
    closeLoveReveal();
    showToast("💗 Enjoy it — you can turn it off any time in Settings → Theme.");
  });
  if (off) off.addEventListener("click", () => {
    markLoveSeen({ offAt: firebase.database.ServerValue.TIMESTAMP });
    myLoveGift = Object.assign({}, myLoveGift || {}, { offAt: Date.now() });
    closeLoveReveal();
    applyBirthdayPolicy();
    showToast("Love mode off — no hard feelings 💗");
  });
}

function loadFestiveAdmin() {
  if (!isOwner() || !festiveAdmin) return;
  renderFestiveAdmin();
  db.ref("usernames").once("value").then((snap) => { allUsernamesCache = snap.val() || {}; renderFestiveAdmin(); }).catch(() => {});
}
function renderFestiveAdmin() {
  if (!festiveAdmin || !username || !isOwner()) return;
  const pol = festiveSkinPolicy;
  const keys = Object.keys(pol.users || {}).sort();
  festiveAdmin.querySelectorAll(".festive-skin-choose-btn").forEach((b) => b.setAttribute("aria-checked", b.dataset.festiveSkin === pol.skin ? "true" : "false"));
  festiveAdmin.querySelectorAll(".festive-mode-btn").forEach((b) => b.setAttribute("aria-checked", b.dataset.festiveMode === pol.mode ? "true" : "false"));
  festiveSelectedWrap.classList.toggle("hidden", pol.mode !== "selected");
  festiveAllowOptOut.checked = !!pol.allowOptOut;
  const skinInfo = FESTIVE_SKINS[pol.skin];
  festiveAdminSummary.textContent = !skinInfo ? "No skin chosen" : pol.mode === "everyone" ? `${skinInfo.emoji} ${skinInfo.name} — on for everyone` : pol.mode === "selected" ? `${skinInfo.emoji} ${skinInfo.name} — on for ${keys.length} user${keys.length === 1 ? "" : "s"}` : `${skinInfo.emoji} ${skinInfo.name} — off, each user decides`;
  festiveChips.innerHTML = "";
  if (!keys.length) {
    const empty = document.createElement("span"); empty.className = "bday-chips-empty";
    empty.textContent = "No one yet — add a username below.";
    festiveChips.appendChild(empty);
  }
  keys.forEach((key) => {
    const shown = bdayDisplayName(key);
    const chip = document.createElement("span"); chip.className = "bday-chip";
    chip.appendChild(document.createTextNode(shown));
    const x = document.createElement("button"); x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "Remove " + shown);
    x.addEventListener("click", () => setFestiveSkinUser(key, false, shown));
    chip.appendChild(x); festiveChips.appendChild(chip);
  });
  festiveUserOptions.innerHTML = "";
  Object.keys(allUsernamesCache).filter((k) => !pol.users[k]).sort().slice(0, 300).forEach((k) => {
    const o = document.createElement("option"); o.value = bdayDisplayName(k); festiveUserOptions.appendChild(o);
  });
}
function addFestiveUserFromInput() {
  const raw = festiveAddInput.value.trim();
  if (!raw) return;
  const key = keyFor(raw);
  const finish = (exists) => {
    if (!exists) { festiveAdminStatus.textContent = `No user called “${raw}”.`; return; }
    festiveAdminStatus.textContent = ""; festiveAddInput.value = "";
    setFestiveSkinUser(key, true, bdayDisplayName(key));
  };
  if (Object.prototype.hasOwnProperty.call(allUsernamesCache, key)) finish(true);
  else db.ref("usernames/" + key).once("value").then((snap) => { if (snap.exists()) allUsernamesCache[key] = snap.val(); finish(snap.exists()); }).catch(() => finish(false));
}
if (festiveAdmin) {
  festiveAdmin.querySelectorAll(".festive-skin-choose-btn").forEach((b) => b.addEventListener("click", () => { if (b.dataset.festiveSkin !== festiveSkinPolicy.skin) setFestiveSkinPick(b.dataset.festiveSkin); }));
  festiveAdmin.querySelectorAll(".festive-mode-btn").forEach((b) => b.addEventListener("click", () => { if (b.dataset.festiveMode !== festiveSkinPolicy.mode) setFestiveSkinMode(b.dataset.festiveMode); }));
  festiveAllowOptOut.addEventListener("change", () => saveFestiveSkinPolicy({ allowOptOut: festiveAllowOptOut.checked }, (festiveAllowOptOut.checked ? "Festive skin opt-out allowed" : "Festive skin opt-out removed"), "", { category: "appearance" }, festiveAllowOptOut.checked ? "festive skin: users may switch it off" : "festive skin: users can't switch it off"));
  festiveAddBtn.addEventListener("click", addFestiveUserFromInput);
  festiveAddInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addFestiveUserFromInput(); } });
}

// ---------- Owner's pinned site-wide announcement banner (Owner dashboard → "Pinned announcement banner") ----------
// One short notice (not a chat message) shown at the top of everyone's chat
// list until they dismiss it, or until the owner edits/clears it. Unlike
// "Broadcast" above, this never touches anyone's chats or messages — it's
// purely a banner, so dismissing it is harmless and local to each device.
function normalizeSiteAnnouncement(v) {
  v = v && typeof v === "object" ? v : {};
  const text = typeof v.text === "string" ? v.text.slice(0, 200) : "";
  return { text, enabled: v.enabled === true, updatedAt: Number(v.updatedAt) || 0, updatedBy: typeof v.updatedBy === "string" ? v.updatedBy : "" };
}
function renderAnnouncementBanner() {
  if (!announcementBanner) return;
  const live = siteAnnouncement.enabled && !!siteAnnouncement.text;
  const dismissedAt = Number(safeStorageGet("betachat-announcement-dismissed-at") || 0);
  const sig = live && dismissedAt !== siteAnnouncement.updatedAt
    ? siteAnnouncement.text + "\u0001" + siteAnnouncement.updatedAt
    : "";
  if (announcementBanner.__bcSig === sig) return;
  announcementBanner.__bcSig = sig;
  if (!sig) {
    if (announcementBanner.innerHTML !== "") announcementBanner.innerHTML = "";
    announcementBanner.classList.add("hidden");
    return;
  }
  announcementBanner.innerHTML = "";
  const row = document.createElement("div");
  row.className = "announcement-banner-row";
  row.innerHTML = `<span class="announcement-banner-icon">📣</span><span class="announcement-banner-text"></span>`;
  row.querySelector(".announcement-banner-text").textContent = siteAnnouncement.text;
  const dismiss = document.createElement("button"); dismiss.type = "button"; dismiss.className = "announcement-banner-dismiss"; dismiss.setAttribute("aria-label", "Dismiss");
  dismiss.textContent = "✕";
  dismiss.addEventListener("click", () => { localStorage.setItem("betachat-announcement-dismissed-at", String(siteAnnouncement.updatedAt)); renderAnnouncementBanner(); });
  row.appendChild(dismiss);
  announcementBanner.appendChild(row);
  announcementBanner.classList.remove("hidden");
}
function renderAnnouncementAdmin() {
  if (!announcementAdmin || !username || !isOwner()) return;
  const live = siteAnnouncement.enabled && !!siteAnnouncement.text;
  announcementAdminSummary.textContent = live ? "Showing now" : "Not showing";
  if (announcementClearBtn) announcementClearBtn.disabled = !live;
  // Don't clobber text the owner is actively typing/editing.
  if (announcementInput && document.activeElement !== announcementInput && !announcementInput.value) {
    announcementInput.value = siteAnnouncement.text;
  }
}
function saveAnnouncement() {
  if (!isOwner() || !announcementInput) return;
  const text = announcementInput.value.trim();
  if (!text) { if (announcementAdminStatus) announcementAdminStatus.textContent = "Write something first."; return; }
  if (announcementAdminStatus) announcementAdminStatus.textContent = "Saving…";
  if (announcementSaveBtn) announcementSaveBtn.disabled = true;
  db.ref("siteAnnouncement").update({ text, enabled: true, updatedAt: firebase.database.ServerValue.TIMESTAMP, updatedBy: myKey() })
    .then(() => { if (announcementAdminStatus) announcementAdminStatus.textContent = "Saved — everyone will see it now."; logAudit("Pinned announcement updated", "", { category: "communications", meta: { Text: text.replace(/\s*\n\s*/g, " ").slice(0, 140) } }).then(loadAuditLog); })
    .catch((e) => { if (announcementAdminStatus) announcementAdminStatus.textContent = "Couldn't save: " + (e.message || "unknown error"); })
    .finally(() => { if (announcementSaveBtn) announcementSaveBtn.disabled = false; });
}
function clearAnnouncement() {
  if (!isOwner()) return;
  appConfirm("Clear the pinned banner?", "Everyone currently seeing it will stop seeing it.", "Clear").then((ok) => {
    if (!ok) return;
    if (announcementAdminStatus) announcementAdminStatus.textContent = "Clearing…";
    db.ref("siteAnnouncement").update({ enabled: false, updatedAt: firebase.database.ServerValue.TIMESTAMP, updatedBy: myKey() })
      .then(() => { if (announcementAdminStatus) announcementAdminStatus.textContent = "Cleared."; logAudit("Pinned announcement cleared", "", { category: "communications", meta: { Text: (siteAnnouncement.text || "").replace(/\s*\n\s*/g, " ").slice(0, 140) } }).then(loadAuditLog); })
      .catch((e) => { if (announcementAdminStatus) announcementAdminStatus.textContent = "Couldn't clear: " + (e.message || "unknown error"); });
  });
}
if (announcementSaveBtn) announcementSaveBtn.addEventListener("click", saveAnnouncement);
if (announcementClearBtn) announcementClearBtn.addEventListener("click", clearAnnouncement);

// ---------- Custom accent colour (Settings → Accent colour) ----------
// Personal and local only (remembered in localStorage, same device) — it never goes in
// the database and other people never see it. A Birthday/festive skin brings its own
// palette, so a custom accent only shows when neither is active (see applyAccentColor()).
const ACCENT_PRESETS = ["#FF6B6B", "#F2994A", "#F2B705", "#27AE60", "#2D9CDB", "#5E60CE", "#9B5DE5", "#F15BB5"];
const accentColorBtn = el("accent-color-btn"), accentColorStatus = el("accent-color-status"),
  accentModalBackdrop = el("modal-accent-backdrop"), accentCloseBtn = el("accent-close-btn"),
  accentSwatchList = el("accent-swatch-list"), accentCustomInput = el("accent-custom-input");
function hexToRgbParts(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  return m ? { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) } : null;
}
function accentInk(hex) {
  const c = hexToRgbParts(hex);
  if (!c) return "#ffffff";
  return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255 > 0.6 ? "#14151a" : "#ffffff";
}
function accentDarken(hex, pct) {
  const c = hexToRgbParts(hex);
  if (!c) return hex;
  const f = (v) => Math.round(v * (1 - pct)).toString(16).padStart(2, "0");
  return "#" + f(c.r) + f(c.g) + f(c.b);
}
function accentRgba(hex, a) { const c = hexToRgbParts(hex); return c ? `rgba(${c.r},${c.g},${c.b},${a})` : hex; }
const PROFESSIONAL_ACCENT = "#2563eb";
function applyAccentColor() {
  const pro = document.documentElement.getAttribute("data-style") === "professional";
  const custom = safeStorageGet("betachat-accent");
  const customValid = custom && /^#[0-9a-f]{6}$/i.test(custom);
  const skinActive = document.documentElement.hasAttribute("data-skin");
  const root = document.documentElement.style;
  // Professional style always uses its own corporate blue; native uses the personal accent (or default).
  const color = (pro && !skinActive) ? PROFESSIONAL_ACCENT : (customValid ? custom : null);
  if (!color || skinActive) {
    ["--t-accent", "--t-accent-strong", "--t-accent-soft", "--t-accent-glow", "--t-accent-ink", "--t-bubble-mine", "--t-scroll"].forEach((p) => root.removeProperty(p));
  } else {
    root.setProperty("--t-accent", color);
    root.setProperty("--t-accent-strong", accentDarken(color, 0.15));
    root.setProperty("--t-accent-soft", accentRgba(color, 0.14));
    root.setProperty("--t-accent-glow", accentRgba(color, 0.34));
    root.setProperty("--t-accent-ink", accentInk(color));
    root.setProperty("--t-bubble-mine", color);
    root.setProperty("--t-scroll", accentRgba(color, 0.35));
  }
  updateAccentBtn();
}
function updateAccentBtn() {
  if (!accentColorBtn) return;
  const custom = safeStorageGet("betachat-accent");
  const valid = custom && /^#[0-9a-f]{6}$/i.test(custom);
  const skinActive = document.documentElement.hasAttribute("data-skin");
  const pro = document.documentElement.getAttribute("data-style") === "professional";
  accentColorStatus.textContent = !valid ? "Default" : skinActive ? "Saved (hidden by skin)" : pro ? "Saved (hidden by Professional)" : "Custom";
  renderAccentSwatches();
}
function renderAccentSwatches() {
  if (!accentSwatchList) return;
  const custom = safeStorageGet("betachat-accent");
  accentSwatchList.querySelectorAll(".accent-swatch").forEach((b) => {
    const isDefault = b.classList.contains("default-swatch");
    const mine = isDefault ? !custom : (custom || "").toLowerCase() === (b.dataset.accent || "").toLowerCase();
    b.setAttribute("aria-checked", mine ? "true" : "false");
  });
  if (accentCustomInput && custom && /^#[0-9a-f]{6}$/i.test(custom)) accentCustomInput.value = custom;
}
function setAccentColor(hex) {
  if (hex) { localStorage.setItem("betachat-accent", hex); } else { localStorage.removeItem("betachat-accent"); }
  applyAccentColor();
  const pro = document.documentElement.getAttribute("data-style") === "professional";
  if (document.documentElement.hasAttribute("data-skin")) showToast(pro
    ? "Saved — switch to Native and turn off your skin to see this accent."
    : "Saved — it'll show once your Birthday theme or festive skin is off.");
  else if (pro) showToast(hex
    ? "Saved — switch to Native to see your custom accent."
    : "Default accent saved — Professional still uses blue.");
  else showToast(hex ? "Accent colour updated" : "Accent colour: back to default");
}
function openAccentModal() { if (accentModalBackdrop) { renderAccentSwatches(); accentModalBackdrop.classList.remove("hidden"); } }
function closeAccentModal() { if (accentModalBackdrop) accentModalBackdrop.classList.add("hidden"); }

// ---------- Professional / Native style (Settings → Style, or the one-time welcome picker) ----------
const styleToggleBtn = el("style-toggle-btn"), styleToggleStatus = el("style-toggle-status");
const styleModalBackdrop = el("modal-style-backdrop"), stylePickList = el("style-pick-list"), styleCloseBtn = el("style-close-btn");
const firstRunStyleBackdrop = el("modal-first-run-style");
function currentStyle() { return document.documentElement.getAttribute("data-style") === "professional" ? "professional" : "native"; }
function refreshStyleUI() {
  const s = currentStyle();
  if (styleToggleStatus) styleToggleStatus.textContent = s === "professional" ? "Professional" : "Native";
  if (stylePickList) stylePickList.querySelectorAll(".style-pick-btn").forEach((b) => b.setAttribute("aria-checked", b.dataset.stylePick === s ? "true" : "false"));
}
function setStyle(style) {
  const s = style === "professional" ? "professional" : "native";
  document.documentElement.setAttribute("data-style", s);
  if (s === "professional") localStorage.setItem("betachat-style", "professional");
  else localStorage.removeItem("betachat-style");
  try { localStorage.setItem("betachat-style-seen", "1"); } catch (_) {}
  applyAccentColor();
  refreshStyleUI();
}
function openStyleModal() { if (styleModalBackdrop) { refreshStyleUI(); styleModalBackdrop.classList.remove("hidden"); } }
function closeStyleModal() { if (styleModalBackdrop) styleModalBackdrop.classList.add("hidden"); }
function markStyleSeen() { try { localStorage.setItem("betachat-style-seen", "1"); } catch (_) {} }
let __styleFirstRunShown = false;
function maybeShowFirstRunStylePicker() {
  if (__styleFirstRunShown || !firstRunStyleBackdrop || !window.__betachatStyleFirstRun) return;
  __styleFirstRunShown = true;
  markStyleSeen();
  firstRunStyleBackdrop.classList.remove("hidden");
}
if (styleToggleBtn) styleToggleBtn.addEventListener("click", openStyleModal);
if (styleCloseBtn) styleCloseBtn.addEventListener("click", closeStyleModal);
if (styleModalBackdrop) styleModalBackdrop.addEventListener("click", (e) => { if (e.target === styleModalBackdrop) closeStyleModal(); });
if (stylePickList) stylePickList.querySelectorAll(".style-pick-btn").forEach((b) => b.addEventListener("click", () => { setStyle(b.dataset.stylePick); closeStyleModal(); }));
if (firstRunStyleBackdrop) {
  firstRunStyleBackdrop.querySelectorAll("[data-first-run-style]").forEach((b) => b.addEventListener("click", () => { setStyle(b.dataset.firstRunStyle); firstRunStyleBackdrop.classList.add("hidden"); }));
  const __frSkip = firstRunStyleBackdrop.querySelector("#first-run-skip");
  if (__frSkip) __frSkip.addEventListener("click", () => { markStyleSeen(); firstRunStyleBackdrop.classList.add("hidden"); });
  firstRunStyleBackdrop.addEventListener("click", (e) => { if (e.target === firstRunStyleBackdrop) { markStyleSeen(); firstRunStyleBackdrop.classList.add("hidden"); } });
}
refreshStyleUI();
if (accentSwatchList) {
  ACCENT_PRESETS.forEach((hex) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "accent-swatch"; b.dataset.accent = hex; b.style.background = hex;
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false"); b.setAttribute("aria-label", hex);
    b.innerHTML = '<span class="accent-swatch-check">✓</span>';
    b.addEventListener("click", () => setAccentColor(hex));
    accentSwatchList.appendChild(b);
  });
}
if (accentColorBtn) accentColorBtn.addEventListener("click", openAccentModal);
if (accentCloseBtn) accentCloseBtn.addEventListener("click", closeAccentModal);
if (accentModalBackdrop) accentModalBackdrop.addEventListener("click", (e) => { if (e.target === accentModalBackdrop) closeAccentModal(); });
if (accentSwatchList) { const defBtn = accentSwatchList.querySelector(".default-swatch"); if (defBtn) defBtn.addEventListener("click", () => setAccentColor("")); }
if (accentCustomInput) accentCustomInput.addEventListener("input", () => setAccentColor(accentCustomInput.value));
updateAccentBtn();

// ---- autopilot: bot wish + friends' nudge + day rollover ----
let birthdayWishInFlight = false;
function birthdayBotWish(name) {
  return `🎂🎉 Happy birthday, ${name}! শুভ জন্মদিন! 🎈\n\nToday is your day — the Birthday theme is on just for you 🎁. আশা করি দিনটা দারুণ কাটবে, আর অনেক অনেক শুভেচ্ছা পাবেন! 🥳\n\n— BetaChat Bot`;
}
// Written by the birthday person's own client (the bot has no server of its own), guarded by
// profiles/{me}/birthdayWished = "YYYY" via a transaction so two devices can't both send it.
function maybeSendBirthdayWish() {
  if (!username || !isMyBirthdayToday() || birthdayWishInFlight) return;
  const year = String(new Date().getFullYear());
  const me = profilesCache[myKey()];
  if (!me || me.birthdayWished === year) return;
  const code = botDmCodeFor(myKey());
  birthdayWishInFlight = true;
  db.ref("groups/" + code).once("value").then((gs) => {
    if (!gs.exists()) return; // the bot chat is created on login; the next tick retries
    return db.ref("profiles/" + myKey() + "/birthdayWished").transaction((cur) => (cur === year ? undefined : year)).then((res) => {
      if (!res || !res.committed) return;
      const text = birthdayBotWish(profileFor(myKey(), username).name);
      return db.ref("messages/" + code).push({ sender: BOT_NAME, ts: Date.now(), text })
        .then(() => db.ref("groups/" + code).update({ lastActivity: Date.now(), lastSender: BOT_NAME, lastMessage: text.replace(/\s*\n\s*/g, " ").slice(0, 100) }));
    });
  }).catch(() => {}).then(() => { birthdayWishInFlight = false; });
}
function birthdayPeopleToday() {
  if (!username) return [];
  const keys = new Set(Object.keys(friendsCache || {}));
  Object.values(currentGroupsCache).forEach((g) => { if (g && g.isDirect && !g.isBotChat) otherMemberKeys(g).forEach((k) => keys.add(k)); });
  keys.delete(myKey()); keys.delete(BOT_KEY);
  return Array.from(keys).filter((k) => isBirthdayToday(k) && !isBlocked(k)).sort();
}
function renderBirthdayBanner() {
  const banner = el("birthday-banner");
  if (!banner) return;
  const people = birthdayPeopleToday();
  const sig = people.map((key) => key + "\u0001" + profileFor(key, key).name).join("\u0002");
  if (banner.__bcSig === sig) return;
  banner.__bcSig = sig;
  banner.innerHTML = "";
  if (!people.length) { banner.classList.add("hidden"); return; }
  people.forEach((key) => {
    const name = profileFor(key, key).name;
    const row = document.createElement("button");
    row.type = "button"; row.className = "birthday-banner-row";
    row.innerHTML = `<span class="birthday-banner-icon">🎂</span><span class="birthday-banner-text">It's <strong>${escapeHtml(name)}</strong>'s birthday today!</span><span class="birthday-banner-cta">Send a wish</span>`;
    row.addEventListener("click", () => sendBirthdayWishTo(key, name));
    banner.appendChild(row);
  });
  banner.classList.remove("hidden");
}
// ---------- "birthdays this week" card (sidebar, above Recent chats) ----------
// The whole profiles node is already in memory (the rules let any signed-in member
// read it), so this needs no new reads and no rules change. The card lists the next
// seven days; tapping a name opens that person's profile.
const birthdayWeekEl = el("birthday-week");
function renderBirthdayWeek() {
  if (!birthdayWeekEl || !window.BetaBdays) return;
  const result = BetaBdays.upcoming(profilesCache, new Date(), { days: 7, max: 6 });
  if (!result.list.length) {
    if (birthdayWeekEl.__bcSig === "") return;
    birthdayWeekEl.__bcSig = "";
    if (!birthdayWeekEl.classList.contains("hidden")) { birthdayWeekEl.classList.add("hidden"); birthdayWeekEl.innerHTML = ""; }
    else if (birthdayWeekEl.innerHTML !== "") birthdayWeekEl.innerHTML = "";
    return;
  }
  const html = BetaBdays.cardHtml(result);
  const summary = BetaBdays.summary(result);
  const sig = html + "\u0001" + summary;
  if (birthdayWeekEl.__bcSig === sig) return;
  birthdayWeekEl.__bcSig = sig;
  birthdayWeekEl.innerHTML = html;
  birthdayWeekEl.setAttribute("aria-label", "Birthdays this week: " + summary);
  birthdayWeekEl.classList.remove("hidden");
}
if (birthdayWeekEl) {
  birthdayWeekEl.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("[data-bday-key]") : null;
    if (!btn) return;
    const key = btn.getAttribute("data-bday-key");
    openProfileView(key, (profilesCache[key] || {}).name || key);
  });
}

// ---------- "N years on BetaChat" (the day you joined) ----------
// Firebase Auth has kept the join date since the account was created, so this needs no
// new database field and no rules change. Shown once per anniversary per device: the
// banner re-renders freely, the confetti and the toast fire once.
const anniversaryBanner = el("anniversary-banner");
let anniversaryCelebratedThisLoad = false;
function renderAnniversaryBanner() {
  if (!anniversaryBanner || !window.BetaAnniversary) return;
  const auth = firebase.auth();
  const user = auth && auth.currentUser;
  const creation = user && user.metadata ? user.metadata.creationTime : null;
  const celebration = BetaAnniversary.celebrationFor(creation, new Date());
  if (!celebration) {
    if (anniversaryBanner.__bcSig === "") return;
    anniversaryBanner.__bcSig = "";
    anniversaryBanner.classList.add("hidden");
    anniversaryBanner.innerHTML = "";
    return;
  }
  const bannerHtml =
    '<div class="anniversary-banner-row">' +
      '<span class="anniversary-banner-icon">🎉</span>' +
      '<span class="anniversary-banner-text"><strong>' + escapeHtml(celebration.title.replace(/^🎉\s*/, "")) + '</strong>' +
      '<span class="anniversary-banner-sub">' + escapeHtml(celebration.body) + "</span></span>" +
    "</div>";
  if (anniversaryBanner.__bcSig !== bannerHtml) {
    anniversaryBanner.__bcSig = bannerHtml;
    anniversaryBanner.innerHTML = bannerHtml;
    anniversaryBanner.classList.remove("hidden");
  }

  const key = BetaAnniversary.storageKey(creation, celebration.years);
  if (anniversaryCelebratedThisLoad || BetaAnniversary.alreadyCelebrated(localStorage, key)) return;
  anniversaryCelebratedThisLoad = true;                 // one burst per load, even before the write lands
  BetaAnniversary.markCelebrated(localStorage, key);
  try { confettiBurst(110); } catch (_) {}
  showToast(celebration.toast, "success");
}

function sendBirthdayWishTo(key, name) {
  Promise.resolve(openOrCreateDm(key, name)).then(() => {
    const text = `Happy birthday, ${name}! 🎂🎉`;
    if (!draftInput.value.trim()) { draftInput.value = text; draftInput.dispatchEvent(new Event("input", { bubbles: true })); }
    draftInput.focus();
  }).catch(() => {});
}
let lastBirthdayDay = todayKey();
function birthdayAutopilotTick() {
  if (!username) return;
  applyBirthdayPolicy();
  maybeSendBirthdayWish();
  renderBirthdayBanner();
}
// A Love gift can run out while the app just sits there — the row's expiry is only
// re-read when the database pushes or when something else re-applies the policy, and
// the skin would otherwise stay on past its expiry until the next reload.
function loveExpiryTick() {
  if (activeFestiveSkin() === "love" && !loveGiftForMe()) applyBirthdayPolicy();
}
setInterval(() => { // day rollover while the app stays open (midnight, or the phone's date changing)
  loveExpiryTick();
  if (lastBirthdayDay === todayKey()) return;
  lastBirthdayDay = todayKey();
  if (!username) return;
  birthdayAutopilotTick();
  renderChatList();
  if (activeChatCode) refreshChatHeader();
}, 60000);

// Edit profile: month / day selects
const profileBirthdayMonth = el("profile-birthday-month"), profileBirthdayDay = el("profile-birthday-day"), profileBirthdayClear = el("profile-birthday-clear");
[
  [signinError, [signinUsername, signinPassword]], [forgotError, [forgotUsername]],
  [googleUsernameError, [googleUsername]], [createError, [createNameInput]],
  [joinError, [joinCodeInput]], [dmError, [dmUsernameInput]],
  [friendAddError, [friendAddInput]], [textStoryError, [textStoryInput]],
  [groupEditError, [groupEditNameInput]], [reportError, [reportReasonInput]],
  [profileError, [profileNameInput, profileStatusInput, profileBioInput, profileBirthdayMonth, profileBirthdayDay]]
].forEach(([error, fields]) => fields.forEach((field) => {
  const clear = () => clearFormFieldError(error, field, fields);
  field.addEventListener("input", clear);
  if (field.tagName === "SELECT") field.addEventListener("change", clear);
}));
function clearResolvedBirthdayDayError() {
  if (profileBirthdayDay.getAttribute("aria-invalid") !== "true") return;
  const month = Number(profileBirthdayMonth.value), day = Number(profileBirthdayDay.value);
  if (!month || !day || day > daysInMonth(month)) return;
  clearFormFieldError(profileError, profileBirthdayDay, [profileNameInput, profileStatusInput, profileBioInput, profileBirthdayMonth, profileBirthdayDay]);
}
profileBirthdayMonth.addEventListener("change", clearResolvedBirthdayDayError);
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function fillBirthdaySelects(value) {
  if (!profileBirthdayMonth || !profileBirthdayDay) return;
  if (profileBirthdayMonth.options.length <= 1) {
    MONTH_NAMES.forEach((m, i) => { const o = document.createElement("option"); o.value = String(i + 1).padStart(2, "0"); o.textContent = m; profileBirthdayMonth.appendChild(o); });
    for (let d = 1; d <= 31; d++) { const o = document.createElement("option"); o.value = String(d).padStart(2, "0"); o.textContent = String(d); profileBirthdayDay.appendChild(o); }
  }
  const m = /^(\d{2})-(\d{2})$/.exec(value || "");
  profileBirthdayMonth.value = m ? m[1] : "";
  profileBirthdayDay.value = m ? m[2] : "";
}
if (profileBirthdayClear) profileBirthdayClear.addEventListener("click", () => { profileBirthdayMonth.value = ""; profileBirthdayDay.value = ""; });
// A birthday wish (sent or received, in the open chat) gets a little confetti while the theme is on.
const BIRTHDAY_WISH = /happy\s*b(irth)?day|\bhbd\b|শুভ\s*জন্মদিন|[🎂🎈🎉🥳🎁🎊]/iu;
let celebratedMsgIds = new Set();
function maybeCelebrate(msgs) {
  if (!birthdayOn() || document.hidden) return;
  const recent = Date.now() - 20000;
  const fresh = msgs.filter((m) => !m.deleted && m.ts >= recent && !celebratedMsgIds.has(m.id) && BIRTHDAY_WISH.test(String(m.text || "")));
  if (celebratedMsgIds.size > 400) celebratedMsgIds = new Set();
  msgs.forEach((m) => { if (m.ts >= recent) celebratedMsgIds.add(m.id); });
  if (fresh.length) confettiBurst(60);
}
themeToggleBtn.addEventListener("click", () => {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  if (isDark) {
    document.documentElement.setAttribute("data-theme", "light");
    localStorage.setItem("betachat-theme", "light");
  } else {
    document.documentElement.setAttribute("data-theme", "dark");
    localStorage.setItem("betachat-theme", "dark");
  }
  updateThemeBtn();
});

// ---------- desktop notifications ----------
// In the native (Capacitor) app, push notifications are handled automatically
// via registerForPushNotifications() / the PushNotifications plugin — the
// browser Notification API this button controls doesn't exist there, so hide
// the button entirely instead of letting it show a confusing error.
if (isNativeApp()) {
  notifyToggleBtn.classList.add("hidden");
}
function updateNotifyBtn() {
  if (isNativeApp()) return;
  const supported = "Notification" in window;
  const notifyToggleIcon = el("notify-toggle-icon");
  const notifyToggleStatus = el("notify-toggle-status");
  notifyToggleIcon.textContent = supported && Notification.permission === "granted" ? "🔔" : "🔕";
  notifyToggleBtn.title = !supported ? "Notifications aren't supported in this browser"
    : Notification.permission === "granted" ? "Notifications are on"
    : "Enable notifications";
  notifyToggleStatus.textContent = !supported ? "Not supported"
    : Notification.permission === "granted" ? "On"
    : Notification.permission === "denied" ? "Blocked"
    : "Off";
}
updateNotifyBtn();
notifyToggleBtn.addEventListener("click", () => {
  if (isNativeApp()) return; // button is hidden here, but guard anyway
  if (!("Notification" in window)) { window.alert("Notifications aren't supported in this browser."); return; }
  if (Notification.permission === "granted") { window.alert("Notifications are already on for this browser."); return; }
  if (Notification.permission === "denied") { window.alert("Notifications are blocked — enable them in your browser's site settings."); return; }
  Notification.requestPermission().then(updateNotifyBtn);
});
function muteStorageKey(code) { return "betachat-muted-" + code; }
function isChatMuted(code) { return safeStorageGet(muteStorageKey(code)) === "true"; }
function refreshMuteChatUi() { if (!activeChatCode) return; muteChatStatus.textContent = isChatMuted(activeChatCode) ? "On" : "Off"; }
muteChatBtn.addEventListener("click", () => { if (!activeChatCode) return; const next = !isChatMuted(activeChatCode); localStorage.setItem(muteStorageKey(activeChatCode), String(next)); refreshMuteChatUi(); });

// Sounds & vibration for the whole app (per-chat muting stays the switch above).
const soundToggleBtn = el("sound-toggle-btn");
const soundToggleStatus = el("sound-toggle-status");
function refreshSoundToggleUi() {
  if (!soundToggleStatus) return;
  const on = !window.BetaNotify || BetaNotify.soundOn();
  soundToggleStatus.textContent = on ? "On" : "Off";
}
if (soundToggleBtn) {
  soundToggleBtn.addEventListener("click", () => {
    const on = window.BetaNotify ? BetaNotify.soundOn() : true;
    if (window.BetaNotify) BetaNotify.setSoundOn(!on);
    refreshSoundToggleUi();
    if (!on) BetaNotify.chime("receive");   // a quick preview when switching on
  });
  refreshSoundToggleUi();
}

function notifyNewMessage(g) {
  if (g && isChatMuted(g.code)) return;
  if (isNativeApp()) return; // native push handles the alert (sound included) instead
  // A soft chime + a short buzz on the web, so a message can be noticed with the
  // app open in the background. Both fail quietly where they aren't supported.
  if (window.BetaNotify) { BetaNotify.chime("receive"); BetaNotify.buzz(); }
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  let title = g.name;
  if (g.isDirect) {
    const otherKey = otherMemberKeys(g)[0];
    if (otherKey) title = profileFor(otherKey, g.members[otherKey]).name;
  }
  try {
    const n = new Notification(title, { body: (g.lastSender || "Someone") + " sent a new message" });
    n.onclick = () => { window.focus(); openChat(g.code); n.close(); };
  } catch (e) { /* some browsers restrict Notification outside a user gesture in odd ways — fail quietly */ }
}

// ---------- edit profile ----------
let pendingAvatarChange = null; // null = no change, "" = remove photo, dataURL string = new photo

function openProfileModal() {
  resetFormFieldGroup(profileError, [profileNameInput, profileStatusInput, profileBioInput, profileBirthdayMonth, profileBirthdayDay]);
  pendingAvatarChange = null;
  const p = profileFor(myKey(), username);
  profileNameInput.value = p.name;
  profileUsernameLocked.textContent = "@" + myKey();
  profileStatusInput.value = p.status || "";
  profileBioInput.value = p.bio || "";
  fillBirthdaySelects(p.birthday);
  lastSeenPrivacyToggle.checked = !!p.hideLastSeen;
  profilePhotoInput.value = "";
  paintAvatar(profileAvatarPreview, myKey(), username);
  setupAppLockToggleUi();
  refreshPartnerField();
  profileModalBackdrop.classList.remove("hidden");
}
function closeProfileModal() {
  profileModalBackdrop.classList.add("hidden");
}

// ---- 💍 Life partner field inside Edit profile ----
// Saved immediately (not on "Save") because it is a separate, explicit choice and
// the toast confirms exactly what changed.
// Owner-only: the field is hidden for everyone else, and every write path below
// re-checks, so hiding the markup is never the only protection.
function refreshPartnerField() {
  if (!partnerCurrent) return;
  const allowed = isOwner();
  const section = partnerCurrent.closest(".partner-section");
  if (section) section.classList.toggle("hidden", !allowed);
  if (!allowed) return;
  const partner = myPartnerKey();
  if (partner) {
    partnerCurrent.classList.remove("hidden");
    partnerCurrent.innerHTML = "💗 Sweetheart — <strong>" + escapeHtml(myPartnerName()) +
      '</strong> <span class="partner-current-key">@' + escapeHtml(partner) + "</span>";
    if (partnerClearBtn) partnerClearBtn.classList.remove("hidden");
    if (partnerUsernameInput) partnerUsernameInput.placeholder = "Change partner username";
  } else {
    partnerCurrent.classList.add("hidden");
    partnerCurrent.innerHTML = "";
    if (partnerClearBtn) partnerClearBtn.classList.add("hidden");
    if (partnerUsernameInput) partnerUsernameInput.placeholder = "Their username";
  }
  if (partnerError) partnerError.textContent = "";
}

function applyPartnerChange(nextKey) {
  if (!profilesCache[myKey()]) profilesCache[myKey()] = { name: username };
  if (nextKey) profilesCache[myKey()].partner = nextKey;
  else delete profilesCache[myKey()].partner;
  partnerIndexSource = null; // the tag index is cached per profilesCache snapshot
  partnerIndexMap = null;
  refreshPartnerField();
  renderChatList();
  if (activeChatCode) refreshChatHeader();
  renderMessages(lastRenderedMsgs);
}

if (partnerLinkBtn) partnerLinkBtn.addEventListener("click", () => {
  const typed = String((partnerUsernameInput && partnerUsernameInput.value) || "").trim().replace(/^@/, "");
  if (partnerError) partnerError.textContent = "";
  if (!isOwner()) {
    if (partnerError) partnerError.textContent = "Only the app owner can set this.";
    return;
  }
  if (!typed) { if (partnerError) partnerError.textContent = "Enter your partner's username."; return; }
  const targetKey = keyFor(typed);
  if (!targetKey) { if (partnerError) partnerError.textContent = "That username has no valid characters."; return; }
  if (targetKey === myKey()) { if (partnerError) partnerError.textContent = "That's you — enter your partner's account."; return; }
  partnerLinkBtn.disabled = true;
  partnerLinkBtn.textContent = "Linking…";
  db.ref("usernames/" + targetKey).once("value").then((snap) => {
    if (!snap.exists()) throw new Error("no-account");
    // Award the tag on the OWNER's own profile: profiles/{me}/partner = partnerKey.
    // The rules already allow only self-writes, so nobody else can mint this tag.
    return db.ref("profiles/" + myKey() + "/partner").set(targetKey).then(() => {
      const displayName = (profilesCache[targetKey] && profilesCache[targetKey].name) ||
        (typeof snap.val() === "string" ? snap.val() : typed);
      applyPartnerChange(targetKey);
      if (partnerUsernameInput) partnerUsernameInput.value = "";
      showToast("💗 " + displayName + " is your sweetheart now", "success");
    });
  }).catch((err) => {
    if (!partnerError) return;
    const reason = String((err && (err.code || err.message)) || "");
    partnerError.textContent = String(err && err.message) === "no-account"
      ? "No account found with that username."
      : /permission|denied/i.test(reason)
        ? "Firebase didn't allow that write. Publish the updated rules, then try again."
        : "Couldn't save that tag. Try again.";
  }).finally(() => {
    partnerLinkBtn.disabled = false;
    partnerLinkBtn.textContent = "Link";
  });
});

if (partnerClearBtn) partnerClearBtn.addEventListener("click", () => {
  if (!isOwner()) {
    if (partnerError) partnerError.textContent = "Only the app owner can change this.";
    return;
  }
  partnerClearBtn.disabled = true;
  db.ref("profiles/" + myKey() + "/partner").remove().then(() => {
    applyPartnerChange("");
    showToast("Sweetheart removed", "info");
  }).catch(() => {
    if (partnerError) partnerError.textContent = "Couldn't remove that tag. Try again.";
  }).finally(() => { partnerClearBtn.disabled = false; });
});
avatarMe.addEventListener("click", openProfileModal);
avatarMe.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  openProfileModal();
});
editProfileBtn.addEventListener("click", openProfileModal);
profileCancelBtn.addEventListener("click", closeProfileModal);
profileCloseTopBtn.addEventListener("click", closeProfileModal);

profilePhotoInput.addEventListener("change", () => {
  const file = profilePhotoInput.files && profilePhotoInput.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    profileError.textContent = "Please choose an image file.";
    return;
  }
  profileError.textContent = "Preparing photo…";
  resizeImageToDataUrl(file, 512, 0.85)
    .then((dataUrl) => {
      profileError.textContent = "";
      pendingAvatarChange = dataUrl;
      paintAvatarVisual(profileAvatarPreview, dataUrl, "", "");
    })
    .catch(() => { profileError.textContent = "Couldn't read that image — try another one."; });
});

profileRemovePhotoBtn.addEventListener("click", () => {
  pendingAvatarChange = "";
  paintAvatarVisual(profileAvatarPreview, "", colorFromName(myKey()), initials(profileNameInput.value.trim() || username));
});

// Resize/crop an image file down to a small square JPEG data URL, so avatars
// stay cheap to store and fast to load (no Firebase Storage bucket needed).
function resizeImageToDataUrl(file, size, quality) {
  return loadImage(file).then((img) => {
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", quality || 0.75);
  });
}
// Scale an image down to fit within maxDim (keeping aspect ratio) for photo messages.
function resizeFitDataUrl(file, maxDim, quality) {
  return loadImage(file).then((img) => {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", quality || 0.7);
  });
}
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode failed"));
      img.onload = () => resolve(img);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

profileSaveBtn.addEventListener("click", () => {
  const newName = profileNameInput.value.trim();
  const newStatus = profileStatusInput.value.trim();
  const newBio = profileBioInput.value.trim();
  resetFormFieldGroup(profileError, [profileNameInput, profileStatusInput, profileBioInput, profileBirthdayMonth, profileBirthdayDay]);
  if (!newName) { showFormFieldError(profileError, profileNameInput, "Enter a display name."); return; }
  if (newName.length > 40) { showFormFieldError(profileError, profileNameInput, "Keep it under 40 characters."); return; }
  if (newStatus.length > 60) { showFormFieldError(profileError, profileStatusInput, "Keep your status under 60 characters."); return; }
  if (newBio.length > 150) { showFormFieldError(profileError, profileBioInput, "Keep your bio under 150 characters."); return; }

  const bm = profileBirthdayMonth.value, bd = profileBirthdayDay.value;
  if ((bm && !bd) || (!bm && bd)) {
    showFormFieldError(profileError, bm ? profileBirthdayDay : profileBirthdayMonth, "Pick both the month and the day of your birthday (or clear both).");
    return;
  }
  if (bm && bd && Number(bd) > daysInMonth(Number(bm))) { showFormFieldError(profileError, profileBirthdayDay, "That month doesn't have that many days."); return; }

  const updates = { name: newName, status: newStatus, bio: newBio, hideLastSeen: !!lastSeenPrivacyToggle.checked, birthday: bm && bd ? bm + "-" + bd : null };
  const previousAvatar = (profilesCache[myKey()] || {}).avatar;
  if (pendingAvatarChange === "") updates.avatar = null;

  profileSaveBtn.disabled = true;
  // A new photo goes to cloud storage first (fallback when the cloud isn't
  // configured — v96: or when the cloud call fails at all, so a missing/mis-
  // configured preset can never block a photo; the inline save stays inside
  // the rules' 800000-char allowance), then the profile is saved with the URL.
  const prepareAvatar = pendingAvatarChange
    ? uploadToCloud(dataUrlToBlob(pendingAvatarChange), "avatar", "avatar.jpg", (pct) => { profileError.textContent = "Uploading photo… " + pct + "%"; }).then((up) => up, () => null).then((up) => {
        if (up) { updates.avatar = up.url; return; }
        return resizeImageToDataUrl(dataUrlToBlob(pendingAvatarChange), 256).then((small) => {
          if (small.length > 780000) throw new Error("That photo is too large even after resizing — try a different image.");
          updates.avatar = small;
        });
      })
    : Promise.resolve();
  prepareAvatar
    .then(() => { profileError.textContent = ""; return db.ref("profiles/" + myKey()).update(updates); })
    .then(() => {
      if (("avatar" in updates) && previousAvatar && previousAvatar !== updates.avatar) deleteCloudMedia(previousAvatar);
      closeProfileModal();
    })
    .catch((e) => { profileError.textContent = (e && e.message && !/permission|network/i.test(e.message)) ? e.message : "Couldn't save — try again."; })
    .finally(() => { profileSaveBtn.disabled = false; });
});

// ---------- owner dashboard: cloud storage card ----------
const mediaAdmin = el("media-admin"), mediaAdminSummary = el("media-admin-summary"), mediaAdminStatus = el("media-admin-status"),
  mediaMigrateBtn = el("media-migrate-btn"), mediaAdminHint = el("media-admin-hint");
let mediaMigrating = false;
function countInlineMedia() {
  let avatars = 0, groups = 0;
  Object.keys(profilesCache || {}).forEach((k) => { const a = profilesCache[k] && profilesCache[k].avatar; if (typeof a === "string" && a.startsWith("data:")) avatars++; });
  Object.keys(currentGroupsCache || {}).forEach((c) => { const p = currentGroupsCache[c] && currentGroupsCache[c].photo; if (typeof p === "string" && p.startsWith("data:")) groups++; });
  return { avatars, groups };
}
function loadMediaAdmin(keepStatus) {
  if (!mediaAdmin || !isOwner()) return;
  mediaAdminSummary.textContent = "Checking…";
  if (!keepStatus) mediaAdminStatus.textContent = "";
  const inline = countInlineMedia();
  mediaAdminHint.textContent = inline.avatars + " profile photo" + (inline.avatars === 1 ? "" : "s") + " still stored inside the database" +
    (inline.groups ? " (plus " + inline.groups + " group photo" + (inline.groups === 1 ? "" : "s") + " you can see)" : "") + ".";
  cloudSign("avatar").then((cfg) => {
    if (cfg) { mediaAdminSummary.textContent = "On · " + cfg.cloudName; mediaMigrateBtn.disabled = false; }
    else { mediaAdminSummary.textContent = "Not set up"; mediaMigrateBtn.disabled = true; if (!keepStatus) mediaAdminStatus.textContent = "Photo & file storage isn\u2019t connected yet. Add the three Cloudinary keys in Netlify \u2192 Project configuration \u2192 Environment variables, then redeploy. The keys stay on Netlify \u2014 they are never stored in the app."; }
  }).catch((e) => { mediaAdminSummary.textContent = "Unavailable"; mediaMigrateBtn.disabled = true; mediaAdminStatus.textContent = (e && e.message) || "Couldn't reach the upload service."; });
}
function runMediaMigration() {
  if (mediaMigrating || !isOwner()) return;
  mediaMigrating = true;
  mediaMigrateBtn.disabled = true;
  let moved = 0, failed = 0, rounds = 0;
  const step = () => mediaFetch(MEDIA_MIGRATE_ENDPOINT, { limit: 4 }).then((res) => {
    if (res.status === 503) throw new Error("Cloud storage isn't set up yet.");
    if (!res.ok) throw new Error(res.data.error || ("Migration failed (" + res.status + ")"));
    moved += res.data.migrated || 0; failed += res.data.failed || 0; rounds++;
    mediaAdminStatus.textContent = "Moved " + moved + " so far… " + (res.data.remaining || 0) + " left.";
    if ((res.data.remaining || 0) > 0 && ((res.data.migrated || 0) + (res.data.cleared || 0)) > 0 && rounds < 200) return step();
    mediaAdminStatus.textContent = "Done — moved " + moved + " photo" + (moved === 1 ? "" : "s") + " to the cloud" + (failed ? ", " + failed + " failed (try again later)" : "") + ".";
    logAudit("Photo migration finished", "", { category: "storage", meta: { Moved: moved + " photo" + (moved === 1 ? "" : "s"), Failed: failed || "" } });
  });
  step().catch((e) => { mediaAdminStatus.textContent = (e && e.message) || "Migration failed."; })
    .finally(() => { mediaMigrating = false; mediaMigrateBtn.disabled = false; loadMediaAdmin(true); });
}
if (mediaMigrateBtn) mediaMigrateBtn.addEventListener("click", () => {
  appConfirm("Move old photos to the cloud?", "Profile and group photos that are still stored inside the database will be uploaded to Cloudinary a few at a time. Users won't notice anything; the database just gets much lighter.", "Move them").then((ok) => { if (ok) runMediaMigration(); });
});

// ---------- owner dashboard: expired story photo cleanup ----------
const storyCleanupAdmin = el("story-cleanup-admin"), storyCleanupSummary = el("story-cleanup-summary"),
  storyCleanupStatus = el("story-cleanup-status"), storyCleanupBtn = el("story-cleanup-btn");
let storyCleanupRunning = false;
function loadStoryCleanupAdmin() {
  if (!storyCleanupAdmin || !isOwner()) return;
  storyCleanupSummary.textContent = "Daily";
  storyCleanupStatus.textContent = "";
}
if (storyCleanupBtn) storyCleanupBtn.addEventListener("click", () => {
  if (storyCleanupRunning) return;
  appConfirm("Clean up expired story photos now?", "Removes stories (and their photos) that finished their normal 24-hour life more than a day ago. Nothing currently visible to anyone is touched.", "Clean up").then((ok) => {
    if (!ok) return;
    storyCleanupRunning = true; storyCleanupBtn.disabled = true; storyCleanupStatus.textContent = "Cleaning up…";
    ownerTools("cleanup-stories").then((data) => {
      storyCleanupStatus.textContent = "Removed " + (data.removed || 0) + " expired stor" + (data.removed === 1 ? "y" : "ies") +
        (data.cloudDeleted ? " (" + data.cloudDeleted + " cloud photo" + (data.cloudDeleted === 1 ? "" : "s") + " freed)" : "") +
        (data.cloudFailed ? ". " + data.cloudFailed + " cloud delete" + (data.cloudFailed === 1 ? "" : "s") + " failed — will retry next time." : ".");
      logAudit("Story cleanup executed", "", { category: "storage", meta: { Deleted: (data.removed || 0) + " stor" + (data.removed === 1 ? "y" : "ies"), "Cloud photos freed": data.cloudDeleted || "", Failed: data.cloudFailed || "" } }).then(loadAuditLog);
    }).catch((e) => { storyCleanupStatus.textContent = (e && e.message) || "Cleanup failed."; })
      .finally(() => { storyCleanupRunning = false; storyCleanupBtn.disabled = false; });
  });
});

// ---------- owner dashboard: AI bot status ----------
const aiBotAdmin = el("ai-bot-admin"), aiBotAdminSummary = el("ai-bot-admin-summary"), aiBotAdminHint = el("ai-bot-admin-hint"),
  aiBotAdminStatus = el("ai-bot-admin-status"), aiBotTestBtn = el("ai-bot-test-btn");
const PROVIDER_LABEL = { gemini: "Gemini (free)", claude: "Claude" };
function loadAiBotAdmin() {
  if (!aiBotAdmin || !isOwner()) return;
  aiBotAdminSummary.textContent = "Checking…";
  aiBotAdminStatus.textContent = "";
  const me = firebase.auth().currentUser;
  if (!me) { aiBotAdminSummary.textContent = "Unavailable"; aiBotTestBtn.disabled = true; return; }
  me.getIdToken()
    .then((idToken) => fetch(BOT_AI_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ping: true, idToken }) }))
    .then((res) => res.json())
    .then((data) => {
      if (data && data.error === "owner only") {
        aiBotAdminSummary.textContent = "Unavailable";
        aiBotAdminHint.textContent = "The AI status check needs the owner account — if you're the owner, sign in again to refresh your session, then reopen this panel.";
        aiBotTestBtn.disabled = true;
        return;
      }
      if (data && data.configured) {
        aiBotAdminSummary.textContent = "On · " + (PROVIDER_LABEL[data.provider] || data.provider);
        aiBotAdminHint.textContent = "The bot answers questions it doesn't recognise using " + (PROVIDER_LABEL[data.provider] || data.provider) + ", before offering to notify an Admin.";
        aiBotTestBtn.disabled = false;
      } else {
        aiBotAdminSummary.textContent = "Not set up";
        aiBotAdminHint.textContent = "AI answers aren\u2019t switched on yet. Add a free Gemini key (get one at aistudio.google.com/apikey) in Netlify \u2192 Project configuration \u2192 Environment variables, then redeploy. Until then the bot still offers to notify an Admin.";
        aiBotTestBtn.disabled = true;
      }
    })
    .catch((e) => { aiBotAdminSummary.textContent = "Unavailable"; aiBotAdminStatus.textContent = (e && e.message) || "Couldn't reach the AI bot function."; aiBotTestBtn.disabled = true; });
}
if (aiBotTestBtn) aiBotTestBtn.addEventListener("click", () => {
  aiBotTestBtn.disabled = true;
  aiBotAdminStatus.textContent = "Asking…";
  firebase.auth().currentUser.getIdToken()
    .then((idToken) => fetch(BOT_AI_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, question: "BetaChat দিয়ে কী কী করা যায়, এক কথায় বলো", userName: username }),
    }))
    .then((res) => res.json())
    .then((data) => {
      if (data && data.answer) { aiBotAdminStatus.textContent = "🤖 " + data.answer; return; }
      const detail = (data && (data.debug || data.error)) ? " — " + String(data.debug || data.error).slice(0, 180) : "";
      aiBotAdminStatus.textContent = "No answer came back" + detail + (detail ? "" : " — check the key and try again.");
    })
    .catch((e) => { aiBotAdminStatus.textContent = (e && e.message) || "Test failed."; })
    .finally(() => { aiBotTestBtn.disabled = false; });
});

// ---------- owner dashboard: AI bot personality ----------
const botpersonaNameInput = el("botpersona-name-input"), botpersonaNotesInput = el("botpersona-notes-input"),
  botpersonaSaveBtn = el("botpersona-save-btn"), botpersonaStatus = el("botpersona-status");
let botpersonaTone = "friendly", botpersonaEmoji = "light";
function setRadioGroup(selector, attr, value) {
  document.querySelectorAll(selector).forEach((btn) => btn.setAttribute("aria-checked", String(btn.dataset[attr] === value)));
}
function loadBotPersonaAdmin() {
  if (!isOwner()) return;
  db.ref("botConfig").once("value").then((snap) => {
    const cfg = snap.val() || {};
    botpersonaNameInput.value = cfg.name || "";
    botpersonaNotesInput.value = cfg.extraNotes || "";
    botpersonaTone = cfg.tone || "friendly";
    botpersonaEmoji = cfg.emojiLevel || "light";
    setRadioGroup(".botpersona-tone-btn", "tone", botpersonaTone);
    setRadioGroup(".botpersona-emoji-btn", "emoji", botpersonaEmoji);
    botpersonaStatus.textContent = "";
  }).catch(() => { botpersonaStatus.textContent = "Couldn't load the current personality."; });
}
document.querySelectorAll(".botpersona-tone-btn").forEach((btn) => btn.addEventListener("click", () => {
  botpersonaTone = btn.dataset.tone; setRadioGroup(".botpersona-tone-btn", "tone", botpersonaTone);
}));
document.querySelectorAll(".botpersona-emoji-btn").forEach((btn) => btn.addEventListener("click", () => {
  botpersonaEmoji = btn.dataset.emoji; setRadioGroup(".botpersona-emoji-btn", "emoji", botpersonaEmoji);
}));
if (botpersonaSaveBtn) botpersonaSaveBtn.addEventListener("click", () => {
  if (!isOwner()) return;
  const name = botpersonaNameInput.value.trim().slice(0, 30);
  const extraNotes = botpersonaNotesInput.value.trim().slice(0, 300);
  botpersonaSaveBtn.disabled = true; botpersonaStatus.textContent = "Saving…";
  db.ref("botConfig").update({
    name, tone: botpersonaTone, emojiLevel: botpersonaEmoji, extraNotes,
    updatedAt: Date.now(), updatedBy: username
  }).then(() => {
    botpersonaStatus.textContent = "Saved — the bot will use this from its next answer.";
    logAudit("Bot personality updated", "", { category: "bot", meta: { Name: name || "BetaChat Bot", Tone: botpersonaTone, Emoji: botpersonaEmoji, Notes: extraNotes ? "yes" : "" } }).then(loadAuditLog);
  }).catch((e) => { botpersonaStatus.textContent = (e && e.message) || "Couldn't save — try again."; })
    .finally(() => { botpersonaSaveBtn.disabled = false; });
});

// ---------- chat list (live) ----------
let readListeners = {}; // code -> unsubscribe fn
let myReadsCache = {}; // code -> timestamp
let joinRequestListeners = {}; // code -> unsubscribe fn (only set up for groups I admin)
let joinRequestCounts = {}; // code -> pending count
// v106: every member of a group may read its deletion-request slot, so the banner
// stays live even for people who are not group admins (they just get no buttons).
let deletionWatch = {}; // code -> unsubscribe fn
// v106 group-deletion request (see the workflow further down). Declared up here so
// listeners set up during startup can never hit the temporal dead zone.
const DELETION_SLOT = "__delreq";
const DELETION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

let handledInviteLink = false;
function handleInviteLink() {
  if (handledInviteLink || !username) return;
  const code = new URLSearchParams(location.search).get("join");
  if (!code) return; handledInviteLink = true;
  const cleanCode = code.trim().toUpperCase();
  // The code comes from a URL the recipient clicked (attacker-controllable) and is
  // used straight in a db.ref path below. It must be a single legal path segment —
  // no "/" or "." — or db.ref() throws on an empty/odd segment (an uncaught error
  // from a crafted ?join=…), and a "/" could otherwise read or write an unexpected
  // nested path. Legit codes (genCode, dm_/announcement_) are all A–Z 0–9 with "_".
  if (!/^[A-Za-z0-9_\- ]{1,80}$/.test(cleanCode)) return;
  db.ref("groups/" + cleanCode).once("value").then((snap) => {
    if (!snap.exists()) return;
    const g = snap.val();
    if (g.members && g.members[myKey()]) { openChat(cleanCode); return; }
    db.ref("joinRequests/" + cleanCode + "/" + myKey()).set({name:username,ts:Date.now(),via:"invite_link"}).then(() => {
      history.replaceState({}, "", location.pathname); window.alert("Join request sent. A group admin will approve it soon.");
    });
  });
}

// Mirrors handleInviteLink() above, but for a shared profile link
// (?profile=<userkey>, from the "Share my profile" QR/copy-link button).
let handledProfileLink = false;
function handleProfileLink() {
  if (handledProfileLink || !username) return;
  const key = new URLSearchParams(location.search).get("profile");
  if (!key) return; handledProfileLink = true;
  const cleanKey = key.trim().toLowerCase();
  history.replaceState({}, "", location.pathname);
  // Same guard as the invite link: the key is URL-derived and goes straight into a
  // db.ref path. Reject anything that is not a single legal path segment.
  if (!/^[a-z0-9_\- ]{1,80}$/.test(cleanKey)) { showToast("That profile link is not valid.", "error"); return; }
  if (cleanKey === myKey()) { showToast("That's your own profile link.", "info"); return; }
  db.ref("usernames/" + cleanKey).once("value").then((snap) => {
    if (!snap.exists()) { showToast("That profile link is no longer valid.", "error"); return; }
    const name = typeof snap.val() === "string" ? snap.val() : cleanKey;
    openProfileView(cleanKey, name);
  }).catch(() => {});
}

let chatsLoadedOnce = false;   // true once the first usergroups snapshot has arrived
let deletingGroupCode = null;  // v95: set while WE delete a group, so the removal path doesn't toast as if we were kicked
function listenToMyChats() {
  const ref = db.ref("usergroups/" + myKey());
  chatListListener = ref;
  ref.on("value", (snap) => {
    chatsLoadedOnce = true;    // data is here — stop showing "Loading your chats…"
    const codes = snap.exists() ? Object.keys(snap.val()) : [];
    handleInviteLink();
    handleProfileLink();
    // clean up listeners for groups no longer in list
    let dropped = false;
    Object.keys(groupListeners).forEach((code) => {
      if (!codes.includes(code)) {
        groupListeners[code]();
        delete groupListeners[code];
        delete currentGroupsCache[code];
        dropped = true;
        // Removed from a chat while looking at it: leave it instead of showing
        // a frozen view whose message listener is about to be cancelled.
        if (activeChatCode === code) { closeActiveChat(); if (code !== deletingGroupCode) showToast("You are no longer in this chat."); }
      }
    });
    Object.keys(readListeners).forEach((code) => {
      if (!codes.includes(code)) {
        readListeners[code]();
        delete readListeners[code];
        delete myReadsCache[code];
      }
    });
    Object.keys(joinRequestListeners).forEach((code) => {
      if (!codes.includes(code)) {
        joinRequestListeners[code]();
        delete joinRequestListeners[code];
        delete joinRequestCounts[code];
      }
    });
    if (codes.length === 0) currentGroupsCache = {};
    // A chat that disappeared from the list used to stay on screen until some
    // unrelated event re-rendered the list (only the empty case re-rendered).
    if (codes.length === 0 || dropped) renderChatList();
    codes.forEach((code) => {
      if (!groupListeners[code]) {
        const gref = db.ref("groups/" + code);
        const cb = gref.on("value", (gsnap) => {
          if (gsnap.exists()) {
            const newData = gsnap.val();
            const prev = currentGroupsCache[code];
            currentGroupsCache[code] = Object.assign({ code }, newData);
            const isNewActivity = prev && (newData.lastActivity || 0) > (prev.lastActivity || 0);
            const fromSomeoneElse = newData.lastSender && newData.lastSender !== username;
            const notCurrentlyViewing = document.hidden || activeChatCode !== code;
            if (isNewActivity && fromSomeoneElse && notCurrentlyViewing) {
              notifyNewMessage(currentGroupsCache[code]);
            }
            // My own message just landed: one quiet "sent" tick, no vibration and
            // no notification — a muted chat stays silent for *other people's*
            // messages, not for my own send. (BetaNotify.messageEvent decides;
            // guarded so a cached older shell without js/notify.js still runs.)
            if (isNewActivity && newData.lastSender === username && window.BetaNotify && BetaNotify.soundOn()) {
              BetaNotify.chime("send");
            }
            updateJoinRequestListenerFor(code, currentGroupsCache[code]);
          } else {
            delete currentGroupsCache[code];
          }
          renderChatList();
          // Changes made by other members (pin/unpin, rename, photo, timer)
          // used to show up only after the next message arrived.
          if (activeChatCode === code && currentGroupsCache[code]) { refreshChatHeader(); renderPinnedBanner(); }
        }, () => {
          // Read cancelled: we were removed from this chat (or the list entry is
          // stale). Detach quietly instead of throwing permission_denied.
          delete currentGroupsCache[code];
          if (groupListeners[code]) { groupListeners[code](); delete groupListeners[code]; }
          if (activeChatCode === code) closeActiveChat();
          renderChatList();
        });
        groupListeners[code] = () => gref.off("value", cb);
      }
      if (!readListeners[code]) {
        const rref = db.ref("reads/" + code + "/" + myKey());
        const rcb = rref.on("value", (rsnap) => {
          myReadsCache[code] = rsnap.val() || 0;
          renderChatList();
        });
        readListeners[code] = () => rref.off("value", rcb);
      }
    });
  });
}

// Watches joinRequests/{code} live, but only for groups I actually admin —
// no point (and no permission, per the security rules) watching it
// otherwise. Called every time a group's data changes, since admin status
// can change at any moment (promoted/demoted).
function updateJoinRequestListenerFor(code, g) {
  const shouldWatch = !g.isDirect && isGroupAdmin(g, myKey());
  if (shouldWatch && !joinRequestListeners[code]) {
    const jref = db.ref("joinRequests/" + code);
    const jcb = jref.on("value", (jsnap) => {
      const prevCount = joinRequestCounts[code] || 0;
      // v106: this node also carries the group-deletion request slot; only real
      // join requests are counted, otherwise the badge would never clear.
      const n = jsnap.exists() ? Object.values(jsnap.val() || {}).filter((v) => !isDeletionEntry(v)).length : 0;
      joinRequestCounts[code] = n;
      if (n > prevCount) notifyNewJoinRequest(currentGroupsCache[code]);
      renderChatList();
      if (activeChatCode === code) refreshChatSettingsPanel();
      if (activeChatCode === code) refreshDeletionBanner();
    });
    joinRequestListeners[code] = () => jref.off("value", jcb);
  } else if (!shouldWatch && joinRequestListeners[code]) {
    joinRequestListeners[code]();
    delete joinRequestListeners[code];
    delete joinRequestCounts[code];
    renderChatList();
  }
  // Members (not just admins) can read their own group's request slot, so the
  // banner renders for everyone; only admins/owner get the answer buttons.
  // A dedicated listener on the slot keeps it live for non-admin members, who
  // have no joinRequests listener of their own.
  if (!g.isDirect) {
    if (!deletionWatch[code]) {
      const dref = db.ref("joinRequests/" + code + "/" + DELETION_SLOT);
      const dcb = dref.on("value", () => { if (activeChatCode === code) refreshDeletionBanner(); });
      deletionWatch[code] = () => dref.off("value", dcb);
    }
  } else if (deletionWatch[code]) {
    deletionWatch[code]();
    delete deletionWatch[code];
  }
  if (activeChatCode === code) refreshDeletionBanner();
}

function notifyNewJoinRequest(g) {
  if (!g) return;
  if (isNativeApp()) return; // native push isn't wired up for this yet
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const n = new Notification(g.name, { body: "একজন নতুন যোগ দিতে চান — অনুমোদনের অপেক্ষায়" });
    n.onclick = () => { window.focus(); openChat(g.code); membersBtn.click(); n.close(); };
  } catch (e) { /* fail quietly */ }
}

function renderChatList() {
  const chatQuery = (chatListSearch && chatListSearch.value || "").trim().toLowerCase();
  const groups = Object.values(currentGroupsCache).filter((g) => {
    if (!chatQuery) return true;
    const other = g.isDirect ? otherMemberKeys(g).map((k) => profileFor(k, (g.members || {})[k]).name).join(" ") : "";
    return (g.name || "").toLowerCase().includes(chatQuery) || other.toLowerCase().includes(chatQuery);
  }).sort(
    (a, b) => (b.lastActivity || 0) - (a.lastActivity || 0)
  );
  renderAnnouncementBanner();
  renderBirthdayBanner();
  renderAnniversaryBanner();
  renderBirthdayWeek();
  renderInstallBanner();
  if (chatListCount) {
    const nextCount = groups.length ? String(groups.length) : "";
    if (chatListCount.textContent !== nextCount) chatListCount.textContent = nextCount;
  }
// v102: one shared "nothing found" screen for every search — query echoed back,
  // one helpful sentence. Kept as a helper so other surfaces render the same block.
  function noResultsInnerHtml(query) {
    return '<span class="no-results-icon" aria-hidden="true">🔍</span>' +
      "<strong>Nothing matches “" + escapeHtml(String(query || "").trim()) + "”</strong>" +
      "<span>Try another spelling, or clear the search and scroll the full list.</span>";
  }
  const existingRows = new Map();
  Array.from(chatListEl.children).forEach((child) => {
    if (child.classList.contains("chat-row") && child.dataset.code) existingRows.set(child.dataset.code, child);
  });
  const desiredNodes = [];
  // Unread and pending counts describe the whole account, never just the rows a
  // search or filter happens to show. Counting the filtered list made the app
  // badge drop to zero whenever a chat search hid every row.
  let unreadCount = 0;
  Object.values(currentGroupsCache).forEach((g) => {
    const lastRead = myReadsCache[g.code] || 0;
    if ((g.lastActivity || 0) > lastRead && g.lastSender && g.lastSender !== username) unreadCount++;
  });
  if (groups.length === 0) {
    let empty = chatListEl.querySelector(".empty-list-msg");
    const emptyClass = "empty-list-msg" + (chatQuery ? " search-empty-list no-results" : "");
    const emptyHtml = chatQuery ? noResultsInnerHtml(chatQuery)
      : (!chatsLoadedOnce ? "Loading your chats…" : "No chats yet. Create one or join with an invite code.");
    const sig = emptyClass + "\u0001" + emptyHtml;
    if (!empty) {
      empty = document.createElement("div");
      empty.className = emptyClass;
      empty.innerHTML = emptyHtml;
      empty.__bcSig = sig;
    } else if (empty.__bcSig !== sig) {
      empty.className = emptyClass;
      empty.innerHTML = emptyHtml;
      empty.__bcSig = sig;
    }
    desiredNodes.push(empty);
  } else {
    groups.forEach((g) => {
      const memberCount = g.members ? Object.keys(g.members).length : 0;
      const lastRead = myReadsCache[g.code] || 0;
      const unread = (g.lastActivity || 0) > lastRead && g.lastSender && g.lastSender !== username;
      const pendingRequests = joinRequestCounts[g.code] || 0;

      // For DMs, show the other person's live display name + photo instead of
      // the raw "you & them" group name / a name-colored initials circle.
      let rowName = g.name;
      let bdayTag = "";
      let avatarHtml = `<div class="avatar large" style="background:${colorFromName(g.name)}">${escapeHtml(initials(g.name))}</div>`;
      if (g.isDirect) {
        const otherKey = otherMemberKeys(g)[0];
        if (otherKey) {
          const fallback = (g.members && g.members[otherKey]) || g.name;
          const p = profileFor(otherKey, fallback);
          rowName = p.name;
          if (!g.isBotChat && isBirthdayToday(otherKey)) bdayTag = ' <span class="chat-row-bday" title="Birthday today">🎂</span>';
          avatarHtml = `<div class="avatar large" style="background:${p.avatar ? "transparent" : p.color}">${avatarInnerHtml(otherKey, fallback)}</div>`;
        }
      } else if (g.photo) {
        // Groups carry a real photo (the in-chat header shows it) but the list
        // always drew a name-colored initials circle — show the photo instead.
        avatarHtml = `<div class="avatar large" style="background:transparent"><img src="${safeImageSrc(g.photo, "avatar")}" class="avatar-img" alt="" /></div>`;
      }
      const nameHtml = escapeHtml(rowName) + bdayTag + (g.isDirect && otherMemberKeys(g)[0] ? sweetheartNameHtml(otherMemberKeys(g)[0]) : "");
      const metaText = g.lastMessage || (g.isDirect ? "Start a conversation" : memberCount + " member" + (memberCount !== 1 ? "s" : ""));
      const timeText = g.lastActivity ? timeLabel(g.lastActivity) : "";
      const active = activeChatCode === g.code;
      const kind = g.isDirect ? (g.isBotChat ? "bot" : "dm") : "group";
      const ariaLabel = "Open chat: " + rowName;
      const nextParts = { avatarHtml, nameHtml, metaText, pendingRequests, timeText, unread: !!unread, active, kind, ariaLabel };

      let row = existingRows.get(g.code);
      if (!row) {
        row = document.createElement("div");
        row.className = "chat-row" + (active ? " active" : "");
        row.setAttribute("role", "button");
        row.tabIndex = 0;
        row.setAttribute("aria-label", ariaLabel);
        row.dataset.code = g.code;
        row.dataset.kind = kind;
        row.innerHTML = `
      ${avatarHtml}
      <div class="chat-row-info">
        <div class="chat-row-name">${nameHtml}</div>
        <div class="chat-row-meta">${escapeHtml(metaText)}</div>
      </div>
      ${pendingRequests > 0 ? `<div class="chat-row-request-badge" title="Pending join requests">${pendingRequests}</div>` : ""}
      <div class="chat-row-trailing"><span class="chat-row-time">${escapeHtml(timeText)}</span>${unread ? '<span class="chat-row-unread-dot"></span>' : ""}</div>
    `;
        const activateRow = () => {
          const code = row.dataset.code;
          openChat(code);
          if ((joinRequestCounts[code] || 0) > 0) membersBtn.click();
        };
        row.addEventListener("click", activateRow);
        row.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          activateRow();
        });
        row.__bcChat = nextParts;
        existingRows.set(g.code, row);
      } else {
        const prev = row.__bcChat || {};
        if (row.classList.contains("active") !== active) row.classList.toggle("active", active);
        if (row.dataset.kind !== kind) row.dataset.kind = kind;
        if (row.getAttribute("aria-label") !== ariaLabel) row.setAttribute("aria-label", ariaLabel);
        if (prev.avatarHtml !== avatarHtml) {
          const oldAvatar = row.querySelector(":scope > .avatar");
          const tpl = document.createElement("template");
          tpl.innerHTML = avatarHtml;
          const fresh = tpl.content.firstElementChild;
          if (fresh) {
            if (oldAvatar) row.replaceChild(fresh, oldAvatar);
            else row.insertBefore(fresh, row.firstChild);
          }
        }
        if (prev.nameHtml !== nameHtml) {
          const nameEl = row.querySelector(".chat-row-name");
          if (nameEl) nameEl.innerHTML = nameHtml;
        }
        if (prev.metaText !== metaText) {
          const metaEl = row.querySelector(".chat-row-meta");
          if (metaEl) metaEl.textContent = metaText;
        }
        if (prev.pendingRequests !== pendingRequests) {
          let badge = row.querySelector(".chat-row-request-badge");
          if (pendingRequests > 0) {
            if (!badge) {
              badge = document.createElement("div");
              badge.className = "chat-row-request-badge";
              badge.title = "Pending join requests";
              const trailing = row.querySelector(".chat-row-trailing");
              if (trailing && trailing.parentNode === row) row.insertBefore(badge, trailing);
              else row.appendChild(badge);
            }
            badge.textContent = String(pendingRequests);
          } else if (badge) {
            badge.remove();
          }
        }
        if (prev.timeText !== timeText) {
          const timeEl = row.querySelector(".chat-row-time");
          if (timeEl) timeEl.textContent = timeText;
        }
        if (prev.unread !== !!unread) {
          const trailing = row.querySelector(".chat-row-trailing");
          const dot = row.querySelector(".chat-row-unread-dot");
          if (unread) {
            if (!dot && trailing) {
              const freshDot = document.createElement("span");
              freshDot.className = "chat-row-unread-dot";
              trailing.appendChild(freshDot);
            }
          } else if (dot) {
            dot.remove();
          }
        }
        row.__bcChat = nextParts;
      }
      desiredNodes.push(row);
    });
  }
  // Keep existing rows (and their avatars/images) in place — only move, add, or
  // remove the nodes whose order or content actually changed.
  let cursor = chatListEl.firstChild;
  desiredNodes.forEach((node) => {
    if (node === cursor) { cursor = cursor.nextSibling; return; }
    chatListEl.insertBefore(node, cursor);
  });
  while (cursor) {
    const next = cursor.nextSibling;
    cursor.remove();
    cursor = next;
  }
  const totalPendingRequests = Object.values(joinRequestCounts).reduce((sum, n) => sum + n, 0);
  updateAppBadge(Object.keys(currentGroupsCache).length === 0 ? 0 : unreadCount + totalPendingRequests);
}

// ---------- create / join ----------
if (chatListSearch) chatListSearch.addEventListener("input", () => { chatListSearchClear.classList.toggle("hidden", !chatListSearch.value); renderChatList(); });
chatListSearchClear.addEventListener("click", () => { chatListSearch.value = ""; chatListSearchClear.classList.add("hidden"); renderChatList(); chatListSearch.focus(); });
function openNewChatModal() { modalBackdrop.classList.remove("hidden"); switchTab("create"); }
newChatBtn.addEventListener("click", openNewChatModal);
emptyNewChatBtn.addEventListener("click", openNewChatModal);
document.querySelectorAll("[data-empty-action]").forEach((btn) => btn.addEventListener("click", () => { openNewChatModal(); createNameInput.value = btn.dataset.emptyAction; createNameInput.focus(); }));
modalCancel.addEventListener("click", () => modalBackdrop.classList.add("hidden"));
tabCreate.addEventListener("click", () => switchTab("create"));
tabJoin.addEventListener("click", () => switchTab("join"));
tabDm.addEventListener("click", () => switchTab("dm"));
tabFriends.addEventListener("click", () => { modalBackdrop.classList.add("hidden"); friendsBtn.click(); });

function switchTab(mode) {
  resetFormFieldGroup(createError, [createNameInput]);
  resetFormFieldGroup(joinError, [joinCodeInput]);
  resetFormFieldGroup(dmError, [dmUsernameInput]);
  tabCreate.classList.toggle("active", mode === "create");
  tabJoin.classList.toggle("active", mode === "join");
  tabDm.classList.toggle("active", mode === "dm");
  paneCreate.classList.toggle("hidden", mode !== "create");
  paneJoin.classList.toggle("hidden", mode !== "join");
  paneDm.classList.toggle("hidden", mode !== "dm");
}

createBtn.addEventListener("click", () => {
  const name = createNameInput.value.trim();
  clearFormFieldError(createError, createNameInput);
  if (!name) { showFormFieldError(createError, createNameInput, "Name your chat."); return; }
  let code;
  try {
    code = genCode();
  } catch (_) {
    createError.textContent = "Couldn't create a secure invite code. Please reopen BetaChat and try again.";
    return;
  }
  const group = {
    name,
    description: createDescriptionInput.value.trim(),
    members: { [myKey()]: username },
    admins: { [myKey()]: true },
    createdAt: Date.now(),
    lastActivity: Date.now(),
    lastSender: username
  };
  db.ref("groups/" + code).set(group)
    .then(() => db.ref("messages/" + code + "/placeholder").set(true).catch(() => {}))
    .then(() => db.ref("usergroups/" + myKey() + "/" + code).set(true))
    .then(() => {
      createNameInput.value = "";
      createDescriptionInput.value = "";
      modalBackdrop.classList.add("hidden");
      openChat(code);
    })
    .catch(() => { createError.textContent = "Couldn't create the chat. Try again."; });
});

joinBtn.addEventListener("click", () => {
  const code = joinCodeInput.value.trim().toUpperCase();
  clearFormFieldError(joinError, joinCodeInput);
  if (!code) { showFormFieldError(joinError, joinCodeInput, "Enter an invite code."); return; }
  joinBtn.disabled = true;
  db.ref("groups/" + code).once("value").then((snap) => {
    if (!snap.exists()) { joinError.textContent = "No chat found with that code."; joinBtn.disabled = false; return; }
    const g = snap.val() || {};
    if (g.isDirect) { joinError.textContent = "That code belongs to a private chat, not a group."; joinBtn.disabled = false; return; }
    // Already a member (e.g. re-entering an old code) — just open it, no
    // need to go through approval again.
    if (g.members && g.members[myKey()]) {
      joinCodeInput.value = "";
      modalBackdrop.classList.add("hidden");
      openChat(code);
      joinBtn.disabled = false;
      return;
    }
    // Knowing the code no longer joins you in instantly — it files a
    // request that a group admin has to approve first (see the "Join
    // requests" section of the Members panel).
    db.ref("joinRequests/" + code + "/" + myKey()).set({ name: username, ts: Date.now() })
      .then(() => {
        joinCodeInput.value = "";
        modalBackdrop.classList.add("hidden");
        window.alert("অনুরোধ পাঠানো হয়েছে। ঐ চ্যাটের একজন Admin অনুমোদন করলে আপনি যোগ দিতে পারবেন।");
      })
      .catch(() => { joinError.textContent = "Couldn't send join request. Check the code and try again."; })
      .finally(() => { joinBtn.disabled = false; });
  }).catch(() => { joinError.textContent = "Couldn't join. Check the code and try again."; joinBtn.disabled = false; });
});

dmBtn.addEventListener("click", () => {
  const target = dmUsernameInput.value.trim();
  dmError.textContent = "";
  clearFormFieldError(dmError, dmUsernameInput);
  if (!target) { showFormFieldError(dmError, dmUsernameInput, "Enter a username."); return; }
  if (target.toLowerCase() === username.toLowerCase()) { showFormFieldError(dmError, dmUsernameInput, "That's you."); return; }

  const targetKey = keyFor(target);
  db.ref("usernames/" + targetKey).once("value").then((snap) => {
    if (!snap.exists()) { dmError.textContent = "No user found with that username."; return; }
    // Older accounts stored just `true`; newer ones store the real display name.
    const targetName = typeof snap.val() === "string" ? snap.val() : target;
    openOrCreateDm(targetKey, targetName).then(() => {
      dmUsernameInput.value = "";
      modalBackdrop.classList.add("hidden");
    });
  }).catch(() => { dmError.textContent = "Couldn't start the chat. Try again."; });
});

// Shared by "Message someone", and the Friends list's "Message" button.
function openOrCreateDm(targetKey, targetName) {
  const dmCode = "dm_" + [myKey(), targetKey].sort().join("_");
  return db.ref("groups/" + dmCode).once("value").then((gsnap) => {
    const alreadyExists = gsnap.exists();
    const finish = () => {
      db.ref("usergroups/" + myKey() + "/" + dmCode).set(true);
      db.ref("usergroups/" + targetKey + "/" + dmCode).set(true);
      // v119: open with the chat's real record already in hand. Waiting for the
      // usergroups listener left the header showing the previous conversation
      // for a moment, which is what made "message a new person" look stuck on
      // whoever was there before.
      if (!currentGroupsCache[dmCode]) {
        const known = alreadyExists && gsnap.val() ? Object.assign({ code: dmCode }, gsnap.val()) : null;
        currentGroupsCache[dmCode] = known || {
          code: dmCode,
          name: [username, targetName].sort().join(" & "),
          isDirect: true,
          members: { [myKey()]: username, [targetKey]: targetName },
          createdAt: Date.now(),
          lastActivity: Date.now(),
          lastSender: username
        };
        renderChatList();
      }
      openChat(dmCode);
    };
    if (alreadyExists) {
      finish();
      return;
    }
    return db.ref("groups/" + dmCode).set({
      name: [username, targetName].sort().join(" & "),
      isDirect: true,
      members: { [myKey()]: username, [targetKey]: targetName },
      createdAt: Date.now(),
      lastActivity: Date.now(),
      lastSender: username
    }).then(() => db.ref("messages/" + dmCode + "/placeholder").set(true).catch(() => {}))
      .then(finish);
  }, () => {
    // Exists, but we're not a member (e.g. the other side created it alone):
    // a participant named in the code may join it.
    return db.ref("groups/" + dmCode + "/members/" + myKey()).set(username).then(() => {
      db.ref("usergroups/" + myKey() + "/" + dmCode).set(true);
      openChat(dmCode);
    });
  });
}

// Sends a message into the (auto-created if needed) DM between the current
// user and targetKey, WITHOUT switching the current user's open chat — used
// for automated system messages (e.g. admin/verified congratulations) sent
// while the owner is still working inside the Manage Users panel.
function sendAutoMessageTo(targetKey, targetName, text, retried) {
  const dmCode = "dm_" + [myKey(), targetKey].sort().join("_");
  return db.ref("groups/" + dmCode).once("value").then((gsnap) => {
    const finish = () => {
      db.ref("usergroups/" + myKey() + "/" + dmCode).set(true);
      db.ref("usergroups/" + targetKey + "/" + dmCode).set(true);
      const msg = { sender: myKey(), ts: Date.now(), text };
      db.ref("messages/" + dmCode).push(msg);
      // same bookkeeping as a normal send, so the chat list shows a preview instead of "Start a conversation"
      const preview = String(text || "").replace(/\s*\n\s*/g, " ").slice(0, 100);
      db.ref("groups/" + dmCode).update({ lastActivity: Date.now(), lastSender: username, lastMessage: preview }).catch(() => {});
      triggerPushNotification(dmCode, username, text);
    };
    if (gsnap.exists()) { finish(); return; }
    return db.ref("groups/" + dmCode).set({
      name: [username, targetName].sort().join(" & "),
      isDirect: true,
      members: { [myKey()]: username, [targetKey]: targetName },
      createdAt: Date.now(),
      lastActivity: Date.now(),
      lastSender: username
    }).then(() => db.ref("messages/" + dmCode + "/placeholder").set(true).catch(() => {}))
      .then(finish);
  }).catch(() => {
    // The DM exists but we're not (or no longer) in it. A participant named in
    // the code may re-join; if even that fails, drop the courtesy message.
    if (retried) return;
    return db.ref("groups/" + dmCode + "/members/" + myKey()).set(username)
      .then(() => sendAutoMessageTo(targetKey, targetName, text, true)).catch(() => {});
  });
}

function adminCongratsMessage(targetName) {
  return `🎉 Congratulations ${targetName}! আপনাকে এখন Admin বানানো হয়েছে।

✅ Admin হিসেবে আপনি যা করতে পারবেন:
• যেকোনো message বা story delete করতে পারবেন (নিজের হোক বা অন্য কারো)
• স্বয়ংক্রিয়ভাবে Verified badge (নীল টিক) পাবেন
• সাধারণ (admin/owner নন এমন) user-দের block/unblock করতে পারবেন

❌ Admin হিসেবে আপনি যা করতে পারবেন না:
• অন্য কাউকে admin বানাতে বা admin থেকে সরাতে পারবেন না
• কাউকে verify/unverify করতে পারবেন না
• অন্য কোনো admin বা owner-কে block করতে পারবেন না

⚠️ মেনে চলতে হবে এমন নিয়ম:
• ক্ষমতার অপব্যবহার করা যাবে না — শুধু প্রকৃত প্রয়োজনে message/story delete বা user block করবেন
• ব্যক্তিগত রাগ বা পক্ষপাতিত্ব করে কাউকে block/delete করা যাবে না
• অন্যদের সাথে খারাপ ব্যবহার বা হয়রানি করা যাবে না

এই নিয়ম ভঙ্গ করলে owner যেকোনো সময় আপনাকে admin থেকে সরিয়ে দিতে পারবেন। দায়িত্বের সাথে ব্যবহার করার জন্য ধন্যবাদ! 🙏`;
}

function verifiedCongratsMessage(targetName) {
  return `🎉 Congratulations ${targetName}! আপনাকে এখন Verified badge (নীল টিক ✅) দেওয়া হয়েছে।

এর মানে হলো owner আপনার account-টি নিশ্চিত/বিশ্বস্ত হিসেবে চিহ্নিত করেছেন।

owner চাইলে যেকোনো সময় এই badge সরিয়ে নিতে পারবেন, তাই সবার সাথে ভালো আচরণ বজায় রাখুন। ধন্যবাদ! 🙏`;
}

function adminRemovedMessage(targetName) {
  return `আপনার Admin ক্ষমতা প্রত্যাহার করা হয়েছে, ${targetName}।

এখন থেকে আপনি আর অন্যদের message/story delete বা কাউকে block/unblock করতে পারবেন না, এবং automatic verified badge-ও আর থাকবে না (owner আলাদাভাবে verify না করে থাকলে)।

কোনো প্রশ্ন থাকলে owner-এর সাথে যোগাযোগ করুন।`;
}

function verifiedRemovedMessage(targetName) {
  return `আপনার Verified badge (নীল টিক) সরিয়ে নেওয়া হয়েছে, ${targetName}।

কোনো প্রশ্ন থাকলে owner-এর সাথে যোগাযোগ করুন।`;
}

// ---------- help bot ----------
// A virtual account ("bot") that DMs with every user. It answers common
// how-to questions with simple keyword matching, and — if someone asks to
// talk to the admin/owner — files an "appointment request" that owners can
// see and review (along with the full chat transcript) from the 🤖 panel.
const BOT_KEY = "bot";
const BOT_NAME = "BetaChat Bot";
function botDmCodeFor(userKey) { return "dm_" + [BOT_KEY, userKey].sort().join("_"); }

let botDmEnsureTask = null; // { key, promise } — one ensure per account at a time
// Resolves true only when a missing membership row was actually written, so callers can
// tell a real repair from "nothing to do" or a refused/failed write. Never throws.
function ensureBotDm() {
  const me = myKey();
  if (!me) return Promise.resolve(false);
  if (botDmEnsureTask && botDmEnsureTask.key === me) return botDmEnsureTask.promise;
  const code = botDmCodeFor(me);
  // The server ensures the constant bot-name row during account setup.
  // Identity registrations are never created from the browser.
  db.ref("verified/" + BOT_KEY).once("value").then((snap) => {
    if (!snap.exists()) db.ref("verified/" + BOT_KEY).set(true).catch(() => {});
  }).catch(() => {});
  const work = db.ref("groups/" + code).once("value").then((gsnap) => {
    db.ref("usergroups/" + me + "/" + code).set(true).catch(() => {});
    db.ref("botConversations/" + me).set({ name: username, lastTs: Date.now() }).catch(() => {});
    if (gsnap.exists()) {
      // v115: a Bot chat that exists but lost this account from `members` is unreadable and
      // cannot be posted in (the rules require membership). Repair it instead of trusting
      // that the group exists. The members rule allows a user to add their own key to a
      // dm_*_<key> chat, so this heals on the next sign-in with no Admin step.
      const g = gsnap.val() || {};
      if (!g.members || !(me in g.members)) {
        return db.ref("groups/" + code + "/members/" + me).set(username || me).then(() => {
          if (activeChatCode === code) listenToMessages(code);
          return true;
        }).catch((err) => {
          console.warn("[betachat] Bot chat membership repair was refused:", err && err.message);
          return false;
        });
      }
      return false;
    }
    return db.ref("groups/" + code).set({
      name: BOT_NAME,
      isDirect: true,
      isBotChat: true,
      members: { [BOT_KEY]: BOT_NAME, [me]: username },
      createdAt: Date.now(),
      lastActivity: Date.now(),
      lastSender: BOT_NAME
    }).then(() => {
      const welcome = `👋 Hi ${username}! আমি BetaChat Bot — যেকোনো সময় app ব্যবহার নিয়ে প্রশ্ন করতে পারেন (friend, group, story, verified badge, block ইত্যাদি নিয়ে)।

Owner/admin-এর সাথে সরাসরি কথা বলতে চাইলে লিখুন "talk to admin" বা "contact owner" — আমি owner-কে জানিয়ে দেব।`;
      return db.ref("messages/" + code).push({ sender: BOT_NAME, ts: Date.now(), text: welcome }).then(() => false);
    }).catch((err) => {
      console.warn("[betachat] Bot chat setup failed:", err && err.message);
      return false;
    });
  }).catch((err) => {
    console.warn("[betachat] Bot chat check failed:", err && err.message);
    return false;
  });
  const task = { key: me };
  task.promise = work.then((repaired) => {
    if (botDmEnsureTask === task) botDmEnsureTask = null;
    return repaired;
  }, (err) => {
    if (botDmEnsureTask === task) botDmEnsureTask = null;
    console.warn("[betachat] Bot chat check failed:", err && err.message);
    return false;
  });
  botDmEnsureTask = task;
  return task.promise;
}

function botReplyFor(text) {
  const t = (text || "").toLowerCase().trim();
  // A keyword must appear as a WHOLE WORD. The old `t.includes("hi")` also
  // matched "this", "chill" and "machine", which is exactly why casual
  // messages got the canned welcome line instead of a real answer.
  const word = (...ws) => ws.some((w) => new RegExp("(^|[^\\p{L}])" + w + "([^\\p{L}]|$)", "u").test(t));
  const has = (...ws) => ws.some((w) => t.includes(w));
  // A greeting is conversation, not an FAQ row: it goes to the AI (which now
  // remembers the last few turns). Only a message that is *entirely* a
  // greeting counts — "hi, ami group banate chai" is not.
  const greetingOnly = /^(hi+|hey+|hello+|yo|hola|salam|assalam\w*|আসসালামু\w*|সালাম|হাই+|হ্যালো+|হেলো+|নমস্কার)[\s!.,?~…👍🙂😊😄👋]*$/u.test(t);

  const explicitAdminAsk = has(
    "talk to admin", "talk to owner", "contact admin", "contact owner", "appointment",
    "meet owner", "meet admin", "need an admin", "need admin", "want admin", "want an admin",
    "speak to admin", "speak with admin", "admin help", "help from admin", "real person",
    "human please", "talk to a human",
    "স্বত্বাধিকারী", "owner এর সাথে", "admin এর সাথে", "এডমিন দরকার", "এডমিনের সাথে",
    "অ্যাডমিনের সাথে", "মানুষের সাথে কথা"
  );
  // Also catch looser phrasing that mentions admin/owner *and* clearly wants
  // to reach/talk to one, even if it doesn't match an exact phrase above
  // (e.g. "i need an admin to talk").
  const mentionsAdminOrOwner = word("admin", "owner") || has("অ্যাডমিন", "এডমিন");
  const wantsToReachSomeone = word("talk", "speak", "contact", "reach") ||
    has("চাই", "দরকার", "লাগবে", "কথা বল", "যোগাযোগ");
  if (explicitAdminAsk || (mentionsAdminOrOwner && wantsToReachSomeone)) {
    // If the person asking is themselves the only Owner/Admin, filing a
    // request and promising "an Admin will contact you" would be a lie —
    // there's no one else to notify. Say so plainly instead of looping.
    if (isSiteAdmin() && !hasOtherAdminToNotify()) {
      return "আপনি নিজেই এই মুহূর্তে একমাত্র Admin/Owner — জানানোর মতো অন্য কোনো Admin নেই। অন্য কাউকে Admin বানালে তারা ভবিষ্যতে এই ধরনের request পাবেন এবং সাহায্য করতে পারবেন।";
    }
    return { isAppointment: true };
  }
  if (greetingOnly) return { isFallback: true, soft: true };
  if (word("friend", "friends") || has("বন্ধু")) {
    return "বন্ধু যোগ করতে: তাদের profile-এ গিয়ে বা username দিয়ে খুঁজে 'Add friend' চাপুন। তারা accept করলে friend list-এ চলে আসবে।";
  }
  if (word("group", "groups") || has("গ্রুপ")) {
    return "নতুন group বানাতে '+ New chat' → Create group চাপুন। Existing group-এ join করতে ওই group-এর code দিয়ে join করুন।";
  }
  if (word("story", "stories") || has("স্টোরি")) {
    return "Story দিতে sidebar-এর উপরে 'Add story' আইকনে চাপুন — ছবি/টেক্সট দিতে পারবেন, ২৪ ঘণ্টা পর নিজে থেকে মুছে যাবে।";
  }
  if (word("verified", "verify", "badge", "tick") || has("ভেরিফাই", "নীল টিক")) {
    return "Verified badge (নীল টিক) শুধু owner দিতে পারেন। এটার জন্য owner/admin-এর সাথে যোগাযোগ করতে চাইলে লিখুন 'talk to admin'।";
  }
  if (word("block", "blocked", "unblock") || has("ব্লক")) {
    return "Block হলে login করা যায় কিন্তু message পাঠানো যায় না। কোনো ভুল বোঝাবুঝি মনে হলে 'talk to admin' লিখে owner-কে জানান।";
  }
  if (word("password", "passcode") || has("পাসওয়ার্ড")) {
    return "এখনো password reset ফিচার নেই — ভুলে গেলে নতুন username দিয়ে account বানাতে হবে, অথবা 'talk to admin' লিখে owner-এর সাহায্য নিন।";
  }
  // Anything else is a conversation, not a keyword lookup. The old code had a
  // canned "friend, group, story…" welcome here for anyone who typed "hi",
  // plus a generic admin explainer that fired on the bare word "admin"; both
  // are gone — the AI answers, and only a failed answer offers the Admin
  // hand-off (a greeting falls back to a plain friendly line instead).
  if (isSiteAdmin() && !hasOtherAdminToNotify()) {
    return { isFallback: true, soft: true };
  }
  return { isFallback: true };
}

// True if there is at least one Owner/Admin *other* than whoever is
// currently chatting with the bot — i.e. someone who could actually receive
// and act on an escalated help request. Without this check, the only
// Admin/Owner filing a request against themselves would get a confirmation
// promising contact that will never come.
function hasOtherAdminToNotify() {
  const all = new Set(ownerKeysFromProfiles().concat(Object.keys(adminsCache)));
  all.delete(myKey());
  return all.size > 0;
}

// Loose yes/no matching for the bot's "should I tell the Admins?" offer —
// covers common English and Bengali spellings/typos people actually type.
function isAffirmativeReply(text) {
  const s = (text || "").trim().toLowerCase();
  return ["yes", "yeah", "yep", "ok", "okay", "sure", "হ্যাঁ", "হ্যা", "হয়", "জি", "জ্বি", "হুম", "হুঁ"].includes(s);
}
function isNegativeReply(text) {
  const s = (text || "").trim().toLowerCase();
  return ["no", "nah", "nope", "না", "নাহ", "নো"].includes(s);
}

// Holds the question the bot most recently offered to escalate, while it
// waits for the user's yes/no reply. Cleared as soon as it's used (or a
// non-yes/no message moves the conversation on).
let pendingAdminHelpQuestion = null;
let pendingAdminHelpUser = null;

// One place that writes a bot reply and keeps the chat-list preview honest.
const BOT_TEXT_LIMIT = 4000;
const BOT_TRUNCATION_NOTE = "\n\n[উত্তরের বাকি অংশ সীমার কারণে বাদ গেছে; নির্দিষ্ট অংশটি আবার জিজ্ঞেস করুন।]";
function fitBotText(text) {
  const answer = String(text || "").trim();
  if (answer.length <= BOT_TEXT_LIMIT) return answer;
  return answer.slice(0, BOT_TEXT_LIMIT - BOT_TRUNCATION_NOTE.length).trimEnd() + BOT_TRUNCATION_NOTE;
}
function pushBotText(code, text) {
  return Promise.resolve(db.ref("messages/" + code).push({ sender: BOT_NAME, ts: Date.now(), text: fitBotText(text) })).then(() => {
    Promise.resolve(db.ref("groups/" + code + "/lastActivity").set(Date.now())).catch(() => console.warn("[betachat] Bot activity preview was not updated"));
    Promise.resolve(db.ref("groups/" + code + "/lastSender").set(BOT_NAME)).catch(() => console.warn("[betachat] Bot sender preview was not updated"));
  });
}

// Bot feature preferences are user-controlled. The local copy is UID-scoped;
// the private Firebase path syncs it across devices after the rules addendum is
// installed. A permission failure never blocks chat and never changes rules.
const BOT_MEMORY_DEFAULT = Object.freeze({ enabled: false, language: "auto", style: "simple", topics: "" });
const BOT_ATTACHMENT_LIMIT = 2 * 1024 * 1024;
const botMemoryCloudUnavailable = new Set();
const botFeedbackCloudUnavailable = new Set();
const botFeedbackSyncInFlight = new Set();
let botWorkingChatCode = null;
let botMemoryDialogUid = null;
let selectedBotAttachment = null;
const botVisualQuestionIds = new Set();
function isBotVisualQuestion(uid, messageId) {
  if (botVisualQuestionIds.has(messageId)) return true;
  try { return (JSON.parse(localStorage.getItem("betachat-bot-visual-questions-v1:" + uid) || "[]") || []).includes(messageId); }
  catch (_) { return false; }
}
function rememberBotVisualQuestion(uid, messageId) {
  botVisualQuestionIds.add(messageId);
  try {
    const key = "betachat-bot-visual-questions-v1:" + uid;
    const ids = JSON.parse(localStorage.getItem(key) || "[]").filter((id) => typeof id === "string" && id !== messageId);
    ids.push(messageId); localStorage.setItem(key, JSON.stringify(ids.slice(-100)));
  } catch (_) {}
}
const botMemoryBackdrop = document.getElementById("modal-bot-memory-backdrop");
const botAttachmentBackdrop = document.getElementById("modal-bot-attachment-backdrop");
const botFeatureUid = () => firebase.auth().currentUser && firebase.auth().currentUser.uid;
const botMemoryStorageKey = (uid) => "betachat-bot-memory-v1:" + uid;
const botFeedbackStorageKey = (uid) => "betachat-bot-feedback-v1:" + uid;
const botUserDataPath = (userKey = myKey()) => "botUserData/" + userKey;
function cleanBotMemory(value) {
  const input = value && typeof value === "object" ? value : {};
  return {
    enabled: input.enabled === true,
    language: ["auto", "Bangla", "Banglish", "English"].includes(input.language) ? input.language : "auto",
    style: ["simple", "step-by-step", "concise"].includes(input.style) ? input.style : "simple",
    topics: typeof input.topics === "string" ? input.topics.slice(0, 500) : "",
    updatedAt: Number.isFinite(Number(input.updatedAt)) ? Number(input.updatedAt) : Date.now(),
  };
}
function loadBotMemoryLocal(uid) {
  try { return cleanBotMemory(JSON.parse(localStorage.getItem(botMemoryStorageKey(uid)) || "{}")); }
  catch (_) { return cleanBotMemory(BOT_MEMORY_DEFAULT); }
}
async function loadBotMemory(uid) {
  const local = loadBotMemoryLocal(uid);
  if (botMemoryCloudUnavailable.has(uid)) return { memory: local, synced: false };
  try {
    const memoryPath = botUserDataPath() + "/memory";
    const hadLocalCopy = localStorage.getItem(botMemoryStorageKey(uid)) !== null;
    const snap = await db.ref(memoryPath).once("value");
    if (snap.exists()) {
      const cloud = cleanBotMemory(snap.val());
      if (hadLocalCopy && local.updatedAt > cloud.updatedAt) {
        await db.ref(memoryPath).set(local);
        return { memory: local, synced: true };
      }
      localStorage.setItem(botMemoryStorageKey(uid), JSON.stringify(cloud));
      return { memory: cloud, synced: true };
    }
    if (hadLocalCopy) {
      await db.ref(memoryPath).set(local);
    }
    return { memory: local, synced: true };
  } catch (_) { botMemoryCloudUnavailable.add(uid); return { memory: local, synced: false }; }
}
async function saveBotMemory(uid, memory) {
  const clean = cleanBotMemory({ ...memory, updatedAt: Date.now() });
  localStorage.setItem(botMemoryStorageKey(uid), JSON.stringify(clean));
  if (botMemoryCloudUnavailable.has(uid)) return { memory: clean, synced: false };
  try { await db.ref(botUserDataPath() + "/memory").set(clean); return { memory: clean, synced: true }; }
  catch (_) { botMemoryCloudUnavailable.add(uid); return { memory: clean, synced: false }; }
}
function getEnabledBotMemory(uid) {
  const memory = loadBotMemoryLocal(uid);
  return memory.enabled ? memory : null;
}
function readBotFeedback(uid) {
  try { const value = JSON.parse(localStorage.getItem(botFeedbackStorageKey(uid)) || "{}"); return value && typeof value === "object" ? value : {}; }
  catch (_) { return {}; }
}
function syncBotFeedback(uid) {
  const user = firebase.auth().currentUser;
  if (!user || user.uid !== uid || botFeedbackCloudUnavailable.has(uid) || botFeedbackSyncInFlight.has(uid)) return;
  const path = botUserDataPath(myKey()) + "/feedback";
  botFeedbackSyncInFlight.add(uid);
  db.ref(path).once("value").then(async (snap) => {
    if (firebase.auth().currentUser !== user) return;
    const cloud = snap.val() && typeof snap.val() === "object" ? snap.val() : {};
    const sources = [cloud, readBotFeedback(uid)];
    const merged = {};
    sources.forEach((source) => Object.keys(source).forEach((id) => {
      const value = source[id];
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !value || !["helpful", "not-helpful"].includes(value.rating)) return;
      const entry = { rating: value.rating, reason: typeof value.reason === "string" ? value.reason.slice(0, 300) : "", ts: Number.isFinite(Number(value.ts)) ? Number(value.ts) : 0 };
      if (!merged[id] || entry.ts > merged[id].ts) merged[id] = entry;
    }));
    const ids = Object.keys(merged).sort((a, b) => merged[b].ts - merged[a].ts);
    ids.slice(100).forEach((id) => delete merged[id]);
    localStorage.setItem(botFeedbackStorageKey(uid), JSON.stringify(merged));
    for (const id of Object.keys(merged)) {
      if (!cloud[id] || Number(cloud[id].ts || 0) < merged[id].ts) await db.ref(path + "/" + id).set(merged[id]);
    }
    for (const id of Object.keys(cloud)) {
      if (/^[A-Za-z0-9_-]{1,128}$/.test(id) && !merged[id]) await db.ref(path + "/" + id).remove();
    }
    if (firebase.auth().currentUser === user && activeChatCode === botDmCodeFor(myKey())) renderMessages(lastRenderedMsgs);
  }).catch(() => { botFeedbackCloudUnavailable.add(uid); }).finally(() => { botFeedbackSyncInFlight.delete(uid); });
}
async function saveBotFeedback(messageId, rating) {
  const user = firebase.auth().currentUser, uid = user && user.uid, userKey = uid && myKey();
  if (!uid || !userKey || !/^[A-Za-z0-9_-]{1,128}$/.test(messageId || "") || !["helpful", "not-helpful"].includes(rating)) return;
  let reason = "";
  if (rating === "not-helpful") {
    reason = await appPrompt("What was wrong? (optional)", "Your note stays private to your account.", { placeholder: "For example: wrong step or misunderstood question", okLabel: "Save feedback" });
    if (reason === null || firebase.auth().currentUser !== user) return;
  }
  const feedback = readBotFeedback(uid);
  feedback[messageId] = { rating, reason: String(reason || "").trim().slice(0, 300), ts: Date.now() };
  const ids = Object.keys(feedback).sort((a, b) => feedback[b].ts - feedback[a].ts);
  ids.slice(100).forEach((id) => delete feedback[id]);
  localStorage.setItem(botFeedbackStorageKey(uid), JSON.stringify(feedback));
  let synced = false;
  if (!botFeedbackCloudUnavailable.has(uid)) {
    try { await db.ref(botUserDataPath(userKey) + "/feedback/" + messageId).set(feedback[messageId]); synced = true; }
    catch (_) { botFeedbackCloudUnavailable.add(uid); }
  }
  if (firebase.auth().currentUser !== user) return;
  renderMessages(lastRenderedMsgs);
  showToast(synced ? "Thanks — feedback saved to your account." : "Thanks — feedback saved in this browser.", "success");
}
function renderBotMarkdownHtml(text) {
  const escaped = escapeHtml(String(text || ""));
  const inline = (value) => linkifyEscaped(value
    .replace(/\\\(([^\n]+?)\\\)/g, '<span class="bot-math">$1</span>')
    .replace(/\$([^$\n]+)\$/g, '<span class="bot-math">$1</span>')
    .replace(/`([^`\n]+)`/g, '<code class="bot-inline-code">$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|$)/g, "$1<em>$2</em>"), (segment) => segment);
  return escaped.split(/```[^\n]*\n([\s\S]*?)```/g).map((part, index) => {
    if (index % 2) return '<pre class="bot-code-block"><code>' + part.replace(/\n$/, "") + "</code></pre>";
    const blocks = part.trim().split(/\n{2,}/).filter(Boolean);
    return blocks.map((block) => {
      if (block.startsWith("$$") && block.endsWith("$$") && block.length > 4) return '<div class="bot-display-math">' + block.slice(2, -2).trim() + "</div>";
      const lines = block.split("\n");
      if (lines.every((line) => /^\s*[-*]\s+/.test(line))) return "<ul>" + lines.map((line) => "<li>" + inline(line.replace(/^\s*[-*]\s+/, "")) + "</li>").join("") + "</ul>";
      if (lines.every((line) => /^\s*\d+[.)]\s+/.test(line))) return "<ol>" + lines.map((line) => "<li>" + inline(line.replace(/^\s*\d+[.)]\s+/, "")) + "</li>").join("") + "</ol>";
      return "<p>" + lines.map(inline).join("<br>") + "</p>";
    }).join("");
  }).join("");
}
function openBotMemory() {
  const uid = botFeatureUid();
  if (!uid) return;
  botMemoryDialogUid = uid;
  botMemoryBackdrop.classList.remove("hidden");
  loadBotMemory(uid).then(({ memory, synced }) => {
    if (botFeatureUid() !== uid || botMemoryDialogUid !== uid || botMemoryBackdrop.classList.contains("hidden")) return;
    document.getElementById("bot-memory-enabled").checked = memory.enabled;
    document.getElementById("bot-memory-language").value = memory.language;
    document.getElementById("bot-memory-style").value = memory.style;
    document.getElementById("bot-memory-topics").value = memory.topics;
    document.getElementById("bot-memory-status").textContent = synced ? "Synced to your account. You can edit or clear these preferences." : "Showing this browser's saved copy. Add the private Bot data rules to sync across devices.";
  });
}
document.getElementById("bot-memory-open").addEventListener("click", openBotMemory);
document.getElementById("bot-memory-close").addEventListener("click", () => { botMemoryDialogUid = null; botMemoryBackdrop.classList.add("hidden"); });
document.getElementById("bot-memory-save").addEventListener("click", async () => {
  const user = firebase.auth().currentUser, uid = user && user.uid; if (!uid || botMemoryDialogUid !== uid) return;
  const status = document.getElementById("bot-memory-status");
  const result = await saveBotMemory(uid, {
    enabled: document.getElementById("bot-memory-enabled").checked,
    language: document.getElementById("bot-memory-language").value,
    style: document.getElementById("bot-memory-style").value,
    topics: document.getElementById("bot-memory-topics").value.trim(),
  });
  if (firebase.auth().currentUser !== user || botMemoryDialogUid !== uid) return;
  status.textContent = result.synced ? "Saved and synced to your account." : "Saved in this browser. Add the private Bot data rules to enable account sync.";
});
document.getElementById("bot-memory-clear").addEventListener("click", async () => {
  const user = firebase.auth().currentUser, uid = user && user.uid; if (!uid || botMemoryDialogUid !== uid) return;
  const cleared = cleanBotMemory({ enabled: false, language: "auto", style: "simple", topics: "", updatedAt: Date.now() });
  localStorage.setItem(botMemoryStorageKey(uid), JSON.stringify(cleared));
  let synced = false;
  if (!botMemoryCloudUnavailable.has(uid)) {
    try { await db.ref(botUserDataPath() + "/memory").set(cleared); synced = true; }
    catch (_) { botMemoryCloudUnavailable.add(uid); }
  }
  if (firebase.auth().currentUser !== user || botMemoryDialogUid !== uid) return;
  document.getElementById("bot-memory-enabled").checked = false;
  document.getElementById("bot-memory-language").value = "auto";
  document.getElementById("bot-memory-style").value = "simple";
  document.getElementById("bot-memory-topics").value = "";
  document.getElementById("bot-memory-status").textContent = synced ? "Memory cleared from your account and this browser." : "Memory cleared from this browser. Cloud copy could not be reached.";
});

function closeBotAttachment() {
  if (selectedBotAttachment && selectedBotAttachment.previewUrl) URL.revokeObjectURL(selectedBotAttachment.previewUrl);
  selectedBotAttachment = null;
  botAttachmentBackdrop.classList.add("hidden");
  document.getElementById("bot-attachment-preview").replaceChildren();
  document.getElementById("bot-attachment-question").value = "";
}
function chooseBotAttachment(file) {
  if (!file || !activeChatCode || !currentGroupsCache[activeChatCode]?.isBotChat) return;
  const validType = ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type);
  if (!validType) { showToast("Choose a JPG, PNG, WebP image or PDF.", "error"); return; }
  if (file.size <= 0 || file.size > BOT_ATTACHMENT_LIMIT) { showToast("For Bot questions, choose a file up to 2 MB.", "error"); return; }
  const previewUrl = file.type === "application/pdf" ? "" : URL.createObjectURL(file);
  selectedBotAttachment = { file, previewUrl, uid: botFeatureUid() };
  const preview = document.getElementById("bot-attachment-preview");
  preview.replaceChildren();
  if (previewUrl) { const img = document.createElement("img"); img.src = previewUrl; img.alt = "Selected image preview"; preview.appendChild(img); }
  const label = document.createElement("div"); label.className = "bot-attachment-file"; label.textContent = file.name + " · " + formatBytes(file.size); preview.appendChild(label);
  document.getElementById("bot-attachment-question").value = "Read the question in this file and show me what you understood. Do not solve it yet.";
  document.getElementById("bot-attachment-status").textContent = "Nothing is sent until you press “Send to Bot”.";
  botAttachmentBackdrop.classList.remove("hidden");
}
document.getElementById("bot-attachment-open").addEventListener("click", () => document.getElementById("bot-attachment-input").click());
document.getElementById("bot-attachment-input").addEventListener("change", (event) => { chooseBotAttachment(event.target.files && event.target.files[0]); event.target.value = ""; });
document.getElementById("bot-attachment-close").addEventListener("click", closeBotAttachment);
document.getElementById("bot-attachment-cancel").addEventListener("click", closeBotAttachment);
document.getElementById("bot-attachment-send").addEventListener("click", async () => {
  const selection = selectedBotAttachment, user = firebase.auth().currentUser, code = activeChatCode;
  if (!selection || !user || selection.uid !== user.uid || !code || !currentGroupsCache[code]?.isBotChat) return;
  const question = document.getElementById("bot-attachment-question").value.trim() || "Read the question in this file and show me what you understood. Do not solve it yet.";
  const sendButton = document.getElementById("bot-attachment-send"); sendButton.disabled = true;
  document.getElementById("bot-attachment-status").textContent = "Preparing the selected file…";
  try {
    const buffer = await selection.file.arrayBuffer();
    if (buffer.byteLength > BOT_ATTACHMENT_LIMIT || firebase.auth().currentUser !== user || activeChatCode !== code || !currentGroupsCache[code]?.isBotChat) throw new Error("The file, chat or sign-in session changed. Please select it again in the Bot chat.");
    let binary = ""; const bytes = new Uint8Array(buffer);
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    const attachment = { mimeType: selection.file.type, data: btoa(binary) };
    const messageRef = db.ref("messages/" + code).push();
    const saved = prepareMessage(code, { text: question });
    rememberBotVisualQuestion(user.uid, messageRef.key);
    await messageRef.set(saved);
    if (firebase.auth().currentUser !== user) { closeBotAttachment(); throw new Error("Sign-in changed. The file was not sent to the Bot."); }
    closeBotAttachment();
    db.ref("groups/" + code).update({ lastActivity: Date.now(), lastSender: username, lastMessage: question.slice(0, 100) }).catch(() => {});
    handleBotMessage(question, messageRef.key, saved.replyTo && saved.replyTo.id, { attachment });
  } catch (error) {
    document.getElementById("bot-attachment-status").textContent = (error && error.message) || "Couldn't prepare this file. Try a smaller image or PDF.";
    sendButton.disabled = false;
  }
});
function handleBotMessage(userText, messageId, replyToId, options) {
  const user = firebase.auth().currentUser;
  if (!user) return;
  if (pendingAdminHelpUser !== user) {
    pendingAdminHelpQuestion = null;
    pendingAdminHelpUser = null;
  }
  const code = botDmCodeFor(myKey());
  db.ref("botConversations/" + myKey()).set({ name: username, lastTs: Date.now() });
  if (options && options.attachment) {
    pendingAdminHelpQuestion = null;
    pendingAdminHelpUser = null;
    askAiBotFallback(userText, code, false, messageId, replyToId, options);
    return;
  }

  // Resolve a pending "should I tell the Admins?" offer first.
  if (pendingAdminHelpQuestion !== null) {
    const question = pendingAdminHelpQuestion;
    pendingAdminHelpQuestion = null;
    pendingAdminHelpUser = null;
    if (isAffirmativeReply(userText)) {
      fileAdminHelpRequest(question, "auto");
      return;
    }
    if (isNegativeReply(userText)) {
      setTimeout(() => {
        if (firebase.auth().currentUser !== user) return;
        db.ref("messages/" + code).push({ sender: BOT_NAME, ts: Date.now(), text: "ঠিক আছে, কোনো সমস্যা নেই। অন্য কিছু জানতে চাইলে বলুন। 🙂" });
        db.ref("groups/" + code + "/lastActivity").set(Date.now());
        db.ref("groups/" + code + "/lastSender").set(BOT_NAME);
      }, 400);
      return;
    }
    // Neither yes nor no — let the offer lapse and handle this as a normal
    // new message below.
  }

  const reply = botReplyFor(userText);

  if (reply && reply.isAppointment) {
    fileAdminHelpRequest(userText, "manual");
    return;
  }

  if (reply && reply.isFallback) {
    askAiBotFallback(userText, code, Boolean(reply.soft), messageId, replyToId, options);
    return;
  }

  setTimeout(() => {
    if (firebase.auth().currentUser !== user) return;
    pushBotText(code, reply).catch(() => showToast("Couldn't save the Bot reply. Please try again.", "error"));
  }, 500);
}

// Called when the built-in keyword bot has no direct answer. Tries the
// AI-powered Netlify function first; only falls back to the "should I tell
// an Admin?" offer if the AI also can't help (or isn't configured yet).
// `soft` marks a message that was pure conversation (a greeting): if the AI
// is unreachable, answering "shall I tell an Admin?" would be nonsense, so it
// gets a plain friendly line instead.
const botAiQueues = Object.create(null);
function askAiBotFallback(userText, code, soft, messageId, replyToId, options) {
  options = options || {};
  const softFallback = () => pushBotText(code, "হ্যালো! 😊 আমি BetaChat-এর সহায়ক — অ্যাপ নিয়ে কিছু জানতে চাইলে বা কোনো সমস্যা হলে বলুন।");
  const unavailableFallback = () => pushBotText(code, "দুঃখিত, এই মুহূর্তে উত্তর তৈরি করা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।");
  const user = firebase.auth().currentUser;
  if (!user) return;
  const uid = user.uid;
  const isCurrentSession = () => firebase.auth().currentUser === user && code === botDmCodeFor(myKey());
  const previous = botAiQueues[uid] || Promise.resolve();
  const work = previous.catch(() => {}).then(async () => {
      if (!isCurrentSession()) return;
      let data = null;
      const controller = new AbortController();
      // v116: the status row stays quiet while the assistant is thinking; the chat
      // header shows "typing…" exactly like a person typing in WhatsApp, and the
      // status row is left for real send errors.
      setBotWorking(code, true);
      let requestTimedOut = false;
      const timer = setTimeout(() => { requestTimedOut = true; controller.abort(); }, 12000);
      try {
        const ensureActiveRequest = () => { if (controller.signal.aborted) { const error = new Error("Request aborted"); error.name = "AbortError"; throw error; } };
        const idToken = await user.getIdToken();
        if (!isCurrentSession()) return;
        ensureActiveRequest();
        const requestBody = { idToken, question: userText, messageId: messageId || undefined, replyToId: replyToId || undefined };
        if (options.attachment) requestBody.attachment = options.attachment;
        const memoryResult = await loadBotMemory(uid);
        if (!isCurrentSession()) return;
        ensureActiveRequest();
        if (memoryResult.memory.enabled) requestBody.memory = memoryResult.memory;
        const res = await fetch(BOT_AI_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(requestBody),
        });
        data = res.ok === false ? null : await res.json();
      } catch (_) {
        // Network/provider failure is not a request for human escalation.
      } finally {
        clearTimeout(timer);
        setBotWorking(code, false);
      }
      if (controller.signal.aborted) {
        if (requestTimedOut && isCurrentSession()) return options.attachment
          ? pushBotText(code, "দুঃখিত, ফাইলটি পড়তে বেশি সময় লাগছে। ছোট বা পরিষ্কার ফাইল বেছে আবার চেষ্টা করুন।")
          : unavailableFallback();
        return;
      }
      if (!isCurrentSession()) return;
      if (data && data.answer && !data.needsAdmin) {
        return pushBotText(code, data.answer);
      }
      if (data && data.needsAdmin) return offerAdminEscalation(userText, code, data.answer);
      if (options.attachment && data && data.error === "vision_unavailable") return pushBotText(code, "এই deployment-এ image/PDF পড়ার Gemini vision provider configured নেই। ফাইলটি পাঠানো হয়নি। চাইলে প্রশ্নের লেখাটি এখানে paste করে জিজ্ঞেস করুন।");
      if (options.attachment) return pushBotText(code, "দুঃখিত, এই মুহূর্তে ফাইলটি পড়া যাচ্ছে না। পরিষ্কার ছবি বা PDF বেছে নিন, অথবা প্রশ্নের লেখাটি এখানে paste করুন।");
      return soft ? softFallback() : unavailableFallback();
    });
  botAiQueues[uid] = work.then(() => undefined, () => undefined);
  work.catch(() => {
    if (isCurrentSession()) showToast("Couldn't save the Bot reply. Please try again.", "error");
  });
  return work;
}

function offerAdminEscalation(userText, code, aiAnswer) {
  const user = firebase.auth().currentUser;
  const text = aiAnswer
    ? `${aiAnswer}\n\nএর বাইরে আরও সাহায্য দরকার হলে কি সব Admin-কে জানিয়ে দেব? উত্তর দিন 'হ্যাঁ' অথবা 'না'।`
    : "দুঃখিত, আমি নিজে থেকে এটার উত্তর দিতে পারছি না। 😕\n\nচাইলে কি প্রশ্নটি সব Admin-কে জানিয়ে দেব, যাতে তারা সরাসরি আপনাকে সাহায্য করতে পারেন? উত্তর দিন 'হ্যাঁ' অথবা 'না'।";
  return new Promise((resolve, reject) => setTimeout(() => {
    if (!user || firebase.auth().currentUser !== user) { resolve(); return; }
    pushBotText(code, text).then(() => {
      if (firebase.auth().currentUser === user) {
        pendingAdminHelpQuestion = userText;
        pendingAdminHelpUser = user;
      }
      resolve();
    }, reject);
  }, 500));
}

// Files a help request under appointments/ and confirms it to the user.
// kind: "manual" (user explicitly asked for an Admin) or "auto" (the bot
// couldn't answer and the user agreed to escalate it).
function fileAdminHelpRequest(userText, kind) {
  const code = botDmCodeFor(myKey());
  db.ref("appointments").push({
    userKey: myKey(), userName: username, message: userText,
    kind: kind || "manual", ts: Date.now(), status: "pending"
  });
  const confirmText = kind === "auto"
    ? `✅ ঠিক আছে ${username}, আপনার প্রশ্নটি সব Admin-কে জানিয়ে দেওয়া হয়েছে। তারা শীঘ্রই সাহায্য করবেন।`
    : `✅ ঠিক আছে ${username}, Admin-দের জানিয়ে দেওয়া হয়েছে। তারা শীঘ্রই আপনার সাথে যোগাযোগ করবেন।`;
  setTimeout(() => {
    db.ref("messages/" + code).push({ sender: BOT_NAME, ts: Date.now(), text: confirmText });
    db.ref("groups/" + code + "/lastActivity").set(Date.now());
    db.ref("groups/" + code + "/lastSender").set(BOT_NAME);
  }, 500);
  notifyAllAdminsOfHelpRequest(userText, kind);
}

// Proactively notify every current Admin *and* Owner (not just the two
// hardcoded owner accounts) in their own bot DM, so nobody has to keep the
// Bot requests panel open just to find out someone needs help.
function notifyAllAdminsOfHelpRequest(userText, kind) {
  db.ref("usernames").once("value").then((snap) => {
    const allNames = snap.val() || {};
    const notifyKeys = new Set(ownerKeysFromProfiles().concat(Object.keys(adminsCache)));
    notifyKeys.forEach((adminKey) => {
      if (adminKey === myKey()) return;
      const adminRawName = allNames[adminKey] || adminKey;
      const adminCode = botDmCodeFor(adminKey);
      const label = kind === "auto" ? "🤖 বট নিজে উত্তর দিতে পারেনি" : "🙋 সরাসরি Admin চেয়েছেন";
      const notice = `${label} — ${username}:\n"${userText}"\n\nOpen the 🤖 Bot requests panel to see the full chat and reply.`;
      const finishNotify = () => {
        db.ref("usergroups/" + adminKey + "/" + adminCode).set(true).catch(() => {});
        db.ref("messages/" + adminCode).push({ sender: BOT_NAME, ts: Date.now(), text: notice }).catch(() => {});
        db.ref("groups/" + adminCode + "/lastActivity").set(Date.now()).catch(() => {});
        db.ref("groups/" + adminCode + "/lastSender").set(BOT_NAME).catch(() => {});
        triggerPushNotification(adminCode, BOT_NAME, notice);
      };
      // The admin's bot chat isn't readable by other users (it's their private
      // chat), so don't read it first: try to create it, and if that fails
      // because it already exists just deliver the notice.
      db.ref("groups/" + adminCode).set({
        name: BOT_NAME, isDirect: true, isBotChat: true,
        members: { [BOT_KEY]: BOT_NAME, [adminKey]: adminRawName },
        createdAt: Date.now(), lastActivity: Date.now(), lastSender: BOT_NAME
      }).then(finishNotify, finishNotify);
    });
  });
}

// ---------- bot / admin help requests panel (owner & admins) ----------
const botRequestsBtn = el("bot-requests-btn");
const reportsBtn = el("reports-btn");
const reportsBadge = el("reports-badge");
const reportsBackdrop = el("modal-reports-backdrop");
const reportsCloseBtn = el("reports-close-btn");
const reportsList = el("reports-list");
const modalBotRequestsBackdrop = el("modal-botrequests-backdrop");
const botRequestsList = el("botrequests-list");
const botRequestsCloseBtn = el("botrequests-close-btn");

function renderReports() {
  if (!isSiteAdmin()) return; reportsList.innerHTML='<div class="member-row-status">Loading reports…</div>';
  db.ref("reports").orderByChild("ts").once("value").then((snap)=>{const rows=[];snap.forEach(c=>{ rows.push({id:c.key,...c.val()}); });rows.reverse();reportsList.innerHTML="";reportsBadge.classList.toggle("hidden",!rows.some(r=>r.status==="open"));if(!rows.length){reportsList.innerHTML='<div class="member-row-status">No reports yet.</div>';return;}rows.forEach(r=>{const row=document.createElement("div");row.className="report-row";row.innerHTML=`<strong>${escapeHtml(r.targetName||r.targetKey||"User")}</strong><span>Reported by ${escapeHtml(r.reporterName||"user")}</span><p>${escapeHtml(r.reason||"")}</p><small>${timeLabel(r.ts||Date.now())} · ${escapeHtml(r.status||"open")}</small>`;if(r.status==="open"){const btn=document.createElement("button");btn.className="button ghost small";btn.textContent="Mark resolved";btn.addEventListener("click",()=>db.ref("reports/"+r.id).update({status:"resolved",resolvedBy:myKey(),resolvedAt:Date.now()}).then(renderReports));row.appendChild(btn);}reportsList.appendChild(row);});}).catch(()=>reportsList.innerHTML='<div class="member-row-status">Couldn’t load reports.</div>');
}
reportsBtn.addEventListener("click",()=>{renderReports();reportsBackdrop.classList.remove("hidden");});reportsCloseBtn.addEventListener("click",()=>reportsBackdrop.classList.add("hidden"));reportsBackdrop.addEventListener("click",e=>{if(e.target===reportsBackdrop)reportsBackdrop.classList.add("hidden");});

botRequestsBtn.addEventListener("click", () => {
  if (!isSiteAdmin()) return;
  modalBotRequestsBackdrop.classList.remove("hidden");
  renderBotRequestsList();
});
botRequestsCloseBtn.addEventListener("click", () => modalBotRequestsBackdrop.classList.add("hidden"));

// Renders a short "who said what" preview (last few messages) for a bot DM
// straight into the panel, so the Owner/Admins can see what's happened —
// the user's messages, and any Admin's replies — without opening each chat.
function renderConversationPreview(container, dmCode) {
  container.textContent = "Loading conversation…";
  db.ref("messages/" + dmCode).orderByKey().limitToLast(8).once("value").then((snap) => {
    const msgs = [];
    snap.forEach((c) => { const v = c.val(); if (v && v.text) msgs.push(v); });
    if (msgs.length === 0) { container.textContent = "No messages yet."; return; }
    container.innerHTML = "";
    msgs.forEach((m) => {
      const line = document.createElement("div");
      line.className = "botrequest-preview-line";
      line.innerHTML = `<strong>${escapeHtml(m.sender || "?")}:</strong> ${escapeHtml(m.text)}`;
      container.appendChild(line);
    });
  }).catch(() => { container.textContent = "Couldn't load conversation."; });
}

function renderBotRequestsList() {
  if (!isSiteAdmin()) return;
  botRequestsList.innerHTML = `<div class="member-row-status">Loading…</div>`;
  Promise.all([
    db.ref("appointments").orderByChild("ts").once("value"),
    db.ref("botConversations").once("value")
  ]).then(([apptSnap, convSnap]) => {
    const appts = [];
    apptSnap.forEach((c) => { appts.push({ id: c.key, ...c.val() }); });
    appts.reverse(); // newest first
    const convs = convSnap.val() || {};

    botRequestsList.innerHTML = "";
    if (appts.length > 0) {
      const heading = document.createElement("div");
      heading.className = "member-row-status";
      heading.textContent = "Admin help requests";
      botRequestsList.appendChild(heading);
      appts.forEach((a) => {
        const dmCode = botDmCodeFor(a.userKey);
        const kindLabel = a.kind === "auto" ? "🤖 Bot couldn't answer" : "🙋 Asked for Admin";
        const row = document.createElement("div");
        row.className = "manageusers-row";
        row.innerHTML = `
          <div class="manageusers-row-name">${escapeHtml(a.userName || a.userKey)}
            <div class="manageusers-row-tags">
              <span class="manageusers-tag blocked">${a.status === "pending" ? "Pending" : escapeHtml(a.status)}</span>
              <span class="manageusers-tag admin">${escapeHtml(kindLabel)}</span>
            </div>
            <div class="member-row-status">"${escapeHtml(a.message || "")}"</div>
            ${a.status !== "pending" && a.resolvedByName ? `<div class="member-row-status">Handled by ${escapeHtml(a.resolvedByName)}</div>` : ""}
            <div class="botrequest-preview"></div>
          </div>
          <div class="manageusers-row-actions"></div>
        `;
        const preview = row.querySelector(".botrequest-preview");
        const actions = row.querySelector(".manageusers-row-actions");
        const previewBtn = document.createElement("button");
        previewBtn.textContent = "Show conversation";
        previewBtn.addEventListener("click", () => {
          const showing = preview.classList.toggle("shown");
          previewBtn.textContent = showing ? "Hide conversation" : "Show conversation";
          if (showing) renderConversationPreview(preview, dmCode);
        });
        actions.appendChild(previewBtn);
        const openBtn = document.createElement("button");
        openBtn.textContent = "Open chat";
        openBtn.addEventListener("click", () => {
          // if the queue is hosted inside the Admin dashboard, close that sheet first,
          // or the chat opens underneath it and the tap looks like it did nothing
          if (window.BetaAdminDash && BetaAdminDash.hosts(botRequestsList)) BetaAdminDash.close();
          modalBotRequestsBackdrop.classList.add("hidden");
          openChat(dmCode);
        });
        actions.appendChild(openBtn);
        if (a.status === "pending") {
          const resolveBtn = document.createElement("button");
          resolveBtn.textContent = "Mark resolved";
          resolveBtn.addEventListener("click", () => {
            db.ref("appointments/" + a.id).update({
              status: "resolved", resolvedBy: myKey(), resolvedByName: username, resolvedAt: Date.now()
            });
            renderBotRequestsList();
          });
          actions.appendChild(resolveBtn);
        }
        botRequestsList.appendChild(row);
      });
    }

    const convKeys = Object.keys(convs).sort((x, y) => (convs[y].lastTs || 0) - (convs[x].lastTs || 0));
    const heading2 = document.createElement("div");
    heading2.className = "member-row-status";
    heading2.textContent = "All bot conversations";
    botRequestsList.appendChild(heading2);
    if (convKeys.length === 0) {
      botRequestsList.appendChild(Object.assign(document.createElement("div"), { className: "member-row-status", textContent: "No one has messaged the bot yet." }));
    }
    convKeys.forEach((k) => {
      const row = document.createElement("div");
      row.className = "manageusers-row";
      row.innerHTML = `<div class="manageusers-row-name">${escapeHtml(convs[k].name || k)}</div><div class="manageusers-row-actions"></div>`;
      const actions = row.querySelector(".manageusers-row-actions");
      const openBtn = document.createElement("button");
      openBtn.textContent = "Open chat";
      openBtn.addEventListener("click", () => {
        // if the queue is hosted inside the Admin dashboard, close that sheet first,
        // or the chat opens underneath it and the tap looks like it did nothing
        if (window.BetaAdminDash && BetaAdminDash.hosts(botRequestsList)) BetaAdminDash.close();
        modalBotRequestsBackdrop.classList.add("hidden");
        openChat(botDmCodeFor(k));
      });
      actions.appendChild(openBtn);
      botRequestsList.appendChild(row);
    });
  });
}

// Data model:
//   friend_requests/{toKey}/{fromKey}   = { fromName, ts }   incoming requests, keyed by recipient
//   sent_requests/{fromKey}/{toKey}     = { toName, ts }     mirror so the sender can see their own pending list
//   friends/{key}/{otherKey}            = { name, since }    written to both sides on accept — a friendship is symmetric
let friendRequestsCache = {}; // key -> { fromName, ts }
let sentRequestsCache = {};   // key -> { toName, ts }
let friendsCache = {};        // key -> { name, since }
let friendsListenersOff = null;

// Older builds had `"/" + fromKey + "/" + myKey` (no brackets) in the accept path, so
// accepting a request wrote a child literally named "function myKey() { ... }" into the
// SENDER's sent list instead of clearing it. Usernames never contain whitespace, brackets
// or braces, so any key that does is that bug's leftovers: drop it, quietly, while we are
// reading the list anyway. (Rules allow it — the row is inside my own list.)
function sweepJunkFriendRows(node, cache) {
  Object.keys(cache || {}).forEach((key) => {
    if (/[\s(){}]/.test(key)) {
      delete cache[key];
      try { db.ref(node + "/" + myKey() + "/" + key).remove().catch(() => {}); } catch (e) { /* ignore */ }
    }
  });
}
function setupFriendsListeners() {
  if (friendsListenersOff) return; // already set up for this session
  const rref = db.ref("friend_requests/" + myKey());
  const rcb = rref.on("value", (snap) => {
    friendRequestsCache = snap.val() || {};
    sweepJunkFriendRows("friend_requests", friendRequestsCache);
    updateFriendsBadge();
    renderFriendsLists();
  });
  const sref = db.ref("sent_requests/" + myKey());
  const scb = sref.on("value", (snap) => {
    sentRequestsCache = snap.val() || {};
    sweepJunkFriendRows("sent_requests", sentRequestsCache);
    renderFriendsLists();
  });
  const fref = db.ref("friends/" + myKey());
  const fcb = fref.on("value", (snap) => {
    friendsCache = snap.val() || {};
    syncFriendsPresenceListeners();
    if (!isOwner()) syncStoriesListeners();
    renderFriendsLists();
    renderBirthdayBanner();
  });
  friendsListenersOff = () => {
    rref.off("value", rcb);
    sref.off("value", scb);
    fref.off("value", fcb);
    teardownFriendsPresenceListeners();
  };
}

// Everyone (owner, admin, or otherwise) can see their own friends' online
// status — the presence rule allows reading a friend's presence for exactly
// this reason. Kept in sync with friendsCache: one small live listener per
// friend, added/removed as the friends list changes.
let friendsPresenceCache = {}; // friendKey -> presence value
let friendsPresenceListeners = {}; // friendKey -> off()

function syncFriendsPresenceListeners() {
  const wanted = new Set(Object.keys(friendsCache));
  Object.keys(friendsPresenceListeners).forEach((key) => {
    if (!wanted.has(key)) {
      friendsPresenceListeners[key]();
      delete friendsPresenceListeners[key];
      delete friendsPresenceCache[key];
    }
  });
  wanted.forEach((key) => {
    if (friendsPresenceListeners[key]) return;
    const pref = db.ref("presence/" + key);
    const cb = pref.on("value", (snap) => {
      friendsPresenceCache[key] = snap.val();
      renderFriendsLists();
    });
    friendsPresenceListeners[key] = () => pref.off("value", cb);
  });
}
function teardownFriendsPresenceListeners() {
  Object.values(friendsPresenceListeners).forEach((off) => off());
  friendsPresenceListeners = {};
  friendsPresenceCache = {};
}

function updateFriendsBadge() {
  const count = Object.keys(friendRequestsCache).length;
  friendsBadge.classList.toggle("hidden", count === 0);
}

friendsBtn.addEventListener("click", () => {
  friendAddError.textContent = "";
  friendAddInput.value = "";
  switchFriendsTab("requests");
  renderFriendsLists();
  friendsModalBackdrop.classList.remove("hidden");
});
friendsCloseBtn.addEventListener("click", () => friendsModalBackdrop.classList.add("hidden"));
friendsTabRequests.addEventListener("click", () => switchFriendsTab("requests"));
friendsTabList.addEventListener("click", () => switchFriendsTab("list"));

function switchFriendsTab(mode) {
  friendsTabRequests.classList.toggle("active", mode === "requests");
  friendsTabList.classList.toggle("active", mode === "list");
  friendsPaneRequests.classList.toggle("hidden", mode !== "requests");
  friendsPaneList.classList.toggle("hidden", mode !== "list");
}

friendAddBtn.addEventListener("click", sendFriendRequest);
friendAddInput.addEventListener("keydown", (e) => { if (e.key === "Enter") sendFriendRequest(); });

// Friend actions used to fail in complete silence: the error line lives inside the
// Friends sheet, so tapping "Add friend" on someone's PROFILE gave no feedback at all —
// not on success, not when the database refused the write. Every friend write now reports
// through this, so the person always sees either a confirmation or a reason.
function friendWriteFail(what, err) {
  const denied = /permission|denied/i.test(String((err && (err.code || err.message)) || ""));
  showToast("Couldn't " + what + (denied
    ? " — the database refused it. The latest rules may not be published yet."
    : " — check your connection and try again."), "error");
}
// Returns a promise for true (sent) / false (not sent, reason already shown).
function sendFriendRequest() {
  const target = friendAddInput.value.trim();
  friendAddError.textContent = "";
  if (!target) { showFormFieldError(friendAddError, friendAddInput, "Enter a username."); showToast("Type a username first.", "error"); return Promise.resolve(false); }
  if (target.toLowerCase() === username.toLowerCase()) { showFormFieldError(friendAddError, friendAddInput, "That's you."); showToast("That's you 🙂", "error"); return Promise.resolve(false); }
  const targetKey = keyFor(target);

  if (friendsCache[targetKey]) { friendAddError.textContent = "You're already friends."; showToast("You're already friends.", "error"); return Promise.resolve(false); }
  if (sentRequestsCache[targetKey]) { friendAddError.textContent = "You already sent them a request."; showToast("You already sent them a request.", "error"); return Promise.resolve(false); }
  if (friendRequestsCache[targetKey]) { friendAddError.textContent = "They already sent you a request — check the Requests tab."; showToast("They already sent you a request — open Friends to accept it.", "error"); return Promise.resolve(false); }

  return db.ref("usernames/" + targetKey).once("value").then((snap) => {
    if (!snap.exists()) { friendAddError.textContent = "No user found with that username."; showToast("No user found with that username.", "error"); return false; }
    const targetName = typeof snap.val() === "string" ? snap.val() : target;
    const ts = Date.now();
    return db.ref("friend_requests/" + targetKey + "/" + myKey()).set({ fromName: username, ts })
      .then(() => db.ref("sent_requests/" + myKey() + "/" + targetKey).set({ toName: targetName, ts }))
      .then(() => {
        // show it straight away — the database listener will confirm the same thing
        sentRequestsCache[targetKey] = { toName: targetName, ts };
        friendAddInput.value = "";
        renderFriendsLists();
        return true;
      });
  }).catch((e) => {
    friendAddError.textContent = "Couldn't send that — try again.";
    friendWriteFail("send the friend request", e);
    return false;
  });
}

function acceptFriendRequest(fromKey, fromName) {
  const since = Date.now();
  // Both halves of the friendship first, THEN clear the request rows — if the write is
  // refused the request stays in the inbox so it can be tried again, instead of being
  // deleted with nothing to show for it.
  db.ref("friends/" + myKey() + "/" + fromKey).set({ name: fromName, since })
    .then(() => db.ref("friends/" + fromKey + "/" + myKey()).set({ name: username, since }))
    .then(() => Promise.all([
      db.ref("friend_requests/" + myKey() + "/" + fromKey).remove(),
      db.ref("sent_requests/" + fromKey + "/" + myKey()).remove(),   // myKey() — without the brackets this wrote a junk row named after the function
    ]))
    .then(() => { friendsCache[fromKey] = { name: fromName, since }; renderFriendsLists(); showToast("You're now friends with " + fromName, "success"); })
    .catch((e) => friendWriteFail("accept that request", e));
}
function declineFriendRequest(fromKey) {
  db.ref("friend_requests/" + myKey() + "/" + fromKey).remove()
    .then(() => db.ref("sent_requests/" + fromKey + "/" + myKey()).remove())
    .then(() => { delete friendRequestsCache[fromKey]; renderFriendsLists(); })
    .catch((e) => friendWriteFail("decline that request", e));
}
function cancelSentRequest(toKey) {
  db.ref("sent_requests/" + myKey() + "/" + toKey).remove()
    .then(() => db.ref("friend_requests/" + toKey + "/" + myKey()).remove())
    .then(() => { delete sentRequestsCache[toKey]; renderFriendsLists(); })
    .catch((e) => friendWriteFail("cancel that request", e));
}
function removeFriend(otherKey, otherName) {
  appConfirm("Remove friend?", `Remove ${otherName} from your friends list?`, "Remove").then((ok) => { if (!ok) return;
    db.ref("friends/" + myKey() + "/" + otherKey).remove()
      .then(() => db.ref("friends/" + otherKey + "/" + myKey()).remove())
      .then(() => { delete friendsCache[otherKey]; renderFriendsLists(); showToast("Friend removed", "success"); })
      .catch((e) => friendWriteFail("remove that friend", e));
  });
}

function renderFriendsLists() {
  // incoming requests
  const incomingKeys = Object.keys(friendRequestsCache);
  friendRequestsListEl.innerHTML = incomingKeys.length === 0
    ? `<div class="friend-row-empty">No pending requests.</div>`
    : "";
  incomingKeys.forEach((key) => {
    const req = friendRequestsCache[key];
    const p = profileFor(key, req.fromName);
    const row = document.createElement("div");
    row.className = "member-row";
    row.innerHTML = `
      <div class="avatar small" style="background:${p.avatar ? "transparent" : p.color}">${avatarInnerHtml(key, req.fromName)}</div>
      <div class="member-row-text"><div class="member-row-name">${escapeHtml(p.name)}</div></div>
      <div class="friend-row-actions">
        <button class="accept-btn">Accept</button>
        <button class="decline-btn">Decline</button>
      </div>
    `;
    row.querySelector(".accept-btn").addEventListener("click", () => acceptFriendRequest(key, req.fromName));
    row.querySelector(".decline-btn").addEventListener("click", () => declineFriendRequest(key));
    friendRequestsListEl.appendChild(row);
  });

  // sent requests
  const sentKeys = Object.keys(sentRequestsCache);
  friendSentListEl.innerHTML = sentKeys.length === 0
    ? `<div class="friend-row-empty">Nothing pending.</div>`
    : "";
  sentKeys.forEach((key) => {
    const req = sentRequestsCache[key];
    const p = profileFor(key, req.toName);
    const row = document.createElement("div");
    row.className = "member-row";
    row.innerHTML = `
      <div class="avatar small" style="background:${p.avatar ? "transparent" : p.color}">${avatarInnerHtml(key, req.toName)}</div>
      <div class="member-row-text"><div class="member-row-name">${escapeHtml(p.name)}</div></div>
      <div class="friend-row-actions"><button class="cancel-btn">Cancel</button></div>
    `;
    row.querySelector(".cancel-btn").addEventListener("click", () => cancelSentRequest(key));
    friendSentListEl.appendChild(row);
  });

  // friends
  const friendKeys = Object.keys(friendsCache);
  friendsListEl.innerHTML = friendKeys.length === 0
    ? `<div class="friend-row-empty">No friends yet — add someone by username above.</div>`
    : "";
  friendKeys.forEach((key) => {
    const f = friendsCache[key];
    const p = friendsPresenceCache[key];
    const online = p && p.state === "online";
    const p_ = profileFor(key, f.name);
    const row = document.createElement("div");
    row.className = "member-row clickable-row";
    row.innerHTML = `
      <div class="avatar small" style="background:${p_.avatar ? "transparent" : p_.color}">${avatarInnerHtml(key, f.name)}</div>
      <div class="member-row-text">
        <div class="member-row-name">${escapeHtml(p_.name)}</div>
        <div class="member-row-status">${presenceVisibleToMe(key) ? `<span class="presence-dot ${online ? "online" : ""}"></span>${escapeHtml(presenceLabel(p) || "offline")}` : ""}</div>
      </div>
      <div class="friend-row-actions">
        <button class="message-btn">Message</button>
        <button class="remove-btn">Remove</button>
      </div>
    `;
    row.addEventListener("click", (e) => {
      if (e.target.closest(".friend-row-actions")) return;
      friendsModalBackdrop.classList.add("hidden");
      openProfileView(key, f.name);
    });
    row.querySelector(".message-btn").addEventListener("click", () => {
      friendsModalBackdrop.classList.add("hidden");
      openOrCreateDm(key, f.name);
    });
    row.querySelector(".remove-btn").addEventListener("click", () => removeFriend(key, p_.name));
    friendsListEl.appendChild(row);
  });
}

// ---------- stories (24hr disappearing photo/text updates) ----------
// Data model:
//   stories/{authorKey}/{storyId} = {
//     authorName, ts, expiresAt, type: 'photo'|'text',
//     image?, text?, bg?, viewers: { key: true }
//   }
const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;
const STORY_COLORS = [
  "linear-gradient(135deg,#2FA98C,#3E8FD1)",
  "linear-gradient(135deg,#E2897D,#C2483B)",
  "linear-gradient(135deg,#8E6FD1,#3E8FD1)",
  "linear-gradient(135deg,#E0B23E,#E2897D)",
  "linear-gradient(135deg,#4FBFA0,#2FA98C)"
];
let storiesCache = {}; // authorKey -> { storyId: story }
let storiesListeners = {}; // authorKey -> off()
let pendingStoryBgIndex = 0;

// The stories/ rule only grants access per exact author key (self, owner,
// or a friend of that author) — it doesn't grant a broad "read every
// author's stories in one query" the way a top-level .read would. So
// instead of one listener on stories/ as a whole, we keep one small
// listener per author we're actually allowed to read: always ourselves,
// plus — depending on who's asking — either everyone (owner) or just our
// friends. Kept in sync as profilesCache/friendsCache change.
function setupStoriesListener() {
  cleanupExpiredStories();
  syncStoriesListeners();
}

function storiesCandidateKeys() {
  // profilesCache already holds every user's public profile regardless of
  // role, so it doubles as the "everyone" directory for the owner without
  // needing a separate fetch.
  return isOwner() ? Object.keys(profilesCache) : Object.keys(friendsCache);
}

function syncStoriesListeners() {
  const wanted = new Set([myKey(), ...storiesCandidateKeys()]);
  Object.keys(storiesListeners).forEach((key) => {
    if (!wanted.has(key)) {
      storiesListeners[key]();
      delete storiesListeners[key];
      delete storiesCache[key];
    }
  });
  wanted.forEach((key) => {
    if (storiesListeners[key]) return;
    const ref = db.ref("stories/" + key);
    const cb = ref.on("value", (snap) => {
      if (snap.exists()) storiesCache[key] = snap.val();
      else delete storiesCache[key];
      renderStoriesBar();
    });
    storiesListeners[key] = () => ref.off("value", cb);
  });
}
function teardownStoriesListeners() {
  Object.values(storiesListeners).forEach((off) => off());
  storiesListeners = {};
  storiesCache = {};
}

// Best-effort tidy-up: there's no server-side TTL on the free plan, so each
// client prunes its own expired stories on load (we can only write to our
// own path anyway). Other people's expired stories are simply filtered out
// client-side by activeStoriesFor() and never shown.
function cleanupExpiredStories() {
  const ref = db.ref("stories/" + myKey());
  ref.once("value").then((snap) => {
    const node = snap.val() || {};
    const now = Date.now();
    Object.keys(node).forEach((id) => {
      if ((node[id].expiresAt || 0) <= now) {
        ref.child(id).remove();
        db.ref(`storyReactions/${myKey()}/${id}`).remove();
      }
    });
  });
}

// The bar was only ever repainted when the database said something changed — so a story that
// expired while the app was open kept its ring (and its "new story" highlight) until some
// unrelated update happened to come along. Measured: a story set to expire 900 ms after it was
// shown still had its ring 1.5 s later. This wakes the bar at the moment the next story runs
// out, and again for each one after that.
let storiesExpiryTimer = null;
function scheduleStoriesExpirySweep() {
  if (storiesExpiryTimer) { clearTimeout(storiesExpiryTimer); storiesExpiryTimer = null; }
  let soonest = 0;
  Object.keys(storiesCache).forEach((key) => {
    const node = storiesCache[key] || {};
    Object.keys(node).forEach((id) => {
      const t = Number((node[id] || {}).expiresAt || 0);
      if (t > Date.now() && (!soonest || t < soonest)) soonest = t;
    });
  });
  if (!soonest) return;
  storiesExpiryTimer = setTimeout(() => {
    storiesExpiryTimer = null;
    renderStoriesBar();                 // activeStoriesFor() drops what has expired
    scheduleStoriesExpirySweep();       // and the next one arms for itself
  }, Math.max(soonest - Date.now() + 250, 250));
}

function activeStoriesFor(key) {
  const node = storiesCache[key] || {};
  const now = Date.now();
  return Object.keys(node)
    .map((id) => Object.assign({ id }, node[id]))
    .filter((s) => (s.expiresAt || 0) > now)
    .sort((a, b) => a.ts - b.ts);
}

function hasUnseenStories(key) {
  return activeStoriesFor(key).some((s) => !(s.viewers && s.viewers[myKey()]));
}

function renderStoriesBar() {
  scheduleStoriesExpirySweep();
  storiesBar.innerHTML = "";

  // "Your story" circle
  const mine = activeStoriesFor(myKey());
  const myItem = document.createElement("div");
  myItem.className = "story-item";
  const myP = profileFor(myKey(), username);
  myItem.innerHTML = `
    <div class="story-ring ${mine.length ? "unseen" : ""}">
      <div class="story-add-badge">
        <div class="avatar" style="background:${myP.avatar ? "transparent" : myP.color}">${avatarInnerHtml(myKey(), username)}</div>
        <div class="story-add-plus">+</div>
      </div>
    </div>
    <div class="story-item-label">${mine.length ? "Your story" : "Add story"}</div>
  `;
  myItem.addEventListener("click", () => {
    if (mine.length) openStoryViewer(myKey(), 0);
    else openAddStoryChoice();
  });
  storiesBar.appendChild(myItem);

  // Other people's stories, most recently updated first. Which authors show
  // up here isn't decided in this code — it's whatever storiesCache actually
  // contains, and the stories/ security rule only lets that fill up with:
  // your own (already handled above), the owner's (sees everyone), or a
  // regular/admin account's friends. So this list is automatically the
  // right scope for whoever's looking at it.
  const otherKeys = Object.keys(storiesCache)
    .filter((k) => k !== myKey() && activeStoriesFor(k).length > 0)
    .sort((a, b) => {
      const la = activeStoriesFor(a).slice(-1)[0].ts;
      const lb = activeStoriesFor(b).slice(-1)[0].ts;
      return lb - la;
    });

  otherKeys.forEach((key) => {
    if (key !== myKey()) {
    const reportBtn = document.createElement("button"); reportBtn.className = "link-btn profile-report-btn"; reportBtn.textContent = "Report user";
    reportBtn.addEventListener("click", () => { reportUserLabel.textContent = "Reporting " + p.name; reportReasonInput.value=""; reportError.textContent=""; reportBackdrop.dataset.key=key; reportBackdrop.dataset.name=p.name; reportBackdrop.classList.remove("hidden"); reportReasonInput.focus(); });
    profileviewActions.appendChild(reportBtn);
  }

  const stories = activeStoriesFor(key);
    const fallbackName = (friendsCache[key] && friendsCache[key].name) || key;
    const p = profileFor(key, fallbackName);
    const unseen = hasUnseenStories(key);
    const item = document.createElement("div");
    item.className = "story-item";
    item.innerHTML = `
      <div class="story-ring ${unseen ? "unseen" : ""}">
        <div class="avatar" style="background:${p.avatar ? "transparent" : p.color}">${avatarInnerHtml(key, p.name)}</div>
      </div>
      <div class="story-item-label">${escapeHtml(p.name)}</div>
    `;
    item.addEventListener("click", () => openStoryViewer(key, 0));
    storiesBar.appendChild(item);
  });
}

// ---- posting a story ----
function openAddStoryChoice() {
  modalAddStoryBackdrop.classList.remove("hidden");
}
storyAddCancelBtn.addEventListener("click", () => modalAddStoryBackdrop.classList.add("hidden"));
storyAddPhotoBtn.addEventListener("click", () => {
  modalAddStoryBackdrop.classList.add("hidden");
  storyPhotoInput.click();
});
storyPhotoInput.addEventListener("change", () => {
  const file = storyPhotoInput.files && storyPhotoInput.files[0];
  storyPhotoInput.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) { showToast("Please choose an image file."); return; }
  showToast("Uploading your story…");
  resizeFitDataUrl(file, 1440, 0.82)
    .then((dataUrl) => uploadToCloud(dataUrlToBlob(dataUrl), "story", "story.jpg").then((up) => {
      if (up) { postStory({ type: "photo", image: up.url }); showToast("Story posted", "success"); return; }
      // Cloud storage not configured yet → old inline storage.
      return resizeFitDataUrl(file, 900, 0.7).then((small) => {
        if (small.length > 700000) { showToast("That photo is too large — try a smaller image."); return; }
        postStory({ type: "photo", image: small }); showToast("Story posted", "success");
      });
    }))
    .catch((e) => showToast((e && e.message) || "Couldn't read that image — try another one."));
});

storyAddTextBtn.addEventListener("click", () => {
  modalAddStoryBackdrop.classList.add("hidden");
  textStoryInput.value = "";
  textStoryError.textContent = "";
  pendingStoryBgIndex = 0;
  buildTextStoryColorSwatches();
  applyTextStoryBg();
  modalTextStoryBackdrop.classList.remove("hidden");
  textStoryInput.focus();
});
textStoryCancelBtn.addEventListener("click", () => modalTextStoryBackdrop.classList.add("hidden"));

function buildTextStoryColorSwatches() {
  textStoryColors.innerHTML = "";
  STORY_COLORS.forEach((grad, i) => {
    const sw = document.createElement("div");
    sw.className = "textstory-swatch" + (i === pendingStoryBgIndex ? " active" : "");
    sw.style.background = grad;
    sw.addEventListener("click", () => {
      pendingStoryBgIndex = i;
      buildTextStoryColorSwatches();
      applyTextStoryBg();
    });
    textStoryColors.appendChild(sw);
  });
}
function applyTextStoryBg() {
  textStoryPreview.style.background = STORY_COLORS[pendingStoryBgIndex];
}

textStoryPostBtn.addEventListener("click", () => {
  const text = textStoryInput.value.trim();
  textStoryError.textContent = "";
  if (!text) { showFormFieldError(textStoryError, textStoryInput, "Write something first."); return; }
  if (text.length > 180) { showFormFieldError(textStoryError, textStoryInput, "Keep it under 180 characters."); return; }
  modalTextStoryBackdrop.classList.add("hidden");
  postStory({ type: "text", text, bg: pendingStoryBgIndex });
});

function postStory(extra) {
  const ts = Date.now();
  const story = Object.assign({
    authorName: username,
    ts,
    expiresAt: ts + STORY_LIFETIME_MS,
    viewers: {}
  }, extra);
  db.ref("stories/" + myKey()).push(story);
}

// ---- viewing stories ----
let storyViewerQueue = [];
let storyViewerKey = null;
let storyViewerIndex = 0;
let storyViewerTimer = null;
let storyReactionsListenerOff = null;
const STORY_DURATION_MS = 5000;
const STORY_REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "👍", "🔥"];

function openStoryViewer(key, startIndex) {
  storyViewerQueue = activeStoriesFor(key);
  if (storyViewerQueue.length === 0) return;
  storyViewerKey = key;
  storyViewerIndex = Math.min(startIndex || 0, storyViewerQueue.length - 1);
  storyViewer.classList.remove("hidden");
  renderStoryProgressBars();
  showCurrentStory();
}

function closeStoryViewer() {
  clearTimeout(storyViewerTimer);
  if (storyReactionsListenerOff) { storyReactionsListenerOff(); storyReactionsListenerOff = null; }
  storyViewer.classList.add("hidden");
  storyViewerContent.innerHTML = "";
  storyViewerQueue = [];
  storyViewerKey = null;
}
storyViewerClose.addEventListener("click", closeStoryViewer);
document.addEventListener("keydown", (e) => {
  if (storyViewer.classList.contains("hidden")) return;
  if (e.key === "Escape") closeStoryViewer();
  if (e.key === "ArrowRight") nextStory();
  if (e.key === "ArrowLeft") prevStory();
});

function renderStoryProgressBars() {
  storyProgressBars.innerHTML = "";
  storyViewerQueue.forEach((_, i) => {
    const track = document.createElement("div");
    track.className = "story-progress-track";
    track.innerHTML = `<div class="story-progress-fill${i < storyViewerIndex ? " done" : ""}"></div>`;
    storyProgressBars.appendChild(track);
  });
}

function showCurrentStory() {
  clearTimeout(storyViewerTimer);
  const story = storyViewerQueue[storyViewerIndex];
  if (!story) { closeStoryViewer(); return; }

  const p = profileFor(storyViewerKey, story.authorName);
  paintAvatar(storyViewerAvatar, storyViewerKey, story.authorName);
  storyViewerName.innerHTML = escapeHtml(p.name) + verifiedBadgeHtml(storyViewerKey);
  storyViewerTime.textContent = timeLabel(story.ts);

  storyViewerContent.innerHTML = story.type === "photo"
    ? `<img src="${safeImageSrc(story.image, "story")}" alt="" />`
    : `<div class="story-viewer-textcard" style="background:${STORY_COLORS[story.bg || 0]}"><div>${escapeHtml(story.text || "")}</div></div>`;

  // fill bars up to current, animate current
  const tracks = storyProgressBars.querySelectorAll(".story-progress-track");
  tracks.forEach((t, i) => {
    const fill = t.querySelector(".story-progress-fill");
    fill.style.transition = "none";
    fill.classList.toggle("done", i < storyViewerIndex);
    fill.style.width = i < storyViewerIndex ? "100%" : "0%";
  });
  const currentFill = tracks[storyViewerIndex] && tracks[storyViewerIndex].querySelector(".story-progress-fill");
  if (currentFill) {
    requestAnimationFrame(() => {
      currentFill.style.transition = `width ${STORY_DURATION_MS}ms linear`;
      currentFill.style.width = "100%";
    });
  }

  const isMine = storyViewerKey === myKey();
  const canManage = isMine || isSiteAdmin();
  storyViewerFooter.classList.remove("hidden");
  storyDeleteBtn.classList.toggle("hidden", !canManage);
  storyReplyBtn.classList.toggle("hidden", isMine);
  if (canManage) {
    // v103: the count used to silently stay 0 — the stories rules only let the
    // author write under a story, so viewers' .set() calls were permission-
    // denied. The v103 rules add viewers/<self> self-writes, so this list is
    // real now: the author sees the count AND up to 4 names.
    const viewerKeys = Object.keys(story.viewers || {});
    const names = viewerKeys.map((k) => (profilesCache[k] && profilesCache[k].name) || k).slice(0, 4);
    const more = viewerKeys.length - names.length;
    storyViewersCount.innerHTML = (isMine && viewerKeys.length)
      ? `👁 ${viewerKeys.length} view${viewerKeys.length !== 1 ? "s" : ""} · <span class="story-viewers-names">${escapeHtml(names.join(", "))}${more > 0 ? " +" + more + " more" : ""}</span>`
      : isMine ? "👁 No views yet" : "";
    storyDeleteBtn.onclick = () => deleteStory(storyViewerKey, story.id);
  } else {
    storyViewersCount.textContent = "";
  }
  if (!isMine) {
    db.ref(`stories/${storyViewerKey}/${story.id}/viewers/${myKey()}`).set(true);
  }
  renderStoryReactionBar(storyViewerKey, story, isMine);

  storyViewerTimer = setTimeout(nextStory, STORY_DURATION_MS);
}

// Live reaction bar for the currently-shown story: story owners see a
// read-only summary of who reacted with what; everyone else (friends) gets
// a tappable emoji row — tap again to remove your reaction, tap a different
// emoji to change it. One reaction per person per story.
function renderStoryReactionBar(authorKey, story, isMine) {
  if (storyReactionsListenerOff) { storyReactionsListenerOff(); storyReactionsListenerOff = null; }
  const ref = db.ref(`storyReactions/${authorKey}/${story.id}`);
  const cb = (snap) => {
    // Guard against a stale listener updating the bar after the viewer moved on.
    if (storyViewerQueue[storyViewerIndex] !== story) return;
    const reactions = snap.val() || {};
    storyReactionBar.innerHTML = "";
    if (isMine) {
      const counts = {};
      Object.values(reactions).forEach((r) => {
        if (r && r.emoji) counts[r.emoji] = (counts[r.emoji] || 0) + 1;
      });
      const emojis = Object.keys(counts);
      if (emojis.length === 0) {
        storyReactionBar.innerHTML = `<div class="story-reaction-summary"><span class="story-reaction-pill">No reactions yet</span></div>`;
        return;
      }
      const namesFor = (emoji) => Object.values(reactions)
        .filter((r) => r && r.emoji === emoji)
        .map((r) => r.name || "").filter(Boolean).join(", ");
      const summary = document.createElement("div");
      summary.className = "story-reaction-summary";
      emojis.forEach((emoji) => {
        const pill = document.createElement("span");
        pill.className = "story-reaction-pill";
        pill.textContent = `${emoji} ${counts[emoji]}`;
        pill.title = namesFor(emoji);
        summary.appendChild(pill);
      });
      storyReactionBar.appendChild(summary);
      return;
    }
    const myReaction = reactions[myKey()] && reactions[myKey()].emoji;
    STORY_REACTION_EMOJIS.forEach((emoji) => {
      const btn = document.createElement("button");
      btn.textContent = emoji;
      btn.className = emoji === myReaction ? "active" : "";
      btn.addEventListener("click", () => reactToStory(authorKey, story.id, emoji));
      storyReactionBar.appendChild(btn);
    });
  };
  ref.on("value", cb);
  storyReactionsListenerOff = () => ref.off("value", cb);
}

function reactToStory(authorKey, storyId, emoji) {
  const ref = db.ref(`storyReactions/${authorKey}/${storyId}/${myKey()}`);
  ref.once("value").then((snap) => {
    const cur = snap.val();
    if (cur && cur.emoji === emoji) ref.remove();
    else ref.set({ emoji, name: username, ts: Date.now() });
  });
}

storyReplyBtn.addEventListener("click", () => {
  const story = storyViewerQueue[storyViewerIndex]; if (!story || !storyViewerKey || storyViewerKey === myKey()) return;
  appPrompt("Reply to " + profileFor(storyViewerKey, story.authorName).name + "’s story", "", { placeholder: "Write a reply…", okLabel: "Send" }).then((text) => {
  if (!text || !text.trim()) return;
  const authorName = profileFor(storyViewerKey, story.authorName).name;
  const reply = "↩ Story reply: " + text.trim();
  const dmCode = "dm_" + [myKey(), storyViewerKey].sort().join("_");
  openOrCreateDm(storyViewerKey, authorName).then(() => {
    db.ref("messages/" + dmCode).push({ sender: myKey(), ts: Date.now(), text: reply });
    db.ref("groups/" + dmCode).update({lastActivity:Date.now(),lastSender:username});
    triggerPushNotification(dmCode, username, reply);
  });
  });
});

function nextStory() {
  if (storyViewerIndex < storyViewerQueue.length - 1) {
    storyViewerIndex++;
    showCurrentStory();
  } else {
    closeStoryViewer();
  }
}
function prevStory() {
  if (storyViewerIndex > 0) {
    storyViewerIndex--;
    showCurrentStory();
  } else {
    closeStoryViewer();
  }
}
storyNavNext.addEventListener("click", nextStory);
storyNavPrev.addEventListener("click", prevStory);

function deleteStory(authorKey, storyId) {
  appConfirm("Delete story?", "This story and its reactions will be removed.", "Delete").then((ok) => { if (!ok) return;
    const ref = db.ref(`stories/${authorKey}/${storyId}`);
    ref.once("value").then((snap) => { const v = snap.val(); return ref.remove().then(() => { if (v && v.image) deleteCloudMedia(v.image); }); }).catch(() => {});
    db.ref(`storyReactions/${authorKey}/${storyId}`).remove();
    closeStoryViewer(); showToast("Story deleted", "success");
  });
}

// ---------- profile pages (view someone's profile) ----------
function openProfileView(key, fallbackName) {
  const p = profileFor(key, fallbackName);
  paintAvatar(profileviewAvatar, key, fallbackName);
  profileviewName.innerHTML = escapeHtml(p.name) + verifiedBadgeHtml(key) + sweetheartNameHtml(key);
  profileviewUsername.textContent = "@" + key;
  profileviewStatus.textContent = p.status || "";
  profileviewStatus.classList.toggle("hidden", !p.status);
  profileviewBio.textContent = p.bio || "";
  profileviewBio.classList.toggle("hidden", !p.bio);

  // Only your own friends list is readable (rules); for other people show a dash
  // instead of throwing permission_denied on every profile view.
  profileviewFriendsCount.textContent = "–";
  if (key === myKey()) db.ref("friends/" + key).once("value").then((snap) => {
    const count = snap.exists() ? Object.keys(snap.val()).length : 0;
    profileviewFriendsCount.textContent = count;
  }).catch(() => {});

  profileviewActions.innerHTML = "";
  if (key !== myKey()) {
    const msgBtn = document.createElement("button");
    msgBtn.className = "button";
    msgBtn.textContent = "Message";
    msgBtn.addEventListener("click", () => {
      modalProfileViewBackdrop.classList.add("hidden");
      openOrCreateDm(key, p.name);
    });
    profileviewActions.appendChild(msgBtn);

    if (canBlock(myKey(), key)) {
      const blocked = isBlocked(key);
      const moderationBtn = document.createElement("button"); moderationBtn.className = blocked ? "button ghost" : "button profile-block-btn"; moderationBtn.textContent = blocked ? "Unblock" : "Block";
      moderationBtn.addEventListener("click", () => { const label = blocked ? "Unblock" : "Block"; appConfirm(label + " " + p.name + "?", blocked ? "They will be able to send messages again." : "They will no longer be able to send messages.", label).then((ok) => { if (!ok) return; setBlocked(key, !blocked, ""); modalProfileViewBackdrop.classList.add("hidden"); showToast(blocked ? "User unblocked" : "User blocked", "success"); }); });
      profileviewActions.appendChild(moderationBtn);
    }

    // Say where things actually stand. Before, a sent request (or one waiting for you)
    // rendered NOTHING, so the card looked like the button had done nothing.
    const tagFor = (text) => {
      const tag = document.createElement("div");
      tag.className = "profile-view-status";
      tag.textContent = text;
      profileviewActions.appendChild(tag);
    };
    if (friendsCache[key]) {
      tagFor("✓ Friends");
    } else if (sentRequestsCache[key]) {
      tagFor("Request sent — waiting for them");
    } else if (friendRequestsCache[key]) {
      tagFor("They sent you a request — open Friends to accept");
    } else {
      const addBtn = document.createElement("button");
      addBtn.className = "button ghost";
      addBtn.textContent = "Add friend";
      addBtn.addEventListener("click", () => {
        if (addBtn.disabled) return;
        addBtn.disabled = true;
        addBtn.textContent = "Sending…";
        friendAddInput.value = p.name;               // the Friends sheet shares this path
        Promise.resolve(sendFriendRequest()).then((ok) => {
          if (ok) showToast(`Friend request sent to ${p.name}`, "success");
          // repaint so the button becomes "Request sent" (or comes back to retry) — but
          // only if this same profile is still the one on screen.
          const stillOpen = !modalProfileViewBackdrop.classList.contains("hidden") &&
            profileviewUsername.textContent === "@" + key;
          if (stillOpen) openProfileView(key, fallbackName);
        });
      });
      profileviewActions.appendChild(addBtn);
    }
  }

  if (key !== myKey()) {
    const reportBtn = document.createElement("button"); reportBtn.className = "link-btn profile-report-btn"; reportBtn.textContent = "Report user";
    reportBtn.addEventListener("click", () => { reportUserLabel.textContent = "Reporting " + p.name; reportReasonInput.value=""; reportError.textContent=""; reportBackdrop.dataset.key=key; reportBackdrop.dataset.name=p.name; reportBackdrop.classList.remove("hidden"); reportReasonInput.focus(); });
    profileviewActions.appendChild(reportBtn);
  }

  const stories = activeStoriesFor(key);
  profileviewGridTitle.classList.toggle("hidden", stories.length === 0);
  profileviewGrid.innerHTML = "";
  if (stories.length === 0) {
    const empty = document.createElement("div");
    empty.className = "profile-view-grid-empty";
    empty.textContent = "No active stories right now.";
    profileviewGrid.appendChild(empty);
  } else {
    stories.forEach((s) => {
      const cell = document.createElement("div");
      cell.className = "profile-view-grid-item";
      cell.innerHTML = s.type === "photo"
        ? `<img src="${safeImageSrc(s.image, "preview")}" alt="" />`
        : `<div class="profile-view-grid-textcard" style="background:${STORY_COLORS[s.bg || 0]}">${escapeHtml((s.text || "").slice(0, 40))}</div>`;
      cell.addEventListener("click", () => {
        modalProfileViewBackdrop.classList.add("hidden");
        openStoryViewer(key, activeStoriesFor(key).findIndex((x) => x.id === s.id));
      });
      profileviewGrid.appendChild(cell);
    });
  }

  modalProfileViewBackdrop.classList.remove("hidden");
}
function closeReportModal(){reportBackdrop.classList.add("hidden");}
reportCloseBtn.addEventListener("click",closeReportModal);reportBackdrop.addEventListener("click",e=>{if(e.target===reportBackdrop)closeReportModal();});
reportSendBtn.addEventListener("click",()=>{const reason=reportReasonInput.value.trim(),key=reportBackdrop.dataset.key,name=reportBackdrop.dataset.name;if(!reason){showFormFieldError(reportError,reportReasonInput,"Please add a reason.");return;}reportSendBtn.disabled=true;db.ref("reports").push({reporterKey:myKey(),reporterName:username,targetKey:key,targetName:name,reason:reason.slice(0,300),ts:Date.now(),status:"open"}).then(()=>{closeReportModal();showToast("Report sent to moderators.","success");}).catch(()=>{reportError.textContent="Couldn’t send your report. Try again.";}).finally(()=>reportSendBtn.disabled=false);});

profileviewCloseBtn.addEventListener("click", () => modalProfileViewBackdrop.classList.add("hidden"));

// ---------- active chat ----------
let typingListenerOff = null;
let presenceListenerOff = null;
let readsListenerOff = null;
let reactionsListenerOff = null;
let reactionsCache = {}; // msgId -> { emoji: { userKey: true } }
let pollVotesListenerOff = null;
let pollVotesCache = {}; // msgId -> { optionIndex: { userKey: true } }
let typingTimeout = null;
let otherReads = {}; // key -> last read ts, for the currently open chat

function otherMemberKeys(g) {
  return g && g.members ? Object.keys(g.members).filter((k) => k !== myKey()) : [];
}

// ---------- message search ----------
let searchQuery = "";
searchBtn.addEventListener("click", () => {
  searchBar.classList.toggle("hidden");
  if (!searchBar.classList.contains("hidden")) {
    searchInput.focus();
  } else {
    searchInput.value = "";
    searchQuery = "";
    resetSearchFilters();
    renderMessages(lastRenderedMsgs);
  }
});
searchCloseBtn.addEventListener("click", () => {
  searchBar.classList.add("hidden");
  searchInput.value = "";
  searchQuery = "";
  resetSearchFilters();
  renderMessages(lastRenderedMsgs);
});
searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim().toLowerCase();
  renderMessages(lastRenderedMsgs);
});

// ---------- v103 message-search filters: media / sender / date ----------
const searchMediaOnlyInput = el("search-media-only");
const searchSenderSelect = el("search-sender");
const searchDateInput = el("search-date");
let searchMediaOnly = false, searchSenderFilter = "", searchDateFilter = "";
function searchActive() { return !!searchQuery || searchMediaOnly || !!searchSenderFilter || !!searchDateFilter; }
function resetSearchFilters() {
  searchMediaOnly = false; searchSenderFilter = ""; searchDateFilter = ""; searchSenderSig = "";
  if (searchMediaOnlyInput) searchMediaOnlyInput.checked = false;
  if (searchSenderSelect) searchSenderSelect.value = "";
  if (searchDateInput) searchDateInput.value = "";
}
function refreshSearchFilters() { renderMessages(lastRenderedMsgs); }
if (searchMediaOnlyInput) searchMediaOnlyInput.addEventListener("change", () => { searchMediaOnly = searchMediaOnlyInput.checked; refreshSearchFilters(); });
if (searchSenderSelect) searchSenderSelect.addEventListener("change", () => { searchSenderFilter = searchSenderSelect.value; refreshSearchFilters(); });
if (searchDateInput) searchDateInput.addEventListener("change", () => { searchDateFilter = searchDateInput.value; refreshSearchFilters(); });
// The sender dropdown is filled with whoever actually spoke in the open chat —
// labelled exactly the way bubbles label them (legacy display senders too).
let searchSenderSig = "";
function populateSearchSenders() {
  if (!searchSenderSelect) return;
  const seen = {};
  lastRenderedMsgs.forEach((m) => { const k = messageSenderKey(m) || ""; if (k && !seen[k]) seen[k] = messageSenderLabel(m) || k; });
  const sig = Object.keys(seen).join("|");
  if (sig === searchSenderSig) return;
  searchSenderSig = sig;
  const current = searchSenderFilter;
  searchSenderSelect.innerHTML = '<option value="">Everyone</option>';
  Object.keys(seen).forEach((k) => {
    const opt = document.createElement("option");
    opt.value = k; opt.textContent = seen[k];
    searchSenderSelect.appendChild(opt);
  });
  searchSenderSelect.value = current;   // '' survives; a stale key falls back to Everyone
}

function draftStorageKey(code) { return "betachat-draft-" + myKey() + "-" + code; }
const draftRevisionByKey = new Map();
function draftRevision(code) {
  return draftRevisionByKey.get(draftStorageKey(code)) || 0;
}
function markDraftChanged(code) {
  if (!code) return;
  const key = draftStorageKey(code);
  draftRevisionByKey.set(key, (draftRevisionByKey.get(key) || 0) + 1);
}
function captureDraftSnapshot(code) {
  const key = draftStorageKey(code);
  let value = null;
  let storageValueKnown = true;
  try { value = localStorage.getItem(key); } catch (_) { storageValueKnown = false; }
  return { key, revision: draftRevision(code), value, storageValueKnown, inputValue: draftInput.value };
}
function draftSnapshotHasCurrentRevision(code, snapshot) {
  return !!snapshot && snapshot.key === draftStorageKey(code) && snapshot.revision === draftRevision(code);
}
function draftSnapshotIsCurrent(code, snapshot) {
  if (!draftSnapshotHasCurrentRevision(code, snapshot)) return false;
  try { return localStorage.getItem(snapshot.key) === snapshot.value; } catch (_) { return false; }
}
function clearSentDraft(code, snapshot) {
  if (!draftSnapshotHasCurrentRevision(code, snapshot)) return false;
  let storageCleared = false;
  try {
    const expectedStoredValue = snapshot.storageValueKnown ? snapshot.value : snapshot.inputValue;
    if (localStorage.getItem(snapshot.key) === expectedStoredValue) {
      localStorage.removeItem(snapshot.key);
      storageCleared = true;
    }
  } catch (_) {}
  if (activeChatCode === code && draftSnapshotHasCurrentRevision(code, snapshot) &&
      (!draftInput.value || draftInput.value === snapshot.inputValue)) {
    draftInput.value = "";
    autosizeDraft();
    showDraftSaveStatus("", 0);
  }
  return storageCleared;
}
function restoreFailedMessageDraft(code, text) {
  if (code !== activeChatCode || !text || draftInput.value) return null;
  draftInput.value = text;
  autosizeDraft();
  markDraftChanged(code);
  saveDraft();
  return captureDraftSnapshot(code);
}
let draftSaveStatusTimer = null;
function showDraftSaveStatus(message, delay) {
  if (!draftSaveStatus) return;
  clearTimeout(draftSaveStatusTimer);
  if (!message) {
    draftSaveStatus.textContent = "";
    draftSaveStatus.classList.add("hidden");
    return;
  }
  draftSaveStatusTimer = setTimeout(() => {
    draftSaveStatus.textContent = message;
    draftSaveStatus.classList.remove("hidden");
  }, delay || 500);
}
function saveDraft() {
  if (!activeChatCode) return;
  try {
    localStorage.setItem(draftStorageKey(activeChatCode), draftInput.value);
    showDraftSaveStatus("", 0);
  } catch (_) {
    showDraftSaveStatus("Draft could not be saved on this device.", 600);
  }
}
// The counter appears once a message gets close to the 4,000 characters the rules allow.
function restoreDraft(code) {
  try {
    draftInput.value = localStorage.getItem(draftStorageKey(code)) || "";
    showDraftSaveStatus("", 0);
  } catch (_) {
    draftInput.value = "";
    showDraftSaveStatus("Draft storage is unavailable on this device.", 0);
  }
  autosizeDraft();
  draftCount.textContent = draftInput.value.length + " / 4000";
  draftCount.classList.toggle("hidden", draftInput.value.length < 3000);
}

// ---------- the typing flag ----------
// A flag now carries the moment it was set: typing/{chat}/{who} = { at: <ms> }.
//
// Why, in plain terms: the old flag was just `true`, removed two seconds after the last
// keystroke. If the app was closed, the phone locked or the connection dropped inside that
// window, the `true` stayed in the database — and every other copy of the app showed
// "typing…" for that person forever, because all it checked was whether the flag existed.
// That is the bug seen on the live site on 2026-10-04.
//
// Now: every reader ignores a flag older than this window (and an old plain `true`, which
// carries no time, is never believed), the writer asks Firebase to remove its own flag if
// it disappears mid-sentence, and the display re-checks itself when the newest flag expires
// so the label cannot outlive a writer that never came back.
const TYPING_STALE_MS = 7000;
let typingSnapshot = {};        // the last value read for the chat on screen
let typingRecheckTimer = null;

function typingIsFresh(v) {
  if (!v || typeof v !== "object") return false;      // plain `true` = an old, stale flag
  const at = Number(v.at);
  if (!isFinite(at) || at <= 0) return false;
  const age = Date.now() - at;
  // A device whose clock runs a little fast must still show up as typing (clocks differ by
  // seconds between phones), but a stamp from far in the future is not a reason to hold the
  // label on all evening.
  return age < TYPING_STALE_MS && age > -60000;
}
function typingFlagRef(code) { return db.ref("typing/" + code + "/" + myKey()); }
const TYPING_WRITE_EVERY_MS = 1200;
let typingLastWriteAt = 0, typingOnDisconnectArmed = null;
function markTyping(code) {
  if (!code) return;
  const now = Date.now();
  const ref = typingFlagRef(code);
  // Armed once per chat (not per keystroke): registering onDisconnect is itself a
  // round-trip to the server.
  if (typingOnDisconnectArmed !== code) {
    try { ref.onDisconnect().remove(); } catch (_) {}
    typingOnDisconnectArmed = code;
  }
  // One write per burst of typing. The reader only needs to know the flag is recent
  // (its window is TYPING_STALE_MS), so a write every 1.2s is enough — and each skipped
  // write is a round-trip saved on a phone. Measured before: 70 writes for 34 keystrokes.
  if (now - typingLastWriteAt < TYPING_WRITE_EVERY_MS) return;
  typingLastWriteAt = now;
  ref.set({ at: now });
}
function clearTyping(code) {
  if (!code) return;
  typingLastWriteAt = 0;                 // the next burst writes immediately
  try { typingFlagRef(code).remove(); } catch (_) {}
}
function setBotWorking(code, working) {
  if (working) botWorkingChatCode = code;
  else if (botWorkingChatCode === code) botWorkingChatCode = null;
  if (!code || activeChatCode !== code) return;
  const g = currentGroupsCache[code];
  if (!g || !g.isBotChat) return;
  if (working || botWorkingChatCode === code) {
    setChatMetaText("typing…");
    if (!chatMetaEl.classList.contains("typing")) chatMetaEl.classList.add("typing");
  } else {
    chatMetaEl.classList.remove("typing");
    setChatMetaText("AI assistant");
  }
}
function renderTypingIndicator(code, g, headerBase) {
  const val = typingSnapshot || {};
  const mine = val[myKey()];
  if (mine !== undefined && !typingIsFresh(mine)) clearTyping(code);   // our own leftovers, cleared for everyone
  const others = Object.keys(val).filter((k) => k !== myKey() && typingIsFresh(val[k]));
  if (typingRecheckTimer) { clearTimeout(typingRecheckTimer); typingRecheckTimer = null; }
  if (others.length > 0) {
    setChatMetaText("typing…");
    chatMetaEl.classList.add("typing");
    const soonest = Math.min.apply(null, others.map((k) => Number(val[k].at) + TYPING_STALE_MS - Date.now()));
    typingRecheckTimer = setTimeout(() => {
      if (activeChatCode === code) renderTypingIndicator(code, g, headerBase);
    }, Math.max(120, soonest + 60));
    return;
  }
  chatMetaEl.classList.remove("typing");
  if (g && g.isBotChat) {
    // Bot replies show the same header typing indicator a person gets in WhatsApp.
    if (botWorkingChatCode === code) {
      setChatMetaText("typing…");
      if (!chatMetaEl.classList.contains("typing")) chatMetaEl.classList.add("typing");
    } else {
      setChatMetaText("AI assistant");
    }
  } else if (g && !g.isDirect) {
    setChatMetaText(headerBase);
  } else if (g && g.isDirect) {
    const p = lastPresenceForChat;
    const online = p && p.state === "online";
    setChatMetaHtml(`${presenceHiddenInDm(g) ? "" : `<span class="presence-dot ${online ? "online" : ""}"></span>` + (presenceLabel(p) || "offline")}${birthdayHeaderSuffix(g)}`);
  }
}

function setChatMetaText(text) {
  const next = text || "";
  if (chatMetaEl.textContent !== next) chatMetaEl.textContent = next;
}
function setChatMetaHtml(html) {
  const next = html || "";
  if (chatMetaEl.innerHTML !== next) chatMetaEl.innerHTML = next;
}
function messageIdsArriving(previousMessages, nextMessages, isFirstBatch) {
  if (isFirstBatch) return new Set();
  const previousIds = new Set(previousMessages.map((message) => message.id));
  return new Set(nextMessages
    .filter((message) => !previousIds.has(message.id))
    .map((message) => message.id));
}
function messageRowMotion(id, arrivingMessageIds) {
  const entering = arrivingMessageIds && arrivingMessageIds.has(id);
  return {
    classSuffix: entering ? " message-enter" : "",
    styleAttribute: entering ? "" : ' style="animation:none"',
  };
}

function openChat(code) {
  setSendStatus("", ""); // v99: a refused send in chat A must not reappear as chat B's banner
  if (searchBar && !searchBar.classList.contains("hidden")) { searchBar.classList.add("hidden"); searchInput.value = ""; searchQuery = ""; resetSearchFilters(); }
  // One history entry per open chat, so the phone/browser Back button closes
  // the chat instead of leaving the site (it used to navigate away).
  if (!(history.state && history.state.betachatChat)) history.pushState({ betachatChat: true }, "", location.pathname + location.search + location.hash);
  if (activeChatCode && activeChatCode !== code) clearTyping(activeChatCode);   // don't leave a flag in the chat we just left
  activeChatCode = code;
  if (currentGroupsCache[code]?.isBotChat && botFeatureUid()) syncBotFeedback(botFeatureUid());
  try { sessionStorage.setItem("betachat-open-chat", code); } catch (_) {}
  searchQuery = "";
  searchInput.value = "";
  searchBar.classList.add("hidden");
  emptyState.classList.add("hidden");
  chatView.classList.remove("hidden");
  messagesEl.innerHTML = ""; // don't show the previous chat's messages while the new ones load
  parkedMessageRows.clear();
  justOpenedChat = true;
  suppressBottomScroll = false;
  // v119: never inherit the previous conversation's chrome. The new chat's
  // group record may not have loaded yet, so clear the cached header signature
  // and the visible name/avatar/meta now instead of letting refreshChatHeader()
  // short-circuit on a stale signature and leave the last person on screen.
  resetChatChrome(code);
  document.getElementById("sidebar").classList.add("hide-mobile");
  backBtn.classList.add("show-mobile");
  clearReplyPreview();
  restoreDraft(code);
  applyWallpaper(code);
  renderChatList();
  messagePageLimit = MESSAGE_PAGE;
  // Opening your OWN Bot chat re-checks its membership so a missing-members row heals even
  // if the sign-in pass ran before the group listener painted the chat list. Healthy chats
  // and other people's Bot chats (opened by an admin) skip this to avoid repeating the
  // sign-in writes on every open.
  const meNow = myKey();
  if (meNow && code === botDmCodeFor(meNow)) {
    const openGroup = currentGroupsCache[code];
    if (!openGroup?.members || !(meNow in openGroup.members)) ensureBotDm();
  }
  listenToMessages(code);
  markRead(code);
  // v106: a group may already carry a deletion request — show it on first open,
  // not only after some other listener happens to fire.
  refreshDeletionBanner();
}

// Clear every piece of per-chat chrome that is cached between renders. Called
// whenever the open conversation changes, so a DM with a new person can never
// show the previous person's name, photo, presence or verification badge.
function resetChatChrome(code) {
  const known = currentGroupsCache[code];
  chatNameEl.__bcHeaderSig = null;
  if (known) {
    refreshChatHeader();
    return;
  }
  // Unknown yet: blank it out rather than leave the last chat's identity.
  chatNameEl.textContent = "";
  chatNameEl.classList.remove("clickable");
  chatNameEl.title = "";
  avatarPaintCache.delete(avatarChat);
  avatarChat.innerHTML = "";
  avatarChat.style.background = "transparent";
  avatarChat.classList.remove("clickable");
  avatarChat.title = "";
  setChatMetaText("");
  chatMetaEl.classList.remove("typing");
  refreshComposerBlockedState();
}

function closeActiveChat() {
  clearTyping(activeChatCode);
  activeChatCode = null;
  hideDeletionBanner();
  try { sessionStorage.removeItem("betachat-open-chat"); } catch (_) {}
  chatView.classList.add("hidden");
  emptyState.classList.remove("hidden");
  document.getElementById("sidebar").classList.remove("hide-mobile");
  chatNameEl.__bcHeaderSig = null;
  avatarPaintCache.delete(avatarChat);
  cleanupChatListeners();
  renderChatList();
}
backBtn.addEventListener("click", () => {
  // Opening a chat pushed a history entry (see openChat); pop it so the browser
  // history stays in step with what's on screen. popstate below does the closing.
  if (history.state && history.state.betachatChat) { history.back(); return; }
  closeActiveChat();
});
// the page is going away — take the typing flag with it (onDisconnect covers the rest)
window.addEventListener("pagehide", () => { clearTyping(activeChatCode); });
window.addEventListener("popstate", () => {
  if (activeChatCode && !(history.state && history.state.betachatChat)) closeActiveChat();
});

function cleanupChatListeners() {
  if (messagesListener) { messagesListener(); messagesListener = null; }
  if (typingListenerOff) { typingListenerOff(); typingListenerOff = null; }
  if (presenceListenerOff) { presenceListenerOff(); presenceListenerOff = null; }
  if (readsListenerOff) { readsListenerOff(); readsListenerOff = null; }
  if (reactionsListenerOff) { reactionsListenerOff(); reactionsListenerOff = null; }
  if (pollVotesListenerOff) { pollVotesListenerOff(); pollVotesListenerOff = null; }
  if (disappearingSweepTimer) { clearTimeout(disappearingSweepTimer); disappearingSweepTimer = null; }
  reactionsCache = {};
  pollVotesCache = {};
}

function markRead(code) {
  db.ref("reads/" + code + "/" + myKey()).set(firebase.database.ServerValue.TIMESTAMP);
}

function refreshComposerBlockedState() {
  const blocked = isBlocked(myKey());
  const reason = blockReasonFor(myKey());
  if (draftInput.disabled !== blocked) draftInput.disabled = blocked;
  if (sendBtn.disabled !== blocked) sendBtn.disabled = blocked;
  const placeholder = blocked
    ? ("You've been blocked" + (reason ? ": " + reason : " from sending messages"))
    : "Message";
  if (draftInput.placeholder !== placeholder) draftInput.placeholder = placeholder;
}

function refreshChatHeader() {
  const g = currentGroupsCache[activeChatCode];
  if (!g) {
    // The chat's record has not arrived yet (a just-created DM, a freshly opened
    // chat). Clear what is on screen instead of keeping the previous person.
    chatNameEl.__bcHeaderSig = null;
    return;
  }
  const botChat = !!g.isBotChat;
  document.querySelectorAll(".bot-only-control").forEach((control) => {
    if (control.classList.contains("hidden") !== !botChat) control.classList.toggle("hidden", !botChat);
  });
  const headerEl = avatarChat.closest(".chat-header");
  if (headerEl && headerEl.classList.contains("is-bot-chat") !== botChat) headerEl.classList.toggle("is-bot-chat", botChat);
  refreshComposerBlockedState();
  if (g.isDirect) {
    const otherKey = otherMemberKeys(g)[0];
    const fallback = (otherKey && g.members && g.members[otherKey]) || g.name;
    const p = profileFor(otherKey || g.name, fallback);
    const nameHtml = escapeHtml(p.name) + verifiedBadgeHtml(otherKey || g.name) + (otherKey ? sweetheartNameHtml(otherKey) : "");
    const sig = "dm\u0001" + nameHtml;
    if (chatNameEl.__bcHeaderSig !== sig) {
      chatNameEl.__bcHeaderSig = sig;
      chatNameEl.innerHTML = nameHtml;
    }
    paintAvatar(avatarChat, otherKey || g.name, fallback);
    if (!avatarChat.classList.contains("clickable")) avatarChat.classList.add("clickable");
    if (avatarChat.title !== "View profile") avatarChat.title = "View profile";
    if (!chatNameEl.classList.contains("clickable")) chatNameEl.classList.add("clickable");
  } else {
    const sig = "group\u0001" + (g.name || "");
    if (chatNameEl.__bcHeaderSig !== sig) {
      chatNameEl.__bcHeaderSig = sig;
      chatNameEl.textContent = g.name;
    }
    if (chatNameEl.classList.contains("clickable")) chatNameEl.classList.remove("clickable");
    paintAvatarVisual(avatarChat,
      g.photo ? safeImageSrc(g.photo, "avatar") : "",
      colorFromName(g.name),
      initials(g.name));
    if (!avatarChat.classList.contains("clickable")) avatarChat.classList.add("clickable");
    if (avatarChat.title !== "Change group photo") avatarChat.title = "Change group photo";
  }
}

// ---------- sidebar overflow menu (consolidated: profile, friends, admin tools, theme, notifications, sign out) ----------
const sidebarMenuBtn = el("sidebar-menu-btn");
const sidebarMenuBackdrop = el("modal-sidebar-menu-backdrop");
const sidebarMenuCloseBtn = el("sidebar-menu-close-btn");

sidebarMenuBtn.addEventListener("click", () => sidebarMenuBackdrop.classList.remove("hidden"));
sidebarMenuCloseBtn.addEventListener("click", () => sidebarMenuBackdrop.classList.add("hidden"));
sidebarMenuBackdrop.addEventListener("click", (e) => {
  if (e.target === sidebarMenuBackdrop) sidebarMenuBackdrop.classList.add("hidden");
});
// Each row hands off to its own existing action/modal — close this menu
// first so we don't end up with two panels stacked on screen.
[editProfileBtn, friendsBtn, manageUsersBtn, ownerDashboardBtn, adminDashboardBtn, reportsBtn, botRequestsBtn, themeToggleBtn, notifyToggleBtn, logoutBtn].filter(Boolean).forEach((btn) => {
  btn.addEventListener("click", () => sidebarMenuBackdrop.classList.add("hidden"));
});

// ---------- chat settings panel (consolidated wallpaper/disappearing/search/members/leave) ----------
function disappearingLabel(seconds) {
  if (!seconds) return "Off";
  if (seconds === 3600) return "1 hour";
  if (seconds === 86400) return "24 hours";
  if (seconds === 604800) return "7 days";
  return "On";
}

function refreshChatSettingsPanel() {
  const g = currentGroupsCache[activeChatCode];
  if (!g) return;
  if (g.isDirect) {
    const otherKey = otherMemberKeys(g)[0];
    const fallback = (otherKey && g.members && g.members[otherKey]) || g.name;
    const p = profileFor(otherKey || g.name, fallback);
    chatSettingsName.innerHTML = escapeHtml(p.name) + verifiedBadgeHtml(otherKey || g.name);
    chatSettingsAvatar.style.background = p.avatar ? "transparent" : p.color;
    chatSettingsAvatar.innerHTML = avatarInnerHtml(otherKey || g.name, fallback);
    chatSettingsMeta.textContent = "";
    chatSettingsMembersLabel.textContent = "View profile";
  } else {
    chatSettingsName.textContent = g.name;
    if (g.photo) {
      chatSettingsAvatar.style.background = "transparent";
      chatSettingsAvatar.innerHTML = `<img src="${safeImageSrc(g.photo, "avatar")}" class="avatar-img" alt="" />`;
    } else {
      chatSettingsAvatar.style.background = colorFromName(g.name);
      chatSettingsAvatar.innerHTML = escapeHtml(initials(g.name));
    }
    const memberCount = g.members ? Object.keys(g.members).length : 0;
    chatSettingsMeta.textContent = (g.description ? g.description + " · " : "") + "Invite code " + g.code;
    const pendingRequests = joinRequestCounts[g.code] || 0;
    chatSettingsMembersLabel.textContent = pendingRequests > 0
      ? `Members (${memberCount}) · ${pendingRequests} pending`
      : `Members (${memberCount})`;
  }
  disappearingStatusEl.textContent = disappearingLabel(g.disappearingSeconds || 0);
  refreshMuteChatUi();
  // v55: adding members (and the database rules that back it) is a group-admin
  // action now — ordinary members can no longer pull people in or grant admin.
  addMemberBtn.style.display = g.isDirect || !isGroupAdmin(g, myKey()) ? "none" : "flex";
  // v106: the owner must be able to open group details even when they are not a
  // group admin — that modal is the only door to the Delete-group button, and the
  // owner's delete is now gated through the admin-approval request instead.
  groupEditBtn.style.display = g.isDirect || (!isGroupAdmin(g, myKey()) && !isOwner()) ? "none" : "flex";
  // v99: the "Group" section header used to linger with zero rows under it.
  const gl1 = el("chat-settings-group-label");
  if (gl1) gl1.style.display = (addMemberBtn.style.display !== "none" || groupEditBtn.style.display !== "none") ? "" : "none";
  copyInviteLinkBtn.style.display = g.isDirect ? "none" : "flex";
  showInviteQrBtn.style.display = g.isDirect ? "none" : "flex";
}

chatSettingsBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  refreshChatSettingsPanel();
  chatSettingsBackdrop.classList.remove("hidden");
});
chatSettingsCloseBtn.addEventListener("click", () => chatSettingsBackdrop.classList.add("hidden"));
chatSettingsBackdrop.addEventListener("click", (e) => {
  if (e.target === chatSettingsBackdrop) chatSettingsBackdrop.classList.add("hidden");
});
// Any row inside the panel hands off to its own existing modal/action —
// close this panel first so we don't end up with two stacked on screen.
[wallpaperBtn, disappearingBtn, searchBtn, membersBtn, addMemberBtn, leaveChatBtn].forEach((btn) => {
  btn.addEventListener("click", () => chatSettingsBackdrop.classList.add("hidden"));
});

function openActiveDmProfile() {
  const g = currentGroupsCache[activeChatCode];
  if (!g || !g.isDirect) return;
  const otherKey = otherMemberKeys(g)[0];
  if (!otherKey) return;
  const fallback = (g.members && g.members[otherKey]) || g.name;
  openProfileView(otherKey, fallback);
}

copyInviteLinkBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  const link = location.origin + location.pathname + "?join=" + encodeURIComponent(activeChatCode);
  const done = () => window.alert("Invite link copied. Opening it sends a join request to group admins.");
  const fallback = () => {
    // Clipboard API can be unavailable or denied (http, older WebViews, permission
    // policies) — try the legacy path, then let the user copy it by hand.
    try {
      const ta = document.createElement("textarea"); ta.value = link; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); document.body.removeChild(ta);
      if (ok) { done(); return; }
    } catch (_) { /* fall through */ }
    appPrompt("Copy this invite link", "Long-press / select the link below to copy it.", { value: link, select: true, okLabel: "Done" });
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done).catch(fallback);
  else fallback();
});

// ---------- 🔳 QR codes for invite links & profile links ----------
// Uses the vendored qrcode-lib.js (MIT, Kazuhiko Arase) so sharing works
// fully offline — no CDN/network call, which matters for an installable PWA.
function renderQrSvg(container, text) {
  try {
    const qr = qrcode(0, "M"); // type 0 = auto-size, M = ~15% error correction
    qr.addData(text);
    qr.make();
    container.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch (e) {
    container.textContent = "Couldn't generate a QR code for this link.";
  }
}
function copyTextToClipboard(text, successMsg) {
  const done = () => showToast(successMsg, "success");
  const fallback = () => {
    try {
      const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); document.body.removeChild(ta);
      if (ok) { done(); return; }
    } catch (_) { /* fall through */ }
    appPrompt("Copy this link", "Long-press / select the link below to copy it.", { value: text, select: true, okLabel: "Done" });
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fallback);
  else fallback();
}
function openQrModal(title, link) {
  qrModalTitle.textContent = title;
  qrLinkText.textContent = link;
  qrCopyBtn.dataset.link = link;
  renderQrSvg(qrCodeBox, link);
  qrBackdrop.classList.remove("hidden");
}
function closeQrModal() { qrBackdrop.classList.add("hidden"); }
qrCloseBtn.addEventListener("click", closeQrModal);
qrBackdrop.addEventListener("click", (e) => { if (e.target === qrBackdrop) closeQrModal(); });
qrCopyBtn.addEventListener("click", () => { if (qrCopyBtn.dataset.link) copyTextToClipboard(qrCopyBtn.dataset.link, "Link copied"); });

showInviteQrBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  chatSettingsBackdrop.classList.add("hidden");
  const link = location.origin + location.pathname + "?join=" + encodeURIComponent(activeChatCode);
  openQrModal("Scan to join", link);
});

shareProfileBtn.addEventListener("click", () => {
  closeProfileModal();
  const link = location.origin + location.pathname + "?profile=" + encodeURIComponent(myKey());
  openQrModal("Your profile", link);
});

// ---------- 📲 Install app (PWA) ----------
// Chrome/Edge/Android fire a real "beforeinstallprompt" event we can trigger
// on demand; Safari/iOS never fires it, so we fall back to plain-language
// "Add to Home Screen" steps there. Everything here is best-effort — if a
// browser supports none of this the row/banner simply don't offer it.
let deferredInstallPrompt = null;
function isStandalonePwa() {
  return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
}
function isIosDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent || "") && !window.MSStream;
}
function canOfferInstall() {
  return !isStandalonePwa() && !!(deferredInstallPrompt || isIosDevice());
}
function refreshInstallUi() {
  if (installAppStatus) {
    installAppStatus.textContent = isStandalonePwa() ? "Installed" : canOfferInstall() ? "Available" : "Not installed";
  }
  renderInstallBanner();
}
function renderInstallBanner() {
  if (!installBanner) return;
  const dismissed = safeStorageGet("betachat-install-dismissed") === "1";
  const active = !dismissed && canOfferInstall();
  const sig = dismissed ? "dismissed" : active ? "shown" : "unavailable";
  if (installBanner.__bcSig === sig) return;
  installBanner.__bcSig = sig;
  if (!active) {
    if (installBanner.innerHTML !== "") installBanner.innerHTML = "";
    installBanner.classList.add("hidden");
    return;
  }
  installBanner.innerHTML = "";
  const row = document.createElement("div");
  row.className = "install-banner-row";
  row.innerHTML = `<span class="install-banner-icon">📲</span><span class="install-banner-text">Install BetaChat for a faster, full-screen experience.</span>`;
  const cta = document.createElement("button"); cta.type = "button"; cta.className = "install-banner-cta"; cta.textContent = "Install";
  cta.addEventListener("click", triggerInstall);
  const dismiss = document.createElement("button"); dismiss.type = "button"; dismiss.className = "install-banner-dismiss"; dismiss.setAttribute("aria-label", "Dismiss");
  dismiss.textContent = "✕";
  dismiss.addEventListener("click", () => { localStorage.setItem("betachat-install-dismissed", "1"); renderInstallBanner(); });
  row.appendChild(cta); row.appendChild(dismiss);
  installBanner.appendChild(row);
  installBanner.classList.remove("hidden");
}
function openInstallInstructions() {
  const ios = isIosDevice();
  installModalTitle.textContent = "Install BetaChat";
  installModalBody.innerHTML = ios
    ? `<ol class="install-steps">
         <li>Open this page in <strong>Safari</strong> (not inside another app).</li>
         <li>Tap the <strong>Share</strong> button <span class="install-step-icon">⬆️</span> at the bottom of the screen.</li>
         <li>Scroll down the list and tap <strong>"Add to Home Screen."</strong></li>
         <li>Tap <strong>"Add"</strong> in the top-right corner.</li>
       </ol>
       <div class="install-hint">BetaChat will then open full-screen from your home screen, just like any other app.</div>`
    : `<ol class="install-steps">
         <li>Open your browser's menu — usually <strong>⋮</strong> or <strong>…</strong> near the top-right.</li>
         <li>Look for <strong>"Install app"</strong> or <strong>"Add to Home screen."</strong></li>
         <li>Confirm, and BetaChat will appear as its own app icon.</li>
       </ol>
       <div class="install-hint">The exact wording varies a little by browser, but it's always somewhere in that menu.</div>`;
  installBackdrop.classList.remove("hidden");
}
function closeInstallInstructions() { installBackdrop.classList.add("hidden"); }
function triggerInstall() {
  if (isStandalonePwa()) { showToast("BetaChat is already installed.", "info"); return; }
  if (deferredInstallPrompt) {
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    promptEvent.prompt();
    promptEvent.userChoice.then((choice) => {
      if (choice && choice.outcome === "accepted") localStorage.setItem("betachat-install-dismissed", "1");
      refreshInstallUi();
    }).catch(() => refreshInstallUi());
    return;
  }
  openInstallInstructions();
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  refreshInstallUi();
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  localStorage.setItem("betachat-install-dismissed", "1");
  refreshInstallUi();
  showToast("BetaChat installed! You can open it from your home screen now.", "success");
});
installAppBtn.addEventListener("click", triggerInstall);
installModalCloseBtn.addEventListener("click", closeInstallInstructions);
installModalOkBtn.addEventListener("click", closeInstallInstructions);
installBackdrop.addEventListener("click", (e) => { if (e.target === installBackdrop) closeInstallInstructions(); });
refreshInstallUi();

groupEditBtn.addEventListener("click", () => {
  const g = currentGroupsCache[activeChatCode]; if (!g || g.isDirect || (!isGroupAdmin(g, myKey()) && !isOwner())) return;
  groupEditNameInput.value=g.name||"";groupEditDescriptionInput.value=g.description||"";groupEditError.textContent="";groupEditBackdrop.classList.remove("hidden");groupEditNameInput.focus();
  syncGroupDeleteBtn();
});
function closeGroupEdit(){groupEditBackdrop.classList.add("hidden");}
groupEditCloseBtn.addEventListener("click",closeGroupEdit);groupEditBackdrop.addEventListener("click",e=>{if(e.target===groupEditBackdrop)closeGroupEdit();});
groupEditSaveBtn.addEventListener("click",()=>{const g=currentGroupsCache[activeChatCode];const name=groupEditNameInput.value.trim();if(!g||!name){showFormFieldError(groupEditError,groupEditNameInput,"Enter a group name.");return;}if(!isGroupAdmin(g,myKey())&&!isSiteAdmin()){groupEditError.textContent="Only a group admin can edit these details.";return;}groupEditSaveBtn.disabled=true;db.ref("groups/"+activeChatCode).update({name:name.slice(0,40),description:groupEditDescriptionInput.value.trim().slice(0,140)}).then(()=>{closeGroupEdit();showToast("Group details saved","success");}).catch(()=>{groupEditError.textContent="Couldn’t save group details.";}).finally(()=>groupEditSaveBtn.disabled=false);});
// ---------- v95: group delete (group admins + owner only; never DMs/broadcasts) ----------
const groupDeleteBtn = el("groupedit-delete-btn");
function syncGroupDeleteBtn() {
  if (!groupDeleteBtn) return;
  const g = currentGroupsCache[activeChatCode];
  const allowed = g && !g.isDirect && !isBroadcastGroup(g) && (isGroupAdmin(g, myKey()) || isOwner());
  groupDeleteBtn.closest(".group-delete-block").style.display = allowed ? "" : "none";
}
// ---------- v106: owner deletion requests (group admin answers within 7 days) ----------
// The owner is not always a group admin, and deleting someone else's group on the
// spot is exactly the kind of one-click mistake this app files under Manual review.
// So an owner who is NOT the group's only admin sends a *request* instead:
//
//   joinRequests/<groupCode>/__delreq = { kind:"deletion", status:"pending",
//     groupName, requestedBy, requestedByName, requestedAt, deadlineAt }
//
// That slot is deliberate: `joinRequests/$code/$key` is the one path the current
// security rules already give BOTH the owner and that group's admins write access
// to (read is open to the group's members too), so this workflow needs no rules
// publish and no new top-level node. Every reader filters by kind === "deletion".
//
// Answer: approve -> status "approved" then the delete runs; keep -> "blocked";
// no answer for 7 days -> the scheduled sweep deletes it (status "expired"), and
// anyone with delete permission can also finish it by hand once the deadline passed.
// (DELETION_SLOT / DELETION_WINDOW_MS are declared near the join-request listeners
// so the live banner listeners are safe even during startup.)
function deletionRef(code) { return db.ref("joinRequests/" + code + "/" + DELETION_SLOT); }
function isDeletionEntry(v) { return !!(v && typeof v === "object" && v.kind === "deletion"); }
function otherGroupAdmins(g) {
  const admins = (g && g.admins) || {};
  return Object.keys(admins).filter((k) => k !== myKey());
}
function deletionWhen(ts) {
  try {
    return new Date(ts).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch (_) { return "soon"; }
}

// One deletion body, used by the direct delete, the admin's approval and the
// owner's "delete now" after the deadline. Returns a promise.
function performGroupDeletion(code, name, doneMessage) {
  deletingGroupCode = code;  // silence the "no longer in this chat" toast during our own removal
  const updates = {};
  updates["groups/" + code] = null;
  updates["messages/" + code] = null;
  updates["usergroups/" + myKey() + "/" + code] = null;
  // v97 ownership rule: uncertain-ownership leftovers (other members' own
  // list rows, read/typing orphans, any Cloudinary group asset) are NOT
  // auto-deleted — they are filed for manual review instead.
  updates["manualReview/grp-" + code] = {
    kind: "group",
    groupCode: code,
    reason: "Group deleted; left for a decision: other members' own chat-list rows (their data), read/typing leftovers, and any Cloudinary group-photo asset.",
    deletedBy: myKey(),
    ts: Date.now(),
    status: "pending"
  };
  return db.ref().update(updates).then(() => {
    closeGroupEdit();
    try { sessionStorage.removeItem("betachat-open-chat"); } catch (_) {}
    activeChatCode = null;
    chatView.classList.add("hidden");
    emptyState.classList.remove("hidden");
    const side = document.getElementById("sidebar");
    if (side) side.classList.remove("hide-mobile");
    cleanupChatListeners();
    showToast(doneMessage || `“${name}” deleted.`, "success");
  }).finally(() => { deletingGroupCode = null; });
}

function requestGroupDeletion(code, name, admins) {
  const deadline = Date.now() + DELETION_WINDOW_MS;
  const when = deletionWhen(deadline);
  const who = admins.length === 1 ? "the group admin" : `the ${admins.length} group admins`;
  appConfirm("Ask the group admin first?", `You are not this group's only admin, so “${name}” is not deleted on the spot. ${who} gets a request inside the group and has until ${when} to answer: approve deletes the group, keep cancels this request, and no answer at all deletes it automatically when the deadline passes.`, "Send request").then((ok) => {
    if (!ok) return;
    if (groupDeleteBtn) groupDeleteBtn.disabled = true;
    const now = Date.now();
    const req = {
      kind: "deletion",
      status: "pending",
      // The live rules validate every joinRequests/<code>/<key> record with
      // hasChildren(['name','ts']) — so the request MUST carry those two fields
      // or the owner's write is rejected before it exists.
      name: String(name || "this group").slice(0, 80),
      ts: now,
      groupName: String(name || "this group").slice(0, 80),
      requestedBy: myKey(),
      requestedByName: String(username || myKey()).slice(0, 40),
      requestedAt: now,
      deadlineAt: deadline
    };
    const notice = `🗑 ${req.requestedByName} এই group-টি মুছে ফেলতে চেয়েছেন। Group admin-কে ${when} পর্যন্ত সময় দেওয়া হলো — অনুমতি দিলে group মুছে যাবে, "থাকুক" বললে থাকবে, আর কোনো উত্তর না এলে সময় শেষে নিজে থেকেই মুছে যাবে।`;
    deletionRef(code).set(req)
      .then(() => db.ref("messages/" + code).push({ sender: "BetaChat", ts: now, text: notice }))
      .then(() => db.ref("groups/" + code).update({ lastActivity: now, lastSender: "BetaChat" }))
      .then(() => {
        if (isOwner()) db.ref("auditLog").push({
          action: "group_deletion_requested",
          detail: `requested deletion of ${code} (${req.groupName}); deadline ${new Date(deadline).toISOString().slice(0, 10)}`,
          actor: myKey(),
          actorName: String(username || "").slice(0, 40),
          actorRole: "owner",
          category: "groups",
          ts: now
        }).catch(() => {});
        closeGroupEdit();
        showToast("Deletion request sent — the group admin has 7 days to answer.", "success");
      })
      .catch((e) => {
        const msg = (e && e.code === "PERMISSION_DENIED") ? "Only the owner or this group's admins can send that request." : "Couldn't send the request — check the connection and try again.";
        if (groupEditError) groupEditError.textContent = msg;
        showToast(msg, "error");
      })
      .finally(() => { if (groupDeleteBtn) groupDeleteBtn.disabled = false; });
  });
}

if (groupDeleteBtn) groupDeleteBtn.addEventListener("click", () => {
  const g = currentGroupsCache[activeChatCode]; if (!g || g.isDirect || isBroadcastGroup(g)) return;
  if (!isGroupAdmin(g, myKey()) && !isOwner()) { groupEditError.textContent = "Only a group admin (or the owner) can delete a group."; return; }
  const name = g.name || "this group";
  const code = activeChatCode;
  // Owner + at least one other admin -> the request path. Owner as the only
  // admin (or a non-owner admin) keeps the immediate, double-confirmed delete.
  const others = otherGroupAdmins(g);
  if (isOwner() && others.length > 0) {
    requestGroupDeletion(code, name, others);
    return;
  }
  appConfirm("Delete this group?", `“${name}” and its whole message history will be removed for every member, and this cannot be undone. Each member's own list row is left untouched (it belongs to them) — it is filed under Manual review in the owner dashboard instead of being deleted silently.`, "Delete group").then((ok1) => {
    if (!ok1) return;
    appConfirm("Final confirmation", `Delete “${name}” for everyone right now?`, "Yes, delete it").then((ok2) => {
      if (!ok2) return;
      if (groupDeleteBtn) groupDeleteBtn.disabled = true;
      performGroupDeletion(code, name).catch((e) => {
        groupEditError.textContent = "Couldn't delete the group — " + ((e && e.code === "PERMISSION_DENIED") ? "only a group admin or the owner can." : "check connection and try again.");
      }).finally(() => { if (groupDeleteBtn) groupDeleteBtn.disabled = false; });
    });
  });
});

// ---------- v106: the in-chat banner every member sees, admins answer ----------
const deletionBanner = el("deletion-banner");
let activeDeletionRequest = null;
function hideDeletionBanner() {
  activeDeletionRequest = null;
  if (deletionBanner) deletionBanner.classList.add("hidden");
}
function refreshDeletionBanner() {
  if (!deletionBanner) return;
  const code = activeChatCode;
  const g = currentGroupsCache[code];
  if (!code || !g || g.isDirect || isBroadcastGroup(g)) { hideDeletionBanner(); return; }
  deletionRef(code).once("value").then((snap) => {
    if (activeChatCode !== code) return;
    const req = snap.val();
    if (!isDeletionEntry(req) || req.status !== "pending") { hideDeletionBanner(); return; }
    activeDeletionRequest = Object.assign({ code }, req);
    const iAmAdmin = isGroupAdmin(g, myKey()) || isOwner();
    const overdue = Date.now() > Number(req.deadlineAt || 0);
    const label = el("deletion-banner-text");
    if (label) {
      const labelText = overdue
        ? `${req.requestedByName || "The owner"} এই group মুছতে চেয়েছেন — সময় শেষ, এখনই মুছে ফেলা যাবে।`
        : `${req.requestedByName || "The owner"} এই group মুছতে চেয়েছেন। শেষ সময় ${deletionWhen(req.deadlineAt)} — তার আগে admin সিদ্ধান্ত না দিলে group নিজে থেকেই মুছে যাবে।`;
      if (label.textContent !== labelText) label.textContent = labelText;
    }
    const approve = el("deletion-banner-approve");
    const keep = el("deletion-banner-keep");
    const withdraw = el("deletion-banner-withdraw");
    if (approve) {
      approve.classList.toggle("hidden", !iAmAdmin);
      const approveText = overdue ? "Delete now" : "Approve";
      if (approve.textContent !== approveText) approve.textContent = approveText;
    }
    if (keep) keep.classList.toggle("hidden", !iAmAdmin);
    if (withdraw) withdraw.classList.toggle("hidden", !isOwner());
    deletionBanner.classList.remove("hidden");
  }).catch(() => hideDeletionBanner());
}

(function wireDeletionBanner() {
  const approve = el("deletion-banner-approve");
  const keep = el("deletion-banner-keep");
  const withdraw = el("deletion-banner-withdraw");
  if (approve) approve.addEventListener("click", () => {
    const req = activeDeletionRequest;
    if (!req) return;
    const g = currentGroupsCache[req.code];
    if (!isGroupAdmin(g, myKey()) && !isOwner()) { showToast("Only a group admin can answer this request.", "error"); return; }
    const overdue = Date.now() > Number(req.deadlineAt || 0);
    appConfirm(overdue ? "Delete now?" : "Approve the deletion?", `“${req.groupName || "This group"}” will be removed for every member. This cannot be undone.`, "Delete group").then((ok) => {
      if (!ok) return;
      approve.disabled = true;
      deletionRef(req.code).update({ status: "approved", decidedBy: myKey(), decidedByName: String(username || "").slice(0, 40), decidedAt: Date.now() })
        .then(() => performGroupDeletion(req.code, req.groupName, `“${req.groupName || "Group"}” deleted.`))
        .catch(() => {
          // Put it back so the row is not left lying about a deletion that
          // never happened.
          deletionRef(req.code).update({ status: "pending" }).catch(() => {});
          showToast("Couldn't delete the group — check the connection and try again.", "error");
        })
        .finally(() => { approve.disabled = false; hideDeletionBanner(); });
    });
  });
  if (keep) keep.addEventListener("click", () => {
    const req = activeDeletionRequest;
    if (!req) return;
    const g = currentGroupsCache[req.code];
    if (!isGroupAdmin(g, myKey()) && !isOwner()) { showToast("Only a group admin can answer this request.", "error"); return; }
    keep.disabled = true;
    const now = Date.now();
    deletionRef(req.code).update({ status: "blocked", decidedBy: myKey(), decidedByName: String(username || "").slice(0, 40), decidedAt: now })
      .then(() => db.ref("messages/" + req.code).push({ sender: String(username || myKey()).slice(0, 40), ts: now, text: "✅ এই group থাকবে — deletion request বাতিল করা হলো।" }))
      .then(() => showToast("Group kept — the deletion request is cancelled.", "success"))
      .catch(() => showToast("Couldn't answer the request — check the connection and try again.", "error"))
      .finally(() => { keep.disabled = false; hideDeletionBanner(); });
  });
  if (withdraw) withdraw.addEventListener("click", () => {
    const req = activeDeletionRequest;
    if (!req || !isOwner()) return;
    withdraw.disabled = true;
    deletionRef(req.code).remove()
      .then(() => showToast("Deletion request withdrawn.", "success"))
      .catch(() => showToast("Couldn't withdraw the request.", "error"))
      .finally(() => { withdraw.disabled = false; hideDeletionBanner(); });
  });
})();

avatarChat.addEventListener("click", () => {
  const g = currentGroupsCache[activeChatCode];
  if (!g) return;
  if (g.isDirect) { openActiveDmProfile(); return; }
  // v55: the group photo is a group-admin edit (the rules enforce it too), so
  // the picker only opens for admins; everyone else gets the chat info panel.
  if (g.isBotChat || isGroupAdmin(g, myKey()) || isSiteAdmin()) { groupPhotoInput.click(); return; }
  chatSettingsBtn.click();
});
chatNameEl.addEventListener("click", () => {
  const g = currentGroupsCache[activeChatCode];
  if (g && g.isDirect) openActiveDmProfile();
});
groupPhotoInput.addEventListener("change", () => {
  const file = groupPhotoInput.files && groupPhotoInput.files[0];
  const code = activeChatCode;
  groupPhotoInput.value = "";
  if (!file || !code) return;
  if (!file.type.startsWith("image/")) { showToast("Please choose an image file."); return; }
  const previous = currentGroupsCache[code] && currentGroupsCache[code].photo;
  showToast("Uploading photo…");
  // v96: cloud upload may fail outright (missing/mis-configured preset etc.) —
  // never leave the admin stuck; fall back to the compact inline save (rules
  // allow up to 800000 chars).
  resizeImageToDataUrl(file, 512, 0.85).then((dataUrl) => uploadToCloud(dataUrlToBlob(dataUrl), "group", "group.jpg").then((up) => up, () => null).then((up) => {
    if (up) return db.ref("groups/" + code + "/photo").set(up.url).then(() => { showToast("Photo updated", "success"); deleteCloudMedia(previous); });
    return resizeImageToDataUrl(file, 256).then((small) => {
      if (small.length > 780000) { showToast("That photo is too large — try a smaller image."); return; }
      return db.ref("groups/" + code + "/photo").set(small).then(() => showToast("Photo updated", "success"));
    });
  })).catch((e) => showToast((e && e.message) || "Couldn't update the photo — try again."));
});

// ---------- members modal ----------
function isGroupAdmin(g, key) {
  return !!(g && g.admins && g.admins[key]);
}
// v94: announcement (broadcast) chats store NO member roster. Membership is
// proven only by the viewer's own private usergroups row; only the owner,
// site admins and the group's admins may post. See firebase-rules.json.
function isBroadcastGroup(g) { return !!(g && g.isBroadcast === true); }
function canPostInCurrentGroup(g) {
  if (!isBroadcastGroup(g)) return true;
  const mk = myKey();
  if (!mk) return false;
  return isOwner() || isGroupAdmin(g, mk) || adminsCache[mk] === true;
}
const composerShell = document.querySelector(".composer");
const broadcastNoteEl = el("broadcast-readonly-note");
function applyBroadcastComposeState(g) {
  const readOnly = isBroadcastGroup(g) && !canPostInCurrentGroup(g);
  if (composerShell) composerShell.classList.toggle("hidden", readOnly);
  if (broadcastNoteEl) broadcastNoteEl.classList.toggle("hidden", !readOnly);
}
membersBtn.addEventListener("click", () => {
  const g = currentGroupsCache[activeChatCode];
  if (!g) return;
  if (isBroadcastGroup(g)) { // v94: roster privacy — never list members here
    membersListEl.innerHTML = `<div class="members-hidden-note">🔒 Membership is hidden in announcement channels —<br>nobody can see who else is here.</div>`;
    membersModalBackdrop.classList.remove("hidden");
    return;
  }
  if (!g.members) return;
  const iAmAdmin = isGroupAdmin(g, myKey());
  membersListEl.innerHTML = "";
  if (iAmAdmin && !g.isDirect) renderJoinRequests(activeChatCode);
  Object.keys(g.members).forEach((key) => {
    const fallback = g.members[key];
    const p = profileFor(key, fallback);
    const memberIsAdmin = isGroupAdmin(g, key);
    const row = document.createElement("div");
    row.className = "member-row clickable-row";
    row.innerHTML = `
      <div class="avatar small" style="background:${p.avatar ? "transparent" : p.color}">${avatarInnerHtml(key, fallback)}</div>
      <div class="member-row-text">
        <div class="member-row-name">${escapeHtml(p.name)}${key === myKey() ? " (you)" : ""}${memberIsAdmin ? '<span class="admin-badge">Admin</span>' : ""}</div>
        ${p.status ? `<div class="member-row-status">${escapeHtml(p.status)}</div>` : ""}
      </div>
      ${iAmAdmin && key !== myKey() && !g.isDirect ? `
        <div class="member-row-actions">
          <button class="admin-toggle-btn" data-key="${escapeAttr(key)}">${memberIsAdmin ? "Remove admin" : "Make admin"}</button>
          <button class="remove-member-btn" data-key="${escapeAttr(key)}">Remove</button>
        </div>` : ""}
    `;
    row.addEventListener("click", (e) => {
      if (e.target.closest(".member-row-actions")) return;
      membersModalBackdrop.classList.add("hidden");
      openProfileView(key, fallback);
    });
    membersListEl.appendChild(row);
  });
  membersModalBackdrop.classList.remove("hidden");
});
// ---------- join requests (admins only) ----------
// Invite codes no longer add someone straight to a group — they file a
// request under joinRequests/{code}/{key} that only an admin of that group
// can turn into real membership (or clear away). Loaded fresh (once, not a
// live listener) each time the Members panel is opened.
function renderJoinRequests(code) {
  db.ref("joinRequests/" + code).once("value").then((snap) => {
    // The chat changed, or the panel was closed/reopened, before this
    // read came back — don't insert a stale/duplicate section.
    if (activeChatCode !== code || membersModalBackdrop.classList.contains("hidden")) return;
    const existing = membersListEl.querySelector(".join-requests-section");
    if (existing) existing.remove();
    const reqs = snap.val() || {};
    // v106: the deletion-request slot lives in this node too (see deletionRef);
    // it has its own banner and must never render as a joinable person.
    const keys = Object.keys(reqs).filter((k) => !isDeletionEntry(reqs[k]));
    if (!keys.length) return;
    const section = document.createElement("div");
    section.className = "join-requests-section";
    const heading = document.createElement("div");
    heading.className = "join-requests-heading";
    heading.innerHTML = `🆕 <span class="join-requests-count">${keys.length}</span> <strong>join request${keys.length !== 1 ? "s" : ""} waiting</strong><span class="join-requests-hint">Approve or deny below — only group admins see this.</span>`;
    section.appendChild(heading);
    keys.forEach((key) => {
      const req = reqs[key] || {};
      const name = req.name || key;
      const row = document.createElement("div");
      row.className = "member-row";
      row.innerHTML = `
        <div class="avatar small" style="background:${colorFromName(name)}">${escapeHtml(initials(name))}</div>
        <div class="member-row-text">
          <div class="member-row-name">${escapeHtml(name)}</div>
        </div>
        <div class="member-row-actions">
          <button class="approve-request-btn" data-key="${escapeAttr(key)}" data-name="${escapeAttr(name)}">Approve</button>
          <button class="deny-request-btn" data-key="${escapeAttr(key)}">Deny</button>
        </div>`;
      section.appendChild(row);
    });
    membersListEl.insertBefore(section, membersListEl.firstChild);
  });
}

membersListEl.addEventListener("click", (e) => {
  const approveBtn = e.target.closest(".approve-request-btn");
  if (approveBtn) {
    const code = activeChatCode;
    const key = approveBtn.dataset.key;
    const name = approveBtn.dataset.name;
    // v55 defense-in-depth: the buttons only render for group admins, and the
    // rules only let group admins write these paths — refuse either way.
    if (!code || !isGroupAdmin(currentGroupsCache[code], myKey())) { window.alert("Only a group admin can approve requests."); return; }
    db.ref(`groups/${code}/members/${key}`).set(name)
      .then(() => db.ref(`usergroups/${key}/${code}`).set(true))
      .then(() => db.ref(`joinRequests/${code}/${key}`).remove())
      .then(() => membersBtn.click())
      .catch((err) => window.alert("Couldn't approve: " + err.message));
    return;
  }
  const denyBtn = e.target.closest(".deny-request-btn");
  if (denyBtn) {
    const code = activeChatCode;
    const key = denyBtn.dataset.key;
    if (!code || !isGroupAdmin(currentGroupsCache[code], myKey())) { window.alert("Only a group admin can deny requests."); return; }
    db.ref(`joinRequests/${code}/${key}`).remove()
      .then(() => membersBtn.click())
      .catch((err) => window.alert("Couldn't deny: " + err.message));
    return;
  }
});

membersCloseBtn.addEventListener("click", () => membersModalBackdrop.classList.add("hidden"));

membersListEl.addEventListener("click", (e) => {
  const g = currentGroupsCache[activeChatCode];
  if (!g) return;
  const toggleBtn = e.target.closest(".admin-toggle-btn");
  if (toggleBtn) {
    const key = toggleBtn.dataset.key;
    if (!isGroupAdmin(g, myKey())) return; // v55: only existing group admins can grant/remove admin
    if (!g.admins) g.admins = {};
    const ref = db.ref(`groups/${activeChatCode}/admins/${key}`);
    if (isGroupAdmin(g, key)) { delete g.admins[key]; ref.remove(); }
    else { g.admins[key] = true; ref.set(true); }
    membersBtn.click(); // re-render the list from the (now-patched) local cache
    return;
  }
  const removeBtn = e.target.closest(".remove-member-btn");
  if (removeBtn) {
    const key = removeBtn.dataset.key;
    const name = (g.members && g.members[key]) || "this person";
    const codeNow = activeChatCode;
    if (!isGroupAdmin(g, myKey())) return; // v55: only group admins remove members
    appConfirm(`Remove ${name}?`, "They will be removed from this chat.", "Remove").then((ok) => {
      if (!ok || !codeNow) return;
      db.ref(`groups/${codeNow}/members/${key}`).remove();
      db.ref(`groups/${codeNow}/admins/${key}`).remove();
      db.ref(`usergroups/${key}/${codeNow}`).remove();
      membersModalBackdrop.classList.add("hidden");
    });
  }
});

function listenToMessages(code) {
  cleanupChatListeners();
  lastPresenceForChat = null;
  let receivedMessages = false;
  const g = currentGroupsCache[code];
  let headerBase = "";
  if (g) {
    refreshChatHeader();
    const memberCount = g.members ? Object.keys(g.members).length : 0;
    const broadcast = isBroadcastGroup(g); // v94
    headerBase = g.isBotChat ? "AI assistant" : g.isDirect ? "" : broadcast ? "📢 Announcement" : `${memberCount} member${memberCount !== 1 ? "s" : ""} · invite code ${g.code}`;
    setChatMetaText(headerBase);
    chatMetaEl.classList.remove("typing");
    if (g.isBotChat && botWorkingChatCode === code) setBotWorking(code, true);
    addMemberBtn.style.display = g.isDirect || broadcast ? "none" : "flex";
  groupEditBtn.style.display = g.isDirect || broadcast || (!isGroupAdmin(g, myKey()) && !isOwner()) ? "none" : "flex";
  const gl2 = el("chat-settings-group-label");
  if (gl2) gl2.style.display = (addMemberBtn.style.display !== "none" || groupEditBtn.style.display !== "none") ? "" : "none";
  copyInviteLinkBtn.style.display = g.isDirect || broadcast ? "none" : "flex";
  showInviteQrBtn.style.display = g.isDirect || broadcast ? "none" : "flex";
  applyBroadcastComposeState(g); // v94: lock the composer for non-posters

    // Human presence does not describe an automated assistant.
    if (g.isDirect && !g.isBotChat) {
      const otherKey = otherMemberKeys(g)[0];
      if (otherKey) {
        const pref = db.ref("presence/" + otherKey);
        const pcb = pref.on("value", (psnap) => {
          if (activeChatCode !== code) return; // stale listener from a chat we've since left
          const p = psnap.val();
          lastPresenceForChat = p;
          if (!chatMetaEl.classList.contains("typing")) {
            const online = p && p.state === "online";
            setChatMetaHtml(`${presenceHiddenInDm(g) ? "" : `<span class="presence-dot ${online ? "online" : ""}"></span>` + (presenceLabel(p) || "offline")}${birthdayHeaderSuffix(g)}`);
          }
        });
        presenceListenerOff = () => pref.off("value", pcb);
      }
    }
  }

  // typing indicator
  const tref = db.ref("typing/" + code);
  const tcb = tref.on("value", (tsnap) => {
    if (activeChatCode !== code) return; // stale listener from a chat we've since left
    typingSnapshot = tsnap.val() || {};
    renderTypingIndicator(code, g, headerBase);
  });
  typingListenerOff = () => { tref.off("value", tcb); clearTimeout(typingRecheckTimer); typingRecheckTimer = null; };

  // read receipts for messages I sent
  const rref = db.ref("reads/" + code);
  const rcb = rref.on("value", (rsnap) => {
    if (activeChatCode !== code) return; // stale listener from a chat we've since left
    // Only other people's receipts are ever drawn (the ticks ask "have THEY read it"), and
    // the app writes its OWN receipt on every incoming message. Comparing the whole map made
    // every message in an open chat repaint the list twice — measured: five incoming messages,
    // ten full repaints of a 40-message chat. My own key is left out of the comparison.
    const next = {};
    const all = rsnap.val() || {};
    Object.keys(all).forEach((k) => { if (k !== myKey()) next[k] = all[k]; });
    if (sameJson(next, otherReads)) return;      // the ticks on screen are already right
    otherReads = next;
    requestMessageRepaint();
  });
  readsListenerOff = () => rref.off("value", rcb);

  // reactions
  const xref = db.ref("reactions/" + code);
  const xcb = xref.on("value", (xsnap) => {
    if (activeChatCode !== code) return; // stale listener from a chat we've since left
    const next = xsnap.val() || {};
    if (sameJson(next, reactionsCache)) return;
    reactionsCache = next;
    requestMessageRepaint();
  });
  reactionsListenerOff = () => xref.off("value", xcb);

  // poll votes (live results)
  const pvref = db.ref("pollVotes/" + code);
  const pvcb = pvref.on("value", (pvsnap) => {
    if (activeChatCode !== code) return; // stale listener from a chat we've since left
    const next = pvsnap.val() || {};
    if (sameJson(next, pollVotesCache)) return;
    pollVotesCache = next;
    requestMessageRepaint();
  });
  pollVotesListenerOff = () => pvref.off("value", pvcb);

  // Only the newest MESSAGE_PAGE messages are subscribed to. Before, the whole
  // history (with inline base64 photos) was downloaded on open and re-sent on
  // every new message. "Load earlier messages" widens the window.
  const ref = db.ref("messages/" + code).orderByKey().limitToLast(messagePageLimit);
  const cb = ref.on("value", (snap) => {
    if (activeChatCode !== code) return; // stale listener from a chat we've since left
    const val = snap.val() || {};
    messagesMayHaveOlder = Object.keys(val).length >= messagePageLimit;
    const now = Date.now();
    const msgs = Object.keys(val)
      .filter((k) => k !== "placeholder")
      .map((k) => Object.assign({ id: k }, val[k]))
      .filter((m) => {
        if (m.expiresAt && m.expiresAt <= now) {
          // Best-effort cleanup — whoever's viewing the chat when a message expires
          // removes it for everyone, taking its media and its reactions with it.
          expireMessage(code, m);
          return false;
        }
        return true;
      })
      .sort((a, b) => messageTimestampMs(a) - messageTimestampMs(b));
    const firstBatch = !receivedMessages;
    const arrivingMessageIds = messageIdsArriving(lastRenderedMsgs, msgs, firstBatch);
    receivedMessages = true;
    lastRenderedMsgs = msgs;
    renderMessages(msgs, arrivingMessageIds);
    if (activeChatCode === code) markRead(code);
    scheduleDisappearingSweep(code, msgs);
    // Self-heal the chat-list preview if any message in view is deleted: a stale
    // cached lastMessage (e.g. one left by a delete that happened before this
    // fix shipped) gets corrected the moment the chat's messages load.
    if (msgs.some((m) => m.deleted)) refreshChatListPreview(code);
    if (firstBatch) msgs.forEach((m) => celebratedMsgIds.add(m.id)); // don't celebrate history on open
    else try { maybeCelebrate(msgs); } catch (_) {}
  });
  messagesListener = () => ref.off("value", cb);
}
let loadingOlder = false;   // guard against double-clicking "Load earlier messages"
function loadOlderMessages() {
  if (!activeChatCode || loadingOlder) return;
  loadingOlder = true;
  const olderBtn = messagesEl.querySelector(".load-older-btn");
  if (olderBtn) { olderBtn.disabled = true; olderBtn.textContent = "Loading…"; }
  messagePageLimit += MESSAGE_PAGE;
  const keepScroll = messagesEl.scrollHeight;
  if (messagesListener) { messagesListener(); messagesListener = null; }
  const code = activeChatCode;
  const ref = db.ref("messages/" + code).orderByKey().limitToLast(messagePageLimit);
  const cb = ref.on("value", (snap) => {
    if (activeChatCode !== code) { loadingOlder = false; return; }
    const val = snap.val() || {};
    messagesMayHaveOlder = Object.keys(val).length >= messagePageLimit;
    const now = Date.now();
    const msgs = Object.keys(val)
      .filter((k) => k !== "placeholder")
      .map((k) => Object.assign({ id: k }, val[k]))
      .filter((m) => {
        if (m.expiresAt && m.expiresAt <= now) { expireMessage(code, m); return false; }
        return true;
      })
      .sort((a, b) => messageTimestampMs(a) - messageTimestampMs(b));
    const arrivingMessageIds = messageIdsArriving(lastRenderedMsgs, msgs, loadingOlder);
    lastRenderedMsgs = msgs;
    loadingOlder = false;
    suppressBottomScroll = true; // keep the reader where they are, not at the bottom
    renderMessages(msgs, arrivingMessageIds);
    // Loading an older page REPLACES the live listener, so this callback has to do everything
    // the live one does. It used to stop at rendering, which silently froze the read receipt
    // and the disappearing-message timers for the rest of the session.
    if (activeChatCode === code) markRead(code);
    scheduleDisappearingSweep(code, msgs);
    if (msgs.some((m) => m.deleted)) refreshChatListPreview(code);
    // keep the reader at the same message instead of jumping to the bottom
    messagesEl.scrollTop = messagesEl.scrollHeight - keepScroll;
  });
  messagesListener = () => ref.off("value", cb);
}

// The filter above only re-runs when Firebase's "value" event fires — i.e.
// on a genuinely new/edited/removed message — NOT just because time has
// passed. Without this, a message set to disappear in (say) 30 seconds
// would sit there indefinitely in a chat with no other activity, only
// getting cleaned up whenever something *else* happened to touch that
// chat later. This schedules an actual timer for the soonest upcoming
// expiry in the currently-open chat, so it disappears right on time.
// A message that has reached the end of its disappearing time is cleaned the same way a
// manual delete is — cloud copy first, then the rows that depend on it, then the message.
//
// The old code removed the message row outright. That had two consequences, both silent:
// the photo/file/voice copy stayed in Cloudinary forever, and the reactions and poll votes
// could NEVER be cleaned — the rules only allow clearing those rows once the message is
// marked deleted, and a row that no longer exists can never be marked. Every disappearing
// message left a little trail behind. Marking it deleted first makes the cleanup legal,
// exactly as the manual delete path already does.
function expireMessage(code, m) {
  if (!code || !m || !m.id) return;
  const row = db.ref("messages/" + code + "/" + m.id);
  row.update({ deleted: true }).then(() => {
    db.ref(`reactions/${code}/${m.id}`).remove().catch(() => {});
    db.ref(`pollVotes/${code}/${m.id}`).remove().catch(() => {});
    // The cloud copy has to be gone BEFORE the row that points at it: removing the row first
    // left a photo/file/voice note in the cloud with nothing left to find it by. If the
    // deletion is refused the row stays (already marked deleted, so it is invisible), which
    // leaves the scheduled server pass something to retry — and it removes the row itself
    // once the copy is really gone.
    return Promise.all([deleteCloudMedia(m.image), deleteCloudMedia(m.file), deleteCloudMedia(m.audio), deleteCloudMedia(m.video)]).then((gone) => {
      if (!gone.every(Boolean)) return;
      return row.remove();
    });
  }).catch(() => {
    // offline or refused — the row is still in the database, so the next pass tries again
  });
}

function scheduleDisappearingSweep(code, msgs) {
  if (disappearingSweepTimer) { clearTimeout(disappearingSweepTimer); disappearingSweepTimer = null; }
  const upcoming = msgs
    .map((m) => m.expiresAt)
    .filter((t) => typeof t === "number");
  if (!upcoming.length) return;
  const nextExpiry = Math.min(...upcoming);
  const delay = Math.max(nextExpiry - Date.now(), 250);
  disappearingSweepTimer = setTimeout(() => {
    if (activeChatCode !== code) return; // left this chat before the timer fired
    const now = Date.now();
    const stillGood = lastRenderedMsgs.filter((m) => {
      if (m.expiresAt && m.expiresAt <= now) {
        expireMessage(code, m);
        return false;
      }
      return true;
    });
    if (stillGood.length !== lastRenderedMsgs.length) {
      lastRenderedMsgs = stillGood;
      renderMessages(stillGood);
      // A message just disappeared — re-derive the chat-list preview so the
      // outside row doesn't keep showing it.
      refreshChatListPreview(code);
    }
    scheduleDisappearingSweep(code, stillGood);
  }, delay);
}

let lastRenderedMsgs = [];
// Set for the first render after a chat is opened, so the newest message is shown.
let justOpenedChat = false;
// Set by loadOlderMessages() so prepending an older page cannot scroll to the bottom.
let suppressBottomScroll = false;
// True while the user is reading the newest messages. Sampled on every scroll
// so that it reflects the state *before* a resize.
let readingLatest = true;
function updateJumpLatestButton() {
  const gap = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight;
  readingLatest = gap < 120;
  // Hide when there's nothing to scroll past (empty/short chats) as well as when
  // we're already near the bottom.
  jumpLatestBtn.classList.toggle("hidden", gap <= 180 || messagesEl.scrollHeight <= messagesEl.clientHeight);
}
messagesEl.addEventListener("scroll", updateJumpLatestButton, { passive: true });
// When the list gets shorter (software keyboard opening on Android, the
// address bar coming back, a rotation) the browser keeps scrollTop, so the
// newest messages slid out of view under the composer. Keep the view pinned
// to the latest message whenever that is what the user was looking at.
if (window.ResizeObserver) {
  new ResizeObserver(() => {
    if (readingLatest && !chatView.classList.contains("hidden")) messagesEl.scrollTop = messagesEl.scrollHeight;
  }).observe(messagesEl);
}
jumpLatestBtn.addEventListener("click", () => { messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" }); jumpLatestBtn.classList.add("hidden"); });

function messageTimestampMs(message) {
  return message ? (validTimestampMs(message.ts) || 0) : 0;
}
function dateDividerLabel(ts) {
  const timestamp = validTimestampMs(ts);
  if (timestamp === null) return "Date unavailable";
  const d = new Date(timestamp);
  const now = new Date();
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === yest.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "long", day: "numeric", year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
}

// First http(s) URL in a plain (unescaped) message, if any — used to decide
// whether it's worth asking the link-preview function for a card. Keeps it
// simple: only the first link gets a preview, same as most chat apps.
function firstUrlIn(text) {
  const m = (text || "").match(/https?:\/\/[^\s<>"'`]+/i);
  if (!m) return null;
  let url = m[0];
  const t = url.match(/[.,!?;:)\]]+$/); let trail = t ? t[0] : "";
  url = url.slice(0, url.length - trail.length);
  while (trail.startsWith(")") && url.split("(").length > url.split(")").length) { url += ")"; trail = trail.slice(1); }
  return url.slice(8).length ? url : null; // ignore a bare "https://"
}

// Fetches a title/description/thumbnail card for the first link in a message
// that was just sent, and saves it onto the message so everyone in the chat
// sees the same cached preview. Best-effort and silent: if the target page
// has no Open Graph tags, is unreachable, blocks us, etc., the message is
// simply left without a card — same as any chat app.
function fetchLinkPreviewFor(code, msgId, url) {
  if (!firebase.auth().currentUser) return;
  firebase.auth().currentUser.getIdToken()
    .then((idToken) => fetch(LINK_PREVIEW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, url }),
    }))
    .then((res) => res.json())
    .then((data) => {
      if (!data || !data.ok || !data.preview) return;
      const p = data.preview;
      // Re-validated here too (not just trusted from the function): only
      // ever store a well-formed, size-capped object, and only an https
      // image URL (the same rule every other avatar/photo field follows).
      const linkPreview = {
        url: String(p.url || url).slice(0, 2000),
        title: String(p.title || "").slice(0, 300),
        siteName: String(p.siteName || "").slice(0, 100),
      };
      if (p.description) linkPreview.description = String(p.description).slice(0, 500);
      if (p.image && /^https:\/\//i.test(p.image)) linkPreview.image = String(p.image).slice(0, 2000);
      db.ref(`messages/${code}/${msgId}`).update({ linkPreview });
    })
    .catch(() => {}); // silent — a missing preview just means no card
}

// Wraps http(s) URLs in the (already HTML-escaped) text with links, and runs
// `mentionFn` over the plain text between them, so a "@name" inside a URL is
// never turned into a mention button.
function linkifyEscaped(safe, mentionFn) {
  // `safe` is HTML-escaped text: & < > are entities, but escapeHtml() leaves
  // quotes alone. A URL therefore ends at whitespace, an angle bracket, or any
  // quote/backtick, and the href is attribute-escaped on top of that, so text
  // like  https://x/"onmouseover="…  can never inject attributes into the link.
  const re = /https?:\/\/[^\s<>"'`]+/gi;
  let out = "", last = 0, m;
  while ((m = re.exec(safe))) {
    let url = m[0];
    const cut = url.search(/&quot;|&#39;|&lt;|&gt;/); // escaped quotes/brackets end the URL too
    if (cut >= 0) url = url.slice(0, cut);
    const t = url.match(/[.,!?;:)\]]+$/); let trail = t ? t[0] : "";
    url = url.slice(0, url.length - trail.length);
    // keep a ")" that closes a "(" inside the URL, e.g. …/wiki/Foo_(bar)
    while (trail.startsWith(")") && url.split("(").length > url.split(")").length) { url += ")"; trail = trail.slice(1); }
    if (!url.slice(8).length) continue; // bare "https://" — leave as text
    const href = url.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    out += mentionFn(safe.slice(last, m.index));
    out += `<a class="msg-link" href="${href}" target="_blank" rel="noopener noreferrer">${url}</a>` + trail;
    last = m.index + url.length + trail.length; // whatever was cut off is plain text again
    re.lastIndex = last;
  }
  return out + mentionFn(safe.slice(last));
}
function messageTextHtml(text, g) {
  const safe = escapeHtml(text || "");
  if (!g || !g.members) return linkifyEscaped(safe, (t) => t);
  const members = Object.keys(g.members).map((key) => ({ key, name: profileFor(key, g.members[key]).name }));
  return linkifyEscaped(safe, (segment) => segment.replace(/@([a-zA-Z0-9_. -]{2,40})/g, (full, raw) => {
    // Usernames may contain spaces, so "@bob to the group" used to be looked up
    // as one 16-character name and never matched. Try the longest run of words
    // first, then shorter ones, and keep whatever follows the match as text.
    if (raw.startsWith(" ")) return full;
    const words = raw.split(" ");
    for (let n = Math.min(words.length, 4); n >= 1; n--) {
      const candidate = words.slice(0, n).join(" ").replace(/[. ]+$/, "");
      if (candidate.length < 2) continue;
      const wanted = candidate.toLowerCase();
      const found = members.find((m) => m.name.toLowerCase() === wanted || m.key.toLowerCase() === wanted);
      if (found) return `<button class="mention-token" data-user-key="${escapeAttr(found.key)}">@${escapeHtml(candidate)}</button>` + raw.slice(candidate.length);
    }
    return full;
  }));
}

// Repainting the list is the most expensive thing this screen does, and four separate
// listeners ask for it every time the database speaks. Two of the calls were pure waste:
// opening a 300-message chat fired a full repaint for reads, another for reactions, another
// for poll votes — before a single thing on screen had changed (measured: 3.9 s to first
// paint on a throttled phone; ~0.6 s once the waste is gone). So: repaint only when the data
// the list draws from actually changed, and never more than once per tick.
function sameJson(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
// Message rows hidden by an active search are parked here instead of being
// destroyed, so clearing the search restores the same nodes and their already
// loaded photos instead of re-parsing the whole thread (and flickering).
const parkedMessageRows = new Map(); // "<chatCode>\u0001<msgId>" -> row element
let messageRepaintQueued = false;
function requestMessageRepaint() {
  if (messageRepaintQueued) return;
  messageRepaintQueued = true;
  setTimeout(() => { messageRepaintQueued = false; renderMessages(lastRenderedMsgs); }, 0);
}

function renderMessages(rawMsgs, arrivingMessageIds) {
  const followBottom = !suppressBottomScroll;
  suppressBottomScroll = false;
  if (searchActive()) populateSearchSenders();
  const msgs = searchActive()
    ? rawMsgs.filter((m) => {
        if (m.deleted) return false;
        if (searchQuery && !((m.text || "").toLowerCase().includes(searchQuery) ||
            (m.fileName || "").toLowerCase().includes(searchQuery))) return false;
        if (searchMediaOnly && !(m.image || m.file || m.audio || m.video)) return false;
        if (searchSenderFilter && messageSenderKey(m) !== searchSenderFilter) return false;
        if (searchDateFilter && (!m.ts || new Date(m.ts).toDateString() !== new Date(searchDateFilter + "T00:00:00").toDateString())) return false;
        return true;
      })
    : rawMsgs;
  const appendSearchOlderButton = () => {
    if (!searchActive() || !messagesMayHaveOlder) return;
    const older = document.createElement("button");
    older.type = "button";
    older.className = "button ghost load-older-btn search-older-btn";
    older.textContent = loadingOlder ? "Loading older messages…" : "Search older messages";
    older.disabled = loadingOlder;
    older.addEventListener("click", loadOlderMessages);
    messagesEl.appendChild(older);
  };
  if (searchActive() && msgs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "search-no-results";
    empty.innerHTML = noResultsInnerHtml(searchQuery || "these filters");
    const title = empty.querySelector("strong");
    if (title) title.textContent = "No matches in the loaded messages";
    const hint = empty.querySelector("span:not(.no-results-icon)");
    if (hint) hint.textContent = messagesMayHaveOlder
      ? "Older messages have not been searched yet."
      : "Try another spelling, or clear the search.";
    // Park the rows instead of destroying them: clearing the search restores
    // the same nodes (and their already-loaded photos) instead of re-parsing
    // the whole thread and flickering it back into place.
    Array.from(messagesEl.children).forEach((child) => {
      if (child.classList.contains("msg-row") && child.dataset.msgId) {
        parkedMessageRows.set((activeChatCode || "") + "\u0001" + child.dataset.msgId, child);
      }
    });
    messagesEl.replaceChildren(empty);
    appendSearchOlderButton();
    renderPinnedBanner();
    updateJumpLatestButton();
    return;
  }
  const wasNearBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 140;
  // Rows hidden by an active search were parked (see the empty-search branch);
  // pull them back so clearing the search restores the same nodes.
  const chatKey = activeChatCode || "";
  const existingNodes = new Map();
  Array.from(messagesEl.children).forEach((child) => {
    if (child.classList.contains("msg-row") && child.dataset.msgId) existingNodes.set("msg:" + child.dataset.msgId, child);
    else if (child.classList.contains("system-msg-row") && child.dataset.sysId) existingNodes.set("sys:" + child.dataset.sysId, child);
    else if (child.classList.contains("date-divider") && child.dataset.dateKey) existingNodes.set("divider:" + child.dataset.dateKey, child);
    else if (child.classList.contains("search-older-btn")) existingNodes.set("control:search-older", child);
    else if (child.classList.contains("load-older-btn")) existingNodes.set("control:older", child);
    else if (child.classList.contains("empty-messages") || child.classList.contains("search-no-results")) existingNodes.set("control:empty", child);
  });
  // Unpark only the rows this render is going to need, so a different chat's
  // parked rows are never injected into this thread.
  msgs.forEach((m) => {
    const key = "msg:" + m.id;
    if (existingNodes.has(key)) return;
    const parkKey = chatKey + "\u0001" + m.id;
    const parked = parkedMessageRows.get(parkKey);
    if (parked) {
      parkedMessageRows.delete(parkKey);
      existingNodes.set(key, parked);
    }
  });
  const orderedItems = [];
  const missingItems = [];
  const pushControl = (key, className, text, disabled, onClick) => {
    let node = existingNodes.get(key);
    if (node) existingNodes.delete(key);
    else {
      node = document.createElement("button");
      node.type = "button";
      node.className = className;
      node.addEventListener("click", onClick);
    }
    if (node.className !== className) node.className = className;
    if (node.textContent !== text) node.textContent = text;
    if (node.disabled !== disabled) node.disabled = disabled;
    orderedItems.push(node);
  };
  if (searchActive() && messagesMayHaveOlder) {
    pushControl("control:search-older", "button ghost load-older-btn search-older-btn", loadingOlder ? "Loading older messages…" : "Search older messages", loadingOlder, loadOlderMessages);
  } else if (messagesMayHaveOlder && !searchActive()) {
    pushControl("control:older", "button ghost load-older-btn", "Load earlier messages", false, loadOlderMessages);
  }
  if (msgs.length === 0) {
    let empty = existingNodes.get("control:empty");
    if (empty) existingNodes.delete("control:empty");
    const emptyClass = searchQuery ? "search-no-results" : "empty-messages";
    const emptyText = searchQuery ? "No messages match your search." : "No messages yet. Say hello.";
    if (!empty) {
      empty = document.createElement("div");
      empty.textContent = emptyText;
    }
    if (empty.className !== emptyClass) empty.className = emptyClass;
    if (empty.textContent !== emptyText) empty.textContent = emptyText;
    orderedItems.push(empty);
    bcReconcileChildren(messagesEl, orderedItems);
    return;
  }
  const g = currentGroupsCache[activeChatCode];
  const others = g ? otherMemberKeys(g) : [];
  let lastDateStr = null;
  let prevMsg = null;
  const GROUP_WINDOW_MS = 5 * 60 * 1000;

  msgs.forEach((m, messageIndex) => {
    const dStr = new Date(m.ts).toDateString();
    if (dStr !== lastDateStr) {
      const dKey = "divider:" + dStr;
      const dLabel = dateDividerLabel(m.ts);
      const existingDivider = existingNodes.get(dKey);
      if (existingDivider) {
        existingNodes.delete(dKey);
        if (existingDivider.textContent !== dLabel) existingDivider.textContent = dLabel;
        orderedItems.push(existingDivider);
      } else {
        const item = { kind: "divider", html: '<div class="date-divider" data-date-key="' + escapeAttr(dStr) + '">' + escapeHtml(dLabel) + "</div>" };
        missingItems.push(item);
        orderedItems.push(item);
      }
      lastDateStr = dStr;
      prevMsg = null; // don't group across a date divider
    }

    const mine = messageSenderKey(m) === myKey() && messageSenderKey(m) !== "";
    const isPinned = !!(g && g.pinnedMessageId === m.id);

    if (m.system) {
      const sKey = "sys:" + m.id;
      const sText = m.text || "";
      const existingSys = existingNodes.get(sKey);
      if (existingSys) {
        existingNodes.delete(sKey);
        if (existingSys.textContent !== sText) existingSys.textContent = sText;
        orderedItems.push(existingSys);
      } else {
        const item = { kind: "sys", html: '<div class="system-msg-row" data-sys-id="' + escapeAttr(m.id) + '">' + escapeHtml(sText) + "</div>" };
        missingItems.push(item);
        orderedItems.push(item);
      }
      prevMsg = null; // system messages never group with bubbles
      return;
    }

    const grouped = !!(
      prevMsg && messageSenderKey(prevMsg) === messageSenderKey(m) && !prevMsg.deleted && !m.deleted &&
      (m.ts - prevMsg.ts) < GROUP_WINDOW_MS
    );

    let ticksHtml = "";
    if (mine && !m.deleted) {
      const readByAll = others.length > 0 && others.every((k) => (otherReads[k] || 0) >= m.ts);
      ticksHtml = `<span class="read-ticks ${readByAll ? "read" : ""}">${readByAll ? "✓✓" : "✓"}</span>`;
    }

    let senderLabel = m.sender;
    let senderColor = colorFromName(m.sender);
    let senderKeyForBadge = messageSenderKey(m);
    if (!mine && g && g.members) {
      const senderKey = Object.keys(g.members).find((k) => k === messageSenderKey(m) || g.members[k] === m.sender);
      if (senderKey) {
        const p = profileFor(senderKey, m.sender);
        senderLabel = p.name;
        senderColor = p.color;
        senderKeyForBadge = senderKey;
      }
    }

    let bubbleInner;
    if (m.deleted) {
      bubbleInner = "Message deleted";
    } else if (m.poll) {
      bubbleInner = pollBubbleHtml(m);
    } else if (m.image) {
      const imgSrc = safeImageSrc(m.image, "chat");
      const imgFull = safeImageSrc(m.image);
      bubbleInner = (imgSrc ? `<img src="${imgSrc}" data-full="${imgFull}" class="msg-image" alt="" loading="lazy" decoding="async" draggable="false" />` : `<div>🖼️ Image unavailable</div>`) +
        (m.text ? `<div class="msg-caption">${escapeHtml(m.text)}</div>` : "");
    } else if (m.audio) {
      bubbleInner = (window.BetaVoice ? BetaVoice.audioHtml(m) : '<div class="msg-audio-broken">🎤 Voice message</div>') +
        (m.text ? `<div class="msg-caption">${escapeHtml(m.text)}</div>` : "");
    } else if (m.video) {
      const videoSrc = (typeof m.video === "string" && isCloudUrl(m.video)) ? m.video.trim() : "";
      bubbleInner = (videoSrc ? `<video class="msg-video" src="${escapeAttr(videoSrc)}" controls playsinline preload="metadata"></video>` : `<div>🎬 Video unavailable</div>`) +
        (m.text ? `<div class="msg-caption">${escapeHtml(m.text)}</div>` : "");
    } else if (m.file) {
      const fileHref = safeFileHref(m.file);
      const cloudFile = isCloudUrl(m.file) ? ' data-cloud="1" target="_blank" rel="noopener"' : "";
      bubbleInner = `<a class="msg-file" href="${fileHref || "#"}" ${fileHref ? "" : "aria-disabled=\"true\" "}download="${escapeAttr(m.fileName || "file")}"${cloudFile}>` +
        `<span class="msg-file-icon">📄</span>` +
        `<span class="msg-file-info"><span class="msg-file-name">${escapeHtml(m.fileName || "file")}</span>` +
        `<span class="msg-file-size">${formatBytes(m.fileSize)}</span></span></a>` +
        (m.text ? `<div class="msg-caption">${escapeHtml(m.text)}</div>` : "");
    } else {
      const botAnswer = !mine && (m.sender === BOT_NAME || m.sender === "BetaChat") && !!(g && g.isBotChat);
      bubbleInner = `<span class="msg-text${botAnswer ? " bot-rich-text" : ""}">${botAnswer ? renderBotMarkdownHtml(m.text) : messageTextHtml(m.text, g)}</span>`;
    }
    if (m.linkPreview && !m.deleted && !m.image && !m.file && !m.poll) {
      const lp = m.linkPreview;
      const lpImgSrc = safeImageSrc(lp.image);
      let lpHost = "";
      try { lpHost = new URL(lp.url).hostname.replace(/^www\./, ""); } catch (_) {}
      const lpHref = safeLinkHref(lp.url);
      if (lpHref) {
        bubbleInner += `<a class="msg-link-preview" href="${lpHref}" target="_blank" rel="noopener noreferrer">
          ${lpImgSrc ? `<img class="msg-link-preview-img" src="${lpImgSrc}" alt="" loading="lazy" />` : ""}
          <div class="msg-link-preview-body">
            <div class="msg-link-preview-site">${escapeHtml(lpHost || lp.siteName || "")}</div>
            <div class="msg-link-preview-title">${escapeHtml(lp.title || "")}</div>
            ${lp.description ? `<div class="msg-link-preview-desc">${escapeHtml(lp.description)}</div>` : ""}
          </div>
        </a>`;
      }
    }
    if (m.replyTo && !m.deleted) {
      bubbleInner = `<div class="msg-quote" data-quote-id="${escapeAttr(m.replyTo.id)}">
        <div class="msg-quote-sender">${escapeHtml(messageSenderLabel({ sender: m.replyTo.sender }, g))}</div>
        <div class="msg-quote-text">${escapeHtml(m.replyTo.preview || "")}</div>
      </div>` + bubbleInner;
    }

    const reactions = reactionsCache[m.id] || {};
    const reactionPills = m.deleted ? "" : Object.keys(reactions)
      .map((emoji) => {
        const users = reactions[emoji] || {};
        const count = Object.keys(users).length;
        if (count === 0) return "";
        const isMine = !!users[myKey()];
        return `<div class="reaction-pill ${isMine ? "mine" : ""}" data-emoji="${escapeAttr(emoji)}">${escapeHtml(emoji)} ${count}</div>`;
      })
      .join("");

    const botAnswer = !mine && !m.deleted && (m.sender === BOT_NAME || m.sender === "BetaChat") && !!(g && g.isBotChat);
    let questionMessage = null;
    if (botAnswer) {
      for (let q = messageIndex - 1; q >= 0; q--) {
        if (messageSenderKey(msgs[q]) === myKey() && !msgs[q].deleted) { questionMessage = msgs[q]; break; }
        if (messageSenderKey(msgs[q]) && messageSenderKey(msgs[q]) !== BOT_KEY) break;
      }
    }
    const actionsInner = m.deleted ? "" : `
        ${botAnswer && questionMessage && !isBotVisualQuestion(botFeatureUid() || "", questionMessage.id) ? `<button type="button" class="msg-action-btn bot-regenerate-btn" data-bot-regenerate="${escapeAttr(questionMessage.id)}" data-bot-quote="${escapeAttr(questionMessage.replyTo && questionMessage.replyTo.id || "")}" aria-label="Retry / regenerate" title="Retry / regenerate">↻</button>` : ""}
        <button class="msg-action-btn msg-react-btn" aria-label="React" title="React"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></button>
        <button class="msg-action-btn msg-reply-btn" aria-label="Reply" title="Reply"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg></button>
        <button class="msg-action-btn msg-forward-btn" aria-label="Forward" title="Forward"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg></button>
        <button class="msg-action-btn msg-pin-btn${isPinned ? " is-pinned" : ""}" aria-label="${isPinned ? "Unpin" : "Pin"}" title="${isPinned ? "Unpin" : "Pin"}"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg></button>
        ${mine ? `<button class="msg-action-btn msg-edit-btn" aria-label="Edit message" title="Edit message"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg></button>` : ""}
        ${(mine || isSiteAdmin()) ? `<button class="msg-action-btn msg-delete-btn" aria-label="Delete message" title="Delete message"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>` : ""}
      `;

    const feedbackValue = botAnswer ? readBotFeedback(botFeatureUid() || "")[m.id] : null;
    const botActionsInner = botAnswer ? `
      <button type="button" class="bot-answer-control${feedbackValue && feedbackValue.rating === "helpful" ? " selected" : ""}" data-bot-feedback="helpful" data-bot-answer="${escapeAttr(m.id)}" aria-label="Helpful answer" aria-pressed="${feedbackValue && feedbackValue.rating === "helpful" ? "true" : "false"}" title="Helpful">👍</button>
      <button type="button" class="bot-answer-control${feedbackValue && feedbackValue.rating === "not-helpful" ? " selected" : ""}" data-bot-feedback="not-helpful" data-bot-answer="${escapeAttr(m.id)}" aria-label="Not helpful answer" aria-pressed="${feedbackValue && feedbackValue.rating === "not-helpful" ? "true" : "false"}" title="Not helpful">👎</button>
      ${questionMessage && isBotVisualQuestion(botFeatureUid() || "", questionMessage.id) ? '<span class="bot-answer-note">Choose the file again to retry.</span>' : ""}
    ` : "";

    const timeInner = '<span class="msg-time">' + timeLabel(m.ts) + '</span>' +
      (m.edited && !m.deleted ? '<span class="edited-tag">edited</span>' : "") +
      (m.forwarded && !m.deleted ? '<span class="forwarded-tag">forwarded</span>' : "") +
      (m.expiresAt && !m.deleted ? '<span class="disappear-tag" title="Disappears automatically">⏱</span>' : "") +
      ticksHtml;
    const showSender = !mine && !m.deleted && !grouped;
    const senderInner = escapeHtml(senderLabel) + verifiedBadgeHtml(senderKeyForBadge);
    const senderSig = showSender ? senderColor + "\u0001" + senderInner : "";
    const bubbleHasImage = !!((m.image && safeImageSrc(m.image)) || (m.video && isCloudUrl(m.video))) && !m.deleted;
    const bubbleClass = "msg-bubble " + (mine ? "mine" : "theirs") + (bubbleHasImage ? " has-image" : "") + (m.deleted ? " deleted" : "");
    const spec = {
      mine,
      grouped,
      deleted: !!m.deleted,
      editing: !!(activeEdit && activeEdit.msgId === m.id),
      senderSig,
      senderColor,
      senderInner,
      bubbleClass,
      bubbleInner,
      actionsSig: actionsInner,
      hasToggle: !m.deleted,
      reactionPills,
      botActionsSig: botActionsInner,
      timeHtml: timeInner,
    };

    const rowKey = "msg:" + m.id;
    const existingRow = existingNodes.get(rowKey);
    if (existingRow) {
      existingNodes.delete(rowKey);
      patchMessageRow(existingRow, spec);
      orderedItems.push(existingRow);
    } else {      const motion = messageRowMotion(m.id, arrivingMessageIds);
      const rowClass = "msg-row " + (mine ? "mine" : "theirs") + (grouped ? " grouped" : "") + motion.classSuffix;
      const rowHtml = '<div class="' + rowClass + '" data-msg-id="' + escapeAttr(m.id) + '"' + motion.styleAttribute + '>' +
        (senderSig ? '<div class="msg-sender" style="color:' + senderColor + '">' + senderInner + '</div>' : "") +
        '<div class="msg-row-inner">' +
          '<div class="' + bubbleClass + '">' + bubbleInner + '</div>' +
          (actionsInner ? '<div class="msg-actions" role="group" aria-label="Message actions" hidden inert style="display:none">' + actionsInner + '</div>' : "") +
          (!m.deleted ? bcMessageToggleHtml() : "") +
        '</div>' +
        (reactionPills ? '<div class="reactions-row">' + reactionPills + '</div>' : "") +
        (botActionsInner ? '<div class="bot-answer-actions">' + botActionsInner + '</div>' : "") +
        '<div class="msg-time-row">' + timeInner + '</div>' +
      '</div>';
      const item = { kind: "msg", html: rowHtml, spec };
      missingItems.push(item);
      orderedItems.push(item);
    }
    prevMsg = m;
  });

  if (missingItems.length) {
    const tpl = document.createElement("template");
    tpl.innerHTML = missingItems.map((item) => item.html).join("");
    const created = Array.from(tpl.content.children);
    missingItems.forEach((item, index) => {
      const node = created[index];
      if (!node) return;
      item.node = node;
      if (item.spec) node.__bcMsg = item.spec;
    });
  }
  const finalNodes = [];
  orderedItems.forEach((entry) => {
    if (!entry) return;
    if (entry.nodeType === 1) finalNodes.push(entry);
    else if (entry.node) finalNodes.push(entry.node);
  });
  // A search hides rows by filtering them out. Park those rows instead of
  // dropping them so clearing the search brings the same nodes (and their
  // decoded photos) back instead of re-parsing the thread.
  if (searchActive()) {
    const keep = new Set(finalNodes);
    Array.from(messagesEl.children).forEach((child) => {
      if (child.classList.contains("msg-row") && child.dataset.msgId && !keep.has(child)) {
        parkedMessageRows.set(chatKey + "\u0001" + child.dataset.msgId, child);
      }
    });
  }
  bcReconcileChildren(messagesEl, finalNodes);
  const newest = msgs[msgs.length - 1];
  const newestIsMine = !!(newest && messageSenderKey(newest) === myKey() && messageSenderKey(newest) !== "");
  // Follow the newest message only when the reader was already at the bottom,
  // when they just sent this message, or when the chat view just opened.
  // Loading an older page while scrolled up must not yank them to the bottom —
  // loadOlderMessages() restores the reading position itself.
  if (!suppressBottomScroll && followBottom && (wasNearBottom || newestIsMine || justOpenedChat)) messagesEl.scrollTop = messagesEl.scrollHeight;
  justOpenedChat = false;
  renderPinnedBanner();
  updateJumpLatestButton();
  // If we were mid-edit and a repaint rebuilt that message's bubble, re-apply
  // the in-progress <input> so the edit isn't silently discarded. When the
  // input is still intact we leave it alone (keeps focus and cursor position).
  if (activeEdit) {
    const editRow = messagesEl.querySelector(`.msg-row[data-msg-id="${CSS.escape(activeEdit.msgId)}"]`);
    if (editRow && !editRow.querySelector(".msg-edit-input")) applyEditInput(activeEdit.msgId);
  }
}

// ---------- incremental chat reconciliation helpers ----------
function bcReconcileChildren(container, desiredNodes) {
  let cursor = container.firstChild;
  desiredNodes.forEach((node) => {
    if (node === cursor) { cursor = cursor.nextSibling; return; }
    container.insertBefore(node, cursor);
  });
  while (cursor) {
    const next = cursor.nextSibling;
    cursor.remove();
    cursor = next;
  }
}
function bcDirectChild(parent, className) {
  for (let node = parent.firstElementChild; node; node = node.nextElementSibling) {
    if (node.classList.contains(className)) return node;
  }
  return null;
}
function bcMessageToggleHtml() {
  return '<button class="msg-actions-toggle" type="button" aria-label="Show message actions" title="Show message actions" aria-expanded="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg></button>';
}
function closeMessageActions(row, restoreFocus) {
  const actions = row && row.querySelector(".msg-actions");
  const toggle = row && row.querySelector(".msg-actions-toggle");
  if (actions) {
    actions.classList.remove("force-show");
    actions.hidden = true;
    actions.inert = true;
    actions.style.display = "none";
  }
  if (toggle) {
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Show message actions");
    toggle.title = "Show message actions";
    if (restoreFocus) toggle.focus();
  }
}
function closeAllMessageActions(exceptRow) {
  document.querySelectorAll(".msg-actions.force-show").forEach((actions) => {
    const row = actions.closest(".msg-row");
    if (row !== exceptRow) closeMessageActions(row, false);
  });
}
function setMessageActionsOpen(row, open) {
  const actions = row && row.querySelector(".msg-actions");
  const toggle = row && row.querySelector(".msg-actions-toggle");
  if (!actions || !toggle) return;
  if (open) {
    closeAllMessageActions(row);
    actions.hidden = false;
    actions.inert = false;
    actions.style.display = "";
    actions.classList.add("force-show");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "Hide message actions");
    toggle.title = "Hide message actions";
  } else closeMessageActions(row, false);
}
function patchMessageRow(row, spec) {
  const prev = row.__bcMsg || {};
  if (row.classList.contains("mine") !== spec.mine) row.classList.toggle("mine", spec.mine);
  if (row.classList.contains("theirs") !== !spec.mine) row.classList.toggle("theirs", !spec.mine);
  if (row.classList.contains("grouped") !== spec.grouped) row.classList.toggle("grouped", spec.grouped);

  if (prev.senderSig !== spec.senderSig) {
    let sender = bcDirectChild(row, "msg-sender");
    if (!spec.senderSig) {
      if (sender) sender.remove();
    } else {
      if (!sender) {
        sender = document.createElement("div");
        sender.className = "msg-sender";
        row.insertBefore(sender, row.firstChild);
      }
      sender.setAttribute("style", "color:" + spec.senderColor);
      sender.innerHTML = spec.senderInner;
    }
  }

  const inner = bcDirectChild(row, "msg-row-inner");
  let bubble = inner ? bcDirectChild(inner, "msg-bubble") : null;
  let timeRow = row.querySelector(".msg-time-row");
  const timeExisted = !!timeRow;
  const editInput = bubble ? bubble.querySelector(".msg-edit-input") : null;
  if (inner && bubble) {
    // An in-progress edit owns the bubble. Rewriting it would throw away the
    // text the person is typing, so only rebuild when the data changed or when
    // the edit has ended (Escape, blur, commit) and the input must go away.
    const keepEditing = spec.editing && !!editInput;
    const editEnded = !!editInput && !spec.editing;
    if ((prev.bubbleInner !== spec.bubbleInner && !keepEditing) || editEnded || (spec.deleted && editInput)) {
      bubble.innerHTML = spec.bubbleInner;
    }
    if (prev.bubbleClass !== spec.bubbleClass) bubble.className = spec.bubbleClass;

    if (prev.actionsSig !== spec.actionsSig) {
      let actions = bcDirectChild(inner, "msg-actions");
      if (actions) closeMessageActions(row);
      if (!spec.actionsSig) {
        if (actions) actions.remove();
      } else {
        if (!actions) {
          actions = document.createElement("div");
          actions.className = "msg-actions";
          actions.setAttribute("role", "group");
          actions.setAttribute("aria-label", "Message actions");
          actions.hidden = true;
          actions.inert = true;
          actions.style.display = "none";
          const toggleBefore = bcDirectChild(inner, "msg-actions-toggle");
          inner.insertBefore(actions, toggleBefore || null);
        }
        actions.innerHTML = spec.actionsSig;
        closeMessageActions(row, false);
      }
    }

    const toggleNow = bcDirectChild(inner, "msg-actions-toggle");
    if (spec.hasToggle && !toggleNow) {
      const holder = document.createElement("div");
      holder.innerHTML = bcMessageToggleHtml();
      const fresh = holder.firstElementChild;
      if (fresh) inner.appendChild(fresh);
    } else if (!spec.hasToggle && toggleNow) {
      toggleNow.remove();
    }
  }

  if (prev.reactionPills !== spec.reactionPills) {
    let reactionsRow = bcDirectChild(row, "reactions-row");
    if (!spec.reactionPills) {
      if (reactionsRow) reactionsRow.remove();
    } else {
      if (!reactionsRow) {
        reactionsRow = document.createElement("div");
        reactionsRow.className = "reactions-row";
        const botRow = bcDirectChild(row, "bot-answer-actions");
        if (botRow) row.insertBefore(reactionsRow, botRow);
        else if (inner) row.insertBefore(reactionsRow, inner.nextSibling);
        else row.appendChild(reactionsRow);
      }
      reactionsRow.innerHTML = spec.reactionPills;
    }
  }
  if (prev.botActionsSig !== spec.botActionsSig) {
    closeMessageActions(row);
    let botRow = bcDirectChild(row, "bot-answer-actions");
    if (!spec.botActionsSig) {
      if (botRow) botRow.remove();
    } else {
      if (!botRow) {
        botRow = document.createElement("div");
        botRow.className = "bot-answer-actions";
        botRow.hidden = true;
        botRow.inert = true;
        botRow.style.display = "none";
        const reactionsRow = bcDirectChild(row, "reactions-row");
        const anchor = reactionsRow ? reactionsRow.nextSibling : (inner ? inner.nextSibling : null);
        row.insertBefore(botRow, anchor);
      }
      botRow.innerHTML = spec.botActionsSig;
    }
  }

  if (!timeRow) {
    timeRow = document.createElement("div");
    timeRow.className = "msg-time-row";
    timeRow.innerHTML = spec.timeHtml;
  } else if (!timeExisted || prev.timeHtml !== spec.timeHtml) {
    timeRow.innerHTML = spec.timeHtml;
  }
  if (spec.deleted) {
    if (timeRow.parentNode !== row || timeRow !== row.lastElementChild) row.appendChild(timeRow);
  } else if (inner && !spec.editing) {
    // While the edit input owns the bubble there is nowhere to put the time
    // row (applyEditInput() replaced the bubble content); it is restored with
    // the message text when the edit ends.
    const targetBubble = bcDirectChild(inner, "msg-bubble");
    if (targetBubble && (timeRow.parentNode !== targetBubble || timeRow !== targetBubble.lastElementChild)) {
      targetBubble.appendChild(timeRow);
    }
  }
  row.__bcMsg = spec;
}

// ---------- reactions ----------
const REACTION_EMOJIS = ["❤️", "😂", "👍", "😮", "😢", "🙏"];
let reactionPickerEl = null;

function closeReactionPicker() {
  if (reactionPickerEl) { reactionPickerEl.remove(); reactionPickerEl = null; }
}
function openReactionPicker(anchorBtn, msgId) {
  closeReactionPicker();
  const picker = document.createElement("div");
  picker.className = "reaction-picker";
  picker.innerHTML = REACTION_EMOJIS.map((e) => `<button data-emoji="${e}">${e}</button>`).join("");
  document.body.appendChild(picker);
  const rect = anchorBtn.getBoundingClientRect();
  const margin = 8;
  // Prefer showing above the button; if there isn't room (message near the
  // top of the screen), flip to showing below it instead of running off
  // the top edge, invisible and un-tappable.
  let top = rect.top - picker.offsetHeight - 10;
  if (top < margin) top = rect.bottom + 10;
  top = Math.max(margin, Math.min(top, window.innerHeight - picker.offsetHeight - margin));
  let left = rect.left - 80;
  left = Math.max(margin, Math.min(left, window.innerWidth - picker.offsetWidth - margin));
  picker.style.top = top + "px";
  picker.style.left = left + "px";
  picker.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-emoji]");
    if (btn) toggleReaction(msgId, btn.dataset.emoji);
    closeReactionPicker();
  });
  reactionPickerEl = picker;
}
document.addEventListener("click", (e) => {
  if (reactionPickerEl && !e.target.closest(".reaction-picker") && !e.target.closest(".msg-react-btn")) {
    closeReactionPicker();
  }
});

function toggleReaction(msgId, emoji) {
  if (!activeChatCode) return;
  const ref = db.ref(`reactions/${activeChatCode}/${msgId}/${emoji}/${myKey()}`);
  ref.once("value").then((snap) => {
    if (snap.exists()) ref.remove();
    else ref.set(true);
  });
}

let forwardMessageDraft = null;
let forwardTargetCode = null;
function closeForwardModal() { forwardModalBackdrop.classList.add("hidden"); forwardMessageDraft = null; forwardTargetCode = null; }
function forwardMessage(msgId) {
  const m = lastRenderedMsgs.find((item) => item.id === msgId); if (!m || m.deleted) return;
  const choices = Object.values(currentGroupsCache).filter((g) => g.code !== activeChatCode);
  if (!choices.length) { window.alert("Create or join another chat before forwarding."); return; }
  forwardMessageDraft = m; forwardTargetCode = null; forwardSendBtn.disabled = true; forwardChatList.innerHTML = "";
  choices.sort((a,b)=>(b.lastActivity||0)-(a.lastActivity||0)).forEach((g) => {
    const item=document.createElement("button"); item.className="forward-chat-option";
    const count=g.members?Object.keys(g.members).length:0;
    item.innerHTML=`<span class="forward-option-avatar">${escapeHtml(initials(g.name))}</span><span><strong>${escapeHtml(g.name)}</strong><small>${g.isDirect?"Direct message":count+" members"}</small></span><span class="forward-option-check">✓</span>`;
    item.addEventListener("click",()=>{forwardChatList.querySelectorAll(".forward-chat-option").forEach(x=>x.classList.remove("selected"));item.classList.add("selected");forwardTargetCode=g.code;sendForwardTo(g.code);});
    forwardChatList.appendChild(item);
  });
  forwardModalBackdrop.classList.remove("hidden");
}
forwardCloseBtn.addEventListener("click",closeForwardModal);
forwardModalBackdrop.addEventListener("click",(e)=>{if(e.target===forwardModalBackdrop)closeForwardModal();});
// v103: tapping a chat forwards right away (long-press > Forward > tap chat).
// The Send button stays for keyboard/array users. Sender follows the v99 key
// rule — the old forward code still wrote the display name, which the rules
// refuse, so forwards had been silently failing; the .then/.catch makes the
// outcome loud now instead.
function sendForwardTo(code) {
  const m=forwardMessageDraft;const target=currentGroupsCache[code];if(!m||!target)return;
  const copy={sender:myKey(),ts:Date.now(),text:m.text||"",forwarded:true};if(m.image)copy.image=m.image;if(m.video)copy.video=m.video;if(m.file)Object.assign(copy,{file:m.file,fileName:m.fileName,fileSize:m.fileSize});if(m.poll)copy.poll=m.poll;
  db.ref("messages/"+target.code).push(copy).then(()=>showToast("Forwarded to "+(target.name||"chat"),"success")).catch(()=>showToast("Couldn't forward there"));
  db.ref("groups/"+target.code).update({lastActivity:Date.now(),lastSender:username,lastMessage:(m.text||m.fileName||"").replace(/\s*\n\s*/g," ").slice(0,120)});
  closeForwardModal();
}
forwardSendBtn.addEventListener("click",()=>{ if(forwardTargetCode) sendForwardTo(forwardTargetCode); });

// Re-derive the chat-list "last message" preview after a message is deleted or
// disappears, so the row outside the chat stops showing a message that's gone.
// The chat list reads a cached groups/{code}/lastMessage (only the SEND path
// used to write it), so a delete/expiry left the old text — often a link — on
// the outside forever. We read the currently-rendered set (which always holds
// the newest messages), take the most recent one that isn't deleted, and
// rewrite the cache; when nothing is left we write "" so the row falls back to
// the member-count / "start a conversation" hint.
function refreshChatListPreview(code, excludeId) {
  if (!code) return;
  const live = (lastRenderedMsgs || []).filter((m) => m && m.id && !m.deleted && m.id !== excludeId);
  let preview = "";
  if (live.length) {
    live.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const last = live[live.length - 1];
    preview = (last.text || (last.poll ? "📊 " + last.poll.question : last.image ? "Photo" : last.file ? "File" : "Message")).replace(/\s*\n\s*/g, " ").slice(0, 100);
  }
  const cur = currentGroupsCache && currentGroupsCache[code];
  // No-op when the cached preview already matches, so this is safe to call from
  // the live message listener (on every change) without churn — while still
  // correcting a genuinely stale value, like one left pointing at a message that
  // was deleted before this fix shipped.
  if (cur && cur.lastMessage === preview) return;
  db.ref("groups/" + code).update({ lastMessage: preview }).catch(() => {});
}

function deleteMessage(msgId) {
  // Bound here, at the tap: the confirmation dialog and the write's round trip both give
  // the person time to open another chat, and the delete used to follow them there.
  const code = activeChatCode;
  if (!code) return;
  appConfirm("Delete message?", "This message will be removed for everyone in the chat.", "Delete").then((ok) => { if (!ok) return;
  const old = lastRenderedMsgs.find((x) => x.id === msgId);
  db.ref(`messages/${code}/${msgId}`).update({ deleted: true, text: "", image: null, file: null, fileName: null, audio: null, audioMs: null })
    .then(() => {
      if (old) { deleteCloudMedia(old.image); deleteCloudMedia(old.file); deleteCloudMedia(old.audio); }
      // Clear this message's reactions and poll votes — but only once the delete flag has
      // actually landed, because the rules allow clearing those rows only for a message
      // that is marked deleted. Fired in parallel before (the old code), the removals lost
      // the race and were refused, leaving orphaned reaction/vote rows for every deleted
      // message, forever.
      const chat = code;
      db.ref(`reactions/${chat}/${msgId}`).remove().catch(() => {});
      db.ref(`pollVotes/${chat}/${msgId}`).remove().catch(() => {});
      // The delete above removed the words, but the chat list's cached preview
      // still pointed at this message — refresh it so the outside row updates.
      refreshChatListPreview(chat, msgId);
    })
    .catch(() => {}); });
}

// ---------- polls (groups only) ----------
// Options are stored keyed by index ("0", "1", …) rather than as a real
// array — simpler to validate in the database rules (each key/value pair is
// checked independently) and avoids any "sparse array becomes an object"
// surprise if an option is ever removed later.
const MAX_POLL_OPTIONS = 10;
function pollOptionsArray(poll) {
  if (!poll || !poll.options) return [];
  return Object.keys(poll.options).sort((a, b) => Number(a) - Number(b)).map((k) => poll.options[k]);
}
function resetPollModal() {
  pollQuestionInput.value = "";
  pollMultiCheckbox.checked = false;
  pollErrorEl.classList.add("hidden"); pollErrorEl.textContent = "";
  pollOptionsList.innerHTML = "";
  addPollOptionRow(); addPollOptionRow();
}
function addPollOptionRow() {
  if (pollOptionsList.children.length >= MAX_POLL_OPTIONS) return;
  const row = document.createElement("div");
  row.className = "poll-option-row";
  const n = pollOptionsList.children.length + 1;
  row.innerHTML = `<input class="input poll-option-input" aria-label="Option ${n}" aria-describedby="poll-error" placeholder="Option ${n}" maxlength="100" /><button type="button" class="icon-btn poll-option-remove" aria-label="Remove option">✕</button>`;
  row.querySelector(".poll-option-remove").addEventListener("click", () => {
    if (pollOptionsList.children.length <= 2) return; // always at least 2 options
    row.remove();
    updatePollRemoveButtons();
  });
  pollOptionsList.appendChild(row);
  updatePollRemoveButtons();
}
function updatePollRemoveButtons() {
  const showRemove = pollOptionsList.children.length > 2;
  pollOptionsList.querySelectorAll(".poll-option-remove").forEach((b) => b.classList.toggle("hidden", !showRemove));
  pollAddOptionBtn.classList.toggle("hidden", pollOptionsList.children.length >= MAX_POLL_OPTIONS);
}
function openPollModal() {
  const g = currentGroupsCache[activeChatCode];
  if (!g || g.isDirect) { showToast("Polls are only available in groups."); return; }
  resetPollModal();
  pollModalBackdrop.classList.remove("hidden");
  pollQuestionInput.focus();
}
function closePollModal() { pollModalBackdrop.classList.add("hidden"); }
pollBtn.addEventListener("click", openPollModal);
pollCloseBtn.addEventListener("click", closePollModal);
pollModalBackdrop.addEventListener("click", (e) => { if (e.target === pollModalBackdrop) closePollModal(); });
pollAddOptionBtn.addEventListener("click", addPollOptionRow);
pollCreateBtn.addEventListener("click", () => {
  const question = pollQuestionInput.value.trim();
  const optionInputs = Array.from(pollOptionsList.querySelectorAll(".poll-option-input"));
  const options = optionInputs.map((i) => i.value.trim()).filter(Boolean);
  const dedup = new Set(options.map((o) => o.toLowerCase()));
  let error = "";
  if (!question) error = "Add a question for your poll.";
  else if (options.length < 2) error = "Add at least 2 options.";
  else if (dedup.size !== options.length) error = "Options must be different from each other.";
  if (error) { pollErrorEl.textContent = error; pollErrorEl.classList.remove("hidden"); return; }
  const poll = { question, options: Object.assign({}, options), multi: !!pollMultiCheckbox.checked };
  pollCreateBtn.disabled = true;
  pushMessage({ text: "", poll }).finally(() => { pollCreateBtn.disabled = false; });
  closePollModal();
});

function voteOnPoll(msgId, optIdx) {
  const code = activeChatCode;
  const m = lastRenderedMsgs.find((x) => x.id === msgId);
  if (!code || !m || !m.poll) return;
  const myVotes = pollVotesCache[msgId] || {};
  const alreadyVoted = !!(myVotes[optIdx] && myVotes[optIdx][myKey()]);
  if (m.poll.multi) {
    db.ref(`pollVotes/${code}/${msgId}/${optIdx}/${myKey()}`).set(alreadyVoted ? null : true);
  } else {
    const n = pollOptionsArray(m.poll).length;
    const update = {};
    for (let i = 0; i < n; i++) update[`${i}/${myKey()}`] = (String(i) === String(optIdx) && !alreadyVoted) ? true : null;
    db.ref(`pollVotes/${code}/${msgId}`).update(update);
  }
}
function pollBubbleHtml(m) {
  const poll = m.poll;
  const opts = pollOptionsArray(poll);
  const votes = pollVotesCache[m.id] || {};
  const total = opts.reduce((sum, _, i) => sum + Object.keys(votes[i] || {}).length, 0);
  const rows = opts.map((opt, i) => {
    const voters = votes[i] || {};
    const count = Object.keys(voters).length;
    const pct = total ? Math.round((count / total) * 100) : 0;
    const mine = !!voters[myKey()];
    return `<button type="button" class="poll-option ${mine ? "voted" : ""}" data-poll-opt="${i}">
      <span class="poll-option-bar" style="width:${pct}%"></span>
      <span class="poll-option-row">
        <span class="poll-option-check">${mine ? "✓" : ""}</span>
        <span class="poll-option-text">${escapeHtml(opt)}</span>
        <span class="poll-option-pct">${total ? pct + "%" : ""}</span>
      </span>
    </button>`;
  }).join("");
  return `<div class="poll-bubble">
    <div class="poll-question">📊 ${escapeHtml(poll.question)}</div>
    <div class="poll-options">${rows}</div>
    <div class="poll-meta">${total} vote${total === 1 ? "" : "s"}${poll.multi ? " · Select one or more" : ""}</div>
  </div>`;
}

// The message currently being edited, if any. renderMessages() does a full
// innerHTML rebuild and is fired by many realtime listeners (presence,
// profiles, incoming/own messages, the DB write from our own edit). Without
// this, a background re-render would wipe the in-progress <input> and the blur
// handler would silently discard the edit — making editing feel broken.
let activeEdit = null; // { msgId, value }

function applyEditInput(msgId) {
  if (!activeEdit) return;
  const m = lastRenderedMsgs.find((x) => x.id === msgId);
  const row = messagesEl.querySelector(`.msg-row[data-msg-id="${CSS.escape(msgId)}"]`);
  if (!m || !row) { activeEdit = null; return; }
  const bubble = row.querySelector(".msg-bubble");
  if (!bubble) { activeEdit = null; return; }
  const value = activeEdit.value != null ? activeEdit.value : (m.text || "");
  bubble.innerHTML = `<input class="msg-edit-input" value="${escapeAttr(value)}" />`;
  const input = bubble.querySelector(".msg-edit-input");
  input.focus();
  try { input.setSelectionRange(input.value.length, input.value.length); } catch (_) {}
  input.addEventListener("input", () => { if (activeEdit && activeEdit.msgId === msgId) activeEdit.value = input.value; });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commitEdit(msgId); }
    if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
  });
  // A blur caused by a re-render destroying this input (isConnected === false)
  // must NOT cancel the edit — renderMessages() re-applies it. Only a real user
  // blur (input still in the DOM) cancels.
  input.addEventListener("blur", () => { if (input.isConnected) cancelEdit(); });
}

function commitEdit(msgId) {
  const m = lastRenderedMsgs.find((x) => x.id === msgId);
  if (!m) { activeEdit = null; return; }
  const newText = (activeEdit && activeEdit.value != null ? activeEdit.value : (m.text || "")).trim();
  activeEdit = null;
  if (newText && newText !== (m.text || "")) {
    const update = { text: newText, edited: true };
    const newUrl = firstUrlIn(newText);
    const oldUrl = m.linkPreview && m.linkPreview.url;
    // Clear a replaced/removed link immediately, even if the new preview fails.
    // Everything needed to put the message back exactly as it was if the write is refused.
    const before = { text: m.text || "", edited: !!m.edited, linkPreview: m.linkPreview };
    if (oldUrl && newUrl !== oldUrl) { update.linkPreview = null; m.linkPreview = null; }
    // The user may switch chats while the save is pending. Keep its original destination.
    const code = activeChatCode;
    m.text = newText; m.edited = true; // optimistic local update so the re-render shows it immediately
    db.ref(`messages/${code}/${msgId}`).update(update)
      .then(() => { if (newUrl && newUrl !== oldUrl) fetchLinkPreviewFor(code, msgId, newUrl); })
      .catch(() => {
        // The write was refused (the rules no longer allow it, the chat was left, the
        // connection dropped). Leaving the new text on screen and saying nothing made a
        // failed edit look saved — the original wording goes back on screen instead, with
        // the reason in plain words.
        m.text = before.text; m.edited = before.edited; m.linkPreview = before.linkPreview;
        renderMessages(lastRenderedMsgs);
        showToast("Couldn’t save that edit — the message is unchanged.");
      });
  }
  renderMessages(lastRenderedMsgs);
}

function cancelEdit() {
  if (!activeEdit) return;
  activeEdit = null;
  renderMessages(lastRenderedMsgs);
}

function startEditMessage(msgId) {
  const m = lastRenderedMsgs.find((x) => x.id === msgId);
  if (!m) return;
  activeEdit = { msgId, value: m.text || "" };
  applyEditInput(msgId);
}

messagesEl.addEventListener("click", (e) => {
  const imgEl = e.target.closest(".msg-image");
  if (imgEl) {
    openLightbox(imgEl.dataset.full || imgEl.src);
    return;
  }
  const cloudFileEl = e.target.closest(".msg-file[data-cloud]");
  if (cloudFileEl) {
    e.preventDefault();
    downloadCloudFile(cloudFileEl.getAttribute("href"), cloudFileEl.getAttribute("download"));
    return;
  }
  const row = e.target.closest(".msg-row");
  if (!row) return;
  const msgId = row.dataset.msgId;
  if (e.target.closest(".msg-actions") && !e.target.closest(".msg-actions-toggle")) closeMessageActions(row, false);
  const feedbackButton = e.target.closest("[data-bot-feedback]");
  if (feedbackButton) { saveBotFeedback(feedbackButton.dataset.botAnswer, feedbackButton.dataset.botFeedback); return; }
  const regenerateButton = e.target.closest("[data-bot-regenerate]");
  if (regenerateButton) {
    const questionMessage = lastRenderedMsgs.find((item) => item.id === regenerateButton.dataset.botRegenerate);
    if (questionMessage && currentGroupsCache[activeChatCode]?.isBotChat) askAiBotFallback(questionMessage.text || "", activeChatCode, false, questionMessage.id, regenerateButton.dataset.botQuote || "");
    return;
  }
  if (e.target.closest(".msg-react-btn")) {
    openReactionPicker(e.target.closest(".msg-react-btn"), msgId);
    return;
  }
  if (e.target.closest(".msg-delete-btn")) {
    deleteMessage(msgId);
    return;
  }
  if (e.target.closest(".msg-edit-btn")) {
    startEditMessage(msgId);
    return;
  }
  if (e.target.closest(".msg-reply-btn")) {
    startReply(msgId);
    return;
  }
  if (e.target.closest(".msg-forward-btn")) {
    forwardMessage(msgId);
    return;
  }
  if (e.target.closest(".msg-pin-btn")) {
    pinMessage(msgId);
    return;
  }
  const mention = e.target.closest(".mention-token");
  if (mention) { const key = mention.dataset.userKey; const g = currentGroupsCache[activeChatCode]; if (key && g) openProfileView(key, g.members[key]); return; }
  const quote = e.target.closest(".msg-quote");
  if (quote && quote.dataset.quoteId) {
    scrollToAndHighlightMessage(quote.dataset.quoteId);
    return;
  }
  const pill = e.target.closest(".reaction-pill");
  if (pill) {
    toggleReaction(msgId, pill.dataset.emoji);
    return;
  }
  const pollOpt = e.target.closest(".poll-option");
  if (pollOpt) {
    voteOnPoll(msgId, pollOpt.dataset.pollOpt);
    return;
  }
  // A visible "⋯" on every message: on a touch screen there is no hover, so the
  // action row was reachable only by guessing that tapping the bubble toggles it
  // — and a bubble holding a link or a quote could not be tapped at all. This
  // button does one thing: open/close that same row.
  const toggle = e.target.closest(".msg-actions-toggle");
  if (toggle) {
    setMessageActionsOpen(row, toggle.getAttribute("aria-expanded") !== "true");
    return;
  }
});
// Outside click and Escape close the single open action disclosure.
document.addEventListener("click", (e) => {
  if (e.target.closest(".msg-actions") || e.target.closest(".msg-actions-toggle")) return;
  closeAllMessageActions(null);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const actions = document.querySelector(".msg-actions.force-show");
  if (!actions) return;
  e.preventDefault();
  closeMessageActions(actions.closest(".msg-row"), true);
});

// A right swipe on message content is a shortcut for the existing reply flow.
// Do not capture the pointer or cancel native scrolling: vertical intent,
// interactive descendants and pointer cancellation always abort the gesture.
function messageSwipeIntent(dx, dy, threshold) {
  const limit = threshold || 64;
  return dx >= limit && dx > Math.abs(dy) * 1.3;
}
let replySwipe = null;
function clearReplySwipe() {
  if (replySwipe && replySwipe.row) replySwipe.row.classList.remove("swipe-reply-ready");
  replySwipe = null;
}
messagesEl.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch" || e.isPrimary === false) return;
  const bubble = e.target.closest ? e.target.closest(".msg-bubble") : null;
  const row = bubble && bubble.closest(".msg-row");
  if (!row || e.target.closest('button,a,input,textarea,select,[contenteditable="true"],.msg-quote,.msg-file,.msg-audio,.msg-image,.poll-option')) return;
  clearReplySwipe();
  replySwipe = { id: row.dataset.msgId, row, pointerId: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, canceled: false };
});
messagesEl.addEventListener("pointermove", (e) => {
  if (!replySwipe || e.pointerId !== replySwipe.pointerId) return;
  replySwipe.dx = e.clientX - replySwipe.x;
  replySwipe.dy = e.clientY - replySwipe.y;
  if (Math.abs(replySwipe.dy) > 12 && Math.abs(replySwipe.dy) > Math.abs(replySwipe.dx)) {
    replySwipe.canceled = true;
    clearReplySwipe();
    return;
  }
  if (replySwipe.dx < -12 || Math.abs(replySwipe.dy) > 36) {
    replySwipe.canceled = true;
    clearReplySwipe();
    return;
  }
  if (replySwipe.dx > 18) replySwipe.row.classList.add("swipe-reply-ready");
});
messagesEl.addEventListener("pointerup", (e) => {
  if (!replySwipe || e.pointerId !== replySwipe.pointerId) return;
  const swipe = replySwipe;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  clearReplySwipe();
  if (!swipe.canceled && messageSwipeIntent(dx, dy, 64)) startReply(swipe.id);
});
messagesEl.addEventListener("pointercancel", clearReplySwipe);
messagesEl.addEventListener("lostpointercapture", clearReplySwipe);

// full-screen photo preview
function openLightbox(src) {
  if (!src) return;
  const backdrop = document.createElement("div");
  backdrop.className = "lightbox-backdrop";
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  backdrop.appendChild(img);
  backdrop.addEventListener("click", () => backdrop.remove());
  document.addEventListener("keydown", function onEsc(ev) {
    if (ev.key === "Escape") { backdrop.remove(); document.removeEventListener("keydown", onEsc); }
  });
  document.body.appendChild(backdrop);
}

// ---------- add member / leave ----------
addMemberBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  // v55: the rules only let group admins (and the site's admins) add members —
  // check here too so an ordinary member never sees a guaranteed-failure prompt.
  const g0 = currentGroupsCache[activeChatCode];
  if (!g0 || (!isGroupAdmin(g0, myKey()) && !isSiteAdmin())) { window.alert("Only a group admin can add members."); return; }
  appPrompt("Add member", "Add someone by username:", { placeholder: "Username", okLabel: "Add" }).then((target) => {
  if (!target || !target.trim()) return;
  const targetKey = keyFor(target.trim());
  const code = activeChatCode;
  db.ref("usernames/" + targetKey).once("value").then((snap) => {
    if (!snap.exists()) { window.alert("No user found with that username."); return; }
    const targetName = typeof snap.val() === "string" ? snap.val() : target.trim();
    const g = currentGroupsCache[code];
    const groupName = g ? g.name : "the group";
    db.ref("groups/" + code + "/members/" + targetKey).set(targetName)
      .then(() => db.ref("usergroups/" + targetKey + "/" + code).set(true))
      .then(() => {
        // Let everyone in the group see who added whom — visible, in-chat,
        // no separate "who did this" question needed.
        const announceText = `➕ ${username} added ${targetName} to the group.`;
        const msg = { sender: myKey(), ts: Date.now(), text: announceText, system: true };
        db.ref("messages/" + code).push(msg);
        db.ref("groups/" + code + "/lastActivity").set(Date.now());
        db.ref("groups/" + code + "/lastSender").set(username);
        triggerPushNotification(code, username, announceText);
        // Also DM the added person directly, in case they don't open the
        // group chat right away — tells them who added them and to what.
        if (targetKey !== myKey()) {
          sendAutoMessageTo(targetKey, targetName, `👋 ${username} added you to the group "${groupName}".`);
        }
      });
  });
  });
});

leaveChatBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  const g = currentGroupsCache[activeChatCode];
  appConfirm("Leave this chat?", `You’ll stop receiving new messages from “${g ? g.name : "this chat"}”.`, "Leave").then((ok) => { if (!ok) return;
  const code = activeChatCode;
  try { sessionStorage.removeItem("betachat-open-chat"); } catch (_) {}
  db.ref("usergroups/" + myKey() + "/" + code).remove();
  if (g && !g.isDirect) {
    db.ref("groups/" + code + "/members/" + myKey()).remove();
  }
  activeChatCode = null;
  chatView.classList.add("hidden");
  emptyState.classList.remove("hidden");
  document.getElementById("sidebar").classList.remove("hide-mobile");
  cleanupChatListeners();
  });
});

sendBtn.addEventListener("click", sendMessage);
// The composer is a textarea. Desktop: Enter sends, Shift+Enter starts a new
// line. Phones/tablets (coarse pointer): Enter starts a new line and the send
// button sends, like the native chat apps; Ctrl+Enter sends from a keyboard.
// Enter while an IME is still composing (Bangla/Avro, Google Input Tools,
// CJK) must never send — that keypress only confirms the composition.
const touchComposer = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
if (touchComposer) draftInput.setAttribute("enterkeyhint", "enter");
function autosizeDraft() {
  draftInput.style.height = "auto";
  const max = 138; // ~6 lines, then scroll inside the box
  draftInput.style.height = Math.min(draftInput.scrollHeight, max) + "px";
  draftInput.style.overflowY = draftInput.scrollHeight > max ? "auto" : "hidden";
}
draftInput.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  if (e.isComposing || e.keyCode === 229) return;
  if (e.shiftKey || (touchComposer && !e.ctrlKey)) return; // let the textarea insert a newline
  e.preventDefault();
  sendMessage();
});
draftInput.addEventListener("input", () => {
  autosizeDraft();
  draftCount.textContent = draftInput.value.length + " / 4000";
  draftCount.classList.toggle("hidden", draftInput.value.length < 3000);   // near the 4,000 cap the rules enforce
  renderMentionPicker();
  markDraftChanged(activeChatCode);
  saveDraft();
  if (!activeChatCode) return;
  const typedIn = activeChatCode;
  markTyping(typedIn);
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => clearTyping(typedIn), 2000);
});

function renderMentionPicker() {
  if (!activeChatCode) { mentionPicker.classList.add("hidden"); return; }
  const g = currentGroupsCache[activeChatCode]; const match = draftInput.value.match(/(?:^|\s)@([^@\s]*)$/);
  if (!g || g.isDirect || !g.members || !match) { mentionPicker.classList.add("hidden"); return; }
  const query = match[1].toLowerCase(); const options = Object.keys(g.members).filter((key) => key !== myKey()).map((key) => ({key,name:profileFor(key,g.members[key]).name})).filter((m) => m.name.toLowerCase().includes(query) || m.key.includes(query)).slice(0,5);
  if (!options.length) { mentionPicker.classList.add("hidden"); return; }
  mentionPicker.innerHTML = options.map((m) => `<button data-key="${escapeAttr(m.key)}">@${escapeHtml(m.name)}</button>`).join(""); mentionPicker.classList.remove("hidden");
}
mentionPicker.addEventListener("click", (e) => { const b=e.target.closest("button[data-key]"); if(!b) return; const g=currentGroupsCache[activeChatCode]; const name=profileFor(b.dataset.key,g.members[b.dataset.key]).name; draftInput.value=draftInput.value.replace(/@[^@\s]*$/, "@"+name+" "); mentionPicker.classList.add("hidden"); draftInput.dispatchEvent(new Event("input", { bubbles: true })); draftInput.focus(); });

// v99: a rules refusal used to say only "you may no longer be able to post" and
// leave everyone guessing. When the server refuses, check the rows that can
// explain it — blocked/<me>, uids/<uid> (missing mapping = needs account
// repair), and the chat's members list — and say WHICH one it actually is.
// v115 adds the membership check: a Bot chat whose members lost the account
// (seen on a real account) looked empty and refused every message. That case
// is now named and, for the Bot chat, repaired automatically.
// Read-only apart from the Bot membership repair; best-effort, cheap.
function explainPermanentSendRefusal(code) {
  try {
    const me = myKey();
    if (!me) return;
    // A stale answer must never paint the chat the person is looking at now.
    const say = (text) => { if (code === activeChatCode) setSendStatus("error", text); };
    db.ref("blocked/" + me).once("value").then((bs) => {
      if (bs.exists()) {
        refreshComposerBlockedState();
        const reason = blockReasonFor(me);
        say("Your account is blocked from posting messages" + (reason ? ": " + reason : "."));
        return null;
      }
      const uidNow = (typeof firebase !== "undefined" && firebase.auth().currentUser && firebase.auth().currentUser.uid) || "";
      if (!uidNow) return null;
      return db.ref("uids/" + uidNow).once("value").then((us) => {
        if (!us.exists()) {
          say("This account is missing its identity mapping — the owner can fix it in Manage Users (account repair), then you may post again.");
          return null;
        }
        if (!code) return null;
        return db.ref("groups/" + code).once("value").then((gs) => {
          const g = gs.val();
          if (!g) { say("This chat no longer exists, so your message wasn’t sent."); return; }
          if (g.members && me in g.members) return;
          if (g.isBotChat && code === botDmCodeFor(me)) {
            return ensureBotDm().then((repaired) => {
              say(repaired
                ? "Your account was missing from this Bot chat — it’s been repaired. Your words are back in the box; tap send again."
                : "Your account is missing from this Bot chat, so your message wasn’t sent. It couldn’t be repaired automatically — an Admin can fix it.");
            });
          }
          say("Your account is no longer a member of this chat, so your message wasn’t sent.");
        });
      });
    }).catch(() => {});
  } catch (_) {}
}

function alertIfBlocked() {
  if (!isBlocked(myKey())) return false;
  const reason = blockReasonFor(myKey());
  window.alert("You've been blocked from sending messages." + (reason ? "\nReason: " + reason : ""));
  return true;
}

// ---------- reply-to-message ----------
let replyingToMsg = null; // { id, senderLabel, preview }

function previewTextFor(m) {
  if (m.deleted) return "Message deleted";
  if (m.poll) return "📊 " + m.poll.question;
  if (m.audio && window.BetaVoice) return BetaVoice.previewFor(m);
  if (m.image) return m.text ? "📷 " + m.text : "📷 Photo";
  if (m.video) return m.text ? "🎬 " + m.text : "🎬 Video · " + (m.fileName || "clip");
  if (m.file) return "📄 " + (m.fileName || "File");
  return (m.text || "").slice(0, 80);
}

function startReply(msgId) {
  const m = lastRenderedMsgs.find((x) => x.id === msgId);
  if (!m || m.deleted) return;
  const senderLabel = messageSenderKey(m) === myKey() && messageSenderKey(m) !== "" ? "You" : m.sender;
  replyingToMsg = { id: m.id, senderLabel, preview: previewTextFor(m) };
  replyPreviewSender.textContent = senderLabel;
  replyPreviewText.textContent = replyingToMsg.preview;
  replyPreviewBar.classList.remove("hidden");
  draftInput.focus();
}
function clearReplyPreview() {
  replyingToMsg = null;
  replyPreviewBar.classList.add("hidden");
}
replyPreviewCancel.addEventListener("click", clearReplyPreview);

function scrollToAndHighlightMessage(msgId) {
  const row = messagesEl.querySelector(`.msg-row[data-msg-id="${CSS.escape(msgId)}"]`);
  if (!row) return;
  row.scrollIntoView({ behavior: "smooth", block: "center" });
  row.classList.remove("highlight-flash");
  void row.offsetWidth; // restart animation if clicked repeatedly
  row.classList.add("highlight-flash");
}

// ---------- pin message ----------
function pinMessage(msgId) {
  if (!activeChatCode) return;
  const g = currentGroupsCache[activeChatCode];
  const alreadyPinned = g && g.pinnedMessageId === msgId;
  db.ref("groups/" + activeChatCode + "/pinnedMessageId").set(alreadyPinned ? null : msgId);
}

let pinnedFetchKey = "";
function renderPinnedBanner() {
  const g = currentGroupsCache[activeChatCode];
  const pinnedId = g && g.pinnedMessageId;
  if (!pinnedId) {
    pinnedFetchKey = "";
    if (!pinnedBanner.classList.contains("hidden")) pinnedBanner.classList.add("hidden");
    return;
  }
  const show = (m) => {
    if (!m || m.deleted) {
      // Keep the key: a pinned message that is gone or deleted would otherwise
      // be re-fetched on every render (one database read per repaint).
      if (!pinnedBanner.classList.contains("hidden")) pinnedBanner.classList.add("hidden");
      return;
    }
    const nextText = (messageSenderKey(m) === myKey() && messageSenderKey(m) !== "" ? "You: " : m.sender + ": ") + previewTextFor(m);
    if (pinnedBannerText.textContent !== nextText) pinnedBannerText.textContent = nextText;
    if (pinnedBanner.classList.contains("hidden")) pinnedBanner.classList.remove("hidden");
  };
  const loaded = lastRenderedMsgs.find((x) => x.id === pinnedId);
  if (loaded) { pinnedFetchKey = ""; show(loaded); return; }
  // Pinned message is older than the loaded page — fetch just that one.
  const code = activeChatCode;
  const fetchKey = code + "\u0001" + pinnedId;
  if (pinnedFetchKey === fetchKey) return;
  pinnedFetchKey = fetchKey;
  db.ref("messages/" + code + "/" + pinnedId).once("value").then((snap) => {
    if (activeChatCode !== code) return;
    show(snap.exists() ? Object.assign({ id: pinnedId }, snap.val()) : null);
  }).catch(() => {
    if (!pinnedBanner.classList.contains("hidden")) pinnedBanner.classList.add("hidden");
  });
}
pinnedBanner.addEventListener("click", (e) => {
  if (e.target.closest("#pinned-banner-unpin")) return;
  const g = currentGroupsCache[activeChatCode];
  if (g && g.pinnedMessageId) scrollToAndHighlightMessage(g.pinnedMessageId);
});
pinnedBannerUnpin.addEventListener("click", () => {
  if (activeChatCode) db.ref("groups/" + activeChatCode + "/pinnedMessageId").set(null);
});

// ---------- disappearing messages ----------
disappearingBtn.addEventListener("click", () => {
  if (!activeChatCode) return;
  const g = currentGroupsCache[activeChatCode];
  const current = (g && g.disappearingSeconds) || 0;
  disappearingOptions.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.seconds) === current);
  });
  disappearingModalBackdrop.classList.remove("hidden");
});
disappearingCloseBtn.addEventListener("click", () => disappearingModalBackdrop.classList.add("hidden"));
disappearingOptions.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!activeChatCode) return;
    const seconds = Number(btn.dataset.seconds);
    db.ref("groups/" + activeChatCode + "/disappearingSeconds").set(seconds || null)
      .then(() => showToast("Disappearing messages: " + disappearingLabel(seconds), "success"))
      .catch(() => showToast("Couldn’t update disappearing messages.", "error"));
    disappearingModalBackdrop.classList.add("hidden");
  });
});

function sendMessage() {
  const text = draftInput.value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text || !activeChatCode) return;
  if (alertIfBlocked()) return;
  const draftSnapshot = captureDraftSnapshot(activeChatCode);
  if (navigator.onLine) {
    draftInput.value = "";
    // A pending autosave notice belongs to the text just sent, not the now-empty composer.
    showDraftSaveStatus("", 0);
  }
  autosizeDraft();
  clearTimeout(typingTimeout);
  clearTyping(activeChatCode);
  pushMessage({ text }, undefined, undefined, draftSnapshot);
}

// The message is put together ONCE, when the person presses send — not again at the moment it
// finally goes out. That matters twice: a message written offline keeps the reply quote it was
// written with, and its disappearing timer starts from when it was written. It also gets its
// key here, and that key is the whole point (see the retry note below).
function prepareMessage(code, extra) {
  const msg = Object.assign({ sender: myKey(), ts: Date.now(), text: "", clientId: `${myKey()}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` }, extra);
  if (replyingToMsg) {
    msg.replyTo = { id: replyingToMsg.id, sender: replyingToMsg.senderLabel, preview: replyingToMsg.preview };
    clearReplyPreview();
  }
  const g = currentGroupsCache[code];
  if (g && g.disappearingSeconds) msg.expiresAt = Date.now() + g.disappearingSeconds * 1000;
  return msg;
}

function pushMessage(extra, targetCode, queued, draftSnapshotArg) {
  // targetCode is set only by the queue draining: a message written in another chat must go
  // to THAT chat, whatever is on screen now.
  const code = targetCode || activeChatCode;
  if (!code) { if (queued) outgoingQueue.unshift(queued); return Promise.resolve(); }
  if (alertIfBlocked()) { if (queued) outgoingQueue.unshift(queued); return Promise.resolve(); }
  let draftSnapshot = (queued && queued.draftSnapshot) || draftSnapshotArg || captureDraftSnapshot(code);
  const msg = queued ? queued.msg : prepareMessage(code, extra);
  // A queued message belongs to the account that wrote it. If the session changed while it
  // waited — sign-out, an expired session, another account signing in — sending it would put
  // one person's words in another person's mouth. Dropping it is the only safe answer, and it
  // holds even if the sign-out purge never ran (e.g. the tab was restored from a stale queue).
  if (queued && msg && messageSenderKey(msg) !== myKey()) {
    if (code === activeChatCode) setSendStatus("error", "That message was written by a previous account, so it was not sent.");
    return Promise.resolve();
  }
  // A retry must land on the SAME row it landed on the first time. The write can reach the
  // server with its reply lost on the way back — the app then thinks it failed and offers
  // Retry, and a fresh key would put the person's words in the chat a second time. Measured
  // before this: one message, a lost reply, Retry, and the chat showed it twice. One message,
  // one key: the retry overwrites the same row with the same words instead of adding one.
  const key = queued ? queued.key : db.ref("messages/" + code).push().key;
  const entry = () => ({ code, msg, key, dedupeOn: extra, draftSnapshot });
  if (outgoingMessage) {
    // Another send is still in flight. This used to return silently and the message was
    // simply gone — no error, no retry, nothing on screen. Now it waits its turn.
    queueOutgoing(code, entry());
    if (code === activeChatCode) setSendStatus("sending", "Sending your other message first…");
    return Promise.resolve();
  }
  if (!navigator.onLine) {
    // A message being retried (queued set) goes back to the front of the line: it was taken
    // off the queue a moment ago, so the tail would reorder the person's messages.
    if (queued) outgoingQueue.unshift(entry()); else queueOutgoing(code, entry());
    if (code === activeChatCode) setSendStatus("error", "You’re offline — this will send by itself when you’re back online.");
    return Promise.resolve();
  }
  outgoingMessage = true;
  // Only the chat the person is looking at shows sending state: while the queue drains a
  // message written elsewhere, their own send button must stay usable (their tap queues,
  // it is not swallowed).
  if (code === activeChatCode) { sendBtn.disabled = true; setSendStatus("sending", "Sending…"); }
  // Only the write below decides whether the message was "sent". Everything
  // that happens afterwards (chat-list preview, push notification, bot
  // reply) is best-effort bookkeeping — previously it all sat in the same
  // promise chain, so a PERMISSION_DENIED on e.g. groups/{code}/lastMessage
  // showed "Message not sent. Tap Retry" for a message that was already
  // delivered, and tapping Retry sent it a second time.
  return db.ref("messages/" + code + "/" + key).set(msg)
    .then(() => {
      if (msg.text) clearSentDraft(code, draftSnapshot);
      if (code === activeChatCode) {
        setSendStatus("success", "Sent");
        setTimeout(() => setSendStatus("", ""), 900);
      } else {
        const g2 = currentGroupsCache[code];
        showToast("Sent your message in " + ((g2 && g2.name) || "the other chat") + ".");
      }

      const preview = (msg.text || (msg.poll ? "📊 " + msg.poll.question : msg.image ? "Photo" : msg.file ? "File" : "Message")).replace(/\s*\n\s*/g, " ").slice(0, 100);
      db.ref("groups/" + code).update({ lastActivity: Date.now(), lastSender: username, lastMessage: preview })
        .catch((err) => { console.warn("[betachat] chat-list preview not updated for " + code + ":", err && err.message); });

      try { triggerPushNotification(code, username, msg.text || (msg.poll ? "📊 Poll: " + msg.poll.question : msg.image ? "📷 Photo" : "")); } catch (_) {}
      // Owner "metrics" used to count today's messages by downloading the whole
      // messages tree; now every send bumps a per-day counter instead.
      // The key is the LOCAL day. It used to be the UTC day (toISOString), which in
      // Dhaka rolled the counter — and the "Messages today" tile and the 7-day
      // sparkline that read it — over at 6am.
      try {
        db.ref("stats/daily/" + localDayKey() + "/messages")
          .set(firebase.database.ServerValue.increment(1)).catch(() => {});
      } catch (_) {}
      if (code === botDmCodeFor(myKey()) && msg.text) {
        try { handleBotMessage(msg.text, key, msg.replyTo && msg.replyTo.id); } catch (err) { console.warn("[betachat] bot reply failed:", err && err.message); }
      }
      // Plain text (no photo/file already shown) with a link in it — fetch a
      // preview card once, from the sender's client only (see fetchLinkPreviewFor).
      if (!msg.image && !msg.file && msg.text) {
        const firstUrl = firstUrlIn(msg.text);
        if (firstUrl) fetchLinkPreviewFor(code, key, firstUrl);
      }
    })
    .catch((err) => {
      console.warn("[betachat] message write rejected for " + code + ":", err && err.message);
      // Two kinds of refusal, and they need opposite handling. A network drop is worth
      // retrying; PERMISSION_DENIED is final — the rules will refuse it just as firmly the
      // next time (the chat was left, the account was blocked, the message is too old).
      // Keeping that one in the "retry" slot left a banner with a button that could never
      // work and no way to dismiss it, so the words go back in the box instead.
      const permanent = !!(err && (err.code === "PERMISSION_DENIED" || /permission[ _-]?denied/i.test(err.message || "")));
      if (permanent) {
        explainPermanentSendRefusal(code);
        if (code === activeChatCode) {
          if (msg.text && !draftInput.value) restoreFailedMessageDraft(code, msg.text);
          setSendStatus("error", "Couldn’t send that — you may no longer be able to post in this chat. Your words are back in the box.");
        } else {
          const g3 = currentGroupsCache[code];
          showToast("Couldn’t send your message in " + ((g3 && g3.name) || "the other chat") + ".");
        }
        return;                                  // nothing waiting: no banner, no dead Retry
      }
      if (code === activeChatCode && msg.text && !draftInput.value) {
        draftSnapshot = restoreFailedMessageDraft(code, msg.text) || draftSnapshot;
      }
      failedOutgoing.push({ code, msg, key, draftSnapshot });   // same key + matching draft revision: Retry overwrites, never doubles
      updateConnectionUi();                      // show Retry, so "Tap Retry" is tappable
      if (code === activeChatCode) {
        setSendStatus("error", "Message not sent — check your connection, then tap Retry.");
      }
    })
    .finally(() => {
      outgoingMessage = false;
      sendBtn.disabled = false;
      drainOutgoingQueue();                    // the next waiting message goes now
      updateConnectionUi();                    // banner reflects what is still waiting
    });
}

// Photo message: shrink in the browser first (fast upload, less quota), send
// it to cloud storage with a progress readout, then write a normal message
// whose `image` is the URL. Inline base64 only when the cloud isn't set up.
let mediaUploadsInFlight = 0;
// ---------- 🎤 voice notes ----------
// Tap the mic, talk, send. The clip is resized nowhere (audio cannot be re-encoded in the
// browser) so the length cap is what keeps it small: 32 kbps opus, one minute maximum,
// roughly 320,000 characters of data URL — inside the 700,000 the client allows and the
// 800,000 the rules allow.
const voiceBtn = el("voice-btn"), voiceStrip = el("voice-strip"), voiceTime = el("voice-time"),
      voiceSend = el("voice-send"), voiceCancel = el("voice-cancel"), voiceHint = el("voice-hint");
let voiceRecorder = null, voiceChunks = [], voiceStartedAt = 0, voiceTimerId = null, voiceBlobUrl = null;

// Only offer the button where recording is actually possible: MediaRecorder, a secure
// context (mic access needs https or localhost), and getUserMedia.
function voiceSupported() {
  return typeof window.MediaRecorder === "function" &&
    !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
    (window.isSecureContext !== false);
}
if (voiceBtn) {
  if (voiceSupported()) voiceBtn.classList.remove("hidden");
  voiceBtn.addEventListener("click", () => startVoiceRecording());
}

function voiceElapsed() { return Math.max(0, Date.now() - voiceStartedAt); }
function setVoiceTime(ms) { if (voiceTime) voiceTime.textContent = BetaVoice.formatDuration(ms); }

function startVoiceRecording() {
  if (voiceRecorder) return;
  if (!window.BetaVoice) return;
  navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    const mime = BetaVoice.pickMime(window.MediaRecorder, window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported.bind(window.MediaRecorder));
    let rec;
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: BetaVoice.BITS_PER_SECOND })
                 : new MediaRecorder(stream);
    } catch (e) {
      rec = new MediaRecorder(stream);
    }
    voiceRecorder = rec;
    voiceChunks = [];
    voiceStartedAt = Date.now();
    rec.ondataavailable = (e) => { if (e.data && e.data.size) voiceChunks.push(e.data); };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
      clearInterval(voiceTimerId); voiceTimerId = null;
      const ms = Math.min(BetaVoice.MAX_MS, voiceElapsed());
      const blob = new Blob(voiceChunks, { type: (voiceChunks[0] && voiceChunks[0].type) || "audio/webm" });
      voiceRecorder = null;
      if (!voiceChunks.length || ms < BetaVoice.MIN_MS) { finishVoiceStrip(); showToast("That was too short to send."); return; }
      sendVoiceBlob(blob, ms);
    };
    rec.start();
    if (voiceStrip) { voiceStrip.classList.remove("hidden"); voiceStrip.parentElement.classList.add("recording"); }
    if (voiceHint) voiceHint.textContent = "Recording…";
    setVoiceTime(0);
    voiceTimerId = setInterval(() => {
      const ms = voiceElapsed();
      setVoiceTime(ms);
      if (ms >= BetaVoice.MAX_MS) {                       // one minute is the ceiling
        if (voiceHint) voiceHint.textContent = "One minute — sending…";
        stopVoiceRecording();
      }
    }, 200);
  }).catch((err) => {
    const name = (err && err.name) || "";
    if (name === "NotAllowedError" || name === "SecurityError") showToast("Microphone access is off for this browser — allow it and try again.");
    else if (name === "NotFoundError") showToast("No microphone found on this device.");
    else showToast("Couldn't start recording — try again.");
    finishVoiceStrip();
  });
}

function stopVoiceRecording() {
  const rec = voiceRecorder;
  if (!rec) return;
  voiceRecorder = null;                       // a second tap cannot stop it twice
  try { rec.stop(); } catch (_) {}
}

function finishVoiceStrip() {
  if (voiceTimerId) { clearInterval(voiceTimerId); voiceTimerId = null; }
  if (voiceStrip) { voiceStrip.classList.add("hidden"); voiceStrip.parentElement.classList.remove("recording"); }
  if (voiceSend) voiceSend.textContent = "Send";
  if (voiceBlobUrl) { try { URL.revokeObjectURL(voiceBlobUrl); } catch (_) {} voiceBlobUrl = null; }
}

function sendVoiceBlob(blob, ms) {
  const code = activeChatCode;
  setSendStatus("sending", "Preparing voice message…");
  const reader = new FileReader();
  reader.onerror = () => { setSendStatus("error", "Couldn't read that recording — try again."); finishVoiceStrip(); };
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    const fit = BetaVoice.fits(dataUrl, BetaVoice.MAX_DATA_URL);
    if (!fit.ok) { setSendStatus("error", BetaVoice.tooLongMessage()); finishVoiceStrip(); return; }
    // cloud first when it is configured (a URL in the message), inline otherwise
    uploadToCloud(blob, "file", "voice-note.webm", (pct) => setSendStatus("sending", "Uploading voice message… " + pct + "%"))
      .then((up) => {
        if (activeChatCode !== code) { showToast("Chat changed — voice message not sent."); finishVoiceStrip(); return; }
        setSendStatus("", "");
        finishVoiceStrip();
        return pushMessage(BetaVoice.messageFor(up ? { url: up.url, ms } : { dataUrl, ms }));
      })
      .catch(() => {
        // the cloud said no — the inline copy is the fallback, exactly like a photo
        if (!mediaStillGoesTo(code, "voice message")) { setSendStatus("", ""); finishVoiceStrip(); return; }
        setSendStatus("", "");
        finishVoiceStrip();
        return pushMessage(BetaVoice.messageFor({ dataUrl, ms }));
      });
  };
  reader.readAsDataURL(blob);
}

if (voiceCancel) voiceCancel.addEventListener("click", () => {
  if (voiceRecorder) {
    const rec = voiceRecorder;
    rec.onstop = null;                                    // discard, do not send
    try { rec.stop(); } catch (_) {}
    try { rec.stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
    voiceRecorder = null;
  }
  finishVoiceStrip();
  showToast("Recording discarded");
});
if (voiceSend) voiceSend.addEventListener("click", () => stopVoiceRecording());

// ---------- the player inside the bubble ----------
// One <audio> at a time: starting a second clip stops the first, so two voice notes never
// talk over each other.
let playingVoiceEl = null, playingVoiceBtn = null, voiceJustScrubbed = 0, voiceLastPlayedSrc = null;
let voiceJustScrubbedTimer = null;
// v103: the progress track doubles as a scrub bar. While a note is playing,
// tap anywhere on the track to jump. Before the first play, tapping the track
// starts playback from that point (BetaVoice keeps the base markup the same).
function voiceSeekRatio(e, track) {
  const r = track.getBoundingClientRect();
  const x = ((e.touches && e.touches[0]) ? e.touches[0].clientX : e.clientX) - r.left;
  return Math.min(1, Math.max(0, r.width > 0 ? x / r.width : 0));
}
function applyVoiceSeek(audio, btn, ratio) {
  const set = () => { if (audio.duration && isFinite(audio.duration)) audio.currentTime = audio.duration * ratio; };
  if (audio.duration && isFinite(audio.duration)) set();
  else audio.addEventListener("loadedmetadata", set, { once: true });   // metadata can lag behind the gesture
  const fill = btn.querySelector(".msg-audio-fill");
  if (fill) fill.style.width = (ratio * 100) + "%";
}
function stopPlayingVoice() {
  if (playingVoiceEl) { try { playingVoiceEl.pause(); } catch (_) {} }
  if (playingVoiceBtn) {
    const icon = playingVoiceBtn.querySelector(".msg-audio-play");
    if (icon) icon.textContent = "▶";
    playingVoiceBtn.classList.remove("playing");
  }
  playingVoiceEl = null; playingVoiceBtn = null;
}
messagesEl.addEventListener("pointerdown", (e) => {
  const track = e.target.closest ? e.target.closest(".msg-audio-track") : null;
  if (!track) return;
  const btn = track.closest(".msg-audio");
  if (btn && playingVoiceBtn === btn && playingVoiceEl) {
    applyVoiceSeek(playingVoiceEl, btn, voiceSeekRatio(e, track));
    voiceJustScrubbed = 1;
    clearTimeout(voiceJustScrubbedTimer);
    voiceJustScrubbedTimer = setTimeout(() => { voiceJustScrubbed = 0; }, 400);   // a drag that never becomes a click must not eat the next pause tap
  }
});
messagesEl.addEventListener("click", (e) => {
  const btn = e.target.closest ? e.target.closest(".msg-audio") : null;
  if (!btn) return;
  const src = btn.getAttribute("data-audio-src");
  if (!src) return;
  if (voiceJustScrubbed > 0) { voiceJustScrubbed = 0; return; }      // v103: that click was a seek, not a pause
  if (playingVoiceBtn === btn) { stopPlayingVoice(); return; }   // tap again = pause
  stopPlayingVoice();
  const audio = new Audio(src);
  const seekTrack = e.target.closest ? e.target.closest(".msg-audio-track") : null;
  if (seekTrack) applyVoiceSeek(audio, btn, voiceSeekRatio(e, seekTrack));
  const icon = btn.querySelector(".msg-audio-play");
  const fill = btn.querySelector(".msg-audio-fill");
  audio.addEventListener("timeupdate", () => {
    if (fill && audio.duration && isFinite(audio.duration)) fill.style.width = Math.min(100, (audio.currentTime / audio.duration) * 100) + "%";
  });
  audio.addEventListener("ended", stopPlayingVoice);
  audio.addEventListener("error", () => { stopPlayingVoice(); showToast("Couldn't play that voice message."); });
  playingVoiceEl = audio; playingVoiceBtn = btn;
  if (icon) icon.textContent = "❚❚";
  btn.classList.add("playing");
  audio.play().catch(() => { stopPlayingVoice(); showToast("Couldn't play that voice message."); });
});

// A media send belongs to the chat it was chosen in. The cloud upload and the inline
// fallback both take real time, so the person can switch chats while one is running — the
// destination has to be checked as the last thing before the write, not before the fallback
// starts (that order is how a photo chosen in one chat could land in another).
function mediaStillGoesTo(code, what) {
  if (activeChatCode === code) return true;
  showToast("Chat changed — " + what + " not sent.");
  return false;
}
// The composer may only be cleared when the same chat and draft revision are still current;
// a newer edit during the upload belongs to the person, not to this send.
function clearDraftIfSameChat(code, snapshot) {
  if (activeChatCode === code && draftSnapshotIsCurrent(code, snapshot)) { draftInput.value = ""; autosizeDraft(); }
}
function sendImageFile(file, caption) {
  const code = activeChatCode;
  const draftSnapshot = captureDraftSnapshot(code);
  mediaUploadsInFlight++;
  setSendStatus("sending", "Preparing photo…");
  // 1280px @ q0.8: covers every phone screen (390pt at 3x = 1170px) and uploads about 40%
  // less than 1600px @ q0.82 did — measured 458 KB against 757 KB for a noisy 12MP photo.
  // Cloudinary re-encodes on delivery anyway; the on-screen copy is requested at w_900.
  return resizeFitDataUrl(file, 1280, 0.8)
    // A cloud upload that cannot happen at all (functions not deployed, no connection,
    // storage down) must fall through to the inline copy — not end the send with an
    // error. Only the inline copy failing can fail the send now.
    .then((dataUrl) => uploadToCloud(dataUrlToBlob(dataUrl), "chat", "photo.jpg", (pct) => setSendStatus("sending", "Uploading photo… " + pct + "%")).catch(() => null))
    .then((up) => {
      if (!mediaStillGoesTo(code, "photo")) return;
      if (up) { clearDraftIfSameChat(code, draftSnapshot); setSendStatus("", ""); return pushMessage({ image: up.url, text: caption }, undefined, undefined, draftSnapshot); }
      return resizeFitDataUrl(file, 900, 0.7).then((small) => {
        if (small.length > 700000) { showToast("That photo is too large to send here (max ~700KB until cloud storage is switched on). Try a smaller one."); return; }
        if (!mediaStillGoesTo(code, "photo")) return;   // the shrink took long enough to switch chats
        clearDraftIfSameChat(code, draftSnapshot); setSendStatus("", "");
        return pushMessage({ image: small, text: caption }, undefined, undefined, draftSnapshot);
      });
    })
    .catch((e) => { showToast((e && e.message) || "Couldn't read that image — try another one."); })
    .finally(() => { mediaUploadsInFlight--; if (!mediaUploadsInFlight) setSendStatus("", ""); });
}
function sendGenericFile(file, caption) {
  const code = activeChatCode;
  const draftSnapshot = captureDraftSnapshot(code);
  mediaUploadsInFlight++;
  setSendStatus("sending", "Uploading " + file.name + "… 0%");
  return uploadToCloud(file, "file", file.name, (pct) => setSendStatus("sending", "Uploading " + file.name + "… " + pct + "%")).catch(() => null)
    .then((up) => {
      if (!mediaStillGoesTo(code, "file")) return;
      if (up) { clearDraftIfSameChat(code, draftSnapshot); setSendStatus("", ""); return pushMessage({ file: up.url, fileName: file.name, fileSize: file.size, text: caption }, undefined, undefined, draftSnapshot); }
      if (file.size > 700000) { showToast("That file is too large to send here (max ~700KB until cloud storage is switched on)."); return; }
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          // Reading the file is asynchronous too — same guard, same reason.
          if (!mediaStillGoesTo(code, "file")) { resolve(); return; }
          clearDraftIfSameChat(code, draftSnapshot); setSendStatus("", "");
          resolve(pushMessage({ file: reader.result, fileName: file.name, fileSize: file.size, text: caption }, undefined, undefined, draftSnapshot));
        };
        reader.onerror = () => reject(new Error("Couldn't read that file — try again."));
        reader.readAsDataURL(file);
      });
    })
    .catch((e) => { showToast((e && e.message) || "Couldn't send that file — try again."); })
    .finally(() => { mediaUploadsInFlight--; if (!mediaUploadsInFlight) setSendStatus("", ""); });
}
// v103-r2: videos finally get their own lane (50 MB cloud upload, playable in
// the bubble). Before this they were pushed down the raw "file" kind, where
// Cloudinary's 10 MB free-plan ceiling made nearly any phone video fail.
// There is deliberately NO inline fallback — a decent video never fits in a
// ~700KB database row, and stuffing base64 into RTDB would burn the allowance.
function sendVideoFile(file, caption) {
  const code = activeChatCode;
  const draftSnapshot = captureDraftSnapshot(code);
  mediaUploadsInFlight++;
  setSendStatus("sending", "Uploading " + file.name + "\u2026 0%");
  return uploadToCloud(file, "video", file.name, (pct) => setSendStatus("sending", "Uploading " + file.name + "\u2026 " + pct + "%")).catch(() => null)
    .then((up) => {
      if (!mediaStillGoesTo(code, "video")) return;
      if (up) { clearDraftIfSameChat(code, draftSnapshot); setSendStatus("", ""); return pushMessage({ video: up.url, fileName: file.name, fileSize: file.size, text: caption }, undefined, undefined, draftSnapshot); }
      showToast("Videos need cloud storage, which isn't reachable right now. If you just deployed, ask the owner to create the bc_video preset (see CLOUDINARY-UPLOAD-PRESETS.md).");
    })
    .catch((e) => { showToast((e && e.message) || "Couldn't send that video — try again."); })
    .finally(() => { mediaUploadsInFlight--; if (!mediaUploadsInFlight) setSendStatus("", ""); });
}
imageInput.addEventListener("change", () => {
  const file = imageInput.files && imageInput.files[0];
  const caption = draftInput.value.trim();
  imageInput.value = "";
  if (!file || !activeChatCode) return;
  if (!file.type.startsWith("image/")) { showToast("Please choose an image file."); return; }
  sendImageFile(file, caption);
});

// Any non-image file (PDFs, docs, etc). We read it as-is and keep the
// original filename string untouched — JS strings, Firebase, and HTML
// attributes are all UTF-8/UTF-16 native, so no manual percent-encoding
// is needed (that's what was corrupting non-Latin filenames before).
fileInput.addEventListener("change", () => {
  const file = fileInput.files && fileInput.files[0];
  const caption = draftInput.value.trim();
  fileInput.value = "";
  if (!file || !activeChatCode) return;

  if (file.type.startsWith("image/")) { sendImageFile(file, caption); return; }
  if (file.type.startsWith("video/")) { sendVideoFile(file, caption); return; }
  sendGenericFile(file, caption);
});

window.__appLockBootCallback = init;
if (isAppLockEnabled()) {
  screenSplash.classList.add("hidden");
  attemptAppUnlock(init);
} else {
  init();
}

if ("serviceWorker" in navigator) {
  // Auto-apply a NEW service worker exactly once. When an updated sw.js takes
  // control we reload so the fix (the navigation/offline handling that stops the
  // raw-source flash) actually runs, instead of the user being stuck on the old
  // worker. The guards make this fire at most ONCE per page and only on a genuine
  // update (a new controller that REPLACES an old one — never on first install),
  // so it can never loop.
  try {
    let swDidReload = false;
    // The controller this page started with. A real controllerchange event has no
    // newController/oldController properties (that pair is not in the event's interface), so
    // the old early-return skipped the reload exactly when an update needed it. Comparing the
    // controller we knew about with the one now in charge does the same job honestly.
    let knownController = navigator.serviceWorker.controller || null;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (swDidReload) return;
      const current = navigator.serviceWorker.controller || null;
      if (!knownController) { knownController = current; return; }   // first install: adopt it, nothing to replace
      if (current === knownController) return;
      knownController = current;
      swDidReload = true;
      setTimeout(() => { try { window.location.reload(); } catch (_) {} }, 0);
    });
  } catch (_) {}
  window.addEventListener("load", () => {
    // updateViaCache:"none" forces the browser to check the NETWORK for the latest
    // sw.js (never a stale HTTP-cached copy), so an sw.js-only fix reaches devices.
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  });
}

// Keep the composer above Android/iOS software keyboards when Visual Viewport is available.
(function setupVisualViewport() {
  if (!window.visualViewport) return;
  let lastKeyboard = 0;
  const typingInField = (target) => {
    const el = target || document.activeElement;
    return !!el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !/^(checkbox|radio|file|button|submit|range|color)$/i.test(el.type)) || el.isContentEditable);
  };
  const update = () => {
    const vv = window.visualViewport;
    // innerHeight vs. visual-viewport height differ for two reasons: a software
    // keyboard (what we want to compensate for) or the page being zoomed /
    // pinched (what we must NOT compensate for — it used to lift the composer
    // into the middle of the screen with messages showing underneath). Only
    // count it as a keyboard while a text field is focused and the page isn't
    // zoomed in.
    const zoomed = vv.scale > 1.02;
    const keyboard = (!typingInField() || zoomed) ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty("--keyboard-offset", keyboard + "px");
    document.documentElement.style.setProperty("--visual-viewport-height", vv.height + "px");
    // The visible area just resized (keyboard opening/closing) — without
    // this, the message list keeps its old scroll position, which now
    // shows as a blank gap where the reserved composer space used to be
    // safely off-screen below the fold.
    if (keyboard !== lastKeyboard && messagesEl) {
      requestAnimationFrame(() => { messagesEl.scrollTop = messagesEl.scrollHeight; });
    }
    lastKeyboard = keyboard;
  };
  window.visualViewport.addEventListener("resize", update);
  window.visualViewport.addEventListener("scroll", update);
  window.addEventListener("resize", update);
  // v102: rotating the phone recalculates — Android relayouts viewport after a
  // beat, so check twice and never carry a stale keyboard offset into the new
  // orientation (stale offsets were the "composer floats mid-screen" family).
  window.addEventListener("orientationchange", () => { lastKeyboard = 0; setTimeout(update, 200); setTimeout(update, 600); });
  document.addEventListener("focusin", () => setTimeout(update, 50));
  // v108c (BUG-002): the moment a text field loses focus, drop the offset right
  // away instead of waiting for focusout's timer plus the browser's resize
  // round-trip — a stale --keyboard-offset was the "bottom of the screen stays
  // wrong after I close the keyboard" family. Focus moving straight to another
  // field keeps it, and a pinch-zoom is not a keyboard (update() decides that).
  document.addEventListener("focusout", (event) => {
    if (typingInField(event && event.relatedTarget)) return;
    const vv = window.visualViewport;
    if (vv && vv.scale > 1.02) return;
    lastKeyboard = 0;
    document.documentElement.style.setProperty("--keyboard-offset", "0px");
    setTimeout(update, 50);
  });
  update();
})();

// ---------- v102 · offline → reconnect state ----------
// One calm pill: offline shows immediately (and on load if starting offline);
// coming back flips it to "Back online" for ~2 s and it slides away. It never
// blocks input and never pretends to a deeper health check — the send/receive
// queues already handle the actual reconnect, this just says it out loud.
(function setupOfflineBanner() {
  const banner = el("app-offline-banner"), txt = el("app-offline-text");
  if (!banner || !txt) return;
  let backTimer = null;
  const OFFLINE_TEXT = "You're offline — new messages will arrive when your connection returns. Anything you send waits and goes by itself.";
  const BACK_TEXT = "Back online — messages will catch up now.";
  const showOffline = () => {
    clearTimeout(backTimer);
    txt.textContent = OFFLINE_TEXT;
    banner.classList.remove("is-back");
    banner.hidden = false;
  };
  const showBack = () => {
    txt.textContent = BACK_TEXT;
    banner.classList.add("is-back");
    backTimer = setTimeout(() => { banner.hidden = true; banner.classList.remove("is-back"); }, 2200);
  };
  window.addEventListener("online", showBack);
  window.addEventListener("offline", showOffline);
  if (navigator.onLine === false) showOffline();
})();

// ---------- v58e · mobile: long-press a message to copy it ----------
// A whole-message copy (not a word-selection grab), the same way most chat apps do it.
// Fires ~420ms after a still touch on a bubble; any drag cancels it so scrolling is
// unaffected. Desktop (mouse) is left exactly as it was.
(function longPressCopy() {
  const list = document.getElementById("messages");
  if (!list) return;
  let timer = null, sx = 0, sy = 0, fired = false, swallow = false, swallowTimer = null;

  function feedback(ok) {
    if (ok) { if (window.BetaNotify && BetaNotify.buzz) BetaNotify.buzz([12]); showToast("Copied", "success"); }
    else showToast("Couldn't copy", "error");
  }
  function copyText(text) {
    const ok = () => feedback(true);
    const fail = () => feedback(false);
    const fallback = (t) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.focus(); ta.select();
        const good = document.execCommand("copy"); ta.remove(); good ? ok() : fail();
      } catch (e) { fail(); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok).catch(() => fallback(text));
    else fallback(text);
  }
  function messageText(e) {
    const row = e.target && e.target.closest ? e.target.closest(".msg-row") : null;
    if (!row) return null;
    const bubble = row.querySelector(".msg-bubble");
    if (!bubble) return null;
    const node = bubble.querySelector(".msg-text") || bubble.querySelector(".msg-caption");
    return ((node ? node.innerText : "") || "").trim() || null;
  }
  const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };

  list.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;          // leave desktop behaviour untouched
    const text = messageText(e);
    if (!text) return;
    sx = e.clientX; sy = e.clientY; fired = false;
    cancel();
    timer = setTimeout(() => {
      timer = null; fired = true;
      copyText(text);
      swallow = true;                                // swallow the synthetic click right after the hold
      clearTimeout(swallowTimer); swallowTimer = setTimeout(() => { swallow = false; }, 400);
    }, 420);
  });
  list.addEventListener("pointermove", (e) => {
    if (!timer) return;
    if (Math.abs(e.clientX - sx) > 12 || Math.abs(e.clientY - sy) > 12) cancel();   // it's a scroll, not a press
  });
  list.addEventListener("pointerup", cancel);
  list.addEventListener("pointercancel", cancel);
  list.addEventListener("pointerout", cancel);
  list.addEventListener("contextmenu", (e) => { if (fired) { fired = false; e.preventDefault(); } });
  list.addEventListener("click", (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
})();
