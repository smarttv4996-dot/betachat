// ---------- BetaChat — 7-day message sparkline (Owner → Overview) ----------
//
// The app already counts every message into stats/daily/<day>/messages, and the
// Owner dashboard showed only "messages today". This module turns the same data into
// the last seven days as small bars.
//
// Day keys are the LOCAL day ("2026-10-03"), matching what the app now writes. The
// writer used to use the UTC day (toISOString), which in Dhaka rolled the counter
// over at 6am — see localDayKey() in js/app.js. If old UTC keys exist they simply
// read as a day with a smaller number; nothing breaks.
//
// Nothing here touches the DOM or Firebase: series() is plain data → plain data, and
// render() is data → HTML string, so both can be tested without a browser.

(function () {
  "use strict";

  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function pad(n) { return String(n).length < 2 ? "0" + n : String(n); }

  // The key a message written right now belongs to — local time, not UTC.
  function dayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function countFor(daily, key) {
    var rec = daily && daily[key];
    var n = rec && typeof rec === "object" ? Number(rec.messages) : NaN;
    if (!isFinite(n) || n < 0) return 0;
    return Math.floor(n);
  }

  // Oldest → newest, always exactly `days` entries (missing days are 0).
  function series(daily, now, days) {
    days = days || 7;
    now = now || new Date();
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      out.push({
        key: dayKey(d),
        label: WEEKDAYS[d.getDay()],
        count: countFor(daily, dayKey(d)),
        isToday: i === 0
      });
    }
    return out;
  }

  function total(entries) {
    return (entries || []).reduce(function (sum, e) { return sum + (e.count || 0); }, 0);
  }

  function todayCount(entries) {
    var e = (entries || [])[(entries || []).length - 1];
    return e ? e.count : 0;
  }

  // Bars, scaled to the busiest day. A day with any messages never renders as a
  // hairline; a week with nothing still renders as a row of low stubs, so the card
  // reads as "a quiet week" rather than "broken".
  function render(entries) {
    entries = entries || [];
    var max = entries.reduce(function (m, e) { return Math.max(m, e.count || 0); }, 0);
    return entries.map(function (e) {
      var pct = max > 0 ? Math.round((e.count / max) * 100) : 0;
      if (e.count > 0 && pct < 12) pct = 12;
      if (pct < 6) pct = 6;
      var label = e.label + " · " + e.count + (e.count === 1 ? " message" : " messages") + (e.isToday ? " (today)" : "");
      return '<span class="owner-spark-bar' + (e.isToday ? " is-today" : "") + '" style="--h:' + pct + '%" ' +
        'data-count="' + e.count + '" title="' + label + '" aria-hidden="true"></span>';
    }).join("");
  }

  function caption(entries) {
    var n = total(entries);
    if (!n) return "Last 7 days · no messages yet";
    return "Last 7 days · " + n + (n === 1 ? " message" : " messages");
  }

  // What a screen reader hears instead of the bars.
  function ariaLabel(entries) {
    var parts = (entries || []).map(function (e) { return e.label + " " + e.count; });
    return "Messages over the last 7 days: " + parts.join(", ") + ".";
  }

  window.BetaSpark = {
    dayKey: dayKey,
    series: series,
    total: total,
    todayCount: todayCount,
    render: render,
    caption: caption,
    ariaLabel: ariaLabel
  };
})();
