// ---------- BetaChat — "birthdays this week" card (chat list) ----------
//
// The birthday theme already knows whose birthday it is: profiles/<key>/birthday is
// "MM-DD", and the whole profiles node is already loaded into the client (the rules
// let any signed-in member read it), so this card needs no extra reads and no rules
// change at all.
//
// It answers one question at a glance: who is coming up in the next seven days —
// "🎂 This week · Rafiul Tue · Nusrat Fri". Tap a name to open that person's profile.
//
// Data in, HTML out; no DOM and no Firebase, so it is testable on its own.

(function () {
  "use strict";

  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MD = /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;

  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  function parseMD(md) {
    if (typeof md !== "string" || !MD.test(md)) return null;   // same shape the profile editor writes
    return { m: Number(md.slice(0, 2)), d: Number(md.slice(3)) };
  }

  // { list: [{key, name, md, daysAway, label}], extra: n }
  // days: how far ahead to look (7 = today + the next six days)
  // max:  how many names to show before "+N more"
  function upcoming(profiles, now, opts) {
    opts = opts || {};
    var days = opts.days || 7;
    var max = opts.max || 6;
    var today = startOfDay(now || new Date());
    var found = [];

    Object.keys(profiles || {}).forEach(function (key) {
      var p = profiles[key];
      if (!p || typeof p !== "object") return;
      var name = typeof p.name === "string" ? p.name.trim() : "";
      if (!name) return;
      var md = parseMD(p.birthday);
      if (!md) return;

      // This year's date — Date() rolls 29 Feb onto 1 Mar in a non-leap year, which
      // is what people expect for a leap-day birthday.
      var when = new Date(today.getFullYear(), md.m - 1, md.d);
      if (when < today) when = new Date(today.getFullYear() + 1, md.m - 1, md.d);
      var away = Math.round((startOfDay(when) - today) / 864e5);
      if (away >= days) return;

      found.push({
        key: key,
        name: name,
        md: p.birthday,
        daysAway: away,
        label: away === 0 ? "today" : away === 1 ? "tomorrow" : WEEKDAYS[when.getDay()]
      });
    });

    found.sort(function (a, b) {
      return a.daysAway - b.daysAway || a.name.localeCompare(b.name);
    });

    return { list: found.slice(0, max), extra: Math.max(0, found.length - max) };
  }

  function cardHtml(result) {
    var list = (result && result.list) || [];
    if (!list.length) return "";
    var names = list.map(function (p) {
      return '<button type="button" class="birthday-week-name" data-bday-key="' + esc(p.key) + '" ' +
        'title="' + esc(p.name + " · " + p.label) + '">' + esc(p.name) +
        ' <em>' + esc(p.label) + "</em></button>";
    }).join("");
    var more = result.extra ? '<span class="birthday-week-more">+' + result.extra + " more</span>" : "";
    return '<span class="birthday-week-title">🎂 This week</span>' +
      '<span class="birthday-week-names">' + names + more + "</span>";
  }

  // "Rafiul (Tue), Nusrat (Fri)" — for a toast, a test, or a screen reader.
  function summary(result) {
    return ((result && result.list) || []).map(function (p) {
      return p.name + " (" + p.label + ")";
    }).join(", ");
  }

  window.BetaBdays = {
    parseMD: parseMD,
    upcoming: upcoming,
    cardHtml: cardHtml,
    summary: summary
  };
})();
