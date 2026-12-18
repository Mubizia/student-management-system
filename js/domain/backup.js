// Backup export and import (contracts/backup-format.schema.json).
// Import checks everything first; current data is only replaced when the file is fully valid.

import { get, commit, COLLECTIONS } from '../core/storage.js';
import { ImportError } from '../core/errors.js';
import { CURRENT_SCHEMA_VERSION, migrate } from '../core/migrations.js';
import { today, nowIso, isValidDate, isValidMonth } from '../core/dates.js';
import { prepend, entry } from './activity.js';

const APP = 'smit-sms';
const MAX_LISTED_PROBLEMS = 15;

export function exportData() {
  const exportedAt = nowIso();
  const meta = { ...get('meta'), lastBackupAt: exportedAt };
  const data = {
    app: APP,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt,
    meta,
    courses: get('courses'),
    students: get('students'),
    attendance: get('attendance'),
    payments: get('payments'),
    activity: get('activity'),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  commit({ meta });
  return { filename: `smit-backup-${today()}.json`, blob };
}

// ---------- validation helpers ----------
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v, min = 0, max = Infinity) => typeof v === 'string' && v.length >= min && v.length <= max;
const isInt = (v, min = -Infinity) => Number.isInteger(v) && v >= min;
const isIso = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

function checker() {
  const problems = [];
  const add = (msg) => problems.push(msg);
  return { problems, add };
}

function checkRecords(list, name, label, checks, add) {
  if (!Array.isArray(list)) {
    add(`"${name}" is missing or is not a list.`);
    return false;
  }
  list.forEach((rec, i) => {
    const where = `${label} ${i + 1}`;
    if (!isObj(rec)) {
      add(`${where} is not a valid record.`);
      return;
    }
    for (const [field, ok, msg] of checks(rec)) {
      if (!ok) add(`${where}: ${msg ?? `"${field}" is missing or invalid`}.`);
    }
  });
  return true;
}

function unique(list, key, label, add) {
  const seen = new Set();
  for (const rec of list) {
    if (!isObj(rec)) continue;
    if (seen.has(rec[key])) add(`${label} "${rec[key]}" appears more than once.`);
    seen.add(rec[key]);
  }
}

