// Fees: dues are derived from course fees and history, never stored (data-model.md → Fee Due).
// Payments carry explicit month allocations; they are voided, never edited or deleted.

import { get, commit, reserve } from '../core/storage.js';
import { ValidationError, ConflictError, NotFoundError } from '../core/errors.js';
import { newId, receiptLabel, rollLabel } from '../core/ids.js';
import {
  currentMonth, toMonth, monthsBetween, firstOfMonth, lastOfMonth, nowIso, isValidMonth, formatMonth,
} from '../core/dates.js';
import { formatRs } from '../core/money.js';
import { collect, required, date, notFuture, oneOf, length, clean } from '../core/validate.js';
import { withActivity } from './activity.js';
import { feeFor, findCourse } from './courses.js';
import { courseOn, statusOn, getStudentRecord, toView } from './students.js';

export const METHODS = ['cash', 'bank', 'other'];
export const METHOD_LABELS = { cash: 'Cash', bank: 'Bank transfer', other: 'Other' };
export const FEE_STATUS_LABELS = { paid: 'Paid', partial: 'Partial', unpaid: 'Unpaid', nofee: 'No fee' };

/** Was the student active on at least one day between start and end (inclusive)? */
function activeDuring(student, start, end) {
  if (statusOn(student, start) === 'active') return true;
  return student.statusHistory.some((h) => h.status === 'active' && h.from > start && h.from <= end);
}

function paymentsByStudent() {
  const map = new Map();
  for (const p of get('payments')) {
    if (!map.has(p.studentId)) map.set(p.studentId, []);
    map.get(p.studentId).push(p);
  }
  return map;
}

/** Ledger for a stored student record and that student's payments. */
function ledgerFor(student, payments) {
  const allocated = new Map();
  for (const p of payments) {
    if (p.voided) continue;
    for (const a of p.allocations) allocated.set(a.month, (allocated.get(a.month) ?? 0) + a.amount);
  }
  const admissionMonth = toMonth(student.admissionDate);
  const months = [];
  let totalDue = 0;
  let totalPaid = 0;
  let outstanding = 0;
  for (const m of monthsBetween(admissionMonth, currentMonth())) {
    const start = m === admissionMonth ? student.admissionDate : firstOfMonth(m);
    const paid = allocated.get(m) ?? 0;
    const billable = activeDuring(student, start, lastOfMonth(m));
    if (!billable && paid === 0) continue;
    const due = billable ? feeFor(courseOn(student, start), m) : 0;
    let status;
    if (due === 0) status = 'nofee';
    else if (paid >= due) status = 'paid';
    else if (paid > 0) status = 'partial';
    else status = 'unpaid';
    months.push({ month: m, due, allocated: paid, status, credit: Math.max(paid - due, 0), billable });
    totalDue += due;
    totalPaid += paid;
    outstanding += Math.max(due - paid, 0);
  }
  return { months, totalDue, totalPaid, outstanding };
}

export function studentLedger(studentId) {
  const student = getStudentRecord(studentId);
  return ledgerFor(student, get('payments').filter((p) => p.studentId === studentId));
}

/** Spread an amount (paisa) over the oldest unpaid months; any excess goes on the latest month. */
export function suggestAllocations(studentId, amount) {
  const { months } = studentLedger(studentId);
  const out = [];
  let left = amount;
  for (const m of months) {
    if (left <= 0) break;
    const owed = m.due - m.allocated;
    if (owed <= 0) continue;
    const take = Math.min(owed, left);
    out.push({ month: m.month, amount: take });
    left -= take;
  }
  if (left > 0 && months.length) {
    const lastMonth = months[months.length - 1].month;
    const existing = out.find((a) => a.month === lastMonth);
    if (existing) existing.amount += left;
    else out.push({ month: lastMonth, amount: left });
  }
  return out;
}

/**
 * input: { studentId, amount (paisa), allocations: [{ month, amount (paisa) }], paidOn, method, note, confirmOverpay }
 * Throws ValidationError with code "OVERPAY" when a month would exceed its due and confirmOverpay is not true.
 */
