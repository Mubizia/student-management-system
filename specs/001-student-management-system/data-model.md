# Data Model: Student Management System

**Feature**: 001-student-management-system | **Date**: 2026-12-18 | **Schema version**: 1

All data is stored in `localStorage` under keys prefixed `smit:` (see
[contracts/storage-schema.md](contracts/storage-schema.md)). Conventions:

- `id`: string from `crypto.randomUUID()`; never changes.
- `createdAt`, `updatedAt`: full ISO timestamps.
- Dates `YYYY-MM-DD` (local calendar date); months `YYYY-MM`.
- Money: integer **paisa** (Rs 1 = 100). UI accepts whole rupees only.

## Meta (`smit:meta`)

| Field | Type | Rules |
|---|---|---|
| `schemaVersion` | integer | Currently `1`. Migrations run on load when lower. |
| `nextRollNo` | integer | Starts at 1; only increases. |
| `nextReceiptNo` | integer | Starts at 1; only increases. |
| `createdAt` | ISO timestamp | When data was first created. |
| `lastBackupAt` | ISO timestamp \| null | Set on each successful export; shown in Settings. |

## Course (`smit:courses`: array)

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required, unique. |
| `name` | string | Required, 2–80 chars, unique (case-insensitive, trimmed). |
| `timing` | string | Optional, ≤ 80 chars (e.g. "Mon/Wed/Fri 6–8 pm"). |
| `feeHistory` | `{from: YYYY-MM, amount: paisa}[]` | At least one entry; sorted by `from`; `amount` integer ≥ 0. Current fee = last entry. The first entry is created with `from: "0000-01"` ("since the start") so a later change never rewrites earlier months, even for students admitted with a date before the course was created. |
| `createdAt`, `updatedAt` | ISO | |

- Changing the monthly fee appends `{from: <month chosen, default current month>, amount}`; past
  months keep their old fee.
- **Delete** allowed only when no student is currently Active in it (FR-002). Students who were
  ever in a deleted course: delete is blocked if any enrollment references it (keeps history
  valid); the UI tells the admin to keep the course instead.

## Student (`smit:students`: array)

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required, unique. |
| `rollNo` | integer | Assigned from `meta.nextRollNo`; unique; never edited or reused. Shown `SMIT-0001`. |
| `fullName` | string | Required, 2–100 chars. |
| `guardianName` | string | Required, 2–100 chars. |
| `gender` | `"male" \| "female" \| "other"` | Required. |
| `dateOfBirth` | date | Required; real date; not in the future; age 5–100 at admission. |
| `phone` | string | Required; Pakistani mobile `03XXXXXXXXX` or `+923XXXXXXXXX` (spaces/dashes stripped before check, stored as `03XXXXXXXXX`). |
| `email` | string | Optional; basic email format. |
| `address` | string | Optional, ≤ 250 chars. |
| `admissionDate` | date | Required; not in the future; not before date of birth. |
| `enrollments` | `{courseId, from: date}[]` | At least one; first `from` = `admissionDate`; sorted. Current course = last entry. |
| `statusHistory` | `{status: "active" \| "inactive", from: date}[]` | At least one; first is `active` from `admissionDate`. Current status = last entry. |
| `createdAt`, `updatedAt` | ISO | |

- `courseId` in enrollments must exist in courses.
- **Course change**: appends an enrollment from the chosen date (default today).
- **Status change**: appends a status entry from the chosen date (default today).
- **Delete**: removes the student, their attendance marks and their payments (after confirmation
  naming the student, FR-009). Roll number is not reused.

### Student state transitions

```text
          create
            │
            ▼
   ┌──── active ◄────┐
   │                 │ reactivate (from date)
   │ deactivate      │
   └──► inactive ────┘
any state ── delete (confirmed) ──► removed with attendance + payments
```

## Attendance Register (`smit:attendance`: array)

One register = one course on one date.

