# Research: Student Management System

**Feature**: 001-student-management-system | **Date**: 2026-12-18

The constitution fixes the stack (plain HTML/CSS/JS, `localStorage`, no backend), so research
focuses on how to meet the spec inside those limits. Every Technical Context unknown is resolved
below.

## R1. Page architecture: multi-page vs single-page app

- **Decision**: Multi-page site. One HTML file per section (dashboard, students, student detail,
  attendance, fees, courses, settings, receipt), each loading one page module.
- **Rationale**: No router needed; each page gets its own `<title>` and meta description
  (Principle V); the browser handles back/forward and deep links; each page loads only its own
  code, keeping pages fast.
- **Alternatives considered**: Hash-router SPA. Rejected: needs custom routing, focus management
  on route change and per-route titles, which is more code for no user benefit here.

## R2. Shared header and navigation

- **Decision**: Static nav markup duplicated in each HTML file; a small module only marks the
  current link with `aria-current="page"` and toggles the mobile menu.
- **Rationale**: Renders before JavaScript runs (no layout shift, good Lighthouse score), works for
  screen readers immediately. Eight pages make duplication cheap.
- **Alternatives considered**: Injecting the header with JS (layout shift, flash of empty header);
  Web Components (more machinery than needed).

## R3. Local serving and offline support

- **Decision**: Run through any static server (e.g. `python -m http.server`, `npx serve`, VS Code
  Live Server). A hand-written service worker (`sw.js`) caches all static files on first load
  (cache-first, versioned cache name).
- **Rationale**: Browsers block ES modules from `file://` URLs, so a static server is needed anyway.
  The HTTP cache alone does not guarantee offline use; a service worker does (FR-024).
- **Amended during implementation**: the service worker uses **network-first with cache fallback**
  instead of cache-first. Cache-first served stale code after every update until a second reload;
  network-first keeps online use current and still works fully offline. Pages and modules are
  small and served locally, so the performance cost is negligible.
- **No Python/Node needed**: `dev/serve.ps1` is a small PowerShell static server for Windows
  machines without Python or Node.
- **Alternatives considered**: Classic non-module scripts so `file://` works. Rejected: loses
  module scoping (Principle VI forbids globals) and still has no offline guarantee.

## R4. Storage layout and size budget

- **Decision**: One `localStorage` key per collection, all prefixed `smit:`
  (`smit:meta`, `smit:courses`, `smit:students`, `smit:attendance`, `smit:payments`,
  `smit:activity`). All access goes through `js/core/storage.js`, which keeps an in-memory copy and
  writes the whole collection on save.
- **Size budget**: Browsers allow about 5 million characters per site. Attendance is the largest
  collection. Stored per register (one course on one date) as an ordered list of roll numbers plus
  one status letter each (`P`, `A`, `L`): about 6 characters per mark. 300 students active at a
  time × 260 teaching days × 3 years ≈ 234,000 marks ≈ 1.4 million characters. Students, payments
  and courses add well under 1 million. Total stays under half the quota.
- **Safeguards**: Settings shows storage used as a percentage; a warning appears on every page
  above 80%; quota errors are caught and reported without losing saved data.
- **Alternatives considered**: One key per record (thousands of keys, slow listing); IndexedDB
  (much larger quota, but asynchronous and more complex; the constitution names `localStorage`.
  Moving there later would be an amendment).

## R5. Identifiers, roll numbers and receipt numbers

- **Decision**: Internal IDs from `crypto.randomUUID()`. Roll numbers and receipt numbers come from
  counters in `smit:meta` that only increase, so deleted numbers are never reused (FR-004, FR-019).
  Shown as `SMIT-0001` and `RCPT-000001`.
- **Rationale**: UUIDs never collide across a backup restore; counters give staff short, readable
  numbers.

## R6. Dates, months and money

- **Decision**: Dates stored as local calendar strings `YYYY-MM-DD`; months as `YYYY-MM`; timestamps
  as full ISO strings. "Today" is computed from local date parts, never `toISOString()` (which uses
  UTC and can shift the date in Pakistan, UTC+5). Display as DD-MM-YYYY (FR-030).
- **Money**: Stored as integer paisa (Rs 2,000 → `200000`), as the constitution requires. The UI
  accepts whole rupees only and formats with `Intl.NumberFormat('en-PK')` plus an "Rs" prefix.
- **Alternatives considered**: Storing rupees as decimals (floating-point rounding errors).

## R7. Fee calculation model

- **Decision**: Fees owed are derived, never stored. For each month from the student's admission
  month to the current month, the student owes their course's fee for that month if they were
  active in it. Each payment stores explicit **allocations** (`[{month, amount}]`). The payment
  form pre-fills allocations to the oldest unpaid months first; staff can change them.
- **Month status**: Paid (allocated ≥ due), Partial (0 < allocated < due), Unpaid (0).
- **History needed for correctness**: Course fee changes and student course or status changes must
  not rewrite the past, so courses keep a `feeHistory` and students keep `enrollments` (course from a
  date) and `statusHistory`. The fee for a month is the fee in effect on the 1st of that month for
  the course the student was in that month.
- **Alternatives considered**: Storing a dues ledger row per student per month (data duplication
  that drifts out of sync); a single running balance (cannot show per-month Paid/Partial status).

## R8. Accessible dialogs, forms and messages

- **Decision**: Native `<dialog>` with `showModal()` for add/edit forms and confirmations (built-in
  focus trapping, `Esc` to close, backdrop); focus returns to the triggering button on close. Native
  form validation attributes plus custom messages linked with `aria-describedby`; an error summary
  at the top of the form on submit. Toasts in an `aria-live="polite"` region (errors use
  `role="alert"`).
- **Rationale**: Meets Principle IV with minimal code.

## R9. Rendering and XSS safety

- **Decision**: A tiny `el(tag, attrs, ...children)` helper builds elements with `textContent`;
  `innerHTML` is used only for static, developer-written template strings with no user data.
  Long lists rebuild the table body once per change using a `DocumentFragment`; search input is
  debounced by 200 ms.
- **Rationale**: Satisfies the constitution's XSS rule and the 1-second search target with 1,000
  students (SC-004).

## R10. Multiple tabs

- **Decision**: Last write wins (spec edge case). Pages listen for the `storage` event; when another
  tab changes data, the in-memory copy is refreshed and a banner offers to reload the view.
- **Alternatives considered**: Locking or version checks; unnecessary for a single administrator.

## R11. Backup format and import validation

- **Decision**: Export one JSON file `smit-backup-YYYY-MM-DD.json` containing `app`, `schemaVersion`,
  `exportedAt` and every collection (see `contracts/backup-format.schema.json`). Import parses the
  file, checks app name, schema version (migrating older versions), required fields, types and
  references (every student's course exists, etc.) before replacing anything. Any failure leaves
  current data untouched.

## R12. Testing approach

- **Decision**: Manual acceptance checklist per user story (from spec scenarios) plus Lighthouse
  runs, as the constitution requires. A developer-only `dev/selftest.html` page runs console
  assertions for the pure calculation functions (fee status, attendance rate, date helpers), which
  are the parts most likely to have subtle bugs. It is not linked from the app and not cached by
  the service worker.
- **Rationale**: Automated tests are optional per the constitution; the self-test page needs no
  tooling and covers the risky arithmetic.

## R13. Printable receipts

- **Decision**: `receipt.html?id=<paymentId>` renders one receipt with a print stylesheet that
  hides navigation; a Print button calls `window.print()`.
