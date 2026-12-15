// ---------- BetaChat — message sounds + vibration ----------
//
// A new message used to be silent: if the app was open in the background there was
// no way to notice it. This module adds a soft two-tone chime (one shape for a
// message arriving, another for one you just sent) and a short vibration, and
// decides *when* they should happen:
//
//   • a chat you muted stays silent for other people's messages (the mute switch
//     already in the chat settings panel);
//   • your own message still gets the quiet "sent" tick even in a muted chat —
//     the mute is about being alerted, not about your own actions;
//   • the first snapshot of a chat is never a new message, so opening the app
//     does not play a burst of sounds;
//   • inside the Android/iOS shell (Capacitor) the native layer owns alerts —
//     the web layer stays quiet so nothing plays twice.
//
// The tone is generated with the Web Audio API, so there is no sound file to
// ship, download or fail to load. Everything here fails quietly: browsers that
// block audio until the first tap, and phones without a vibrator, must not throw.

(function () {
  "use strict";

  var STORAGE_KEY = "betachat-sound";

  // ---------- the switch (chat settings panel → "Sounds & vibration") ----------
  function soundOn() {
    try { return localStorage.getItem(STORAGE_KEY) !== "off"; } catch (e) { return true; }
  }
  function setSoundOn(on) {
    try { localStorage.setItem(STORAGE_KEY, on ? "on" : "off"); } catch (e) { /* private mode */ }
    return !!on;
  }

  // ---------- the decision (pure — no Firebase, no browser, easy to test) ----------
  // prev / next are two snapshots of one chat's group record; the answer is what the
  // person looking at the screen should experience.
  //   null      → nothing at all
  //   "send"    → my own message just landed (quiet tick, no vibration)
  //   "receive" → someone else wrote in a chat that is not muted
  function messageEvent(prev, next, opts) {
    opts = opts || {};
    if (!prev || !next) return null;                     // first snapshot: not "new"
    var was = Number(prev.lastActivity || 0);
    var now = Number(next.lastActivity || 0);
    if (!(now > was)) return null;                       // no new activity
    var sender = next.lastSender;
    if (!sender) return null;                            // nothing to announce
    if (opts.me && sender === opts.me) return "send";    // my own message: always my tick
    if (opts.muted) return null;                         // muted chat: no alert for others
    return "receive";
  }

  // ---------- the tone ----------
  var audioCtx = null;
  function context() {
    if (audioCtx) return audioCtx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { audioCtx = new AC(); } catch (e) { audioCtx = null; }
    return audioCtx;
  }

  function tone(ac, freq, at, dur, peak) {
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, at);
    // a real envelope, not a click: quick fade in, longer fade out
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
    return osc;
  }

  // Per-theme "sent" blips. Each theme plays its own short two-note motif so sending a
  // message sounds different depending on which theme is active (the festive/birthday
  // skin from data-skin, else the base dark/light). Notes are [frequency,
  // offset-seconds-from-t0] pairs played with the shared tone() envelope. The incoming
  // ("receive") chime stays the same everywhere.
  var THEME_TONES = {
    dark:                 [[659.25, 0.000], [987.77, 0.075]],
    light:                [[523.25, 0.000], [783.99, 0.075]],
    birthday:             [[880.00, 0.000], [1174.66, 0.055]],
    eid:                  [[493.88, 0.000], [739.99, 0.085]],
    "eid-adha":           [[587.33, 0.000], [880.00, 0.085]],
    "independence-day":   [[440.00, 0.000], [659.25, 0.085]],
    "language-day":       [[523.25, 0.000], [659.25, 0.070]],
    love:                 [[698.46, 0.000], [987.77, 0.085]],
    "pohela-boishakh":    [[587.33, 0.000], [932.33, 0.095]],
    "pohela-falgun":      [[554.37, 0.000], [880.00, 0.085]],
    "victory-day":        [[392.00, 0.000], [587.33, 0.095]],
    winter:               [[622.25, 0.000], [932.33, 0.085]],
    neon:                 [[987.77, 0.000], [1318.51, 0.050]],
    glass:                [[587.33, 0.000], [711.00, 0.055]],
    midnight:             [[493.88, 0.000], [987.77, 0.100]]
  };

  // Which theme's send-sound to play: the active skin if one is on, else the base
  // dark/light. Read live from <html> so it always matches the current theme.
  function activeThemeKey() {
    var root = (typeof document !== "undefined" && document.documentElement) || null;
    if (root) {
      var skin = root.getAttribute("data-skin");
      if (skin && THEME_TONES[skin]) return skin;
      if (root.getAttribute("data-theme") === "light") return "light";
    }
    return "dark";
  }

  // "send" plays the active theme's motif (THEME_TONES); "receive" is a universal
  // falling chime (you have something to read).
  function chime(kind) {
    if (!soundOn()) return false;
    var ac = context();
    if (!ac) return false;
    try {
      if (ac.state === "suspended" && ac.resume) ac.resume();
      var t0 = ac.currentTime + 0.01;
      if (kind === "send") {
        var notes = THEME_TONES[activeThemeKey()] || THEME_TONES.dark;
        for (var i = 0; i < notes.length; i++) {
          tone(ac, notes[i][0], t0 + notes[i][1], 0.13, 0.05);
        }
      } else {
        tone(ac, 880.0, t0, 0.10, 0.06);                 // A5
        tone(ac, 587.33, t0 + 0.11, 0.19, 0.055);        // D5
      }
      return true;
    } catch (e) {
      return false;                                      // autoplay-blocked etc. — stay quiet
    }
  }

  // ---------- the buzz ----------
  function buzz(pattern) {
    if (!soundOn()) return false;
    if (!navigator || typeof navigator.vibrate !== "function") return false;
    try {
      navigator.vibrate(pattern || [14, 70, 14]);
      return true;
    } catch (e) {
      return false;                                      // no vibration motor, no problem
    }
  }

  // ---------- one call for the app ----------
  // Plays the right tone (and buzzes for an arrival). Returns the event it acted on,
  // or null — the same value messageEvent() would return.
  function announce(prev, next, opts) {
    var what = messageEvent(prev, next, opts);
    if (what === "receive") { chime("receive"); buzz(); }
    else if (what === "send") { chime("send"); buzz([10]); }   // a soft tick, so send feels as tactile as receive
    return what;
  }

  window.BetaNotify = {
    soundOn: soundOn,
    setSoundOn: setSoundOn,
    messageEvent: messageEvent,
    chime: chime,
    buzz: buzz,
    announce: announce
  };
})();
