// Student records with course and status history (data-model.md → Student).

import { get, commit, reserve } from '../core/storage.js';
import { NotFoundError, ValidationError } from '../core/errors.js';
import { newId, rollLabel } from '../core/ids.js';
import { today, nowIso, ageOn, isValidDate } from '../core/dates.js';
import {
  collect, required, length, oneOf, phonePk, normalizePhone, email, date, notFuture, notBefore, when, clean,
} from '../core/validate.js';
import { withActivity } from './activity.js';
import { findCourse } from './courses.js';

export const GENDERS = ['male', 'female', 'other'];
export const GENDER_LABELS = { male: 'Male', female: 'Female', other: 'Other' };
export const STATUS_LABELS = { active: 'Active', inactive: 'Inactive' };

const PROFILE_FIELDS = ['fullName', 'guardianName', 'gender', 'dateOfBirth', 'phone', 'email', 'address'];

/** Latest history entry with from ≤ date (history is sorted by from). */
function entryOn(history, onDate) {
  let found = null;
  for (const entry of history) {
    if (entry.from <= onDate) found = entry;
    else break;
  }
  return found;
}

/** Course id the student was in on a date, or null before admission. */
export const courseOn = (student, onDate) => entryOn(student.enrollments, onDate)?.courseId ?? null;

/** "active" | "inactive" on a date, or null before admission. */
export const statusOn = (student, onDate) => entryOn(student.statusHistory, onDate)?.status ?? null;

export const currentCourseId = (s) => s.enrollments[s.enrollments.length - 1].courseId;
export const currentStatus = (s) => s.statusHistory[s.statusHistory.length - 1].status;

export function toView(student) {
  const courseId = currentCourseId(student);
  return {
    ...student,
    rollLabel: rollLabel(student.rollNo),
    courseId,
    courseName: findCourse(courseId)?.name ?? '(deleted course)',
    status: currentStatus(student),
  };
}

export function findStudent(id) {
  return get('students').find((s) => s.id === id) ?? null;
}

export function getStudentRecord(id) {
  const student = findStudent(id);
  if (!student) throw new NotFoundError({ entity: 'student', id });
  return student;
}

export const getStudent = (id) => toView(getStudentRecord(id));

/** { text, courseId, status: 'active'|'inactive'|'all', sort: 'roll'|'name'|'admission', dir } */
export function listStudents({ text = '', courseId = '', status = 'all', sort = 'roll', dir = 'asc' } = {}) {
  const needle = text.trim().toLowerCase();
  const digits = needle.replace(/[\s+-]/g, '');
  let rows = get('students').map(toView);
  if (courseId) rows = rows.filter((s) => s.courseId === courseId);
  if (status && status !== 'all') rows = rows.filter((s) => s.status === status);
  if (needle) {
    rows = rows.filter(
      (s) =>
        s.fullName.toLowerCase().includes(needle) ||
        s.rollLabel.toLowerCase().includes(needle) ||
        String(s.rollNo) === needle ||
        (digits.length >= 3 && /^\d+$/.test(digits) && normalizePhone(s.phone).includes(normalizePhone(digits))),
    );
  }
  const compare = {
    roll: (a, b) => a.rollNo - b.rollNo,
    name: (a, b) => a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' }) || a.rollNo - b.rollNo,
    admission: (a, b) => a.admissionDate.localeCompare(b.admissionDate) || a.rollNo - b.rollNo,
  }[sort] ?? ((a, b) => a.rollNo - b.rollNo);
  rows.sort(compare);
  if (dir === 'desc') rows.reverse();
  return rows;
}

function profileRules(p, admissionDate) {
  return {
    fullName: [p.fullName, required, length(2, 100)],
    guardianName: [p.guardianName, required, length(2, 100)],
    gender: [p.gender, required, oneOf(GENDERS)],
    dateOfBirth: [
      p.dateOfBirth,
      required,
      date,
      notFuture,
      when(
        (v) => admissionDate && isValidDate(admissionDate) && (ageOn(v, admissionDate) < 5 || ageOn(v, admissionDate) > 100),
        'Age at admission must be between 5 and 100 years.',
      ),
    ],
    phone: [p.phone, required, phonePk],
    email: [p.email, email, length(0, 254)],
    address: [p.address, length(0, 250)],
  };
}

function cleanProfile(input) {
  const p = {};
  for (const key of PROFILE_FIELDS) p[key] = clean(input[key]);
  return p;
}

function finalProfile(p) {
  return { ...p, phone: normalizePhone(p.phone), email: p.email.toLowerCase() };
}

