// 1. Go to https://console.firebase.google.com and create a free project.
// 2. Inside the project, click "Add app" -> Web (</>) and register it.
// 3. Firebase will show you a config object like the one below. Copy yours in here.
// 4. In the left menu go to Build -> Realtime Database -> Create Database (start in test mode).
// 5. Save this file, then re-zip the folder and re-upload to Netlify.

const firebaseConfig = {
  apiKey: "AIzaSyBKzfgBE5nOaGT2w_GjlvJBq8hqLNERwlo",
  authDomain: "betachat-v2.firebaseapp.com",
  databaseURL: "https://betachat-v2-default-rtdb.firebaseio.com",
  projectId: "betachat-v2",
  storageBucket: "betachat-v2.firebasestorage.app",
  messagingSenderId: "105097045462",
  appId: "1:105097045462:web:af935a4075043edc127077",
  measurementId: "G-ZYHG6XZTX2"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// ---------- Server API base (host-agnostic) ----------
// Every serverless call goes through bcApiUrl(): media signing/deleting, account
// setup, owner tools, broadcasts, notifications, AI replies and link previews.
// No other file may hard-code a function path.
//
//   Netlify           → functions are served at /.netlify/functions (unchanged)
//   Cloudflare Pages  → Pages Functions are served at /api (functions/api/*)
//
// The value is public configuration, never a secret. Set apiBase when the site
// runs somewhere else (for example a custom domain during a migration):
//     window.BC_CONFIG = { apiBase: "https://example.com/api" };
// …declared before this file loads.
window.BC_CONFIG = window.BC_CONFIG || {};
(function () {
  const host = (typeof location !== "undefined" && location.hostname) || "";
  let base = String(window.BC_CONFIG.apiBase || "").trim();
  if (!base) base = /(^|\.)pages\.dev$/i.test(host) ? "/api" : "/.netlify/functions";
  base = base.replace(/\/+$/, "");
  window.BC_CONFIG.apiBase = base;
  window.bcApiUrl = function (name) {
    return base + "/" + String(name).replace(/^\/+/, "");
  };
})();
