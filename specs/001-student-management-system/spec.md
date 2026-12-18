# Feature Specification: Student Management System

**Feature Branch**: `001-student-management-system`
**Created**: 2026-12-18
**Status**: Draft
**Input**: User description: "A Student Management System web application for an educational institute.
It will include a dashboard, student records management, attendance tracking, and fee management.
Build it using HTML, CSS, JavaScript, and LocalStorage. No backend or database is required."

## User Scenarios & Testing *(mandatory)*

The single user role is the **institute administrator** (office staff or a teacher acting as admin)
who runs the app on their own device.

### User Story 1 - Manage student records (Priority: P1)

The administrator adds students with their personal and enrolment details, views them in a list,
searches and filters them, opens a student's details, edits them, and removes students who have
left.

**Why this priority**: Every other feature (attendance, fees, dashboard) depends on students
existing. On its own it already replaces a paper or spreadsheet register.

**Independent Test**: Add, search, edit and delete students with nothing else built; reload the
page and confirm the records are still there.

**Acceptance Scenarios**:

1. **Given** an empty student list, **When** the admin fills in the required fields and saves,
   **Then** the student appears in the list with an auto-assigned unique roll number and a
   success message.
2. **Given** the add form, **When** the admin saves with a required field empty or an invalid
   value (e.g. a malformed phone number), **Then** the student is not saved and each problem is
   shown next to its field.
3. **Given** 50 students, **When** the admin types part of a name, roll number or phone number in
   search, **Then** only matching students are listed.
4. **Given** a student, **When** the admin edits their course and saves, **Then** the list and the
   details view show the new course.
5. **Given** a student, **When** the admin chooses delete, **Then** a confirmation states that the
   student's attendance and fee records will also be removed; confirming removes all of them,
   cancelling changes nothing.
6. **Given** saved students, **When** the page is reloaded or the browser is reopened, **Then** all
   students are still present.

---

### User Story 2 - Track attendance (Priority: P2)

For a chosen course/batch and date, the administrator sees the batch's active students and marks
each one Present, Absent or Leave, then saves. They can reopen a past date to correct it and view
each student's attendance history and percentage.

**Why this priority**: Daily attendance is the most frequent task after enrolment.

**Independent Test**: With some students already added, mark attendance for two dates, correct
one, and check a student's attendance percentage.

**Acceptance Scenarios**:

1. **Given** a batch with 20 active students, **When** the admin opens today's register, **Then**
   all 20 are listed, defaulting to Present, and a "mark all" control is available.
2. **Given** a completed register, **When** the admin saves, **Then** the record is stored for that
   batch and date and a summary (present/absent/leave counts) is shown.
3. **Given** attendance already saved for a date, **When** the admin opens that date again,
   **Then** the saved marks are shown and can be changed and re-saved (no duplicate record).
4. **Given** a student with 8 present and 2 absent days, **When** their history is viewed,
   **Then** it shows each date's status and an attendance rate of 80%.
5. **Given** a date in the future, **When** the admin tries to mark attendance, **Then** it is
   refused with an explanation.

---

### User Story 3 - Manage fees (Priority: P3)

Each course has a monthly fee. The administrator records payments for a student (amount, date,
month(s) covered, method), sees what each student has paid and still owes, and lists students
with outstanding dues. A printable receipt is available for each payment.

**Why this priority**: Fee tracking matters for the institute's income but happens less often
than attendance.

**Independent Test**: With some students added, record full and partial payments and confirm the
outstanding balances and defaulter list are correct.

**Acceptance Scenarios**:

1. **Given** a student enrolled in a course with a monthly fee of 2,000, **When** the admin
   records a payment of 2,000 for January, **Then** January shows as Paid and a receipt with a
   unique receipt number can be viewed and printed.
2. **Given** a payment of 1,000 against a 2,000 month, **When** saved, **Then** the month shows as
   Partial with 1,000 outstanding.
3. **Given** a payment amount of zero, a negative amount, or more than what is due without
   confirmation, **When** saved, **Then** it is rejected (or confirmation is requested for
   overpayment) with a clear message.
4. **Given** several students with unpaid months, **When** the admin opens the dues list, **Then**
   each student is listed with the months and total amount owed, sorted by amount owed.
5. **Given** a payment entered by mistake, **When** the admin voids it with a reason, **Then** it no
   longer counts toward totals but stays visible in the history marked "Void".

