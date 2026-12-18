// Courses / batches with a monthly fee history (data-model.md → Course).

import { get, commit } from '../core/storage.js';
import { NotFoundError, ConflictError } from '../core/errors.js';
import { newId } from '../core/ids.js';
import { nowIso, formatMonth } from '../core/dates.js';
import { toPaisa, formatRs } from '../core/money.js';
import { collect, required, length, wholeRupees, month, when, clean } from '../core/validate.js';
import { withActivity } from './activity.js';

export function listCourses() {
  return [...get('courses')].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

export function getCourse(id) {
  const course = get('courses').find((c) => c.id === id);
  if (!course) throw new NotFoundError({ entity: 'course', id });
  return course;
}

/** Month used for a course's first fee entry: it applies to every month before any change. */
export const FIRST_FEE_MONTH = '0000-01';

export const findCourse = (id) => get('courses').find((c) => c.id === id) ?? null;

export const currentFee = (course) => course.feeHistory[course.feeHistory.length - 1].amount;

/** Fee in effect for a month: the latest entry starting on or before it (earliest entry for older months). */
export function feeFor(courseId, monthStr) {
  const { feeHistory } = getCourse(courseId);
  let fee = feeHistory[0].amount;
  for (const entry of feeHistory) {
    if (entry.from <= monthStr) fee = entry.amount;
  }
  return fee;
}

function nameTaken(name, exceptId) {
  const lower = name.toLowerCase();
  return get('courses').some((c) => c.id !== exceptId && c.name.toLowerCase() === lower);
}

export function createCourse(input) {
  const name = clean(input.name);
  const timing = clean(input.timing);
  const monthlyFee = clean(input.monthlyFee);
  collect({
    name: [name, required, length(2, 80), when((v) => nameTaken(v), 'A course with this name already exists.')],
    timing: [timing, length(0, 80)],
    monthlyFee: [monthlyFee, required, wholeRupees()],
  });
  const now = nowIso();
  const course = {
    id: newId(),
    name,
    timing,
    // The first fee applies "since the start" so later changes never rewrite earlier months,
    // even for students whose admission date is before the course was created.
    feeHistory: [{ from: FIRST_FEE_MONTH, amount: toPaisa(monthlyFee) }],
    createdAt: now,
    updatedAt: now,
  };
  commit(withActivity({ courses: [...get('courses'), course] }, 'course.add', `Added course ${name}`, course.id));
  return course;
}

export function updateCourse(id, input) {
  const course = getCourse(id);
  const name = clean(input.name);
  const timing = clean(input.timing);
  collect({
    name: [name, required, length(2, 80), when((v) => nameTaken(v, id), 'A course with this name already exists.')],
    timing: [timing, length(0, 80)],
  });
  const updated = { ...course, name, timing, updatedAt: nowIso() };
  commit(
    withActivity(
      { courses: get('courses').map((c) => (c.id === id ? updated : c)) },
      'course.update',
      `Updated course ${name}`,
      id,
    ),
  );
  return updated;
}

/** Set the monthly fee from a month onward. Earlier months keep their fee. */
export function changeFee(id, input) {
  const course = getCourse(id);
  const amount = clean(input.amount);
  const from = clean(input.from);
  collect({
    amount: [amount, required, wholeRupees()],
    from: [from, required, month],
  });
  const paisa = toPaisa(amount);
  const feeHistory = [...course.feeHistory.filter((e) => e.from !== from), { from, amount: paisa }].sort((a, b) =>
    a.from.localeCompare(b.from),
  );
  const updated = { ...course, feeHistory, updatedAt: nowIso() };
  commit(
    withActivity(
      { courses: get('courses').map((c) => (c.id === id ? updated : c)) },
      'course.update',
      `Fee for ${course.name} set to ${formatRs(paisa)} from ${formatMonth(from)}`,
      id,
    ),
  );
  return updated;
}

export function deleteCourse(id) {
  const course = getCourse(id);
  const used = get('students').some((s) => s.enrollments.some((e) => e.courseId === id));
  if (used) {
    throw new ConflictError({
      reason: `${course.name} cannot be deleted because students are or were enrolled in it. Their attendance and fee history depends on it. Keep the course, or delete those students first.`,
    });
  }
  commit(
    withActivity(
      {
        courses: get('courses').filter((c) => c.id !== id),
        attendance: get('attendance').filter((r) => r.courseId !== id),
      },
      'course.delete',
      `Deleted course ${course.name}`,
    ),
  );
}
