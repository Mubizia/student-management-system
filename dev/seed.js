// Sample data generator for demos and performance checks (tasks T053/T054).
// Builds records directly (thousands of single commits would be very slow), then checks
// the whole set with the backup validator before saving it in one commit.

import { commit, usage, defaultMeta, COLLECTIONS } from '../js/core/storage.js';
import { newId } from '../js/core/ids.js';
import {
  today, currentMonth, addMonths, addDays, monthsBetween, firstOfMonth, toMonth, nowIso,
} from '../js/core/dates.js';
import { validateBackup } from '../js/domain/backup.js';
import { CURRENT_SCHEMA_VERSION } from '../js/core/migrations.js';

// Small deterministic PRNG so runs are repeatable.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['Ali', 'Ahmed', 'Sara', 'Ayesha', 'Bilal', 'Fatima', 'Hamza', 'Zainab', 'Usman', 'Hira', 'Omar', 'Maryam', 'Hassan', 'Noor', 'Saad', 'Iqra', 'Talha', 'Amna', 'Fahad', 'Sana'];
const LAST = ['Khan', 'Ahmed', 'Raza', 'Siddiqui', 'Qureshi', 'Malik', 'Shaikh', 'Butt', 'Hussain', 'Iqbal', 'Javed', 'Farooq'];
const COURSES = [
  ['Web & Mobile App Development', 'Mon/Wed/Fri 6–8 pm', 2000],
  ['Graphic Design', 'Tue/Thu 4–6 pm', 1500],
  ['Python Programming', 'Sat/Sun 10 am–1 pm', 2500],
  ['Digital Marketing', 'Mon/Wed 3–5 pm', 1800],
  ['Cloud Computing', 'Tue/Thu/Sat 7–9 pm', 3000],
];

function generate({ courses: nCourses, students: nStudents, months, activeShare }) {
  const rand = mulberry32(42);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const now = nowIso();
  const startMonth = addMonths(currentMonth(), -(months - 1));
  const start = firstOfMonth(startMonth);
  const days = Math.round((Date.parse(today()) - Date.parse(start)) / 86400000);

  const courses = COURSES.slice(0, nCourses).map(([name, timing, fee]) => ({
    id: newId(), name, timing, feeHistory: [{ from: startMonth, amount: fee * 100 }], createdAt: now, updatedAt: now,
  }));

  const students = [];
  for (let i = 0; i < nStudents; i += 1) {
    const course = pick(courses);
    const admissionDate = addDays(start, Math.floor(rand() * Math.max(days - 7, 1)));
    const statusHistory = [{ status: 'active', from: admissionDate }];
    if (rand() > activeShare) {
      const leftAfter = Math.floor(rand() * Math.max(Math.round((Date.parse(today()) - Date.parse(admissionDate)) / 86400000), 1));
      const left = addDays(admissionDate, Math.max(leftAfter, 1));
      if (left <= today()) statusHistory.push({ status: 'inactive', from: left });
    }
    const birthYear = 1995 + Math.floor(rand() * 15);
    students.push({
      id: newId(),
      rollNo: i + 1,
      fullName: `${pick(FIRST)} ${pick(LAST)}`,
      guardianName: `${pick(FIRST)} ${pick(LAST)}`,
      gender: rand() < 0.5 ? 'male' : 'female',
      dateOfBirth: `${birthYear}-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`,
      phone: `03${String(Math.floor(rand() * 1e9)).padStart(9, '0')}`,
      email: '',
      address: '',
      admissionDate,
      enrollments: [{ courseId: course.id, from: admissionDate }],
      statusHistory,
      createdAt: now,
      updatedAt: now,
    });
  }
  const statusOn = (s, d) => {
    let st = null;
    for (const h of s.statusHistory) if (h.from <= d) st = h.status;
    return st;
  };

  // Attendance: every weekday for each course, students admitted and active that day.
  const attendance = [];
  const byCourse = new Map(courses.map((c) => [c.id, students.filter((s) => s.enrollments[0].courseId === c.id)]));
  for (let d = start; d <= today(); d = addDays(d, 1)) {
    const weekday = new Date(`${d}T12:00:00`).getDay();
    if (weekday === 0) continue;
    for (const c of courses) {
      const roster = byCourse.get(c.id).filter((s) => s.admissionDate <= d && statusOn(s, d) === 'active');
      if (!roster.length) continue;
      attendance.push({
        id: `${c.id}|${d}`,
        courseId: c.id,
        date: d,
        rolls: roster.map((s) => s.rollNo),
        marks: roster.map(() => { const r = rand(); return r < 0.85 ? 'P' : r < 0.95 ? 'A' : 'L'; }).join(''),
        savedAt: now,
      });
    }
  }

  // Payments: most billable months paid in full, some partly, some not at all.
  const payments = [];
  let receiptNo = 1;
  const feeOf = new Map(courses.map((c) => [c.id, c.feeHistory[0].amount]));
  for (const s of students) {
    const fee = feeOf.get(s.enrollments[0].courseId);
    for (const m of monthsBetween(toMonth(s.admissionDate), currentMonth())) {
      const startDay = m === toMonth(s.admissionDate) ? s.admissionDate : firstOfMonth(m);
      if (statusOn(s, startDay) !== 'active') continue;
      const r = rand();
      if (r > 0.9) continue;
      const amount = r > 0.8 ? fee / 2 : fee;
      const paidOn = addDays(startDay, 4) > today() ? today() : addDays(startDay, 4);
      payments.push({
        id: newId(), receiptNo: receiptNo++, studentId: s.id, amount, allocations: [{ month: m, amount }],
        paidOn, method: rand() < 0.7 ? 'cash' : 'bank', note: '', voided: null, createdAt: now,
      });
    }
  }

  const meta = { ...defaultMeta(), nextRollNo: nStudents + 1, nextReceiptNo: receiptNo };
  const activity = [{ id: newId(), type: 'data.import', text: `Generated sample data: ${nStudents} students`, at: now, ref: null }];
  return { meta, courses, students, attendance, payments, activity };
}

function save(options) {
  const status = document.getElementById('status');
  status.textContent = 'Generating…';
  setTimeout(() => {
    try {
      const t0 = performance.now();
      const data = generate(options);
      validateBackup(JSON.stringify({ app: 'smit-sms', schemaVersion: CURRENT_SCHEMA_VERSION, exportedAt: nowIso(), ...data }));
      const changes = {};
      for (const name of COLLECTIONS) changes[name] = data[name];
      commit(changes);
      const u = usage();
      status.textContent = `Saved ${data.students.length} students, ${data.attendance.length} attendance registers and ${data.payments.length} payments in ${Math.round(performance.now() - t0)} ms. Storage used: ${u.percent}% (${u.chars.toLocaleString()} characters).`;
    } catch (err) {
      console.error(err);
      status.textContent = `Failed: ${err.message}${err.problems ? ` – ${err.problems.join(' ')}` : ''}`;
    }
  }, 20);
}

async function confirmReplace() {
  return window.confirm('Replace ALL data stored by the app in this browser with sample data?');
}

document.getElementById('small').addEventListener('click', async () => {
  if (await confirmReplace()) save({ courses: 3, students: 40, months: 3, activeShare: 0.9 });
});
document.getElementById('large').addEventListener('click', async () => {
  if (await confirmReplace()) save({ courses: 5, students: 1000, months: 12, activeShare: 0.3 });
});
