// native-config.js — Android/iOS shell only (Capacitor).
//
// On the web, js/config.js derives the API base from the hostname:
//   *.pages.dev    → "/api"
//   anything else  → "/.netlify/functions"
//
// Inside the packaged app the page is served from https://localhost, where neither
// branch is right — there is no proxy on the device. This file pins the absolute
// functions host. js/config.js only fills apiBase when it is still empty, so the
// value set here wins. It MUST load before js/config.js.
//
// The functions host sends no CORS headers, so capacitor.config.json enables the
// CapacitorHttp plugin: fetch/XHR go through the native HTTP client and CORS never
// applies. Nothing to do here — that switch lives in the config.
//
// This file is not referenced by the web index.html; the release workflow injects
// the <script> tag into the packaged copy only.

window.BC_CONFIG = window.BC_CONFIG || {};
window.BC_CONFIG.apiBase = "https://betachat.pages.dev/api";
window.BC_CONFIG.pushEnabled = false;
