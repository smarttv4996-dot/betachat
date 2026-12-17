# BetaChat Full Browser Audit â€” 15 December 2026 (v111 release update)

## Scope and evidence

- Target initially audited: `https://betachat.pages.dev/` (live v110); post-release verification covers v111 on both Cloudflare production origins.
- Browser surface: OpenCode browser automation with the authenticated app session already available in the browser.
- Audit mode: read-only. No message, poll, upload, profile, theme, account, or Firebase data was changed.
- Source baseline: `agent_workspace/betachat-repo`, v110. Local `js/app.js` SHA-256 matched the live asset before the fix: `a5a989cd5ce0c04da69fb2715c733218ba7ce5bfd546b69dd24b51acf318433f`.
- Live deployment record: `BetaChat-deploy/v110-composer/LIVE-VERIFICATION.md`.
- This report records the live pre-fix findings, local verification, and the separately authorized v111 publication and live readback.
- Re-audit follow-up: both live Cloudflare origins were checked again after local fixes; the original keyboard issues persist on the live v110 deployment.

## Executive result

**Pre-fix live result: CONDITIONAL / DO NOT SHIP AS AN ACCESSIBILITY-COMPLETE RELEASE.**

The main chat experience rendered and the existing v110 mobile composer checks remained healthy, but two keyboard-accessibility defects were reproducible in the live browser:

1. Chat list rows were visual clickable `div` elements with no role, no keyboard focus, and no Enter/Space activation.
2. Open modal sheets/dialogs did not respond to Escape, even though their close buttons worked.

The source fixes were applied locally and subsequently published in v111; post-deployment results are recorded below.

## Added feature â€” local draft save feedback

The composer now confirms **â€œDraft saved on this device.â€** after typing pauses, identifies when a saved draft was restored, and reports when browser storage is unavailable. The status is a polite live region and stays hidden when there is no draft. Per-chat draft storage remains local to the current browser/device.

This small feature was added after the audit findings. It does not transmit draft text or add a backend dependency. The same Chromium regression harness exercises save confirmation, restore behavior, and storage failure feedback.

## Manage Users UI update

- Replaced the floating emergency close control with an in-panel close button, clearer heading and short task description.
- Added a labeled search field with a clear control and an `aria-live` result count. The count is calculated from users visible under the current permission filter.
- Improved user rows into responsive cards, with status and role tags grouped above larger action targets; destructive actions retain their separate warning/danger group.
- Added loading, empty, no-match, and recoverable load-error states.
- Search preserves loading/error feedback; request identity checks prevent a closed or older request from changing a newer panel session or starting its presence listeners.
- This remains local source work. No account roles, block state, badges, user content or other moderation data were changed.
- Chromium fixture checks execute the actual Manage Users renderer and load/search/close handlers with synthetic accounts and a deferred database stub. Dark/light checks pass at 320Ã—640, 375Ã—812, 568Ã—320, 768Ã—1024 and 1440Ã—900 for overflow, internal scrolling, search width/icon clearance, button target size, and reachable Done control. The fixture includes long unbroken display names and escaped HTML-like names.
- Interaction checks cover case-insensitive username/display-name search, result counts, clear-search focus, loading/error preservation, retry, empty/no-match results, destructive-action grouping, stale responses, and the owner gate. Database writes and moderation buttons are not executed.
- Mobile and desktop screenshots are reviewed locally using synthetic data. These isolated checks do not validate Firebase integration, real device behavior, native screen readers, or genuine 200% browser zoom.

## Test matrix

