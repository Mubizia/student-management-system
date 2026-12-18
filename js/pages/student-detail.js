// Student details: profile and actions (US1), attendance summary (US2), fee ledger (US3).

import { initPage } from '../ui/nav.js';
import { el, qs, clear, button, linkButton, badge, getParam, emptyState } from '../ui/dom.js';
import { renderTable } from '../ui/table.js';
import { field, openFormDialog } from '../ui/form.js';
import { confirmDialog, promptDialog } from '../ui/dialog.js';
import { toast, errorToast, flashNext } from '../ui/toast.js';
import { NotFoundError } from '../core/errors.js';
import { formatDate, formatMonth, today, addDays } from '../core/dates.js';
import { formatRs } from '../core/money.js';
import { receiptLabel } from '../core/ids.js';
import { listCourses, findCourse } from '../domain/courses.js';
import {
  getStudent, deleteStudent, changeCourse, setStatus, GENDER_LABELS, STATUS_LABELS,
} from '../domain/students.js';
import { studentHistory, MARK_LABELS, MARK_BADGE } from '../domain/attendance.js';
import { studentLedger, listPayments, voidPayment, METHOD_LABELS, FEE_STATUS_LABELS } from '../domain/fees.js';
import { openStudentForm } from './student-form.js';

const id = getParam('id');
let student;
const range = { from: addDays(today(), -29), to: today() };