function validateData(data) {
  const { problems, add } = checker();
  const courses = data.courses;
  const students = data.students;
  const attendance = data.attendance;
  const payments = data.payments;

  if (!isObj(data.meta) || !isInt(data.meta.nextRollNo, 1) || !isInt(data.meta.nextReceiptNo, 1) || !isIso(data.meta.createdAt)) {
    add('The "meta" section is missing or invalid.');
  }

  checkRecords(courses, 'courses', 'Course', (c) => [
    ['id', isStr(c.id, 1)],
    ['name', isStr(c.name, 2, 80)],
    ['timing', c.timing === undefined || isStr(c.timing, 0, 80)],
    [
      'feeHistory',
      Array.isArray(c.feeHistory) && c.feeHistory.length > 0 && c.feeHistory.every((f) => isObj(f) && isValidMonth(f.from) && isInt(f.amount, 0)),
    ],
    ['createdAt', isIso(c.createdAt)],
  ], add);

  checkRecords(students, 'students', 'Student', (s) => [
    ['id', isStr(s.id, 1)],
    ['rollNo', isInt(s.rollNo, 1)],
    ['fullName', isStr(s.fullName, 2, 100)],
    ['guardianName', isStr(s.guardianName, 2, 100)],
    ['gender', ['male', 'female', 'other'].includes(s.gender)],
    ['dateOfBirth', isValidDate(s.dateOfBirth)],
    ['phone', typeof s.phone === 'string' && /^03\d{9}$/.test(s.phone)],
    ['email', s.email === undefined || isStr(s.email, 0, 254)],
    ['address', s.address === undefined || isStr(s.address, 0, 250)],
    ['admissionDate', isValidDate(s.admissionDate)],
    [
      'enrollments',
      Array.isArray(s.enrollments) && s.enrollments.length > 0 && s.enrollments.every((e) => isObj(e) && isStr(e.courseId, 1) && isValidDate(e.from)),
    ],
    [
      'statusHistory',
      Array.isArray(s.statusHistory) && s.statusHistory.length > 0 &&
        s.statusHistory.every((h) => isObj(h) && ['active', 'inactive'].includes(h.status) && isValidDate(h.from)),
    ],
  ], add);

  checkRecords(attendance, 'attendance', 'Attendance register', (r) => [
    ['id', isStr(r.id, 1)],
    ['courseId', isStr(r.courseId, 1)],
    ['date', isValidDate(r.date)],
    ['rolls', Array.isArray(r.rolls) && r.rolls.every((n) => isInt(n, 1))],
    ['marks', typeof r.marks === 'string' && /^[PAL]*$/.test(r.marks) && Array.isArray(r.rolls) && r.marks.length === r.rolls.length, 'marks do not match the roll numbers'],
  ], add);

  checkRecords(payments, 'payments', 'Payment', (p) => [
    ['id', isStr(p.id, 1)],
    ['receiptNo', isInt(p.receiptNo, 1)],
    ['studentId', isStr(p.studentId, 1)],
    ['amount', isInt(p.amount, 1)],
    [
      'allocations',
      Array.isArray(p.allocations) && p.allocations.length > 0 &&
        p.allocations.every((a) => isObj(a) && isValidMonth(a.month) && isInt(a.amount, 1)) &&
        p.allocations.reduce((s, a) => s + (a?.amount ?? 0), 0) === p.amount,
      'allocations are invalid or do not add up to the amount',
    ],
    ['paidOn', isValidDate(p.paidOn)],
    ['method', ['cash', 'bank', 'other'].includes(p.method)],
    ['voided', p.voided === null || (isObj(p.voided) && isStr(p.voided.reason, 3, 200))],
  ], add);

  if (!Array.isArray(data.activity)) add('"activity" is missing or is not a list.');

  if (problems.length) return problems;

  // Uniqueness and references
  unique(courses, 'id', 'Course id', add);
  unique(students, 'id', 'Student id', add);
  unique(students, 'rollNo', 'Roll number', add);
  unique(attendance, 'id', 'Attendance register', add);
  unique(payments, 'id', 'Payment id', add);
  unique(payments, 'receiptNo', 'Receipt number', add);
  const courseIds = new Set(courses.map((c) => c.id));
  const studentIds = new Set(students.map((s) => s.id));
  for (const s of students) {
    for (const e of s.enrollments) if (!courseIds.has(e.courseId)) add(`Student ${s.fullName} refers to a course that is not in the file.`);
  }
  for (const r of attendance) if (!courseIds.has(r.courseId)) add(`Attendance on ${r.date} refers to a course that is not in the file.`);
  for (const p of payments) if (!studentIds.has(p.studentId)) add(`Payment ${p.receiptNo} refers to a student who is not in the file.`);
  const maxRoll = Math.max(0, ...students.map((s) => s.rollNo));
  const maxReceipt = Math.max(0, ...payments.map((p) => p.receiptNo));
  if (data.meta.nextRollNo <= maxRoll) add('The next roll number in the file is lower than a roll number already used.');
  if (data.meta.nextReceiptNo <= maxReceipt) add('The next receipt number in the file is lower than a receipt number already used.');
  return problems;
}

function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError({ problems: ['The file is not valid JSON. Choose a backup file exported from this app.'] });
  }
  if (!isObj(data) || data.app !== APP) {
    throw new ImportError({ problems: ['This is not a backup file from the SMIT Student Management app.'] });
  }
  if (!isInt(data.schemaVersion, 1)) throw new ImportError({ problems: ['The backup file has no valid version number.'] });
  if (data.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new ImportError({ problems: ['This backup was made by a newer version of the app. Update the app first.'] });
  }
  try {
    data = migrate(data, data.schemaVersion);
  } catch (err) {
    throw new ImportError({ problems: [err.message] });
  }
  const problems = validateData(data);
  if (problems.length) {
    const listed = problems.slice(0, MAX_LISTED_PROBLEMS);
    if (problems.length > listed.length) listed.push(`…and ${problems.length - listed.length} more problems.`);
    throw new ImportError({ problems: listed });
  }
  return data;
}

/** Returns record counts when the file is valid; throws ImportError listing problems otherwise. */
export function validateBackup(text) {
  const data = parseBackup(text);
  return {
    exportedAt: data.exportedAt,
    courses: data.courses.length,
    students: data.students.length,
    registers: data.attendance.length,
    payments: data.payments.length,
  };
}

/** Replace all current data with the backup. Works even when current data is unreadable. */
export function importData(text) {
  const data = parseBackup(text);
  const changes = {};
  for (const name of COLLECTIONS) changes[name] = data[name];
  changes.meta = { ...data.meta, schemaVersion: CURRENT_SCHEMA_VERSION };
  changes.activity = prepend(
    data.activity.filter(isObj),
    entry('data.import', `Restored a backup with ${data.students.length} students`),
  );
  commit(changes);
}