export function recordPayment(input) {
  const student = getStudentRecord(input.studentId);
  const amount = input.amount;
  const allocations = (input.allocations ?? []).filter((a) => a && (a.month || a.amount));
  const paidOn = clean(input.paidOn);
  const method = clean(input.method);
  const note = clean(input.note);
  const ledger = studentLedger(student.id);
  const byMonth = new Map(ledger.months.map((m) => [m.month, m]));

  let allocationError = null;
  const seen = new Set();
  let sum = 0;
  for (const a of allocations) {
    if (!isValidMonth(a.month) || !byMonth.has(a.month)) allocationError = 'Each allocation needs a month from the list.';
    else if (seen.has(a.month)) allocationError = `${formatMonth(a.month)} is listed more than once.`;
    else if (!Number.isInteger(a.amount) || a.amount <= 0) allocationError = 'Each allocated amount must be a whole number above zero.';
    if (allocationError) break;
    seen.add(a.month);
    sum += a.amount;
  }
  if (!allocationError && !allocations.length) allocationError = 'Allocate the payment to at least one month.';
  const amountOk = Number.isInteger(amount) && amount > 0;
  if (!allocationError && amountOk && sum !== amount) {
    allocationError = `Allocations add up to ${formatRs(sum)} but the payment is ${formatRs(amount)}.`;
  }
  collect(
    {
      paidOn: [paidOn, required, date, notFuture],
      method: [method, required, oneOf(METHODS)],
      note: [note, length(0, 200)],
    },
    {
      amount: amountOk ? null : 'Enter an amount above zero, in whole rupees.',
      allocations: allocationError,
    },
  );

  const over = allocations.filter((a) => {
    const m = byMonth.get(a.month);
    return m.allocated + a.amount > m.due;
  });
  if (over.length && input.confirmOverpay !== true) {
    throw new ValidationError(
      { fieldErrors: { allocations: 'This payment is more than what is due for some months.' }, code: 'OVERPAY' },
      `More than the amount due for ${over.map((a) => formatMonth(a.month)).join(', ')}.`,
    );
  }

  const { number, meta } = reserve('nextReceiptNo');
  const payment = {
    id: newId(),
    receiptNo: number,
    studentId: student.id,
    amount,
    allocations: [...allocations].sort((a, b) => a.month.localeCompare(b.month)).map(({ month, amount: amt }) => ({ month, amount: amt })),
    paidOn,
    method,
    note,
    voided: null,
    createdAt: nowIso(),
  };
  commit(
    withActivity(
      { payments: [...get('payments'), payment], meta },
      'payment.add',
      `${formatRs(amount)} received from ${student.fullName} (${receiptLabel(number)})`,
      payment.id,
    ),
  );
  return payment;
}

export function getPayment(id) {
  const payment = get('payments').find((p) => p.id === id);
  if (!payment) throw new NotFoundError({ entity: 'payment', id });
  return payment;
}

export function voidPayment(id, reason) {
  const payment = getPayment(id);
  if (payment.voided) throw new ConflictError({ reason: 'This payment has already been voided.' });
  const text = clean(reason);
  collect({ reason: [text, required, length(3, 200)] });
  const updated = { ...payment, voided: { at: nowIso(), reason: text } };
  commit(
    withActivity(
      { payments: get('payments').map((p) => (p.id === id ? updated : p)) },
      'payment.void',
      `Voided ${receiptLabel(payment.receiptNo)} (${formatRs(payment.amount)})`,
      id,
    ),
  );
  return updated;
}

/** Newest first. { studentId, from, to, includeVoided } */
export function listPayments({ studentId, from, to, includeVoided = false } = {}) {
  return get('payments')
    .filter(
      (p) =>
        (!studentId || p.studentId === studentId) &&
        (!from || p.paidOn >= from) &&
        (!to || p.paidOn <= to) &&
        (includeVoided || !p.voided),
    )
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.receiptNo - a.receiptNo);
}

/** Students owing money, highest first. Optional filter by current course. */
export function duesList({ courseId } = {}) {
  const byStudent = paymentsByStudent();
  const rows = [];
  for (const s of get('students')) {
    const view = toView(s);
    if (courseId && view.courseId !== courseId) continue;
    const ledger = ledgerFor(s, byStudent.get(s.id) ?? []);
    if (ledger.outstanding <= 0) continue;
    rows.push({
      student: view,
      months: ledger.months.filter((m) => m.status === 'unpaid' || m.status === 'partial').map((m) => m.month),
      outstanding: ledger.outstanding,
    });
  }
  return rows.sort((a, b) => b.outstanding - a.outstanding || a.student.rollNo - b.student.rollNo);
}

export function totalOutstanding() {
  return duesList().reduce((sum, row) => sum + row.outstanding, 0);
}

export function collectedInMonth(monthStr) {
  return get('payments')
    .filter((p) => !p.voided && toMonth(p.paidOn) === monthStr)
    .reduce((sum, p) => sum + p.amount, 0);
}

/** Everything a receipt shows. */
export function receiptData(paymentId) {
  const payment = getPayment(paymentId);
  const student = get('students').find((s) => s.id === payment.studentId);
  const courseId = student ? courseOn(student, payment.paidOn) ?? student.enrollments[0].courseId : null;
  return {
    payment,
    receiptLabel: receiptLabel(payment.receiptNo),
    studentName: student?.fullName ?? '(deleted student)',
    guardianName: student?.guardianName ?? '',
    rollLabel: student ? rollLabel(student.rollNo) : '',
    courseName: courseId ? findCourse(courseId)?.name ?? '' : '',
  };
}