| Area | Viewport / state | Result | Evidence |
|---|---|---:|---|
| Initial app shell | Desktop browser, 1000Ã—700 actual viewport | PASS | BetaChat loaded; recent chats and navigation visible. |
| Horizontal overflow | Desktop initial state | PASS | `document.documentElement.scrollWidth - innerWidth = 0`. |
| Lighthouse | Desktop live page | PASS | Accessibility 1.00, Best Practices 1.00, SEO 1.00; no Lighthouse failures returned. |
| Chat list keyboard semantics | Four live `.chat-row` elements | **FAIL before fix** | All were `DIV`, role `null`, `tabIndex = -1`, with no keyboard handler. |
| Settings dialog open/focus | Live browser | PASS | Settings opened; dialog semantics present; close button received focus. |
| Settings Escape dismissal | Live browser | **FAIL before fix** | Escape left `modal-sidebar-menu-backdrop` open. |
| Accent nested dialog | Live browser | PASS/PARTIAL | Accent dialog opened and close button closed it; parent Settings sheet remained intentionally open. |
| Friends dialog Escape dismissal | Live browser | **FAIL before fix** | Escape left `modal-friends-backdrop` open and focus in the dialog. |
| Explicit close + focus return | Live browser | PASS | Friends Close returned focus to `sidebar-menu-btn`; Accent Close returned focus to its opener. |
| Live console | Initial app load | **WARN** | `/api/owner-tools` returned HTTP 403; no uncaught JS exception observed. |
| Existing v110 composer | 375Ã—300, 320Ã—640, desktop | PASS from release evidence | See `LIVE-VERIFICATION.md`; not reclassified as new evidence here. |
| Real device / PWA / IME / picker / upload / voice | Not available in this pass | NOT RUN | Requires reporter device or controlled device test. |
| Native screen reader | Not available in this pass | NOT RUN | Lighthouse is not a screen-reader test. |
| Genuine 200% browser zoom | Not available in this pass | NOT RUN | CSS viewport emulation is not equivalent to browser zoom. |

## Re-audit follow-up â€” both live origins before v111

| Area | `betachat.pages.dev` | `betachatvt.pages.dev` |
|---|---|---|
| HTTP/app load | PASS â€” title BetaChat | PASS â€” title BetaChat |
| Responsive viewport checked | 375Ã—812 and 568Ã—320 | 375Ã—300 |
| Horizontal overflow | 0 px | 0 px |
| Chat row semantics (v110) | FAIL â€” four rows still `DIV`, no role, `tabIndex=-1` | FAIL â€” same live v110 markup |
| Settings Escape (v110) | FAIL â€” Settings backdrop remains open | FAIL â€” Settings backdrop remains open |
| `/api/owner-tools` (earlier probe) | HTTP 403 | HTTP 403 |
| `/api/claim-key` (earlier probe) | HTTP 200 | HTTP 200 |

**Historical re-audit conclusion (before v111):** F-001 and F-002 were fixed in the working source and passed the local Chromium regression check, but remained open on production until v111 was published. These endpoint observations are retained as historical responses from the earlier probe; they are not the post-v111 GET results or an authorization assessment.

## Finding F-001 â€” Chat rows are not keyboard-operable

- **Severity:** Medium
- **Category:** WCAG keyboard operability / semantic controls
- **Reproduction:** Load the authenticated live app, inspect the four recent chat rows, and use keyboard navigation. The rows can be clicked with a pointer but are not in the keyboard tab order.
- **Observed live DOM:** each row was `<div class="chat-row">`, `role=null`, `tabIndex=-1`; no `keydown` activation was attached.
- **Impact:** Keyboard-only users cannot open a recent conversation from the primary chat list. This also reduces screen-reader discoverability because the row has no button-like name or role.
- **Root cause:** `renderChatList()` created a plain `div` and attached only a `click` listener.
- **Fix applied locally:** rows now expose `role="button"`, `tabIndex=0`, an accessible `aria-label`, visible focus styling through existing `.chat-row:focus-visible` rules, and Enter/Space activation through one shared handler.
- **Post-fix verification:** Chromium regression check confirmed focusability and one activation each for Enter and Space; source semantics are asserted against `js/app.js`.
- **Production status:** deployed in v111; both live origins passed the post-deployment readback below.

## Finding F-002 â€” Modal Escape dismissal is missing

- **Severity:** Medium
- **Category:** WCAG modal keyboard interaction
- **Reproduction:** Open Settings or Friends in the live app and press Escape. The dialog remains open. The explicit close button works.
- **Observed live state:** after Escape, Settings remained `modal-sidebar-menu-backdrop`; Friends remained `modal-friends-backdrop`.
- **Impact:** Keyboard users can enter a modal focus trap but cannot use the standard Escape dismissal path; they must locate and activate a visible close control.
- **Root cause:** the centralized modal accessibility layer handled Tab trapping but did not handle Escape.
- **Fix applied locally:** the topmost open backdrop now receives Escape and activates its close/cancel/done control. Nested dialogs close first; the parent sheet remains open, and focus returns to the opener where possible.
- **Post-fix verification:** Chromium regression check confirmed Accent closes before Settings, Settings remains open after the first Escape, nested focus returns to Accent's opener, parent focus returns to the original Settings trigger, and Friends closes with Escape.
- **Production status:** deployed in v111; both live origins passed the post-deployment readback below.

