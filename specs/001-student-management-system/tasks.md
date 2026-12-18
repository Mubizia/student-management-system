---

description: "Task list for the Student Management System"
---

# Tasks: Student Management System

**Input**: Design documents from `/specs/001-student-management-system/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: The spec does not request automated tests. Each story ends with a manual validation
task against its acceptance scenarios (constitution: manual acceptance checklist). The developer
self-test page from research R12 is in the Polish phase.

**Organization**: Tasks are grouped by user story so each story can be built and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: User story from spec.md (US1–US5)

## Path Conventions

Static site at the repository root, per plan.md: HTML pages at root, `css/`, `js/core/`,
`js/domain/`, `js/ui/`, `js/pages/`, `assets/`, `dev/`.

## Rules that apply to every task

- Plain HTML/CSS/JS ES modules only; no libraries, CDNs or build tools.
- Only `js/core/storage.js` touches `localStorage`.
- Never put user data in `innerHTML`; build elements with `el()` from `js/ui/dom.js`.
- Money is integer paisa in data and `Rs 2,000` on screen; dates are `YYYY-MM-DD` in data and
  `DD-MM-YYYY` on screen.
- Functions, errors and field rules must match [contracts/modules.md](contracts/modules.md) and
  [data-model.md](data-model.md).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Folders, styles and assets every page uses

- [X] T001 Create folders `css/`, `js/core/`, `js/domain/`, `js/ui/`, `js/pages/`, `assets/`, `dev/` at the repository root per plan.md Project Structure
- [X] T002 [P] Create `css/base.css`: modern reset; design tokens as CSS custom properties (colors checked for 4.5:1 text contrast and 3:1 UI contrast, spacing scale, radius, font stack); base typography in `rem`; visible `:focus-visible` outline; `.visually-hidden` and `.skip-link` classes; `@media (prefers-reduced-motion: reduce)` disabling transitions and animations
- [X] T003 [P] Create `css/layout.css` (mobile-first): sticky header with brand and nav; nav collapses behind a menu button below 768px and shows inline from 768px; `main` max width 1200px with fluid padding; `.page-header` (title + actions, wraps on small screens); `.grid` helpers for 1/2/4 columns at 0/768/1280px; no fixed container widths
- [X] T004 [P] Create `css/components.css`: buttons (primary, secondary, danger, icon; min 44×44px); form fields, labels, hints, `.field-error` and `[aria-invalid="true"]` styles, `.error-summary`; `.table-wrap` with horizontal scroll and a `.table--cards` variant that stacks rows as cards below 600px using `data-label` attributes; `dialog` and `::backdrop`; toasts; banner; status badges (paid, partial, unpaid, nofee, void, present, absent, leave, active, inactive) using text as well as color; `.empty-state`; stat cards; `meter`
- [X] T005 [P] Create `css/print.css` (loaded with `media="print"`): hide header, nav, buttons and banners; receipt in black on white at full width
- [X] T006 [P] Create `assets/favicon.svg` and `assets/icons.svg` (SVG sprite with `<symbol>` ids: menu, close, plus, edit, trash, search, print, download, upload, users, calendar, money, home, settings, book)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core modules, shared UI, page shells, offline support and courses. Students need a
course to exist, so courses are foundational.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T007 [P] Create `js/core/errors.js` exporting `AppError` and the subclasses `ValidationError({fieldErrors, code?})`, `NotFoundError({entity, id})`, `ConflictError({reason})`, `StorageFullError({usage})`, `StorageCorruptError({key})`, `ImportError({problems})`, each with a readable `message` and a `details` object
- [X] T008 [P] Create `js/core/ids.js`: `newId()` using `crypto.randomUUID()`, `rollLabel(n)` → `SMIT-0001` (4-digit pad, grows past 9999), `receiptLabel(n)` → `RCPT-000001`
- [X] T009 [P] Create `js/core/dates.js` using local date parts only (never `toISOString()` for calendar dates): `today()`, `currentMonth()`, `toMonth(date)`, `isValidDate(str)` (rejects 2026-02-30), `isFuture(date)`, `compareDates(a,b)`, `monthsBetween(fromMonth, toMonth)` inclusive list, `firstOfMonth(month)`, `lastOfMonth(month)`, `formatDate(date)` → `DD-MM-YYYY`, `formatMonth(month)` → `Jan 2026`, `nowIso()`
- [X] T010 [P] Create `js/core/money.js`: `toPaisa(rupees)` (accepts whole-number strings or numbers, throws on decimals, negative or non-numeric), `toRupees(paisa)`, `formatRs(paisa)` → `Rs 2,000` via `Intl.NumberFormat('en-PK')`
- [X] T011 [P] Create `js/core/validate.js`: helpers returning an error message or `null`: `required`, `length(min,max)`, `oneOf(list)`, `phonePk` (strip spaces/dashes; accept `03XXXXXXXXX` or `+923XXXXXXXXX`) plus `normalizePhone` returning `03XXXXXXXXX`, `email`, `date` (real date), `notFuture`, `notBefore(other)`, `month`, `positiveInt`, `nonNegativeInt`; and `collect(rules)` that runs `{field: [value, ...checks]}` and throws `ValidationError` with all field errors at once
- [X] T012 Create `js/core/migrations.js`: `CURRENT_SCHEMA_VERSION = 1` and `migrate(data, fromVersion)` that runs registered step functions in order (none yet) and returns the data; throws if `fromVersion > CURRENT_SCHEMA_VERSION`
- [X] T013 Create `js/core/storage.js` per [contracts/storage-schema.md](contracts/storage-schema.md): collections `meta`, `courses`, `students`, `attendance`, `payments`, `activity` under `smit:` keys; `load()` reads all keys once (missing → defaults; parse/shape failure → `StorageCorruptError(key)`; runs `migrate`); `get(name)` returns the cached value; `commit({name: newValue, ...})` writes children before parents, keeps previous raw values, and on any failure (including `QuotaExceededError`) restores already-written keys and the cache, then throws `StorageFullError`; `nextRollNo()` and `nextReceiptNo()` increment `meta` counters inside the same commit as the record that uses them; `usage()` → `{chars, percent}` of a 5,000,000 budget; `readRaw()` returns raw strings for "Download raw data"; listens to `window` `storage` events for `smit:` keys, reloads the cache and dispatches a `data-changed` event; exports `on(event, fn)`; exports `useBackend(obj)` so `dev/selftest.js` can swap `localStorage` for an in-memory object with the same `getItem`/`setItem`/`removeItem` methods
- [X] T014 [P] Create `js/domain/activity.js`: `entry(type, text, ref)` returning a new `ActivityEntry` (so callers include it in their own `commit`), `prepend(list, entry)` capping at 50, and `recent(n = 5)`
- [X] T015 [P] Create `js/ui/dom.js`: `el(tag, attrs, ...children)` (strings become text nodes; supports `class`, `dataset`, `aria-*`, boolean attributes, `on: {event: fn}`), `icon(name)` (SVG `<use href="assets/icons.svg#name">` with `aria-hidden`), `qs`/`qsa`, `clear(node)`, `debounce(fn, ms)`, `getParam(name)` from the URL
- [X] T016 [P] Create `js/ui/toast.js`: `toast(message, {type: "success"|"error"|"info"})` appending to `#toasts` (`aria-live="polite"`; errors use `role="alert"`), auto-dismiss after 5 s (not for errors), close button
- [X] T017 [P] Create `js/ui/dialog.js`: `openDialog(dialogEl)` with `showModal()`, remembering `document.activeElement` and restoring focus on close; `closeDialog`; `confirmDialog({title, message, confirmLabel, danger})` building a dialog on the fly and resolving `true`/`false` (Esc and Cancel → `false`); `promptDialog({title, label, minLength, maxLength})` resolving the text or `null` (used for void reasons)
- [X] T018 [P] Create `js/ui/form.js`: `readForm(formEl)` → plain object of trimmed values; `showErrors(formEl, fieldErrors)` sets `aria-invalid`, fills each field's `#<name>-error` element (linked via `aria-describedby`), renders an `.error-summary` list of links at the top of the form and focuses it; `clearErrors(formEl)`; `fillForm(formEl, values)`
- [X] T019 [P] Create `js/ui/table.js`: `renderTable(container, {columns: [{key, label, render?, sortable?}], rows, emptyState, caption, sort, onSort})` producing a `<table>` inside `.table-wrap` with `<caption>`, `<th scope="col">`, sort buttons with `aria-sort`, `data-label` on cells for the card layout, built in a `DocumentFragment`; shows `emptyState` (a node) when `rows` is empty
- [X] T020 Create `js/ui/nav.js` exporting `initPage()` that every page module calls first: marks the current nav link `aria-current="page"`; wires the mobile menu button (`aria-expanded`, Esc closes); calls `storage.load()` and, on `StorageCorruptError`, replaces `main` with a notice naming the key and offering "Restore from backup" (link to `settings.html?recover=1`) and "Download raw data", then stops the page; shows a banner when `usage().percent > 80` linking to Settings; on `data-changed` shows a banner "Data changed in another tab" with a Reload button; registers `sw.js`
- [X] T021 Create `sw.js`: versioned cache name `smit-v1`; on `install` pre-cache every HTML page, CSS, JS module and asset listed in an `ASSETS` array (exclude `dev/`); on `activate` delete old caches; on `fetch` for same-origin GET use cache-first, falling back to network, and for navigations fall back to cached `index.html`
- [X] T022 Create the shared page shell in all 8 pages at the repository root (`index.html`, `students.html`, `student.html`, `attendance.html`, `fees.html`, `receipt.html`, `courses.html`, `settings.html`): `<html lang="en">`, `<meta charset>`, viewport meta, unique `<title>` ("Dashboard – SMIT Student Management" etc.) and `<meta name="description">`, favicon, `css/base.css`, `css/layout.css`, `css/components.css`, `css/print.css` (print media); skip link to `#main`; `<header>` with brand and `<nav aria-label="Main">` linking Dashboard, Students, Attendance, Fees, Courses, Settings; `<div id="banners">`; `<main id="main" tabindex="-1">` with an `<h1>`; `<div id="toasts">`; `<script type="module" src="js/pages/<page>.js">`
- [X] T023 Create `js/domain/courses.js` per contracts/modules.md: `listCourses`, `getCourse`, `createCourse({name, timing, monthlyFee})` (name 2–80, unique case-insensitive; fee whole rupees ≥ 0 stored in paisa; `feeHistory` `[{from: currentMonth(), amount}]`), `updateCourse` (name/timing only), `changeFee(id, {amount, from})` (adds or replaces the entry for `from`, keeps `feeHistory` sorted), `deleteCourse` (throws `ConflictError` if any student enrollment references the course), `feeFor(courseId, month)` (entry with the greatest `from` ≤ month; months before the first entry use the first entry); each change logs an activity entry in the same `commit`
- [X] T024 Create course management UI in `courses.html` and `js/pages/courses.js`: table of courses (name, timing, current fee, active student count from `smit:students` via storage); "Add course" dialog form (name, timing, monthly fee in rupees) with field errors; Edit dialog; "Change fee" dialog (new amount, effective month defaulting to the current month); Delete with `confirmDialog` showing the conflict reason when blocked; success and error toasts; empty state "No courses yet – add your first course"

