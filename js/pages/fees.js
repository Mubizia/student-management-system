// Fees: record payments with month allocations, list and void payments, dues list (US3).

import { initPage } from '../ui/nav.js';
import { el, qs, clear, button, linkButton, badge, emptyState, getParam, debounce, plural } from '../ui/dom.js';
import { renderTable } from '../ui/table.js';
import { field, showErrors, clearErrors } from '../ui/form.js';
import { confirmDialog, promptDialog } from '../ui/dialog.js';
import { toast, errorToast } from '../ui/toast.js';
import { ValidationError } from '../core/errors.js';
import { today, formatDate, formatMonth, currentMonth, firstOfMonth } from '../core/dates.js';
import { formatRs, toPaisa, toRupees } from '../core/money.js';
import { receiptLabel } from '../core/ids.js';
import { listCourses } from '../domain/courses.js';
import { listStudents, findStudent, toView } from '../domain/students.js';
import {
  studentLedger, suggestAllocations, recordPayment, voidPayment, listPayments, duesList,
  METHODS, METHOD_LABELS, FEE_STATUS_LABELS,
} from '../domain/fees.js';

const record = { studentId: '', allocations: [] }; // allocations: [{ month, amount: rupee string }]
const paymentsFilter = { from: firstOfMonth(currentMonth()), to: today(), includeVoided: false };
const duesFilter = { courseId: '' };

// ---------- Record payment ----------
function studentOptions(text = '') {
  const rows = listStudents({ text, sort: 'name' });
  return [
    { value: '', label: rows.length ? 'Choose a student' : 'No matching students' },
    ...rows.map((s) => ({ value: s.id, label: `${s.fullName} · ${s.rollLabel} · ${s.courseName}${s.status === 'inactive' ? ' (inactive)' : ''}` })),
  ];
}

function fillSelect(select, options, value) {
  clear(select);
  for (const o of options) select.append(el('option', { value: o.value, selected: o.value === value }, o.label));
}

function renderLedgerHint() {
  const holder = qs('#ledger-hint');
  clear(holder);
  if (!record.studentId) return;
  const ledger = studentLedger(record.studentId);
  const owing = ledger.months.filter((m) => m.status === 'unpaid' || m.status === 'partial');
  holder.append(
    el(
      'p',
      { class: owing.length ? 'notice notice--warning' : 'notice' },
      owing.length
        ? `Outstanding ${formatRs(ledger.outstanding)}: ${owing.map((m) => `${formatMonth(m.month)} (${formatRs(m.due - m.allocated)})`).join(', ')}.`
        : 'Nothing outstanding. Fees are paid up to this month.',
      ' ',
      el('a', { href: `student.html?id=${encodeURIComponent(record.studentId)}` }, 'View full ledger'),
    ),
  );
}

function monthOptions() {
  if (!record.studentId) return [{ value: '', label: 'Choose a student first' }];
  const { months } = studentLedger(record.studentId);
  return [
    { value: '', label: 'Choose month' },
    ...[...months].reverse().map((m) => ({
      value: m.month,
      label: `${formatMonth(m.month)} – ${FEE_STATUS_LABELS[m.status]}${m.due ? `, ${formatRs(Math.max(m.due - m.allocated, 0))} left` : ''}`,
    })),
  ];
}

function renderAllocations() {
  const holder = qs('#allocations');
  clear(holder);
  const options = monthOptions();
  record.allocations.forEach((a, i) => {
    const monthField = field({ name: `alloc-month-${i}`, label: `Month ${i + 1}`, type: 'select', options, value: a.month });
    const amountField = field({ name: `alloc-amount-${i}`, label: 'Amount (Rs)', value: a.amount, attrs: { inputmode: 'numeric' } });
    monthField.querySelector('select').addEventListener('change', (e) => {
      a.month = e.target.value;
    });
    amountField.querySelector('input').addEventListener('input', (e) => {
      a.amount = e.target.value;
      updateAllocatedTotal();
    });
    holder.append(
      el(
        'div',
        { class: 'alloc-row' },
        monthField,
        amountField,
        button('Remove', {
          variant: 'link btn--danger-link',
          'aria-label': `Remove month ${i + 1}`,
          onClick: () => {
            record.allocations.splice(i, 1);
            renderAllocations();
          },
        }),
      ),
    );
  });
  updateAllocatedTotal();
}

function parseRupees(v) {
  try {
    return toPaisa(v);
  } catch {
    return null;
  }
}

