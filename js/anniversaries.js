// ---------- BetaChat — "N years on BetaChat" ----------
//
// Idea #9 from FEATURE-IDEAS.md. Nobody had to store a join date for this: Firebase Auth
// has kept one since the account was created (user.metadata.creationTime), so the app can
// celebrate the day each person joined without a single new database field — no rules
// change, nothing to publish.
//
// What this module owns is the date arithmetic, kept pure so it can be tested directly:
//   celebrationFor(creationTime, now) → null, or { years, title, body }
//
// The rules it follows:
//   · the anniversary is the same month+day, every year after the first;
//   · the day you joined is NOT an anniversary (0 years) — nothing is shown then;
//   · someone who joined on 29 February celebrates on 1 March in a normal year (the same
//     call the birthdays card makes for a leap-day birthday);
//   · a future or unreadable creation date is treated as "no celebration" rather than
//     guessing — this must never invent a milestone.

(function () {
  "use strict";

  var WORDS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

  function yearsWord(n) {
    if (n >= 1 && n < WORDS.length) return WORDS[n];
    return String(n);
  }

  function parseCreation(creationTime) {
    if (creationTime === null || creationTime === undefined) return null;
    var d = creationTime instanceof Date ? creationTime : new Date(creationTime);
    if (!d || isNaN(d.getTime())) return null;
    // a join date in the future is nonsense (clock skew, a bad payload) — treat as none
    if (d.getTime() > Date.now() + 864e5) return null;
    return d;
  }

  // Same month+day, at least one full year later.
  function anniversaryFor(creation, now) {
    if (!creation) return null;
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var joined = new Date(creation.getFullYear(), creation.getMonth(), creation.getDate());

    // 29 Feb joiners: celebrate 1 Mar in a year that has no 29 Feb.
    var month = creation.getMonth();
    var day = creation.getDate();
    if (month === 1 && day === 29) {
      var feb29 = new Date(today.getFullYear(), 1, 29);
      var isLeap = feb29.getMonth() === 1;                       // Date rolls a non-leap 29 Feb to 1 Mar
      if (!isLeap) { month = 2; day = 1; }
    }

    var thisYear = new Date(today.getFullYear(), month, day);
    if (thisYear.getTime() !== today.getTime()) return null;     // not today
    var years = today.getFullYear() - joined.getFullYear();
    if (years < 1) return null;                                  // the day you joined is not a milestone
    return years;
  }

  function celebrationFor(creationTime, now) {
    var creation = parseCreation(creationTime);
    if (!creation) return null;
    var years = anniversaryFor(creation, now || new Date());
    if (years === null) return null;
    var word = yearsWord(years);
    var tail = years === 1 ? word + " year" : word + " years";
    return {
      years: years,
      title: "🎉 " + tail + " on BetaChat",
      body: "You joined on this day in " + creation.getFullYear() + " — thanks for being here.",
      toast: years === 1 ? "🎉 One year on BetaChat!" : "🎉 " + years + " years on BetaChat!",
    };
  }

  // Once per anniversary per device: the key is per-year, so next year's celebration
  // is not suppressed by this year's.
  function storageKey(creationTime, years) {
    var creation = parseCreation(creationTime);
    var stamp = creation ? creation.getFullYear() + "-" + creation.getMonth() + "-" + creation.getDate() : "unknown";
    return "betachat-anni-" + stamp + "-" + years;
  }

  function alreadyCelebrated(storage, key) {
    try { return !!(storage && storage.getItem(key)); } catch (e) { return true; }   // unreadable storage: stay quiet
  }

  function markCelebrated(storage, key) {
    try { if (storage) storage.setItem(key, "1"); } catch (e) { /* private mode — it just shows again */ }
  }

  window.BetaAnniversary = {
    celebrationFor: celebrationFor,
    anniversaryFor: anniversaryFor,
    yearsWord: yearsWord,
    storageKey: storageKey,
    alreadyCelebrated: alreadyCelebrated,
    markCelebrated: markCelebrated
  };
})();