---

### User Story 4 - Dashboard overview (Priority: P4)

On opening the app the administrator sees key figures at a glance: total active students,
today's attendance rate, fees collected this month, total outstanding dues, and recent activity,
with links to each section.

**Why this priority**: Useful summary, but only valuable once the other data exists.

**Independent Test**: With sample data in place, open the dashboard and compare each figure to
the source records.

**Acceptance Scenarios**:

1. **Given** 30 active and 5 inactive students, **When** the dashboard opens, **Then** it shows 30
   active students.
2. **Given** today's attendance of 18 present out of 20 marked, **When** the dashboard opens,
   **Then** today's attendance shows 90%; if no attendance is marked today it says so instead of
   showing 0%.
3. **Given** no data at all, **When** the dashboard opens, **Then** it shows a welcome state with a
   prompt to add the first student.

---

### User Story 5 - Back up and restore data (Priority: P5)

Because all data lives on one device, the administrator can download a full backup file and
restore it later or on another device.

**Why this priority**: Protects against data loss; required by the constitution, but used
occasionally.

**Independent Test**: Export, clear the data, import the file, and confirm everything is back.

**Acceptance Scenarios**:

1. **Given** existing data, **When** the admin exports, **Then** a single dated backup file
   containing all students, courses, attendance and fees is downloaded.
2. **Given** a valid backup file, **When** the admin imports it and confirms that current data
   will be replaced, **Then** all data from the file is restored.
3. **Given** an invalid or corrupted file, **When** the admin imports it, **Then** an error is
   shown and existing data is untouched.

---

### Edge Cases

- Two students with the same name: allowed; they are told apart by roll number.
- A course is deleted while students are enrolled: blocked until students are moved or marked
  inactive.
- A student is marked inactive: hidden from new attendance registers and does not accrue new
  monthly fees, but their history remains.
- A student joins mid-month: fees accrue from their admission month; attendance only from their
  admission date.
- Device storage is full: the save fails with a message advising export and cleanup; nothing
  already saved is lost.
- Stored data is unreadable (corrupted): the app reports the problem, offers to restore from a
  backup, and does not silently overwrite it.
- Very long names or addresses: shown truncated in lists, in full on the details view.
- Text containing markup characters (e.g. `<b>`): shown as plain text.
- App open in two browser tabs: the more recent save wins; the other tab shows updated data
  after reload.

## Requirements *(mandatory)*

### Functional Requirements

**Courses / batches**

- **FR-001**: Admin MUST be able to create, edit and delete courses/batches, each with a name,
  timing (free text) and monthly fee.
- **FR-002**: System MUST prevent deleting a course that has active students.

**Students**

- **FR-003**: Admin MUST be able to add a student with: full name, father/guardian name, gender,
  date of birth, phone number, email (optional), address (optional), course/batch, admission date,
  and status (Active/Inactive).
- **FR-004**: System MUST assign each student a unique, never-reused roll number on creation.
- **FR-005**: System MUST validate required fields, phone format, email format (if given), and that
  dates are real dates not in the future (admission date and date of birth).
- **FR-006**: Admin MUST be able to list students with search (name, roll number, phone) and
  filters (course, status), and sort by name, roll number or admission date.
- **FR-007**: Admin MUST be able to view a student's details page showing their profile,
  attendance summary and fee summary.
- **FR-008**: Admin MUST be able to edit any student field except roll number.
- **FR-009**: Admin MUST be able to delete a student after a confirmation that names the student
  and states their attendance and fee records will be deleted too.

**Attendance**

- **FR-010**: Admin MUST be able to open a register for one course and one date (today or past)
  listing that course's active students enrolled on or before that date.
- **FR-011**: Each student MUST be markable Present, Absent or Leave; the register MUST default to
  Present and offer a mark-all control.
- **FR-012**: System MUST keep at most one attendance record per student per date; re-saving a
  date replaces the earlier marks.
- **FR-013**: System MUST show each student's attendance history and rate, calculated as
  Present ÷ (Present + Absent); Leave days are excluded from the rate.
- **FR-014**: Admin MUST be able to view a course's attendance for a chosen date range.

**Fees**

- **FR-015**: System MUST treat each active student as owing their course's monthly fee for every
  month from their admission month to the current month.
- **FR-016**: Admin MUST be able to record a payment with amount, payment date, month(s) covered,
  method (Cash, Bank transfer, Other) and an optional note.