function updateAllocatedTotal() {
  const amount = parseRupees(qs('#record-form [name="amount"]').value);
  const allocated = record.allocations.reduce((sum, a) => sum + (parseRupees(a.amount) ?? 0), 0);
  const node = qs('#allocated-total');
  if (amount === null) node.textContent = `Allocated ${formatRs(allocated)}.`;
  else if (allocated === amount) node.textContent = `Allocated ${formatRs(allocated)} of ${formatRs(amount)}. ✓`;
  else node.textContent = `Allocated ${formatRs(allocated)} of ${formatRs(amount)} – ${formatRs(Math.abs(amount - allocated))} ${allocated < amount ? 'still to allocate' : 'too much'}.`;
}

function suggest() {
  const amount = parseRupees(qs('#record-form [name="amount"]').value);
  if (!record.studentId || !amount) {
    updateAllocatedTotal();
    return;
  }
  record.allocations = suggestAllocations(record.studentId, amount).map((a) => ({ month: a.month, amount: String(toRupees(a.amount)) }));
  renderAllocations();
}

function selectStudent(id) {
  record.studentId = id;
  record.allocations = [];
  renderLedgerHint();
  suggest();
  renderAllocations();
}

async function submitPayment(form) {
  clearErrors(form);
  const values = Object.fromEntries(new FormData(form).entries());
  const fieldErrors = {};
  if (!record.studentId) fieldErrors.studentId = 'Choose a student.';
  const amount = parseRupees(values.amount);
  if (amount === null || amount === 0) fieldErrors.amount = 'Enter an amount above zero, in whole rupees.';
  const allocations = record.allocations.map((a) => ({ month: a.month, amount: parseRupees(a.amount) ?? NaN }));
  if (Object.keys(fieldErrors).length) {
    showErrors(form, fieldErrors);
    return;
  }
  const input = { studentId: record.studentId, amount, allocations, paidOn: values.paidOn, method: values.method, note: values.note };
  let payment;
  try {
    try {
      payment = recordPayment(input);
    } catch (err) {
      if (!(err instanceof ValidationError && err.code === 'OVERPAY')) throw err;
      const ok = await confirmDialog({
        title: 'Record more than is due?',
        message: `${err.message} The extra will show as credit on those months.`,
        confirmLabel: 'Record payment',
      });
      if (!ok) return;
      payment = recordPayment({ ...input, confirmOverpay: true });
    }
  } catch (err) {
    if (err instanceof ValidationError) showErrors(form, err.fieldErrors);
    else errorToast(err);
    return;
  }
  const student = toView(findStudent(payment.studentId));
  toast(`${formatRs(payment.amount)} recorded for ${student.fullName} (${receiptLabel(payment.receiptNo)}).`, {
    type: 'success',
    action: el('a', { href: `receipt.html?id=${encodeURIComponent(payment.id)}` }, 'View receipt'),
  });
  form.querySelector('[name="amount"]').value = '';
  form.querySelector('[name="note"]').value = '';
  record.allocations = [];
  renderLedgerHint();
  renderAllocations();
  renderPayments();
  renderDues();
}

