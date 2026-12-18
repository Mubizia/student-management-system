// Daily attendance registers: one per course and date (data-model.md → Attendance Register).
// Stored compactly as rolls [12, 15, ...] and marks "PAL..." (one letter per roll).

import { get, commit } from '../core/storage.js';
import { ValidationError } from '../core/errors.js';
import { today, nowIso, formatDate } from '../core/dates.js';
import { collect, required, date, notFuture, when } from '../core/validate.js';
import { withActivity } from './activity.js';
import { getCourse } from './courses.js';
import { rosterFor, toView, getStudentRecord } from './students.js';

export const MARKS = ['P', 'A', 'L'];
export const MARK_LABELS = { P: 'Present', A: 'Absent', L: 'Leave' };
export const MARK_BADGE = { P: 'present', A: 'absent', L: 'leave' };

const registerId = (courseId, onDate) => `${courseId}|${onDate}`;

function checkDate(onDate) {
  collect({ date: [onDate, required, date, notFuture] });
}

/**
 * Register for a course and date: the roster with any saved marks.
 * Students saved earlier but no longer on the roster are kept (offRoster: true).
 */
export function getRegister(courseId, onDate) {
  getCourse(courseId);
  checkDate(onDate);
  const roster = rosterFor(courseId, onDate);
  const saved = get('attendance').find((r) => r.id === registerId(courseId, onDate)) ?? null;
  const markByRoll = new Map();
  if (saved) saved.rolls.forEach((roll, i) => markByRoll.set(roll, saved.marks[i]));
  const rows = roster.map((student) => ({ student, mark: markByRoll.get(student.rollNo) ?? null, offRoster: false }));
  if (saved) {
    const onRoster = new Set(roster.map((s) => s.rollNo));
    const byRoll = new Map(get('students').map((s) => [s.rollNo, s]));
    for (const roll of saved.rolls) {
      if (!onRoster.has(roll) && byRoll.has(roll)) {
        rows.push({ student: toView(byRoll.get(roll)), mark: markByRoll.get(roll), offRoster: true });
      }
    }
    rows.sort((a, b) => a.student.rollNo - b.student.rollNo);
  }
  return { roster: rows, saved: Boolean(saved), savedAt: saved?.savedAt ?? null };
}

/** marks: { [studentId]: "P" | "A" | "L" } for every student in the register. */
export function saveRegister(courseId, onDate, marks) {
  const course = getCourse(courseId);
  const { roster } = getRegister(courseId, onDate);
  if (!roster.length) {
    throw new ValidationError({ fieldErrors: { _form: 'There are no active students in this course on this date.' } });
  }
  const fieldErrors = {};
  for (const { student } of roster) {
    if (!MARKS.includes(marks[student.id])) {
      fieldErrors[`mark-${student.id}`] = `Choose Present, Absent or Leave for ${student.fullName}.`;
    }
  }
  if (Object.keys(fieldErrors).length) throw new ValidationError({ fieldErrors });
  const pairs = roster.map(({ student }) => [student.rollNo, marks[student.id]]).sort((a, b) => a[0] - b[0]);
  const register = {
    id: registerId(courseId, onDate),
    courseId,
    date: onDate,
    rolls: pairs.map(([roll]) => roll),
    marks: pairs.map(([, mark]) => mark).join(''),
    savedAt: nowIso(),
  };
  const attendance = [...get('attendance').filter((r) => r.id !== register.id), register];
  commit(withActivity({ attendance }, 'attendance.save', `Attendance saved: ${course.name}, ${formatDate(onDate)}`, courseId));
  return countMarks(register.marks);
}

function countMarks(marks) {
  const counts = { present: 0, absent: 0, leave: 0 };
  for (const m of marks) {
    if (m === 'P') counts.present += 1;
    else if (m === 'A') counts.absent += 1;
    else if (m === 'L') counts.leave += 1;
  }
  return counts;
}

/** Present ÷ (Present + Absent); Leave excluded. null when nothing to count. */
export function attendanceRate(present, absent) {
  return present + absent === 0 ? null : present / (present + absent);
}

function checkRange(from, to) {
  collect({
    from: [from, required, date],
    to: [to, required, date, when((v) => from && v < from, 'The end date must be on or after the start date.')],
  });
}

export function studentHistory(studentId, { from = '0000-01-01', to = '9999-12-31' } = {}) {
  const student = getStudentRecord(studentId);
  const entries = [];
  for (const reg of get('attendance')) {
    if (reg.date < from || reg.date > to) continue;
    const i = reg.rolls.indexOf(student.rollNo);
    if (i !== -1) entries.push({ date: reg.date, mark: reg.marks[i], courseId: reg.courseId });
  }
  entries.sort((a, b) => b.date.localeCompare(a.date));
  const counts = countMarks(entries.map((e) => e.mark).join(''));
  return { entries, ...counts, rate: attendanceRate(counts.present, counts.absent) };
}

export function courseSummary(courseId, { from, to }) {
  getCourse(courseId);
  checkRange(from, to);
  return get('attendance')
    .filter((r) => r.courseId === courseId && r.date >= from && r.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((r) => ({ date: r.date, total: r.rolls.length, ...countMarks(r.marks) }));
}

/** Across all courses for today. rate is null when nothing is marked yet. */
export function todaySummary() {
  const day = today();
  let present = 0;
  let absent = 0;
  let marked = 0;
  for (const reg of get('attendance')) {
    if (reg.date !== day) continue;
    const c = countMarks(reg.marks);
    present += c.present;
    absent += c.absent;
    marked += reg.marks.length;
  }
  return { marked, present, absent, rate: attendanceRate(present, absent) };
}