| Field | Type | Rules |
|---|---|---|
| `id` | string | `${courseId}|${date}`, unique (FR-012). |
| `courseId` | string | Must exist. |
| `date` | date | Not in the future; on/after course `createdAt` date. |
| `rolls` | integer[] | Roll numbers of students marked, in roll order. |
| `marks` | string | Same length as `rolls`; each char `P`, `A` or `L`. |
| `savedAt` | ISO | Last save time. |

- Register roster = students enrolled in that course on that date and active on that date
  (derived from `enrollments` and `statusHistory`).
- Re-saving the same course and date replaces the register (no duplicates).
- Reopening an old register: students now on the roster but missing from `rolls` show as
  unmarked; students in `rolls` no longer on the roster keep their saved mark.
- Deleting a student removes their roll and mark from every register; a register left empty is
  removed.

### Derived: attendance rate (FR-013)

`rate = P ÷ (P + A)` over a student's marks in the chosen range; `L` excluded. If `P + A = 0`,
rate is "—" (not 0%).

## Payment (`smit:payments`: array)

| Field | Type | Rules |
|---|---|---|
| `id` | string | Required, unique. |
| `receiptNo` | integer | From `meta.nextReceiptNo`; unique; never reused. Shown `RCPT-000001`. |
| `studentId` | string | Must exist. |
| `amount` | paisa | Integer > 0 (FR-017). Equals the sum of `allocations`. |
| `allocations` | `{month: YYYY-MM, amount: paisa}[]` | At least one; months unique within the payment; each amount > 0; months within the student's billable months. |
| `paidOn` | date | Required; not in the future. |
| `method` | `"cash" \| "bank" \| "other"` | Required. |
| `note` | string | Optional, ≤ 200 chars. |
| `voided` | `null \| {at: ISO, reason: string}` | Reason required (3–200 chars) when voiding. |
| `createdAt` | ISO | Payments are never edited; a mistake is voided and re-entered. |

- **Overpayment**: if an allocation would make a month's total allocated exceed its due, the UI
  asks for confirmation (FR-017); confirmed excess is kept and shown as "Paid (+Rs X credit)".
- **No hard delete** of a single payment (FR-020); payments disappear only when their student is
  deleted.

### Payment state transitions

```text
recorded ──void (reason)──► voided   (one-way; excluded from all totals)
```

## Derived: Fee Due (not stored)

For a student and month `m` from admission month to the current month:

1. Skip `m` if the student's status on the 1st of `m` is `inactive` **and** was inactive for the
   whole month. (A student active on any day of the month owes that month.)
2. `course` = the student's enrollment in effect on the 1st of `m` (or on the admission date for
   the admission month).
3. `due` = that course's `feeHistory` amount in effect for `m`.
4. `allocated` = sum of non-voided payment allocations for `m`.
5. Status: `Paid` if `allocated ≥ due`; `Partial` if `0 < allocated < due`; `Unpaid` if 0.
   A month with `due = 0` is shown as "No fee".

Totals: `outstanding = Σ max(due − allocated, 0)`; `paidThisMonth` (dashboard) = sum of
non-voided payment `amount` with `paidOn` in the current month.

## Activity Entry (`smit:activity`: array, newest first)

| Field | Type | Rules |
|---|---|---|
| `id` | string | |
| `type` | `"student.add" \| "student.update" \| "student.delete" \| "attendance.save" \| "payment.add" \| "payment.void" \| "course.add" \| "course.update" \| "course.delete" \| "data.import"` | |
| `text` | string | Plain-text summary, e.g. "Added Ali Khan (SMIT-0012)". |
| `at` | ISO | |
| `ref` | string \| null | Related record id for linking. |

Capped at the latest 50 entries. Dashboard shows the latest 5 (FR-022).

## Relationships

```text
Course 1 ──< Enrollment >── 1 Student 1 ──< Payment
   │                             │
   └──< Attendance Register >────┘ (via rollNo in rolls[])
```