function buildRecordSection() {
  const preselect = getParam('student');
  const preselected = preselect && findStudent(preselect) ? preselect : '';
  const filter = field({ name: 'studentFilter', label: 'Find student', type: 'search', hint: 'Type a name, roll number or phone to narrow the list', attrs: { autocomplete: 'off' } });
  const studentField = field({ name: 'studentId', label: 'Student', type: 'select', required: true, options: studentOptions(), value: preselected, full: true });
  const select = studentField.querySelector('select');
  filter.querySelector('input').addEventListener(
    'input',
    debounce((e) => fillSelect(select, studentOptions(e.target.value), record.studentId), 200),
  );
  select.addEventListener('change', () => selectStudent(select.value));

  const amountField = field({ name: 'amount', label: 'Amount received (Rs)', required: true, hint: 'Whole rupees', attrs: { inputmode: 'numeric', autocomplete: 'off' } });
  amountField.querySelector('input').addEventListener('input', debounce(suggest, 300));

  const form = el(
    'form',
    { class: 'form', id: 'record-form', novalidate: true, 'aria-labelledby': 'h-record' },
    el(
      'div',
      { class: 'form-grid' },
      filter,
      el('div', { class: 'field', 'aria-hidden': 'true' }),
      studentField,
      el('div', { id: 'ledger-hint', class: 'field--full' }),
      amountField,
      field({ name: 'paidOn', label: 'Paid on', type: 'date', required: true, value: today(), attrs: { max: today() } }),
      field({
        name: 'method',
        label: 'Method',
        type: 'select',
        required: true,
        value: 'cash',
        options: METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] })),
      }),
      field({ name: 'note', label: 'Note', hint: 'Optional, up to 200 characters', attrs: { maxlength: 200 } }),
    ),
    el(
      'fieldset',
      { class: 'field', dataset: { field: 'allocations' } },
      el('legend', {}, 'Months this payment covers'),
      el('p', { class: 'hint' }, 'Filled in automatically, oldest unpaid month first. You can change it.'),
      el('div', { id: 'allocations', class: 'stack' }),
      el('p', { id: 'allocated-total', class: 'hint', 'aria-live': 'polite' }),
      el(
        'div',
        {},
        button('Add month', {
          variant: 'secondary',
          iconName: 'plus',
          onClick: () => {
            record.allocations.push({ month: '', amount: '' });
            renderAllocations();
            qs(`#allocations .alloc-row:last-child select`)?.focus();
          },
        }),
      ),
      el('p', { class: 'field-error', hidden: true }),
    ),
    el('div', { class: 'btn-row' }, button('Record payment', { type: 'submit', iconName: 'money' })),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitPayment(form);
  });
  return { form, preselected };
}

// ---------- Payments list ----------
async function onVoid(payment) {
  const reason = await promptDialog({
    title: `Void ${receiptLabel(payment.receiptNo)}?`,
    message: `${formatRs(payment.amount)} will no longer count as paid. The payment stays in the list marked Void.`,
    label: 'Reason for voiding',
    minLength: 3,
    confirmLabel: 'Void payment',
    danger: true,
  });
  if (reason === null) return;
  try {
    voidPayment(payment.id, reason);
    toast(`${receiptLabel(payment.receiptNo)} voided.`, { type: 'success' });
    qs('#h-payments').focus();
    renderPayments();
    renderDues();
    renderLedgerHint();
  } catch (err) {
    errorToast(err);
  }
}

function renderPayments() {
  const rows = listPayments(paymentsFilter);
  const total = rows.filter((p) => !p.voided).reduce((s, p) => s + p.amount, 0);
  qs('#payments-total').textContent = `${plural(rows.length, 'payment')} · ${formatRs(total)} received`;
  renderTable(qs('#payments-results'), {
    caption: `Payments from ${formatDate(paymentsFilter.from)} to ${formatDate(paymentsFilter.to)}`,
    columns: [
      { key: 'receipt', label: 'Receipt', render: (p) => el('a', { href: `receipt.html?id=${encodeURIComponent(p.id)}`, class: 'mono nowrap' }, receiptLabel(p.receiptNo)) },
      { key: 'date', label: 'Date', render: (p) => formatDate(p.paidOn) },
      {
        key: 'student',
        label: 'Student',
        render: (p) => {
          const s = findStudent(p.studentId);
          return s ? el('a', { href: `student.html?id=${encodeURIComponent(s.id)}` }, s.fullName) : '—';
        },
      },
      { key: 'months', label: 'Months', render: (p) => p.allocations.map((a) => formatMonth(a.month)).join(', ') },
      { key: 'amount', label: 'Amount', num: true, render: (p) => formatRs(p.amount) },
      { key: 'method', label: 'Method', render: (p) => METHOD_LABELS[p.method] },
      { key: 'status', label: 'Status', render: (p) => (p.voided ? badge('void', 'Void') : badge('paid', 'Recorded')) },
      {
        key: 'actions',
        label: 'Actions',
        cardLabel: '',
        render: (p) => (p.voided ? '' : button('Void', { variant: 'link btn--danger-link', 'aria-label': `Void ${receiptLabel(p.receiptNo)}`, onClick: () => onVoid(p) })),
      },
    ],
    rows,
    emptyState: emptyState({ title: 'No payments in this period', iconName: 'money' }),
  });
}