**Checkpoint**: Pages load with shared navigation, courses can be managed and persist after reload, and the app loads offline after a first visit.

---

## Phase 3: User Story 1 – Manage student records (Priority: P1) 🎯 MVP

**Goal**: Add, list, search, filter, sort, view, edit, change course/status and delete students.

**Independent Test**: With only Phases 1–2 and this phase done, add, search, edit and delete students, reload, and confirm the records persist (spec US1 scenarios 1–6).

- [X] T025 [US1] Create `js/domain/students.js` core: `createStudent(input)` validating every field per data-model.md (required fields; name and guardian 2–100; gender; DOB real, not future, age 5–100 at admission; phone via `phonePk`, stored normalised; optional email and address ≤ 250; admission date not future and not before DOB; course exists), assigning `rollNo` via `nextRollNo()`, setting `enrollments [{courseId, from: admissionDate}]` and `statusHistory [{status: "active", from: admissionDate}]`, logging "Added <name> (SMIT-0001)"; `updateStudent(id, input)` (profile fields only, never `rollNo`); `getStudent` and `listStudents({text, courseId, status, sort, dir})` returning `StudentView` (adds `rollLabel`, `currentCourse`, `status`); `text` matches name, roll label or phone, case-insensitive
- [X] T026 [US1] Add to `js/domain/students.js`: exported helpers `courseOn(student, date)` and `statusOn(student, date)` (latest history entry with `from` ≤ date); `changeCourse(id, {courseId, from})` and `setStatus(id, {status, from})` (validate date not future and not before admission; reject no-op changes); `rosterFor(courseId, date)` returning students whose `courseOn` is the course and `statusOn` is active on that date, sorted by `rollNo`
- [X] T027 [US1] Add `deleteStudent(id)` to `js/domain/students.js`: in one `commit`, remove the student, remove their roll and mark from every attendance register (drop registers left empty), remove their payments, and log the deletion; return `{attendanceRemoved, paymentsRemoved}` counts
- [X] T028 [P] [US1] Create `js/pages/student-form.js` exporting `openStudentForm({student?, onSaved})`: a dialog form with labelled fields (full name, guardian name, gender radio group in a fieldset, date of birth, phone with hint "03XXXXXXXXX", email, address textarea, course select, admission date; course and admission date are shown only when adding), `max` set to today on date inputs, inline field errors via `form.js`, calls `createStudent`/`updateStudent`, success toast with the roll number, calls `onSaved`; if no courses exist it shows a message linking to `courses.html` instead of the form
- [X] T029 [US1] Build the student list in `students.html` and `js/pages/students.js`: page header with "Add student" button; labelled search input (debounced 200 ms), course filter, status filter (Active default, Inactive, All), sort select; results count in a polite live region; table columns Roll No, Name, Guardian, Course, Phone, Status badge, Actions (View link to `student.html?id=…`, Edit, Delete); delete uses `confirmDialog` naming the student and stating their attendance and fee records will also be deleted; empty states for "no students yet" and "no matches"; long names truncated with full text in `title`
- [X] T030 [US1] Build the student details page in `student.html` and `js/pages/student-detail.js`: read `?id`; not-found state with link back to the list; profile section (definition list with all fields, dates formatted, current course, status, admission date); actions Edit (reuses `openStudentForm`), "Change course" dialog (course select + effective date), "Change status" dialog (Active/Inactive + effective date), Delete (confirm, then redirect to `students.html` with a toast via `sessionStorage` message); empty `<section id="attendance-summary">` and `<section id="fee-summary">` placeholders for US2 and US3; set `document.title` to the student's name
- [X] T031 [US1] Validate US1 by hand against spec US1 scenarios 1–6 and the quality gates in [quickstart.md](quickstart.md) (keyboard only, 360/768/1280px, no console errors, reload persistence); fix any failures in the US1 files