function percent(rate) {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

// ---------- Profile (US1) ----------
function renderProfile() {
  const section = qs('#profile');
  clear(section);
  const rows = [
    ['Roll number', el('span', { class: 'mono' }, student.rollLabel)],
    ['Father / guardian', student.guardianName],
    ['Gender', GENDER_LABELS[student.gender]],
    ['Date of birth', formatDate(student.dateOfBirth)],
    ['Mobile', student.phone],
    ['Email', student.email || '—'],
    ['Address', student.address || '—'],
    ['Course', student.courseName],
    ['Admission date', formatDate(student.admissionDate)],
    ['Status', badge(student.status, STATUS_LABELS[student.status])],
  ];
  section.append(
    el('h2', { class: 'visually-hidden' }, 'Profile'),
    el('dl', { class: 'details-list' }, rows.map(([dt, dd]) => [el('dt', {}, dt), el('dd', {}, dd)])),
  );
  if (student.enrollments.length > 1 || student.statusHistory.length > 1) {
    const history = [
      ...student.enrollments.map((e, i) => ({ from: e.from, text: `${i === 0 ? 'Enrolled in' : 'Moved to'} ${findCourse(e.courseId)?.name ?? '(deleted course)'}` })),
      ...student.statusHistory.slice(1).map((h) => ({ from: h.from, text: `Marked ${STATUS_LABELS[h.status].toLowerCase()}` })),
    ].sort((a, b) => a.from.localeCompare(b.from));
    section.append(
      el('h3', { class: 'section' }, 'History'),
      el('ul', { class: 'activity-list' }, history.map((h) => el('li', {}, el('span', {}, h.text), el('span', { class: 'muted' }, formatDate(h.from))))),
    );
  }
}

function openChangeCourse() {
  const others = listCourses().filter((c) => c.id !== student.courseId);
  openFormDialog({
    title: `Change course for ${student.fullName}`,
    description: `Currently in ${student.courseName}. Attendance and fees before the effective date stay with the old course.`,
    fields: [
      field({
        name: 'courseId',
        label: 'New course',
        type: 'select',
        required: true,
        full: true,
        options: [{ value: '', label: others.length ? 'Choose a course' : 'No other courses exist' }, ...others.map((c) => ({ value: c.id, label: c.name }))],
      }),
      field({ name: 'from', label: 'Effective date', type: 'date', required: true, value: today(), attrs: { max: today(), min: student.admissionDate } }),
    ],
    submitLabel: 'Change course',
    onSubmit: (values) => {
      changeCourse(student.id, values);
      toast('Course changed.', { type: 'success' });
      refresh();
    },
  });
}

function openChangeStatus() {
  const next = student.status === 'active' ? 'inactive' : 'active';
  openFormDialog({
    title: next === 'inactive' ? `Mark ${student.fullName} inactive` : `Reactivate ${student.fullName}`,
    description:
      next === 'inactive'
        ? 'Inactive students are left out of new attendance registers and owe no fees for months they are inactive for the whole month. Their history is kept.'
        : 'The student will appear in attendance registers again and owe fees from the effective month.',
    fields: [
      el('input', { type: 'hidden', name: 'status', value: next }),
      field({ name: 'from', label: 'Effective date', type: 'date', required: true, value: today(), attrs: { max: today(), min: student.admissionDate } }),
    ],
    submitLabel: next === 'inactive' ? 'Mark inactive' : 'Reactivate',
    onSubmit: (values) => {
      setStatus(student.id, values);
      toast(`${student.fullName} is now ${STATUS_LABELS[next].toLowerCase()}.`, { type: 'success' });
      refresh();
    },
  });
}

async function onDelete() {
  const ok = await confirmDialog({
    title: `Delete ${student.fullName} (${student.rollLabel})?`,
    message: `This also deletes ${student.fullName}'s attendance records and fee payments. It cannot be undone.`,
    confirmLabel: 'Delete student',
    danger: true,
  });
  if (!ok) return;
  try {
    deleteStudent(student.id);
    flashNext(`${student.fullName} deleted.`);
    location.href = 'students.html';
  } catch (err) {
    errorToast(err);
  }
}

// ---------- Attendance (US2) ----------
function renderAttendance() {
  const section = qs('#attendance-summary');
  clear(section);
  const history = studentHistory(student.id, range);
  const form = el(
    'form',
    { class: 'toolbar toolbar--3', 'aria-label': 'Attendance date range', novalidate: true },
    field({ name: 'from', label: 'From', type: 'date', value: range.from, attrs: { max: today() } }),
    field({ name: 'to', label: 'To', type: 'date', value: range.to, attrs: { max: today() } }),
    el('div', { class: 'field' }, button('Show', { type: 'submit', variant: 'secondary' })),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    if (!values.from || !values.to || values.to < values.from) {
      toast('Choose a start date on or before the end date.', { type: 'error' });
      return;
    }
    Object.assign(range, values);
    renderAttendance();
  });
  section.append(
    el('div', { class: 'section__header' }, el('h2', {}, 'Attendance')),
    form,
    el(
      'div',
      { class: 'totals' },
      el('div', {}, el('span', { class: 'muted' }, 'Attendance rate'), el('strong', {}, percent(history.rate))),
      el('div', {}, el('span', { class: 'muted' }, 'Present'), el('strong', {}, String(history.present))),
      el('div', {}, el('span', { class: 'muted' }, 'Absent'), el('strong', {}, String(history.absent))),
      el('div', {}, el('span', { class: 'muted' }, 'Leave'), el('strong', {}, String(history.leave))),
    ),
    el('p', { class: 'hint' }, 'Rate = present ÷ (present + absent). Leave days are not counted.'),
  );
  const table = el('div');
  section.append(table);
  renderTable(table, {
    caption: `Attendance from ${formatDate(range.from)} to ${formatDate(range.to)}`,
    columns: [
      { key: 'date', label: 'Date', render: (e) => formatDate(e.date) },
      { key: 'course', label: 'Course', render: (e) => findCourse(e.courseId)?.name ?? '—' },
      { key: 'mark', label: 'Status', render: (e) => badge(MARK_BADGE[e.mark], MARK_LABELS[e.mark]) },
    ],
    rows: history.entries,
    emptyState: emptyState({ title: 'No attendance in this period', iconName: 'calendar' }),
  });
}

// ---------- Fees (US3) ----------
async function onVoid(payment) {
  const reason = await promptDialog({
    title: `Void ${receiptLabel(payment.receiptNo)}?`,
    message: `${formatRs(payment.amount)} will no longer count as paid. The payment stays in the history marked Void.`,
    label: 'Reason for voiding',
    minLength: 3,
    confirmLabel: 'Void payment',
    danger: true,
  });
  if (reason === null) return;
  try {
    voidPayment(payment.id, reason);
    toast(`${receiptLabel(payment.receiptNo)} voided.`, { type: 'success' });
    renderFees();
    qs('#h-fees').focus();
  } catch (err) {
    errorToast(err);
  }
}