- **FR-017**: System MUST reject zero or negative amounts and ask for confirmation when a payment
  exceeds the amount due.
- **FR-018**: System MUST show each month's status per student as Paid, Partial or Unpaid, with
  totals paid and outstanding.
- **FR-019**: System MUST give each payment a unique receipt number and provide a printable
  receipt.
- **FR-020**: Admin MUST be able to void a payment with a reason; voided payments are excluded from
  totals but remain visible and marked Void. Payments MUST NOT be hard-deleted individually.
- **FR-021**: Admin MUST be able to list all students with outstanding dues, filterable by course
  and sorted by amount owed.

**Dashboard**

- **FR-022**: Dashboard MUST show: active student count, today's attendance rate (or "not marked
  yet"), fees collected in the current month, total outstanding dues, and the 5 most recent
  actions (students added, attendance saved, payments recorded).
- **FR-023**: Every dashboard figure MUST link to the section it summarises.

**Data & general**

- **FR-024**: All data MUST persist on the device across page reloads and browser restarts, and
  the app MUST work without an internet connection after first load.
- **FR-025**: Admin MUST be able to export all data to a single backup file and import such a file
  to replace current data after confirmation; invalid files MUST be rejected without changing
  data.
- **FR-026**: Every destructive action (delete, void, import) MUST require confirmation.
- **FR-027**: Every save MUST show a success or error message; error messages MUST say what to fix.
- **FR-028**: All lists MUST show a helpful empty state when there is nothing to show.
- **FR-029**: All screens MUST be usable on phone, tablet and desktop, and fully operable by
  keyboard (per constitution Principles III and IV).
- **FR-030**: Amounts MUST be shown in Pakistani Rupees (Rs) with thousands separators; dates as
  DD-MM-YYYY.

### Key Entities

- **Course**: A course or batch students enrol in. Name, timing, monthly fee, created date.
- **Student**: A person enrolled at the institute. Roll number, personal details, contact
  details, course, admission date, status. Belongs to one course.
- **Attendance Record**: One student's status (Present/Absent/Leave) on one date for their course.
  Unique per student and date.
- **Payment**: Money received from one student. Receipt number, amount, payment date, months
  covered, method, note, and void status with reason.
- **Fee Due** (derived, not entered): what a student owes per month, worked out from their course
  fee, admission month and payments.
- **Activity Entry**: A short log of recent actions shown on the dashboard.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An administrator can add a new student in under 1 minute.
- **SC-002**: Attendance for a batch of 30 students can be marked and saved in under 1 minute.
- **SC-003**: A fee payment can be recorded and its receipt printed in under 45 seconds.
- **SC-004**: Search and filter results appear in under 1 second with 1,000 students stored.
- **SC-005**: 100% of saved data is still present after reloading the page and after restarting
  the browser.
- **SC-006**: A backup exported and then imported restores 100% of records with no differences.
- **SC-007**: Every dashboard figure matches a manual count of the source records.
- **SC-008**: A first-time user completes the add-student, mark-attendance and record-payment
  tasks without help on the first attempt.
- **SC-009**: Every screen is usable without horizontal scrolling at phone, tablet and desktop
  widths, and every task can be completed using only the keyboard.

## Assumptions

- **Single user, no login**: one administrator uses the app on their own device. There are no
  user accounts or roles, because data stored only on the device cannot be meaningfully
  protected by an in-app password (constitution: Technical Constraints & Security). Device-level
  security (screen lock) is the user's responsibility.
- **One course per student**: a student is enrolled in exactly one course/batch at a time; changing
  course moves them going forward.
- **Monthly fee model**: fees are a fixed monthly amount set per course; no admission fees,
  discounts, scholarships or fines in this version.
- **Currency and locale**: Pakistani Rupees and DD-MM-YYYY dates (SMIT is assumed to be a
  Pakistan-based institute).
- **Daily attendance**: one attendance mark per student per day; no per-lecture attendance.
- **Data scope**: data stays on the device it was entered on; moving to another device is done by
  backup and restore. No syncing between devices.
- **Scale**: up to about 1,000 students and three years of attendance and payments.

## Out of Scope

- Student, parent or teacher logins and portals.
- Online fee payment, SMS or email notifications.
- Exams, grades, results, timetables and certificates.
- Multi-device sync or any server-side storage.
- Discounts, scholarships, late-fee fines and refunds.