## Warnings and non-findings

### W-001 â€” owner-tools endpoint response observations

An earlier live probe recorded HTTP 403 for `/api/owner-tools` on both origins. The post-v111 plain GET probes to `/api/owner-tools` and `/api/claim-key` returned HTTP 405; the worker routes these endpoints as POST-only. Neither GET status establishes the endpoint authorization contract or demonstrates a regression. No POST request was made, and these endpoints were not changed in the UI fix.

### W-002 â€” Live console policy messages

The first-origin console also recorded a permissions-policy `unload` violation from a Grammarly browser extension and one from Firebase Realtime Database's long-poll iframe. The extension entry is browser-local noise; the Firebase iframe entry is a site/runtime warning. Neither was an uncaught application exception. The same visit recorded the owner-tools 403 described above.

### Existing v110 mobile composer work

The prior release evidence reports 121/121 component checks, 16/16 feature suites / 583 checks, and live checks for 375Ã—300, 320Ã—640, desktop attachment hit-testing, keyboard Photo/File access, and menu Escape. Those claims remain bounded by their documented limits: real phone/PWA lifecycle, IME, native picker completion, upload, voice recording, screen reader, and genuine 200% zoom were not proven.

## Post-fix verification

| Check | Result |
|---|---|
| `node --check js/app.js` | PASS |
| `node --check js/ui.js` | PASS |
| `node --check tests/a11y-regression.cjs` | PASS |
| `git diff --check` | PASS (Git only reports the Windows LFâ†’CRLF normalization warning) |
| `tests/a11y-regression.cjs` using installed Playwright Chromium | PASS â€” nested Escape order and focus restoration; Friends Escape dismissal; chat row button semantics, focus, Enter and Space |
| Draft status regression | PASS â€” saved confirmation, draft restore, and storage failure messaging |
| Manage Users renderer/handler fixture (`tests/manage-users-ui.cjs`) | PASS â€” 10 viewport/theme combinations plus loading/retry/search/close/permission interaction checks |
| Existing v110 composer browser regression harness pointed at this source checkout | PASS â€” 121 checks, 0 failed, including 375Ã—812, 375Ã—300, 320Ã—640, 568Ã—320, 720/721px breakpoint, 768Ã—1024 and 1440Ã—900 in dark/light variants |
| Live v111 hashes and keyboard behavior | PASS on both origins; see the post-deployment evidence below. |
| Real device / PWA / IME / picker / upload / voice / screen reader / genuine 200% zoom | NOT RUN |

The new regression harness is `tests/a11y-regression.cjs`. It executes the actual centralized modal accessibility source block in Chromium and asserts chat-row semantics/activation against production source plus keyboard behavior in a focused DOM fixture. The existing composer harness exercises real shipped HTML/CSS and composer handler source in isolation; its 121/121 result does not validate authentication, Firebase writes, or native OS integrations.

## Release decision

**Before this fix:** do not call the live v110 browser audit accessibility-clean.

**After v111:** F-001 and F-002 were published to both authorized Cloudflare Pages projects and passed live keyboard checks. Release details, deployment URLs, and artifact hashes are in `BetaChat-deploy/v111-manage-users/LIVE-VERIFICATION.md`; the machine-readable release manifest is `BetaChat-deploy/v111-manage-users/REVIEW-MANIFEST.json`.

### v111 post-deployment verification

| Check | `betachat.pages.dev` | `betachatvt.pages.dev` |
|---|---|---|
| Deployment | `f2b50adc.betachat.pages.dev` | `830f3a14.betachatvt.pages.dev` |
| App load | PASS â€” HTTP 200, title BetaChat | PASS â€” HTTP 200, title BetaChat |
| Changed runtime/config hashes | PASS â€” `index.html`, both changed CSS files, `js/app.js`, `sw.js`, and preserved `js/config.js` match the release manifest | PASS â€” same hashes |
| Chat row keyboard semantics | PASS â€” four rows each have button role and `tabIndex=0` | PASS â€” same |
| Settings Escape and focus return | PASS â€” closes and restores `sidebar-menu-btn` | PASS â€” same |
| Nested Accent/Settings Escape | PASS â€” Accent closes first and restores its opener; next Escape closes Settings and restores its opener | PASS â€” same |
| Friends Escape | PASS â€” dialog closes | PASS â€” same |
| Horizontal overflow | PASS â€” 0 px at 1407Ã—580 | PASS â€” 0 px at 1266Ã—522 |
| `/api/owner-tools`, `/api/claim-key` GET probes | HTTP 405 â€” endpoints are POST-only; GET is not an authorization test | HTTP 405 â€” same |
| Manage Users live owner-only flow | NOT VERIFIED â€” authenticated session did not establish required owner permission | NOT VERIFIED â€” same limitation |