function buildPaymentsSection() {
  const form = el(
    'form',
    { class: 'toolbar', 'aria-label': 'Filter payments', novalidate: true },
    field({ name: 'from', label: 'From', type: 'date', value: paymentsFilter.from }),
    field({ name: 'to', label: 'To', type: 'date', value: paymentsFilter.to }),
    el('div', { class: 'field' }, el('label', { class: 'choice' }, el('input', { type: 'checkbox', name: 'includeVoided' }), 'Show voided')),
    el('div', { class: 'field' }, button('Show', { type: 'submit', variant: 'secondary' })),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    paymentsFilter.from = form.elements.from.value;
    paymentsFilter.to = form.elements.to.value;
    paymentsFilter.includeVoided = form.elements.includeVoided.checked;
    renderPayments();
  });
  form.elements.includeVoided.addEventListener('change', () => {
    paymentsFilter.includeVoided = form.elements.includeVoided.checked;
    renderPayments();
  });
  return form;
}

// ---------- Dues ----------
function renderDues() {
  const rows = duesList(duesFilter);
  const total = rows.reduce((s, r) => s + r.outstanding, 0);
  qs('#dues-total').textContent = `${plural(rows.length, 'student')} ${rows.length === 1 ? 'owes' : 'owe'} ${formatRs(total)}`;
  renderTable(qs('#dues-results'), {
    caption: 'Students with outstanding fees, highest first',
    columns: [
      { key: 'roll', label: 'Roll No', render: (r) => el('span', { class: 'mono nowrap' }, r.student.rollLabel) },
      { key: 'name', label: 'Name', render: (r) => el('a', { href: `student.html?id=${encodeURIComponent(r.student.id)}` }, r.student.fullName) },
      { key: 'course', label: 'Course', render: (r) => r.student.courseName },
      { key: 'months', label: 'Unpaid months', render: (r) => r.months.map(formatMonth).join(', ') },
      { key: 'outstanding', label: 'Outstanding', num: true, render: (r) => el('strong', {}, formatRs(r.outstanding)) },
      {
        key: 'actions',
        label: 'Actions',
        cardLabel: '',
        render: (r) =>
          button('Record payment', {
            variant: 'link',
            'aria-label': `Record payment for ${r.student.fullName}`,
            onClick: () => {
              const select = qs('#record-form [name="studentId"]');
              fillSelect(select, studentOptions(), r.student.id);
              qs('#record-form [name="studentFilter"]').value = '';
              selectStudent(r.student.id);
              qs('#record').scrollIntoView({ behavior: 'smooth' });
              qs('#record-form [name="amount"]').focus({ preventScroll: true });
            },
          }),
      },
    ],
    rows,
    emptyState: emptyState({ title: 'No outstanding dues', text: 'Every student is paid up to this month.', iconName: 'money' }),
  });
}

function buildDuesSection() {
  const courseField = field({
    name: 'courseId',
    label: 'Course',
    type: 'select',
    options: [{ value: '', label: 'All courses' }, ...listCourses().map((c) => ({ value: c.id, label: c.name }))],
  });
  courseField.querySelector('select').addEventListener('change', (e) => {
    duesFilter.courseId = e.target.value;
    renderDues();
  });
  return el('form', { class: 'toolbar toolbar--3', 'aria-label': 'Filter dues', on: { submit: (e) => e.preventDefault() } }, courseField);
}

function build() {
  const app = qs('#app');
  if (!listStudents({}).length) {
    app.append(
      emptyState({
        title: 'No students yet',
        text: 'Add students before recording fee payments.',
        iconName: 'users',
        action: linkButton('Go to Students', 'students.html'),
      }),
    );
    return;
  }
  const { form, preselected } = buildRecordSection();
  app.append(
    el('section', { class: 'card', id: 'record', 'aria-labelledby': 'h-record' }, el('div', { class: 'section__header' }, el('h2', { id: 'h-record' }, 'Record payment')), form),
    el(
      'section',
      { class: 'card section', id: 'payments', 'aria-labelledby': 'h-payments' },
      el('div', { class: 'section__header' }, el('h2', { id: 'h-payments', tabindex: '-1' }, 'Payments'), el('p', { id: 'payments-total', class: 'muted' })),
      buildPaymentsSection(),
      el('div', { id: 'payments-results' }),
    ),
    el(
      'section',
      { class: 'card section', id: 'dues', 'aria-labelledby': 'h-dues' },
      el('div', { class: 'section__header' }, el('h2', { id: 'h-dues' }, 'Outstanding dues'), el('p', { id: 'dues-total', class: 'muted' })),
      buildDuesSection(),
      el('div', { id: 'dues-results' }),
    ),
  );
  if (preselected) selectStudent(preselected);
  else renderAllocations();
  renderPayments();
  renderDues();
  if (location.hash) qs(location.hash)?.scrollIntoView();
}

if (initPage()) build();