function renderFees() {
  const section = qs('#fee-summary');
  clear(section);
  const ledger = studentLedger(student.id);
  section.append(
    el(
      'div',
      { class: 'section__header' },
      el('h2', { id: 'h-fees', tabindex: '-1' }, 'Fees'),
      linkButton('Record payment', `fees.html?student=${encodeURIComponent(student.id)}`, { iconName: 'plus' }),
    ),
    el(
      'div',
      { class: 'totals' },
      el('div', {}, el('span', { class: 'muted' }, 'Total due'), el('strong', {}, formatRs(ledger.totalDue))),
      el('div', {}, el('span', { class: 'muted' }, 'Paid'), el('strong', {}, formatRs(ledger.totalPaid))),
      el('div', {}, el('span', { class: 'muted' }, 'Outstanding'), el('strong', {}, formatRs(ledger.outstanding))),
    ),
  );
  const ledgerTable = el('div');
  section.append(ledgerTable);
  renderTable(ledgerTable, {
    caption: 'Month by month',
    columns: [
      { key: 'month', label: 'Month', render: (m) => formatMonth(m.month) },
      { key: 'due', label: 'Due', num: true, render: (m) => formatRs(m.due) },
      { key: 'paid', label: 'Paid', num: true, render: (m) => formatRs(m.allocated) },
      {
        key: 'status',
        label: 'Status',
        render: (m) => [badge(m.status, FEE_STATUS_LABELS[m.status]), m.credit ? el('span', { class: 'muted' }, ` +${formatRs(m.credit)} credit`) : null],
      },
    ],
    rows: [...ledger.months].reverse(),
    emptyState: emptyState({ title: 'No fee months yet', iconName: 'money' }),
  });

  const payments = listPayments({ studentId: student.id, includeVoided: true });
  const paymentsTable = el('div', { class: 'section' });
  section.append(paymentsTable);
  renderTable(paymentsTable, {
    caption: 'Payments',
    columns: [
      { key: 'receipt', label: 'Receipt', render: (p) => el('a', { href: `receipt.html?id=${encodeURIComponent(p.id)}`, class: 'mono' }, receiptLabel(p.receiptNo)) },
      { key: 'date', label: 'Date', render: (p) => formatDate(p.paidOn) },
      { key: 'months', label: 'Months', render: (p) => p.allocations.map((a) => formatMonth(a.month)).join(', ') },
      { key: 'amount', label: 'Amount', num: true, render: (p) => formatRs(p.amount) },
      { key: 'method', label: 'Method', render: (p) => METHOD_LABELS[p.method] },
      {
        key: 'state',
        label: 'Status',
        render: (p) => (p.voided ? [badge('void', 'Void'), el('span', { class: 'muted' }, ` ${p.voided.reason}`)] : badge('paid', 'Recorded')),
      },
      {
        key: 'actions',
        label: 'Actions',
        cardLabel: '',
        render: (p) =>
          p.voided
            ? ''
            : button('Void', { variant: 'link btn--danger-link', 'aria-label': `Void ${receiptLabel(p.receiptNo)}`, onClick: () => onVoid(p) }),
      },
    ],
    rows: payments,
    emptyState: emptyState({ title: 'No payments recorded', iconName: 'money' }),
  });
}

function refresh() {
  student = getStudent(id);
  document.title = `${student.fullName} – SMIT Student Management`;
  qs('h1').textContent = student.fullName;
  renderProfile();
  renderAttendance();
  renderFees();
}

function renderNotFound() {
  qs('#app').append(
    emptyState({
      title: 'Student not found',
      text: 'This student may have been deleted.',
      iconName: 'users',
      action: linkButton('Back to students', 'students.html', { variant: 'secondary' }),
    }),
  );
}

if (initPage()) {
  try {
    student = getStudent(id);
    qs('#page-actions').append(
      linkButton('All students', 'students.html', { variant: 'secondary' }),
      button('Edit', { variant: 'secondary', iconName: 'edit', onClick: () => openStudentForm({ student, onSaved: refresh }) }),
      button('Change course', { variant: 'secondary', onClick: openChangeCourse }),
      button('Change status', { variant: 'secondary', onClick: openChangeStatus }),
      button('Delete', { variant: 'danger', iconName: 'trash', onClick: onDelete }),
    );
    qs('#app').append(
      el('section', { id: 'profile', class: 'card', 'aria-label': 'Profile' }),
      el('section', { id: 'attendance-summary', class: 'card section' }),
      el('section', { id: 'fee-summary', class: 'card section' }),
    );
    refresh();
  } catch (err) {
    if (err instanceof NotFoundError || !id) renderNotFound();
    else throw err;
  }
}
