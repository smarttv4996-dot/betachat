// BetaChat — shared text sanitizers (extracted from app.js, backlog #8 step 1).
// Pure, stateless helpers used throughout app.js. Exposed on window (classic script) so the
// call sites in app.js work unchanged. This file MUST load before app.js (index.html order).
(function () {
"use strict";
const HTML_ESCAPE_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function escapeHtml(str) {
  return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => HTML_ESCAPE_MAP[c]);
}
function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
window.HTML_ESCAPE_MAP = HTML_ESCAPE_MAP;
window.escapeHtml = escapeHtml;
window.escapeAttr = escapeAttr;
})();