export function createStudent(input) {
  const p = cleanProfile(input);
  const courseId = clean(input.courseId);
  const admissionDate = clean(input.admissionDate);
  collect({
    ...profileRules(p, admissionDate),
    courseId: [courseId, required, when((v) => !findCourse(v), 'Choose a course.')],
    admissionDate: [
      admissionDate,
      required,
      date,
      notFuture,
      notBefore(p.dateOfBirth, 'Admission date cannot be before the date of birth.'),
    ],
  });
  const { number, meta } = reserve('nextRollNo');
  const now = nowIso();
  const student = {
    id: newId(),
    rollNo: number,
    ...finalProfile(p),
    admissionDate,
    enrollments: [{ courseId, from: admissionDate }],
    statusHistory: [{ status: 'active', from: admissionDate }],
    createdAt: now,
    updatedAt: now,
  };
  commit(
    withActivity(
      { students: [...get('students'), student], meta },
      'student.add',
      `Added ${student.fullName} (${rollLabel(number)})`,
      student.id,
    ),
  );
  return student;
}

/** Edit profile fields only. Roll number, admission date, course and status have their own rules. */
export function updateStudent(id, input) {
  const student = getStudentRecord(id);
  const p = cleanProfile(input);
  collect(profileRules(p, student.admissionDate));
  const updated = { ...student, ...finalProfile(p), updatedAt: nowIso() };
  commit(
    withActivity(
      { students: get('students').map((s) => (s.id === id ? updated : s)) },
      'student.update',
      `Updated ${updated.fullName} (${rollLabel(updated.rollNo)})`,
      id,
    ),
  );
  return updated;
}

function changeDateRules(student, from, history) {
  const last = history[history.length - 1];
  return [
    from,
    required,
    date,
    notFuture,
    notBefore(student.admissionDate, 'The date cannot be before the admission date.'),
    notBefore(last.from, `The date cannot be before the last change on ${last.from.split('-').reverse().join('-')}.`),
  ];
}

/** Append (or replace, on the same date) a history entry. */
function appendHistory(history, entry) {
  const last = history[history.length - 1];
  return last.from === entry.from ? [...history.slice(0, -1), entry] : [...history, entry];
}

export function changeCourse(id, input) {
  const student = getStudentRecord(id);
  const courseId = clean(input.courseId);
  const from = clean(input.from) || today();
  collect({
    courseId: [
      courseId,
      required,
      when((v) => !findCourse(v), 'Choose a course.'),
      when((v) => v === currentCourseId(student), 'The student is already in this course.'),
    ],
    from: changeDateRules(student, from, student.enrollments),
  });
  const updated = {
    ...student,
    enrollments: appendHistory(student.enrollments, { courseId, from }),
    updatedAt: nowIso(),
  };
  commit(
    withActivity(
      { students: get('students').map((s) => (s.id === id ? updated : s)) },
      'student.update',
      `Moved ${student.fullName} to ${findCourse(courseId).name}`,
      id,
    ),
  );
  return updated;
}

export function setStatus(id, input) {
  const student = getStudentRecord(id);
  const status = clean(input.status);
  const from = clean(input.from) || today();
  collect({
    status: [
      status,
      required,
      oneOf(['active', 'inactive']),
      when((v) => v === currentStatus(student), `The student is already ${STATUS_LABELS[status]?.toLowerCase()}.`),
    ],
    from: changeDateRules(student, from, student.statusHistory),
  });
  const updated = {
    ...student,
    statusHistory: appendHistory(student.statusHistory, { status, from }),
    updatedAt: nowIso(),
  };
  commit(
    withActivity(
      { students: get('students').map((s) => (s.id === id ? updated : s)) },
      'student.update',
      `Marked ${student.fullName} ${STATUS_LABELS[status].toLowerCase()}`,
      id,
    ),
  );
  return updated;
}

/** Delete a student with their attendance marks and payments, as one change. */
export function deleteStudent(id) {
  const student = getStudentRecord(id);
  let attendanceRemoved = 0;
  const attendance = [];
  for (const reg of get('attendance')) {
    const i = reg.rolls.indexOf(student.rollNo);
    if (i === -1) {
      attendance.push(reg);
      continue;
    }
    attendanceRemoved += 1;
    if (reg.rolls.length === 1) continue; // register would be empty: drop it
    attendance.push({
      ...reg,
      rolls: reg.rolls.filter((_, j) => j !== i),
      marks: reg.marks.slice(0, i) + reg.marks.slice(i + 1),
    });
  }
  const payments = get('payments').filter((p) => p.studentId !== id);
  const paymentsRemoved = get('payments').length - payments.length;
  commit(
    withActivity(
      { attendance, payments, students: get('students').filter((s) => s.id !== id) },
      'student.delete',
      `Deleted ${student.fullName} (${rollLabel(student.rollNo)})`,
    ),
  );
  return { attendanceRemoved, paymentsRemoved };
}

/** Students in a course and active on a date, by roll number. */
export function rosterFor(courseId, onDate) {
  if (!onDate || !isValidDate(onDate)) throw new ValidationError({ fieldErrors: { date: 'Enter a valid date.' } });
  return get('students')
    .filter((s) => courseOn(s, onDate) === courseId && statusOn(s, onDate) === 'active')
    .sort((a, b) => a.rollNo - b.rollNo)
    .map(toView);
}
