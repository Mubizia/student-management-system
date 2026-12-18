<!--
Sync Impact Report
==================
Version change: (template, unversioned) → 1.0.0
Bump rationale: MAJOR initial ratification; every placeholder replaced with concrete principles.

Modified principles (placeholder → new title):
  - [PRINCIPLE_1_NAME] → I. Vanilla Client-Only Stack (NON-NEGOTIABLE)
  - [PRINCIPLE_2_NAME] → II. LocalStorage Data Integrity
  - [PRINCIPLE_3_NAME] → III. Responsive & Mobile-First
  - [PRINCIPLE_4_NAME] → IV. Accessibility (WCAG 2.1 AA)
  - [PRINCIPLE_5_NAME] → V. Performance & SEO
  - [PRINCIPLE_6_NAME] → VI. Simplicity & Modular Code

Added sections:
  - Technical Constraints & Security (was [SECTION_2_NAME])
  - Development Workflow & Quality Gates (was [SECTION_3_NAME])
  - Governance (filled)

Removed sections: none

Templates checked:
  - ✅ .specify/templates/plan-template.md: "Constitution Check" gates are derived from this
    file at plan time; no edit needed
  - ✅ .specify/templates/spec-template.md: no constitution-specific mandatory sections; no edit needed
  - ✅ .specify/templates/tasks-template.md: tests stay OPTIONAL, consistent with this
    constitution (manual acceptance checklist required instead); no edit needed
  - ✅ .specify/templates/commands/*.md: directory does not exist; nothing to check
  - ✅ CLAUDE.md: already defers code standards to this file; no edit needed

Follow-up TODOs: none
-->

# SMIT Student Management System Constitution

## Core Principles

### I. Vanilla Client-Only Stack (NON-NEGOTIABLE)

The application MUST be built with plain HTML5, CSS3 and JavaScript (ES2020+ modules) only.

- No frameworks (React, Vue, Angular, jQuery), CSS frameworks or build tools (bundlers,
  transpilers, preprocessors) unless this constitution is amended.
- No backend, server API or database. All data MUST be persisted in the browser's
  `localStorage`.
- The app MUST run by opening `index.html` through any static file server and MUST work
  offline after first load.
- Third-party scripts or CDNs MUST NOT be required for core features (dashboard, students,
  attendance, fees).

**Rationale**: The project scope is a self-contained institute tool; zero dependencies keeps it
easy to host, review and maintain.

### II. LocalStorage Data Integrity

Because `localStorage` is the only source of truth, every read and write MUST be safe.

- All storage access MUST go through a single data-access module; UI code MUST NOT call
  `localStorage` directly.
- Keys MUST be namespaced (e.g. `smit:students`, `smit:attendance`, `smit:fees`) and the stored
  data MUST carry a schema version (`smit:schemaVersion`) with a migration path for changes.
- Every record MUST have a unique, immutable `id` and `createdAt`/`updatedAt` ISO timestamps.
- Input MUST be validated before saving (required fields, types, ranges such as non-negative
  fee amounts, valid dates, no duplicate roll numbers).
- `JSON.parse` failures and quota-exceeded errors MUST be caught and reported to the user
  without wiping existing data.
- Deleting a student MUST handle related attendance and fee records explicitly (cascade or
  block, decided in the feature spec) and MUST ask for confirmation.
- The app MUST offer JSON export and import of all data as a backup.

**Rationale**: Browser storage has no server-side backup; one bad write can lose the
institute's records.

### III. Responsive & Mobile-First

- Styles MUST be written mobile-first (base styles for small screens, `min-width` media
  queries for larger ones).
- Every page MUST be usable without horizontal scrolling at 360px, 768px and 1280px widths.
- Data tables MUST stay readable on phones (scrollable container or card layout).
- Touch targets MUST be at least 44×44 CSS pixels.
- Layout MUST use relative units and Flexbox/Grid; fixed pixel widths for containers are not
  allowed.

**Rationale**: Staff will record attendance and fees from phones as often as from desktops.

### IV. Accessibility (WCAG 2.1 AA)

- Markup MUST be semantic: landmarks (`header`, `nav`, `main`), one `h1` per page, ordered
  headings, real `button`/`a` elements, `table` with `th`/`scope` for tabular data.
- Every form control MUST have a visible `<label>`; validation errors MUST be announced
  (`aria-live` or `aria-describedby`) and not conveyed by color alone.
- All features MUST be operable by keyboard alone with a visible focus indicator; modals MUST
  trap and restore focus and close on `Esc`.
- Text contrast MUST meet 4.5:1 (3:1 for large text and UI components).
- Images and icons that convey meaning MUST have text alternatives; decorative ones MUST be
  hidden from assistive technology.
- `prefers-reduced-motion` MUST be respected.

**Rationale**: An institute tool must be usable by all staff, including those using assistive
technology.

### V. Performance & SEO

- Each page MUST score at least 90 in Lighthouse for Performance, Accessibility, Best
  Practices and SEO (mobile profile).
- Scripts MUST load with `type="module"` or `defer`; no render-blocking JavaScript.
- Images MUST be compressed, sized correctly, and use `loading="lazy"` below the fold.
- Rendering lists of up to 1,000 students MUST stay responsive (no full re-render on every
  keystroke; debounce search and filter input).
- Every page MUST declare `lang`, `<meta charset>`, `<meta name="viewport">`, a unique
  `<title>` and `<meta name="description">`.

**Rationale**: Fast loads on low-end phones, and correct metadata keeps the public entry
pages discoverable and shareable.

### VI. Simplicity & Modular Code

- Code MUST be split into ES modules by responsibility: storage, domain logic (students,
  attendance, fees), UI rendering, and utilities.
- Build the smallest change that meets the spec (YAGNI); no speculative features.
- Naming MUST be consistent: `camelCase` for JS, `kebab-case` for files and CSS classes.
- No global variables outside a single app namespace; no inline `onclick` handlers.

**Rationale**: Small, separated modules keep a no-framework codebase readable as it grows.

## Technical Constraints & Security

- **Browsers**: latest two versions of Chrome, Edge, Firefox and Safari (desktop and mobile).
- **XSS**: user-entered text MUST be rendered with `textContent` or escaped; `innerHTML` MUST
  NOT receive unescaped user data.
- **Sensitive data**: `localStorage` is unencrypted and readable by anyone with device access.
  The app MUST NOT store passwords, national ID numbers, or payment card data. Any login screen
  is a convenience gate only and MUST be documented as not providing real security.
- **Secrets**: no API keys or tokens in source code.
- **Dates and money**: dates stored as ISO 8601 strings; fee amounts stored as integers in the
  smallest currency unit to avoid floating-point errors.

## Development Workflow & Quality Gates

- Work follows Spec-Driven Development: `/sp.specify` → `/sp.plan` → `/sp.tasks` →
  `/sp.implement`. Each plan MUST pass the Constitution Check before implementation.
- Every feature spec MUST include a manual acceptance checklist covering: happy path,
  validation errors, empty states, data persisting after a page reload, keyboard-only use,
  and the three widths from Principle III.
- Automated tests are optional and added only when a spec requests them.
- Before a feature is marked done: the acceptance checklist passes, the browser console shows
  no errors, and Lighthouse meets Principle V.
- A Prompt History Record is created for every request under `history/prompts/`;
  architecturally significant decisions are proposed as ADRs (`/sp.adr`) with user consent.

## Governance

- This constitution supersedes other practices in this repository. Where `CLAUDE.md` or a
  template conflicts with it, this file wins.
- Amendments are made with `/sp.constitution`, MUST include a Sync Impact Report, and MUST
  update dependent templates in the same change.
- Versioning follows semantic versioning: MAJOR for removing or redefining a principle, MINOR
  for adding a principle or materially expanding guidance, PATCH for wording fixes.
- Every plan and review MUST check compliance; any violation MUST be justified in the plan's
  Complexity Tracking table or the change is rejected.
- Runtime development guidance lives in `CLAUDE.md`.

**Version**: 1.0.0 | **Ratified**: 2026-12-18 | **Last Amended**: 2026-12-18
