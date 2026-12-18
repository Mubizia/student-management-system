# Implementation Plan: Student Management System

**Branch**: `001-student-management-system` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/001-student-management-system/spec.md`

## Summary

An offline-capable, single-administrator web app for an institute covering student records (P1),
daily attendance (P2), monthly fees with receipts (P3), a dashboard (P4) and backup/restore (P5).
It is a multi-page static site in plain HTML, CSS and JavaScript modules. All data lives in
`localStorage` behind one storage module, with compact attendance storage, integer-paisa money,
derived (never stored) fee dues, and history arrays so course, fee and status changes never
rewrite the past. A small service worker provides offline use. See [research.md](research.md).

## Technical Context

**Language/Version**: HTML5, CSS3, JavaScript ES2020 modules (no transpiling)
**Primary Dependencies**: None (browser APIs only: localStorage, dialog, Intl, Service Worker, crypto.randomUUID)
**Storage**: Browser localStorage (`smit:` keys, ~5M character budget)
**Testing**: Manual acceptance checklists + Lighthouse; developer self-test page for calculation functions
**Target Platform**: Latest two versions of Chrome, Edge, Firefox, Safari (desktop and mobile), served from any static server
**Project Type**: Static multi-page web app (frontend only)
**Performance Goals**: Search/filter results < 1 s with 1,000 students; Lighthouse ≥ 90 in all four categories
**Constraints**: Offline after first load; no backend, frameworks or build step; data must stay within ~5M characters
**Scale/Scope**: Up to ~1,000 students (≈300 active at once), 3 years of attendance and payments, 8 pages

No NEEDS CLARIFICATION items remain; all were resolved in [research.md](research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle / rule | Pre-research | Post-design | Evidence |
|---|---|---|---|---|
| I | Vanilla client-only stack | ✅ | ✅ | No frameworks, CDNs or build tools; static server only; service worker for offline (R3). |
| II | LocalStorage data integrity | ✅ | ✅ | Single storage module, `smit:` keys, `schemaVersion` + migrations, ids and timestamps, validation per field, corrupt/quota handling with rollback, cascade delete with confirmation, JSON export/import ([contracts/storage-schema.md](contracts/storage-schema.md), R11). |
| III | Responsive & mobile-first | ✅ | ✅ | Mobile-first CSS, tables in scroll containers / card layout below 600px, 44px targets (Project Structure: `css/`). |
| IV | Accessibility WCAG 2.1 AA | ✅ | ✅ | Static semantic nav, native `<dialog>`, labelled fields with `aria-describedby` errors, live-region toasts, reduced-motion support (R2, R8). |
| V | Performance & SEO | ✅ | ✅ | Multi-page with unique titles/meta, module scripts, debounced search, fragment rendering (R1, R9). |
| VI | Simplicity & modular code | ✅ | ✅ | `core` → `domain` → `pages` layering, no globals, no inline handlers ([contracts/modules.md](contracts/modules.md)). |
| — | XSS: no unescaped user data in `innerHTML` | ✅ | ✅ | `el()` helper uses `textContent` (R9). |
| — | No passwords/IDs/card data stored | ✅ | ✅ | Data model has no such fields; no login (spec Assumptions). |
| — | Dates ISO, money integer smallest unit | ✅ | ✅ | `YYYY-MM-DD` local dates, integer paisa (R6). |
| — | Manual acceptance checklist per story | ✅ | ✅ | [quickstart.md](quickstart.md) quality gates; tasks will list each story's scenarios. |

**Result**: PASS. No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-student-management-system/
├── plan.md              # This file
├── research.md          # Phase 0 decisions R1–R13
├── data-model.md        # Entities, rules, state transitions, derived fee logic
├── quickstart.md        # Run, smoke test, quality gates
├── contracts/
│   ├── storage-schema.md         # localStorage keys and rules
│   ├── modules.md                # Domain module functions + error taxonomy
│   └── backup-format.schema.json # Export/import file format
├── checklists/requirements.md
└── tasks.md             # Created by /sp.tasks
```

### Source Code (repository root)

```text
index.html               # Dashboard (US4)
students.html            # Student list, search/filter, add/edit dialog (US1)
student.html             # Student details: profile, attendance + fee summary (US1–US3)
attendance.html          # Register by course/date, course range report (US2)
fees.html                # Record payment, payments list, dues list (US3)
receipt.html             # Printable receipt (US3)
courses.html             # Course/batch CRUD and fee changes (FR-001/002)
settings.html            # Backup export/import, storage usage (US5)
sw.js                    # Service worker (offline cache)
css/
├── base.css             # Reset, tokens (colors, spacing), typography, focus styles
├── layout.css           # Header/nav, page grid, mobile-first breakpoints
├── components.css       # Buttons, forms, tables/cards, dialogs, toasts, badges
└── print.css            # Receipt printing
js/
├── core/
│   ├── storage.js       # The only localStorage access; cache, commit, rollback, usage
│   ├── migrations.js    # Schema migrations by version
│   ├── errors.js        # Error classes (contracts/modules.md)
│   ├── ids.js           # UUIDs, roll/receipt labels
│   ├── dates.js         # Local date/month helpers, DD-MM-YYYY formatting
│   ├── money.js         # Paisa conversion and Rs formatting
│   └── validate.js      # Field rule helpers
├── domain/
│   ├── courses.js
│   ├── students.js
│   ├── attendance.js
│   ├── fees.js
│   ├── activity.js
│   └── backup.js
├── ui/
│   ├── dom.js           # el() builder, qs helpers, debounce
│   ├── nav.js           # aria-current, mobile menu, storage-usage warning, other-tab banner
│   ├── dialog.js        # open/close/confirm with focus return
│   ├── form.js          # Read form values, show field errors + error summary
│   ├── toast.js         # aria-live messages
│   └── table.js         # Sortable table / mobile card rendering
└── pages/
    ├── dashboard.js
    ├── students.js
    ├── student-detail.js
    ├── attendance.js
    ├── fees.js
    ├── receipt.js
    ├── courses.js
    └── settings.js
assets/
├── icons.svg            # SVG sprite
└── favicon.svg
dev/
└── selftest.html        # Console assertions for fees, attendance rate, dates (not linked or cached)
```

**Structure Decision**: Single static frontend at the repository root (no `src/` build input, since
there is no build). Dependency direction is `pages → ui + domain → core`; `core/storage.js` is the
only file that touches `localStorage`.

## Implementation order (for /sp.tasks)

1. **Foundation**: `core/*`, `ui/*`, CSS, shared page shell, service worker, courses page
   (students need a course).
2. **US1** students list/details/CRUD → MVP.
3. **US2** attendance.
4. **US3** fees + receipts.
5. **US4** dashboard.
6. **US5** backup/restore + storage usage.
7. **Polish**: Lighthouse pass, accessibility and responsive review, self-test page.

## Risks

- **Storage quota**: attendance growth could approach the ~5M character limit for large institutes.
  Mitigation: compact register format, usage meter with 80% warning, backup export. If real use
  exceeds ~300 active students, revisit (IndexedDB would need a constitution amendment).
- **Data loss on one device**: browser data can be cleared by the user or the OS. Mitigation:
  prominent export, and a "last backup" date shown in Settings.
- **Fee logic subtlety** (mid-month joins, course/fee changes, inactive months): Mitigation: rules
  written down in data-model.md and covered by the self-test page.

## Complexity Tracking

No constitution violations to justify.
