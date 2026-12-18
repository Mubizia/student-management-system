// Developer self-test for calculation logic (research R12). Uses an in-memory backend only.

import { useBackend, memoryBackend, get, commit } from '../js/core/storage.js';
import { StorageFullError, ValidationError, ImportError, ConflictError } from '../js/core/errors.js';
import {
  isValidDate, monthsBetween, addMonths, formatDate, lastOfMonth, currentMonth, today, addDays, ageOn,
} from '../js/core/dates.js';
import { toPaisa, formatRs } from '../js/core/money.js';
import { normalizePhone, phonePk } from '../js/core/validate.js';
import { createCourse, changeFee, deleteCourse, feeFor } from '../js/domain/courses.js';
import { createStudent, setStatus, changeCourse, deleteStudent, listStudents, rosterFor } from '../js/domain/students.js';
import { saveRegister, studentHistory, attendanceRate, getRegister } from '../js/domain/attendance.js';
import { studentLedger, recordPayment, voidPayment, suggestAllocations, duesList, collectedInMonth } from '../js/domain/fees.js';
import { exportData, validateBackup, importData } from '../js/domain/backup.js';

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
}
function equal(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  check(name, ok, ok ? '' : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function throws(name, fn, ErrorType, predicate = () => true) {
  try {
    fn();
    check(name, false, 'did not throw');
  } catch (err) {
    check(name, err instanceof ErrorType && predicate(err), `${err.name}: ${err.message}`);
  }
}

const P = (rupees) => rupees * 100;
const m0 = currentMonth();
const m1 = addMonths(m0, -1);
const m2 = addMonths(m0, -2);
const m3 = addMonths(m0, -3);
const studentInput = (over = {}) => ({
  fullName: 'Ali Khan',
  guardianName: 'Imran Khan',
  gender: 'male',
  dateOfBirth: '2005-04-10',
  phone: '0300-1234567',
  email: '',
  address: '',
  ...over,
});

async function run() {
  // ---------- dates ----------
  check('isValidDate rejects 2026-02-30', !isValidDate('2026-02-30'));
  check('isValidDate accepts 2024-02-29 (leap year)', isValidDate('2024-02-29'));
  equal('monthsBetween spans a year end', monthsBetween('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02']);
  equal('addMonths wraps December', addMonths('2026-12', 1), '2027-01');
  equal('addMonths goes back across a year', addMonths('2026-01', -2), '2025-11');
  equal('lastOfMonth February 2025', lastOfMonth('2025-02'), '2025-02-28');
  equal('formatDate is DD-MM-YYYY', formatDate('2026-03-07'), '07-03-2026');
  equal('ageOn before birthday', ageOn('2000-06-15', '2020-06-14'), 19);

  // ---------- money ----------
  equal('toPaisa accepts thousands separators', toPaisa('2,000'), 200000);
  check('toPaisa rejects decimals', (() => { try { toPaisa('1.5'); return false; } catch { return true; } })());
  equal('formatRs formats with separators', formatRs(12345600), 'Rs 123,456');

  // ---------- validation ----------
  equal('normalizePhone +92 form', normalizePhone('+92 300 1234567'), '03001234567');
  check('phonePk rejects landline', phonePk('0213456789') !== null);

  // ---------- domain, in memory ----------
  useBackend(memoryBackend());
  const courseA = createCourse({ name: 'Web Development', timing: 'MWF', monthlyFee: '2000' });
  const courseB = createCourse({ name: 'Graphic Design', monthlyFee: '5000' });
  throws('duplicate course name rejected', () => createCourse({ name: 'web development', monthlyFee: '1' }), ValidationError);
  equal('fee before first entry uses first fee', feeFor(courseA.id, m3), P(2000));

  throws('student with future admission rejected', () => createStudent({ ...studentInput(), courseId: courseA.id, admissionDate: addDays(today(), 1) }), ValidationError,
    (e) => Boolean(e.fieldErrors.admissionDate));
  throws('student under 5 rejected', () => createStudent({ ...studentInput({ dateOfBirth: addDays(today(), -365) }), courseId: courseA.id, admissionDate: today() }), ValidationError,
    (e) => Boolean(e.fieldErrors.dateOfBirth));

  const s1 = createStudent({ ...studentInput(), courseId: courseA.id, admissionDate: `${m2}-15` });
  equal('first roll number is 1', s1.rollNo, 1);
  equal('phone stored normalised', s1.phone, '03001234567');
  const s2 = createStudent({ ...studentInput({ fullName: 'Sara Ahmed', gender: 'female', phone: '03111234567' }), courseId: courseA.id, admissionDate: `${m3}-01` });
  const s3 = createStudent({ ...studentInput({ fullName: 'Bilal Raza', phone: '03211234567' }), courseId: courseA.id, admissionDate: `${m2}-01` });
  equal('roll numbers increase', [s2.rollNo, s3.rollNo], [2, 3]);
  equal('search by phone digits', listStudents({ text: '0311' }).map((s) => s.fullName), ['Sara Ahmed']);
  throws('course with students cannot be deleted', () => deleteCourse(courseA.id), ConflictError);

  // Mid-month admission: owes from the admission month.
  let ledger = studentLedger(s1.id);
  equal('mid-month join owes admission month onward', ledger.months.map((m) => m.month), [m2, m1, m0]);
  equal('outstanding three months x 2000', ledger.outstanding, P(6000));

  // Payments: paid, partial, suggestions.
  equal('suggestions fill oldest month first', suggestAllocations(s1.id, P(3000)), [{ month: m2, amount: P(2000) }, { month: m1, amount: P(1000) }]);
  const pay1 = recordPayment({ studentId: s1.id, amount: P(3000), allocations: [{ month: m2, amount: P(2000) }, { month: m1, amount: P(1000) }], paidOn: today(), method: 'cash', note: '' });
  ledger = studentLedger(s1.id);
  equal('statuses paid / partial / unpaid', ledger.months.map((m) => m.status), ['paid', 'partial', 'unpaid']);
  equal('outstanding after payment', ledger.outstanding, P(3000));
  equal('receipt number 1', pay1.receiptNo, 1);
  throws('allocations must add up', () => recordPayment({ studentId: s1.id, amount: P(500), allocations: [{ month: m0, amount: P(400) }], paidOn: today(), method: 'cash' }), ValidationError,
    (e) => Boolean(e.fieldErrors.allocations));
  throws('zero amount rejected', () => recordPayment({ studentId: s1.id, amount: 0, allocations: [{ month: m0, amount: 0 }], paidOn: today(), method: 'cash' }), ValidationError);

  // Fee change applies from its month only.
  changeFee(courseA.id, { amount: '3000', from: m0 });
  ledger = studentLedger(s1.id);
  equal('fee change affects current month only', ledger.months.map((m) => m.due), [P(2000), P(2000), P(3000)]);

  // Overpayment needs confirmation and becomes credit.
  throws('overpayment needs confirmation', () => recordPayment({ studentId: s1.id, amount: P(4000), allocations: [{ month: m0, amount: P(4000) }], paidOn: today(), method: 'bank' }), ValidationError,
    (e) => e.code === 'OVERPAY');
  const pay2 = recordPayment({ studentId: s1.id, amount: P(4000), allocations: [{ month: m0, amount: P(4000) }], paidOn: today(), method: 'bank', confirmOverpay: true });
  ledger = studentLedger(s1.id);
  equal('overpayment shows as credit', ledger.months[2].credit, P(1000));
  equal('collected this month', collectedInMonth(m0), P(7000));

  // Voided payments no longer count.
  voidPayment(pay2.id, 'Entered twice');
  ledger = studentLedger(s1.id);
  equal('voided payment ignored', ledger.months[2].status, 'unpaid');
  throws('cannot void twice', () => voidPayment(pay2.id, 'again'), ConflictError);
  equal('collected excludes voided', collectedInMonth(m0), P(3000));

  // Inactive for a whole month: not billed.
  setStatus(s2.id, { status: 'inactive', from: `${m2}-01` });
  setStatus(s2.id, { status: 'active', from: `${m1}-10` });
  equal('fully inactive month skipped', studentLedger(s2.id).months.map((m) => m.month), [m3, m1, m0]);

  // Course change: new course fee from its month.
  changeCourse(s3.id, { courseId: courseB.id, from: `${m1}-01` });
  equal('course change uses new course fee', studentLedger(s3.id).months.map((m) => m.due), [P(2000), P(5000), P(5000)]);
  equal('roster follows course change', rosterFor(courseA.id, today()).map((s) => s.fullName), ['Ali Khan', 'Sara Ahmed']);
  equal('dues sorted by amount owed', duesList().map((d) => d.student.fullName), ['Bilal Raza', 'Sara Ahmed', 'Ali Khan']);

  // ---------- attendance ----------
  const d1 = addDays(today(), -3);
  const d2 = addDays(today(), -2);
  const d3 = addDays(today(), -1);
  saveRegister(courseA.id, d1, { [s1.id]: 'P', [s2.id]: 'P' });
  saveRegister(courseA.id, d2, { [s1.id]: 'A', [s2.id]: 'P' });
  saveRegister(courseA.id, d3, { [s1.id]: 'L', [s2.id]: 'A' });
  let hist = studentHistory(s1.id);
  equal('history counts', [hist.present, hist.absent, hist.leave], [1, 1, 1]);
  equal('rate excludes leave', hist.rate, 0.5);
  equal('rate is null with nothing counted', attendanceRate(0, 0), null);
  saveRegister(courseA.id, d2, { [s1.id]: 'P', [s2.id]: 'P' });
  equal('re-saving replaces, no duplicate', get('attendance').filter((r) => r.date === d2).length, 1);
  equal('corrected mark counts', studentHistory(s1.id).present, 2);
  throws('every student must be marked', () => saveRegister(courseA.id, today(), { [s1.id]: 'P' }), ValidationError);
  throws('future attendance rejected', () => getRegister(courseA.id, addDays(today(), 1)), ValidationError);

  // ---------- backup round trip ----------
  const { blob } = exportData();
  const text = await blob.text();
  const summary = validateBackup(text);
  equal('backup counts', [summary.courses, summary.students, summary.payments], [2, 3, 2]);
  const broken = JSON.parse(text);
  broken.students[0].enrollments[0].courseId = 'missing';
  throws('backup with missing course reference rejected', () => validateBackup(JSON.stringify(broken)), ImportError);
  throws('non-JSON backup rejected', () => validateBackup('not json'), ImportError);
  useBackend(memoryBackend());
  importData(text);
  equal('import restores students', get('students').length, 3);
  equal('import restores ledger', studentLedger(s1.id).outstanding, P(4000));

  // ---------- delete cascade ----------
  const removed = deleteStudent(s1.id);
  equal('delete removes attendance and payments', [removed.attendanceRemoved, removed.paymentsRemoved], [3, 2]);
  check('payments gone after delete', get('payments').every((p) => p.studentId !== s1.id));
  check('registers keep other students', get('attendance').every((r) => r.rolls.length === 1 && r.rolls[0] === s2.rollNo));

  // ---------- storage full rolls back ----------
  const inner = memoryBackend();
  let quotaOn = false;
  const quotaBackend = {
    ...inner,
    setItem(k, v) {
      if (quotaOn && k === 'smit:students') throw new DOMException('full', 'QuotaExceededError');
      inner.setItem(k, v);
    },
  };
  useBackend(quotaBackend);
  createCourse({ name: 'Quota course', monthlyFee: '100' });
  const before = inner.getItem('smit:activity');
  quotaOn = true;
  throws('quota error becomes StorageFullError', () => createStudent({ ...studentInput(), courseId: get('courses')[0].id, admissionDate: today() }), StorageFullError);
  equal('no student saved after quota error', get('students').length, 0);
  equal('earlier writes rolled back', inner.getItem('smit:activity'), before);
  equal('roll counter not advanced', get('meta').nextRollNo, 1);
  quotaOn = false;
  commit({ students: [] });
}

const list = document.getElementById('results');
const summaryNode = document.getElementById('summary');
try {
  await run();
} catch (err) {
  results.push({ name: 'Unexpected error', ok: false, detail: `${err.name}: ${err.message}` });
  console.error(err);
}
let failed = 0;
for (const r of results) {
  if (!r.ok) failed += 1;
  console[r.ok ? 'log' : 'error'](`${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` – ${r.detail}` : ''}`);
  const li = document.createElement('li');
  li.className = r.ok ? 'pass' : 'fail';
  li.textContent = `${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` – ${r.detail}` : ''}`;
  list.append(li);
}
summaryNode.textContent = failed ? `${failed} of ${results.length} checks failed.` : `All ${results.length} checks passed.`;
summaryNode.className = failed ? 'notice notice--danger' : 'notice';
document.title = `${failed ? 'FAIL' : 'PASS'} – Self-test`;
