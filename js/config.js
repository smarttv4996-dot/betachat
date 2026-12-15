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

// ---------- App Check (off until a site key is pasted below) ----------
// App Check makes Firebase verify that a request came from this real app and not
// from a script that copied the public config above. The reCAPTCHA v3 site key is
// not a secret, but it must be registered for the exact origins the app runs on.
//
// Left empty on purpose: with no key, behaviour is identical to before. The flow is
//   1. create a reCAPTCHA v3 site key for betachat.pages.dev (+ localhost)
//   2. paste it here and deploy
//   3. confirm the Firebase console shows VERIFIED requests
//   4. only then press "Enforce" for Realtime Database
// Enforcing before step 2-3 rejects every read and write, so the order matters.
const APP_CHECK_SITE_KEY = "6LeBWEguAAAAABfWueqOkVH1PvcQbVinizg-LU82";
const APP_CHECK_DEBUG_TOKEN = false; // localhost testing only

if (APP_CHECK_SITE_KEY && typeof firebase.appCheck === "function") {
  if (APP_CHECK_DEBUG_TOKEN) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  // true = refresh the token before it expires, so long-lived tabs keep working.
  firebase.appCheck().activate(APP_CHECK_SITE_KEY, true);
}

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
