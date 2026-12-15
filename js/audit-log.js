// ---------- BetaChat — Owner audit log (presentation + payload) ----------
//
// One entry per owner action, stored in auditLog/ (owner-only, per the rules) and
// rendered as a timeline:
//
//   Oct 02 20:12
//   OWNER
//   Broadcast sent
//   Target: All users
//
// This module owns three things so they can be tested without Firebase:
//   entry()          → the exact object pushed to the database
//   renderEntries()  → the HTML for the card in Administration
//   toPlainText()    → the same log as text, for Copy log / paste into a report
//
// Older rows written before this module existed have {action, detail, ts} only —
// they still render (detail becomes the single line, category is inferred from
// the action text), so nothing in the existing log is lost.

(function () {
  "use strict";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // Filter chips, in the order they appear above the log.
  var CATEGORIES = [
    { id: "all", label: "All" },
    { id: "communications", label: "📣 Communications" },
    { id: "appearance", label: "🎨 Appearance" },
    { id: "storage", label: "🗄️ Storage" },
    { id: "administration", label: "🛡️ Admins" },
    { id: "bot", label: "🤖 AI bot" },
    { id: "system", label: "⚙️ System" }
  ];

  // For rows with no stored category (written before this module, or by a server
  // job): infer one from the action title. Order matters — first match wins.
  var HINTS = [
    [/broadcast|announcement|notice/, "communications"],
    [/birthday|festive|skin|theme/, "appearance"],
    [/photo|storag|story|stories|clean|migrat/, "storage"],
    [/admin|verif|block|hidden|owner|promot|demot/, "administration"],
    [/bot|persona|ai\b/, "bot"]
  ];

  function categoryOf(row) {
    if (row && typeof row.category === "string" && row.category) return row.category;
    var a = String((row && row.action) || "").toLowerCase();
    for (var i = 0; i < HINTS.length; i++) if (HINTS[i][0].test(a)) return HINTS[i][1];
    return "system";
  }

  // "Oct 02 20:12"
  function stamp(ts) {
    var d = new Date(Number(ts) || Date.now());
    var dd = String(d.getDate());
    if (dd.length < 2) dd = "0" + dd;
    var hh = String(d.getHours()); if (hh.length < 2) hh = "0" + hh;
    var mm = String(d.getMinutes()); if (mm.length < 2) mm = "0" + mm;
    return MONTHS[d.getMonth()] + " " + dd + " " + hh + ":" + mm;
  }

  function roleLabel(row) {
    var r = String((row && row.actorRole) || "owner").toLowerCase();
    if (r === "system") return "SYSTEM";
    if (r === "admin") return "ADMIN";
    return "OWNER";
  }

  // "Target: All users" lines — from meta (new rows) or the old detail string.
  function detailLines(row) {
    var out = [];
    var meta = row && row.meta;
    if (meta && typeof meta === "object") {
      Object.keys(meta).forEach(function (k) {
        var v = meta[k];
        if (v === null || v === undefined || v === "") return;
        out.push(k + ": " + v);
      });
    }
    if (!out.length && row && typeof row.detail === "string" && row.detail.trim()) out.push(row.detail.trim());
    return out;
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // ---------- the object that actually gets written ----------
  function entry(input) {
    input = input || {};
    var row = {
      // every field here is capped by the database rules as well; the client must never be
      // the looser of the two, because a value the rules refuse fails the whole write
      actor: String(input.actor || "").slice(0, 60),
      actorName: String(input.actorName || input.actor || "Owner").slice(0, 40),
      actorRole: input.actorRole === "admin" || input.actorRole === "system" ? input.actorRole : "owner",
      action: String(input.action || "updated settings").slice(0, 80),   // the rules cap this field at 80
      ts: Number(input.ts) || Date.now()
    };
    if (input.category) row.category = String(input.category).slice(0, 30);
    if (input.detail) row.detail = String(input.detail).slice(0, 300);
    if (input.meta && typeof input.meta === "object") {
      var meta = {};
      Object.keys(input.meta).forEach(function (k) {
        var v = input.meta[k];
        if (v === null || v === undefined || v === "") return;
        if (typeof v === "object") return;                    // keep the payload flat
        meta[String(k).slice(0, 40)] = String(v).slice(0, 200);
      });
      if (Object.keys(meta).length) row.meta = meta;
    }
    return row;
  }

  // ---------- filtering ----------
  function filterRows(rows, category) {
    if (!category || category === "all") return rows.slice();
    return rows.filter(function (r) { return categoryOf(r) === category; });
  }

  function countsByCategory(rows) {
    var counts = { all: rows.length };
    CATEGORIES.forEach(function (c) { if (c.id !== "all") counts[c.id] = 0; });
    rows.forEach(function (r) {
      var c = categoryOf(r);
      counts[c] = (counts[c] || 0) + 1;
    });
    return counts;
  }

  // ---------- rendering ----------
  function renderEntries(rows, opts) {
    opts = opts || {};
    if (!rows || !rows.length) {
      var what = opts.category && opts.category !== "all" ? " in this category" : "";
      return '<div class="audit-empty">No activity' + what + ' yet.<br><span>Owner actions — broadcasts, themes, storage, admins and bot settings — appear here automatically.</span></div>';
    }
    return rows.map(function (row) {
      var cat = categoryOf(row);
      var role = roleLabel(row);
      var lines = detailLines(row);
      return '<article class="audit-entry" data-audit-category="' + esc(cat) + '">' +
        '<div class="audit-entry-head">' +
          '<time class="audit-stamp">' + esc(stamp(row.ts)) + "</time>" +
          '<span class="audit-role audit-role-' + role.toLowerCase() + '">' + role + "</span>" +
        "</div>" +
        '<div class="audit-entry-title">' + esc(row.action || "updated settings") + "</div>" +
        (lines.length ? lines.map(function (line) {
          var i = line.indexOf(": ");
          var key = i > 0 ? line.slice(0, i) : "";
          var val = i > 0 ? line.slice(i + 2) : line;
          return '<div class="audit-line">' +
            (key ? "<b>" + esc(key) + ":</b> " : "") + esc(val) + "</div>";
        }).join("") : "") +
        '<div class="audit-entry-who">' + esc(row.actorName || row.actor || "Owner") + "</div>" +
      "</article>";
    }).join("");
  }

  function renderFilters(container, counts, active) {
    var box = typeof container === "string" ? document.getElementById(container) : container;
    if (!box) return false;
    box.innerHTML = CATEGORIES.map(function (c) {
      var n = counts[c.id] || 0;
      return '<button type="button" class="audit-chip" data-audit-filter="' + c.id + '" role="tab"' +
        ' aria-selected="' + (c.id === active ? "true" : "false") + '"' + (n ? "" : ' data-empty="1"') + ">" +
        esc(c.label) + ' <span class="audit-chip-count">' + n + "</span></button>";
    }).join("");
    return true;
  }

  // ---------- CSV export (Download) ----------
  // A file you can open in Excel / Numbers / Google Sheets and keep. RFC 4180:
  // any cell containing a comma, a quote or a newline is wrapped in quotes and its
  // own quotes are doubled. Rows end with CRLF, which is what Excel expects.
  function pad2(n) { return String(n).length < 2 ? "0" + n : String(n); }

  function csvCell(value) {
    var s = String(value === null || value === undefined ? "" : value);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  var CSV_HEAD = ["Date", "Time", "Category", "Role", "Actor", "Action", "Detail"];

  function toCsv(rows) {
    var lines = [CSV_HEAD.join(",")];
    (rows || []).forEach(function (row) {
      var d = new Date(Number(row && row.ts) || Date.now());
      var date = d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
      var time = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
      lines.push([
        date,
        time,
        categoryOf(row),
        roleLabel(row),
        row && (row.actorName || row.actor) || "Owner",
        row && row.action || "updated settings",
        detailLines(row).join(" · ")
      ].map(csvCell).join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }

  // ---------- text export (Copy log) ----------
  function toPlainText(rows) {
    return (rows || []).map(function (row) {
      return stamp(row.ts) + "\n" + roleLabel(row) + "\n" + (row.action || "updated settings") +
        detailLines(row).map(function (l) { return "\n" + l; }).join("");
    }).join("\n\n");
  }

  window.BetaAudit = {
    CATEGORIES: CATEGORIES,
    entry: entry,
    stamp: stamp,
    roleLabel: roleLabel,
    detailLines: detailLines,
    categoryOf: categoryOf,
    filterRows: filterRows,
    countsByCategory: countsByCategory,
    renderEntries: renderEntries,
    renderFilters: renderFilters,
    toPlainText: toPlainText,
    toCsv: toCsv,
    CSV_HEAD: CSV_HEAD
  };
})();
