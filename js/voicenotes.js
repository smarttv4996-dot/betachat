// ---------- BetaChat — 🎤 voice notes ----------
//
// Hold-free recording: tap the mic, talk, send. The clip is stored the same way a photo
// is — inline in the message (a data URL) when cloud storage is switched off, or in the
// cloud with a URL in the message when the Netlify functions are configured. Nothing new
// is required in the database beyond the two fields the rules already allow for this.
//
// This module owns everything that can be decided without a microphone, so the parts that
// matter (how long a clip may be, whether it will fit, what gets written to the database,
// what the bubble looks like) are testable on their own. js/app.js owns the recording UI.
//
// The one number that matters: MAX_DATA_URL. The rules allow a message media field of
// 800,000 characters; the client refuses above 700,000 so a person gets a friendly sentence
// instead of a permission error they cannot act on. A recording at 32 kbps lands around
// 4 KB per second, so a full minute is roughly 320,000 characters — comfortably inside.

(function () {
  "use strict";

  var MAX_MS = 60000;              // one minute per voice note
  var MAX_DATA_URL = 700000;       // must stay below the 800,000 the rules allow
  var MIN_MS = 600;                // shorter than this is a mis-tap, not a message
  var BITS_PER_SECOND = 32000;     // speech-quality opus: ~4 KB/s
  
  function pickMime(Recorder, isSupported) {
    var candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4", "audio/mpeg"];
    if (typeof isSupported === "function") {
      for (var i = 0; i < candidates.length; i++) if (isSupported(candidates[i])) return candidates[i];
      return "";
    }
    return candidates[0];
  }

  // "0:07", "1:02"
  function formatDuration(ms) {
    var n = Number(ms);
    var total = isFinite(n) ? Math.max(0, Math.round(n / 1000)) : 0;
    var mm = Math.floor(total / 60);
    var ss = total % 60;
    return mm + ":" + (ss < 10 ? "0" : "") + ss;
  }

  // How much of the cap a clip uses, and whether it will go.
  function fits(dataUrl, max) {
    var limit = max || MAX_DATA_URL;
    var size = typeof dataUrl === "string" ? dataUrl.length : 0;
    return { ok: size > 0 && size <= limit, size: size, limit: limit };
  }

  function tooLongMessage() {
    return "That recording is too long to send — try one under a minute.";
  }

  // The exact object written to messages/{chat}/{id}. `text` is "" on purpose: the rules
  // require a text child to exist, and the chat list falls back to the 🎤 preview.
  function messageFor(input) {
    input = input || {};
    var ms = Math.max(0, Math.min(MAX_MS, Math.round(Number(input.ms) || 0)));
    var msg = { text: "", audioMs: ms };
    if (input.url) msg.audio = String(input.url);        // cloud
    else msg.audio = String(input.dataUrl || "");        // inline
    return msg;
  }

  function previewFor(m) {
    if (m && m.audio) return "🎤 Voice message" + (m.audioMs ? " · " + formatDuration(m.audioMs) : "");
    return "";
  }

  // <audio> needs a source it can actually play. A recorded webm/opus data URL plays in
  // Chrome/Firefox/Edge; Safari records mp4/aac. If the blob type is one this browser
  // cannot play, the bubble still shows — with a download link instead of a dead player.
  function audioHtml(m) {
    var raw = String((m && m.audio) || "");
    var safe = raw.replace(/[<>"']/g, "");               // never let a URL break out of the attribute
    var ok = /^data:audio\/[^,]+;base64,/i.test(safe) || /^https:\/\/[^"'\s]+$/i.test(safe);
    if (!ok) return '<div class="msg-audio-broken">🎤 Voice message unavailable</div>';
    return '<button type="button" class="msg-audio" data-audio-src="' + safe + '" data-audio-ms="' + (Number(m.audioMs) || 0) + '" ' +
      'aria-label="Play voice message">' +
      '<span class="msg-audio-play" aria-hidden="true">▶</span>' +
      '<span class="msg-audio-track"><span class="msg-audio-fill"></span></span>' +
      '<span class="msg-audio-time">' + formatDuration(m.audioMs) + "</span>" +
    "</button>";
  }

  window.BetaVoice = {
    MAX_MS: MAX_MS,
    MIN_MS: MIN_MS,
    MAX_DATA_URL: MAX_DATA_URL,
    BITS_PER_SECOND: BITS_PER_SECOND,
    pickMime: pickMime,
    formatDuration: formatDuration,
    fits: fits,
    tooLongMessage: tooLongMessage,
    messageFor: messageFor,
    previewFor: previewFor,
    audioHtml: audioHtml
  };
})();
