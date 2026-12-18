# Contract: Module Interfaces

Page scripts (`js/pages/*`) call only the domain modules below; domain modules call only
`core/*`. All functions are synchronous (`localStorage` is synchronous).

## Error taxonomy

Every failure throws one of these (from `js/core/errors.js`). Pages catch them and show a toast or
field messages.

| Error | When | `details` |
|---|---|---|
| `ValidationError` | Input fails rules | `{ fieldErrors: { [field]: message } }` |
| `NotFoundError` | Id does not exist | `{ entity, id }` |
| `ConflictError` | Action blocked by related data (e.g. course has active students) | `{ reason }` |
| `StorageFullError` | Quota exceeded; change rolled back | `{ usage }` |
| `StorageCorruptError` | Stored JSON unreadable | `{ key }` |
| `ImportError` | Backup file invalid | `{ problems: string[] }` |

Money arguments and results are integer paisa; dates `YYYY-MM-DD`; months `YYYY-MM`.

## `domain/courses.js`

| Function | Input | Output | Errors |
|---|---|---|---|
| `listCourses()` | — | `Course[]` sorted by name | — |
| `getCourse(id)` | id | `Course` | NotFound |
| `createCourse(input)` | `{name, timing?, monthlyFee}` | `Course` | Validation, StorageFull |
| `updateCourse(id, input)` | `{name?, timing?}` | `Course` | Validation, NotFound, StorageFull |
| `changeFee(id, {amount, from})` | paisa, month | `Course` | Validation, NotFound, StorageFull |
| `deleteCourse(id)` | id | `void` | NotFound, Conflict, StorageFull |
| `feeFor(courseId, month)` | id, month | paisa | NotFound |

## `domain/students.js`

| Function | Input | Output | Errors |
|---|---|---|---|
| `listStudents(query?)` | `{text?, courseId?, status?, sort?: "name"\|"roll"\|"admission", dir?}` | `StudentView[]` (adds `currentCourse`, `status`, `rollLabel`) | — |
| `getStudent(id)` | id | `StudentView` | NotFound |
| `createStudent(input)` | profile fields + `courseId` + `admissionDate` | `Student` | Validation, StorageFull |
| `updateStudent(id, input)` | profile fields (no `rollNo`) | `Student` | Validation, NotFound, StorageFull |
| `changeCourse(id, {courseId, from})` | | `Student` | Validation, NotFound, StorageFull |
| `setStatus(id, {status, from})` | | `Student` | Validation, NotFound, StorageFull |
| `deleteStudent(id)` | id | `{attendanceRemoved, paymentsRemoved}` | NotFound, StorageFull |
| `rosterFor(courseId, date)` | | `StudentView[]` active and enrolled on that date, by roll | — |

## `domain/attendance.js`

| Function | Input | Output | Errors |
|---|---|---|---|
| `getRegister(courseId, date)` | | `{roster: [{student, mark: "P"\|"A"\|"L"\|null}], saved: boolean, savedAt}` | Validation (future date), NotFound |
| `saveRegister(courseId, date, marks)` | `{[studentId]: "P"\|"A"\|"L"}` | `{present, absent, leave}` | Validation, NotFound, StorageFull |
| `studentHistory(studentId, {from?, to?})` | | `{entries: [{date, mark}], present, absent, leave, rate: number\|null}` | NotFound |
| `courseSummary(courseId, {from, to})` | | `[{date, present, absent, leave}]` | Validation, NotFound |
| `todaySummary()` | — | `{marked: number, present: number, rate: number\|null}` | — |

## `domain/fees.js`

| Function | Input | Output | Errors |
|---|---|---|---|
| `studentLedger(studentId)` | | `{months: [{month, due, allocated, status: "paid"\|"partial"\|"unpaid"\|"nofee", credit}], totalDue, totalPaid, outstanding}` | NotFound |
| `suggestAllocations(studentId, amount)` | paisa | `{month, amount}[]` oldest unpaid first | NotFound |
| `recordPayment(input)` | `{studentId, amount, allocations, paidOn, method, note?, confirmOverpay?}` | `Payment` | Validation (incl. `code: "OVERPAY"` when not confirmed), NotFound, StorageFull |
| `voidPayment(id, reason)` | | `Payment` | Validation, NotFound, StorageFull |
| `listPayments(query?)` | `{studentId?, from?, to?, includeVoided?}` | `Payment[]` newest first | — |
| `duesList({courseId?})` | | `[{student, months: string[], outstanding}]` sorted by outstanding desc | — |
| `collectedInMonth(month)` | | paisa | — |

## `domain/activity.js`

| Function | Input | Output |
|---|---|---|
| `log(type, text, ref?)` | | `void` (internal; called by other domain modules) |
| `recent(n = 5)` | | `ActivityEntry[]` |

## `domain/backup.js`

| Function | Input | Output | Errors |
|---|---|---|---|
| `exportData()` | — | `{filename, blob}` matching `backup-format.schema.json` | — |
| `validateBackup(text)` | file text | `{ok: true, summary: {courses, students, registers, payments}}` | ImportError |
| `importData(text)` | file text | `void` (replaces all data) | ImportError, StorageFull |

## `core/*` (internal)

- `storage.js`: `load()`, `get(collection)`, `commit(changes: {[collection]: value})`, `nextRollNo()`,
  `nextReceiptNo()`, `usage()`, `on("data-changed", fn)`.
- `dates.js`: `today()`, `currentMonth()`, `monthsBetween(a, b)`, `formatDate(d)` → DD-MM-YYYY,
  `isFuture(d)`.
- `money.js`: `toPaisa(rupees)`, `formatRs(paisa)` → "Rs 2,000".
- `validate.js`: field rule helpers returning messages.
- `ids.js`: `newId()`, `rollLabel(n)`, `receiptLabel(n)`.