Post-release local checks: accessibility/draft regression PASS; Manage Users renderer/handler fixture PASS across 10 viewport/theme combinations; composer suite 121/121; JavaScript syntax checks 17/17. No moderation writes were made. Real-device/PWA lifecycle, IME, native picker/upload, voice, native screen reader, and genuine 200% zoom remain unverified. User-reported bug status remains **MITIGATED** pending reporter-device confirmation.

## v111 audit follow-up â€” 16 Dec 2026

**Original v111 result: PASS WITH FOLLOW-UP FINDINGS.** Production assets and the main keyboard fixes remain verified on both origins. The audit found two issues in adjacent Manage Users/draft behavior. On 16 Dec, both were fixed in the current working tree and covered by focused regression checks; the published v111 artifact still contains the findings until a separately authorized release is built and deployed.

### F-003 â€” Manage Users dialog has no accessible name

- **Severity:** Medium â€” screen-reader users may encounter a dialog without its title.
- **Evidence:** Chromium loaded the exact Manage Users markup and the production modal-accessibility initializer. The modal received `role="dialog"`, but `aria-labelledby` was `null`; its `h3` title has no `id`, and the initializer only labels from `.modal-title` or `.modal-header`. v111's new title wrapper is `.manage-users-titlebar`, so the visible â€œManage usersâ€ heading is not associated with the dialog.
- **Impact:** The dialog role is announced without a programmatic name. The search field and controls are labeled independently, but that does not name the dialog itself.
- **Suggested correction:** Give the heading a stable `id` and set `aria-labelledby` on `.manage-users-modal`, or extend the central initializer to recognize the Manage Users heading. Re-run the accessibility checks after the fix.
- **Scope note:** This gap was present in the previous title structure and remains in v111; it is not one of the two keyboard defects fixed by this release.
- **Disposition:** Fixed in the working tree by adding `id="manage-users-title"` and `aria-labelledby="manage-users-title"`. The Manage Users browser fixture now asserts the accessible name across all 10 viewport/theme combinations. Production v111 has not been changed.

### F-004 â€” successful send can erase a newer saved draft

- **Severity:** Medium â€” draft text can be lost if a user types while a send is in flight and then reloads or changes chats.
- **Evidence:** In `sendMessage()`, an online send clears the composer immediately. Input typed while the network write is pending calls `saveDraft()` and writes the new text to localStorage. The successful `pushMessage()` handler then unconditionally removes `draftStorageKey(code)` before checking whether the composer still contains the sent message. The later comparison protects the visible textarea from being cleared, but does not protect the newer saved value from removal.
- **Reproduction sequence from the code path:** type and send message A; before its database write resolves, type draft B; let A's write succeed; switch chats or reload. The input retains B until navigation, but its localStorage entry has been removed, so restore cannot recover it.
- **Suggested correction:** Associate each send with the draft revision it consumed and remove the stored value only if that revision is still current; comparing only with `msg.text` can be wrong because send normalizes whitespace while storage keeps the raw textarea value. Add a regression case with a deferred message write and a newly typed draft.
- **Scope note:** Draft persistence predated v111; the release adds user-facing save/restore feedback but did not introduce the unconditional success cleanup. This is recorded as an adjacent existing defect found during the v111 audit.
- **Disposition:** Fixed in the working tree with per-chat/account draft revisions and a captured storage-value snapshot carried through queued, retried, text, and media sends. Cleanup now removes only the exact draft revision consumed; later edits survive. The Chromium regression harness proves a newer revision remains stored and visible while the consumed revision clears. Production v111 has not been changed.

### Release record reconciliation

The Cloudflare upload itself targeted only the existing `betachat` and `betachatvt` Pages projects. Afterward, at the user's request, commit `5319c5774f0880ca5d5a4669fcaef68311edc6ff` was pushed to public GitHub `main`. The web bundle, Android debug APK build, and GitHub Pages workflows all completed successfully. No Firebase rules, Netlify deployment, account roles, or moderation data were changed. The internal audit document remains local and was not included in that commit.