**Checkpoint**: MVP: student records work end to end and persist.

---

## Phase 4: User Story 2 – Track attendance (Priority: P2)

**Goal**: Mark daily attendance per course and date, correct past dates, and view history and rates.

**Independent Test**: With some students added, mark attendance for two dates, correct one, and check a student's attendance rate (spec US2 scenarios 1–5).

- [X] T032 [US2] Create `js/domain/attendance.js` register functions: `getRegister(courseId, date)` (reject future dates with `ValidationError`; roster from `rosterFor`; marks from the saved register matched by roll number; saved students no longer on the roster are included with their mark; returns `{roster, saved, savedAt}`); `saveRegister(courseId, date, marks)` (every roster student must have `P`/`A`/`L`; builds `rolls` sorted and the `marks` string; replaces any register with id `${courseId}|${date}`; logs "Attendance saved: <course>, DD-MM-YYYY"; returns counts)
- [X] T033 [US2] Add reporting to `js/domain/attendance.js`: `studentHistory(studentId, {from, to})` (scan registers for the student's roll; rate = P ÷ (P + A), `null` when P + A = 0); `courseSummary(courseId, {from, to})` (per-date counts, validate `from ≤ to`); `todaySummary()` across all courses (`marked`, `present`, `rate` or `null`)
- [X] T034 [US2] Build the register in `attendance.html` and `js/pages/attendance.js`: course select and date input (`max` today, default today); roster table with one radio group per student (Present/Absent/Leave, `aria-label` including the student name, default Present for unsaved registers); "Mark all present" and "Mark all absent" buttons; Save button; after saving show the summary (present/absent/leave counts) and a toast; notice "Already saved on DD-MM-YYYY – changes will replace it" when reopening; warn before leaving with unsaved changes (`beforeunload`); empty states for "no courses" and "no active students in this course on this date"
- [X] T035 [US2] Add a range report to `attendance.html` and `js/pages/attendance.js`: course select plus from/to dates (default the last 30 days) showing per-date present/absent/leave counts from `courseSummary`, with an empty state when no registers exist in the range
- [X] T036 [US2] Fill `<section id="attendance-summary">` in `student.html` via `js/pages/student-detail.js`: attendance rate (or "—"), present/absent/leave counts, from/to filter (default last 30 days), and a list of dates with status badges
- [X] T037 [US2] Validate US2 by hand against spec US2 scenarios 1–5 and the quickstart quality gates; include a register of 30 students on a 360px screen; fix failures in the US2 files

**Checkpoint**: Students and attendance both work on their own.

---

## Phase 5: User Story 3 – Manage fees (Priority: P3)

**Goal**: Record and void payments, show per-month status and outstanding dues, print receipts.

**Independent Test**: With some students added, record full and partial payments and confirm balances, receipts and the dues list (spec US3 scenarios 1–5).

- [X] T038 [US3] Create `js/domain/fees.js` ledger logic exactly as "Derived: Fee Due" in data-model.md: `studentLedger(studentId)` iterating months from the admission month to `currentMonth()`, skipping months where the student was inactive for the whole month, using `courseOn` (1st of month, or admission date for the admission month) and `feeFor`, summing non-voided allocations, returning per-month `{month, due, allocated, status, credit}` and totals; `suggestAllocations(studentId, amountPaisa)` filling the oldest unpaid/partial months first
- [X] T039 [US3] Add payments to `js/domain/fees.js`: `recordPayment({studentId, amount, allocations, paidOn, method, note, confirmOverpay})` (amount > 0 whole rupees; `paidOn` real and not future; method in cash/bank/other; note ≤ 200; allocations non-empty, unique months, each > 0, months within the student's ledger, sum equals amount; if any month would exceed its due and `confirmOverpay` is not true, throw `ValidationError` with `code: "OVERPAY"`; assigns `receiptNo` via `nextReceiptNo()`; logs activity); `voidPayment(id, reason)` (reason 3–200; already-voided → `ConflictError`); `listPayments({studentId, from, to, includeVoided})`; `duesList({courseId})`; `collectedInMonth(month)`
- [X] T040 [US3] Build "Record payment" in `fees.html` and `js/pages/fees.js`: student picker (search by name or roll; preselect from `?student=<id>`); a mini ledger of the selected student's unpaid and partial months; amount (rupees), paid-on date (`max` today, default today), method, note; allocation editor rows (month select + amount) pre-filled by `suggestAllocations` when the amount changes, editable, showing the remaining unallocated amount; on `OVERPAY` show `confirmDialog` and resubmit with `confirmOverpay: true`; on success show a toast with "View receipt" link to `receipt.html?id=<paymentId>` and reset the form
- [X] T041 [US3] Add "Payments" and "Dues" sections to `fees.html` and `js/pages/fees.js`: payments table (receipt no, date, student, months, amount, method, status; filters date range and "show voided"; Void action using `promptDialog` for the reason); dues table from `duesList` (roll, name, course, unpaid months, outstanding amount, "Record payment" link) with a course filter, sorted by amount owed; empty states for both
- [X] T042 [US3] Build the receipt in `receipt.html` and `js/pages/receipt.js`: read `?id`; show institute name, receipt label, date, student name and roll, course, months covered with amounts, total, method, note, and a "VOID – <reason>" stamp if voided; Print button calling `window.print()`; not-found state; print layout from `css/print.css`
- [X] T043 [US3] Fill `<section id="fee-summary">` in `student.html` via `js/pages/student-detail.js`: totals (due, paid, outstanding), month-by-month ledger table with status badges and credit notes, payments list with receipt links and Void action, and a "Record payment" link to `fees.html?student=<id>`
- [X] T044 [US3] Validate US3 by hand against spec US3 scenarios 1–5 and the quickstart quality gates, plus: a student who joined mid-month, a course fee change, a student made inactive for a full month, and a printed receipt preview; fix failures in the US3 files

**Checkpoint**: Students, attendance and fees all work on their own.

---

## Phase 6: User Story 4 – Dashboard overview (Priority: P4)

**Goal**: Key figures and recent activity at a glance, each linking to its section.

**Independent Test**: With sample data, open the dashboard and compare every figure to the source records (spec US4 scenarios 1–3).

- [X] T045 [US4] Build the dashboard markup in `index.html`: `<h1>Dashboard</h1>`; four stat cards as links (Active students → `students.html`, Today's attendance → `attendance.html`, Collected this month → `fees.html#payments`, Outstanding dues → `fees.html#dues`); "Recent activity" list; a welcome empty state with links to add the first course and student
- [X] T046 [US4] Create `js/pages/dashboard.js`: active student count via `listStudents({status: "active"})`; today's attendance from `todaySummary()` (shows "Not marked yet" when `marked` is 0); `collectedInMonth(currentMonth())`; total outstanding from `duesList()`; latest 5 entries from `recent(5)` with relative dates and links to their record where `ref` exists; welcome state when there are no courses and no students
- [X] T047 [US4] Validate US4 by hand against spec US4 scenarios 1–3 (counts match manual counts, "Not marked yet" case, empty state) and the quickstart quality gates; fix failures in the US4 files

**Checkpoint**: Dashboard reflects all data correctly.

---

## Phase 7: User Story 5 – Back up and restore data (Priority: P5)

**Goal**: Export all data to a file and restore it, with no damage on invalid files.

**Independent Test**: Export, clear the `smit:` keys, import the file and confirm everything is back; import a broken file and confirm nothing changes (spec US5 scenarios 1–3).

- [X] T048 [US5] Create `js/domain/backup.js`: `exportData()` building the object in [contracts/backup-format.schema.json](contracts/backup-format.schema.json) with `app: "smit-sms"`, returning `{filename: "smit-backup-YYYY-MM-DD.json", blob}` and setting `meta.lastBackupAt`; `validateBackup(text)` (JSON parse; `app`; `schemaVersion` ≤ current, migrating older; every required field and type from the schema checked by hand-written code; unique ids, roll numbers and receipt numbers; every enrollment `courseId`, payment `studentId` and register `courseId` exists; `meta` counters greater than the highest used numbers) collecting all problems into `ImportError({problems})` and otherwise returning record counts; `importData(text)` validating first, then replacing every collection in one `commit` and logging `data.import`
- [X] T049 [US5] Build Settings in `settings.html` and `js/pages/settings.js`: "Back up" section with Export button (downloads via a temporary object URL) and "Last backup: DD-MM-YYYY" or "Never"; "Restore" section with a labelled file input accepting `.json`, showing the validation summary (counts) or the list of problems, then `confirmDialog` "This replaces all current data" before `importData`; "Storage" section with a `<meter>` and text showing percent used
- [X] T050 [US5] Add recovery mode to `js/pages/settings.js` and `js/core/storage.js`: when opened as `settings.html?recover=1` after a `StorageCorruptError`, skip normal loading, show which key is unreadable, offer "Download raw data" (saves `readRaw()` as a file) and the Restore flow, which on success overwrites the corrupt keys
- [X] T051 [US5] Validate US5 by hand against spec US5 scenarios 1–3 plus: a backup from another browser, a hand-corrupted `smit:students` value (recovery flow), and an edited backup with a missing course reference (rejected, data untouched); fix failures in the US5 files

**Checkpoint**: All five user stories work independently.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Checks across all stories, developer tools and documentation

- [X] T052 [P] Create `dev/selftest.html` and `dev/selftest.js`: console assertions printing PASS/FAIL for `dates.js` (invalid dates, month ranges, formatting), `money.js` (paisa conversion, formatting), attendance rate (including the P + A = 0 case), and fee ledgers built from fixed in-memory data (mid-month admission, fee change, course change, full inactive month, partial, overpayment credit, voided payment ignored); domain functions are exercised against an in-memory backend set with `useBackend()` from `js/core/storage.js`, never real `localStorage`
- [X] T053 [P] Create `dev/seed.html` and `dev/seed.js`: buttons to generate sample data (5 courses, 1,000 students with 300 active, 1 year of attendance and payments) through the domain modules, and to report storage usage afterwards; warns that it replaces current data and suggests exporting first
- [X] T054 Check performance with seed data: search and filters respond in under 1 s with 1,000 students (SC-004), the attendance register for the largest course renders smoothly, and storage stays under 50%; optimise rendering or debouncing in the affected `js/pages/*.js` files if not
- [X] T055 Check every spec edge case by hand: duplicate names, deleting a course with students, inactive students, mid-month joins, storage full (fill storage from the DevTools console, then save), unreadable data, very long names and addresses, text containing `<b>` shown as plain text, and two tabs open; fix failures in the affected files
- [ ] T056 Accessibility pass on all 8 pages: keyboard-only walkthrough of every task, focus order and visible focus, dialogs trap and restore focus and close on Esc, heading order, form error announcements (test with Windows Narrator or NVDA), contrast check; fix in HTML/CSS/JS as needed
  - *Partly done 2026-12-18:* automated scan (labels, names, ids, aria references, headings) passed on all 8 pages; keyboard checks of dialogs (Esc, focus trap, focus return) passed. **Still to do:** screen-reader pass with NVDA or Narrator, and a contrast check with a tool.
- [X] T057 Responsive pass on all 8 pages at 360px, 768px and 1280px: no horizontal page scroll, tables readable as cards on phones, 44px touch targets; fix in `css/*.css`
- [X] T058 Update the `ASSETS` list in `sw.js` to match every shipped file and bump the cache name; confirm offline reload works for all pages
- [ ] T059 Run Lighthouse (mobile) on all 8 pages and fix issues until Performance, Accessibility, Best Practices and SEO are each ≥ 90
  - *Not run:* Lighthouse is not available in the embedded test browser. Run it from Chrome DevTools.
- [X] T060 [P] Create `README.md`: what the app does, how to run it with a static server, the data-on-this-device warning with backup advice, browser support, and folder layout
- [ ] T061 Run the full [quickstart.md](quickstart.md) walkthrough and quality gates in Chrome, Firefox and Edge (and Safari if available) and record the result in `specs/001-student-management-system/checklists/release.md`
  - *Partly done:* walkthrough passed in the embedded Chromium browser only. **Still to do:** Chrome, Firefox, Edge (and Safari), then record results in checklists/release.md.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup; blocks all user stories
- **User Stories (Phases 3–7)**: Depend on Foundational; see below
- **Polish (Phase 8)**: Depends on all user stories

### User Story Dependencies

- **US1 (P1)**: After Foundational. No dependency on other stories.
- **US2 (P2)**: Needs `rosterFor`/`courseOn`/`statusOn` from US1 (T026) and students to exist; T036 adds to the US1 details page (T030).
- **US3 (P3)**: Needs `courseOn`/`statusOn` from US1 (T026); T043 adds to the details page (T030). Independent of US2.
- **US4 (P4)**: Reads from US1, US2 and US3 domain modules (T025, T033, T039). Build it last of the four, or show "—" for figures whose module is missing.
- **US5 (P5)**: Only needs Foundational storage; works with whatever collections exist. Can be built any time after Phase 2.

```text
Setup → Foundational ─┬─► US1 ─┬─► US2 ─┐
                      │        └─► US3 ─┼─► US4 ─► Polish
                      └─► US5 ──────────┘
```

### Within Each User Story

- Domain module tasks before page tasks
- Tasks in the same file run in order (e.g. T025 → T026 → T027 in `js/domain/students.js`)
- Validation task last

### Parallel Opportunities

- Setup: T002–T006 together.
- Foundational: T007–T011 together, then T012; T014–T019 together after T013 (T014 needs storage); T020–T024 follow in order.
- US1: T028 (student form) in parallel with T025–T027 (domain).
- After US1's T026: US2 (T032–T035) and US3 (T038–T042) can run in parallel. Their detail-page tasks (T036, T043) both edit `js/pages/student-detail.js`, so do them one after the other.
- US5 (T048–T050) can run in parallel with US2/US3.
- Polish: T052, T053, T060 together.

---

## Parallel Example: Phase 2 foundation

```text
Task: "Create js/core/errors.js"   (T007)
Task: "Create js/core/ids.js"      (T008)
Task: "Create js/core/dates.js"    (T009)
Task: "Create js/core/money.js"    (T010)
Task: "Create js/core/validate.js" (T011)
```

## Parallel Example: after US1

```text
Developer A: US2 – T032 → T033 → T034 → T035
Developer B: US3 – T038 → T039 → T040 → T041 → T042
Developer C: US5 – T048 → T049 → T050
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup → Phase 2 Foundational (includes courses)
2. Phase 3 US1
3. **Stop and validate** with T031; demo student records

### Incremental Delivery

1. Foundation → US1 (MVP) → validate
2. US2 attendance → validate
3. US3 fees → validate
4. US4 dashboard → validate
5. US5 backup → validate
6. Polish and release check

Commit after each task or logical group; each checkpoint leaves a working app.

---

## Notes

- [P] = different files and no dependency on unfinished tasks.
- Story labels map tasks to spec.md user stories for traceability.
- No automated test tasks: the spec did not request them; validation tasks (T031, T037, T044, T047, T051) and the dev self-test (T052) cover correctness.
- Avoid adding features not in spec.md (constitution Principle VI).
