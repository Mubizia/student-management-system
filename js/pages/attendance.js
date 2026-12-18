// Attendance: mark a register for a course and date (US2), and a date-range report.

import { initPage } from '../ui/nav.js';
import { el, qs, clear, button, linkButton, emptyState, plural } from '../ui/dom.js';
import { renderTable } from '../ui/table.js';
import { field, showErrors, clearErrors } from '../ui/form.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast, errorToast } from '../ui/toast.js';
import { ValidationError } from '../core/errors.js';
import { today, addDays, formatDate, formatDateTime } from '../core/dates.js';
import { listCourses } from '../domain/courses.js';
import { getRegister, saveRegister, courseSummary, MARKS, MARK_LABELS } from '../domain/attendance.js';

const state = { courseId: '', date: today(), dirty: false };

window.addEventListener('beforeunload', (e) => {
  if (state.dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});

function statusPicker(row) {
  const name = `mark-${row.student.id}`;
  const label = `Attendance for ${row.student.fullName} (${row.student.rollLabel})`;
  return el(
    'div',
    { class: 'field', dataset: { field: name } },
    el(
      'fieldset',
      { class: 'status-picker', 'aria-label': label },
      MARKS.map((mark) =>
        el(
          'label',
          {},
          el('input', { type: 'radio', name, value: mark, checked: row.mark === mark, on: { change: () => { state.dirty = true; } } }),
          MARK_LABELS[mark],
        ),
      ),
    ),
    el('p', { class: 'field-error', hidden: true }),
  );
}

function setAll(form, mark) {
  for (const input of form.querySelectorAll(`input[type="radio"][value="${mark}"]`)) input.checked = true;
  state.dirty = true;
}

async function confirmLeaveUnsaved() {
  if (!state.dirty) return true;
  const ok = await confirmDialog({
    title: 'Discard unsaved attendance?',
    message: 'You have marked attendance that has not been saved.',
    confirmLabel: 'Discard changes',
    danger: true,
  });
  if (ok) state.dirty = false;
  return ok;
}

function renderRegister() {
  const holder = qs('#register');
  clear(holder);
  state.dirty = false;
  if (!state.courseId) return;
  let register;
  try {
    register = getRegister(state.courseId, state.date);
  } catch (err) {
    holder.append(el('p', { class: 'notice notice--danger', role: 'alert' }, err instanceof ValidationError ? Object.values(err.fieldErrors)[0] : err.message));
    return;
  }
  if (!register.roster.length) {
    holder.append(
      emptyState({
        title: 'No active students on this date',
        text: 'No students were enrolled and active in this course on the chosen date.',
        iconName: 'users',
        action: linkButton('Go to Students', 'students.html', { variant: 'secondary' }),
      }),
    );
    return;
  }
  // New registers default to Present (FR-011); saved ones show their marks.
  const rows = register.roster.map((r) => ({ ...r, mark: r.mark ?? (register.saved ? null : 'P') }));
  const form = el('form', { class: 'form', novalidate: true, 'aria-label': 'Attendance register' });
  if (register.saved) {
    form.append(
      el('p', { class: 'notice' }, `Already saved on ${formatDateTime(register.savedAt)}. Saving again replaces it.`),
    );
  }
  form.append(
    el(
      'div',
      { class: 'btn-row' },
      button('Mark all present', { variant: 'secondary', onClick: () => setAll(form, 'P') }),
      button('Mark all absent', { variant: 'secondary', onClick: () => setAll(form, 'A') }),
    ),
  );
  const tableHolder = el('div');
  form.append(tableHolder);
  renderTable(tableHolder, {
    caption: `${plural(rows.length, 'student')} · ${formatDate(state.date)}`,
    columns: [
      { key: 'roll', label: 'Roll No', render: (r) => el('span', { class: 'mono nowrap' }, r.student.rollLabel) },
      {
        key: 'name',
        label: 'Name',
        render: (r) => [
          el('a', { href: `student.html?id=${encodeURIComponent(r.student.id)}` }, r.student.fullName),
          r.offRoster ? el('span', { class: 'muted' }, ' (no longer in this course)') : null,
        ],
      },
      { key: 'mark', label: 'Status', cardLabel: '', render: statusPicker },
    ],
    rows,
  });
  const summary = el('p', { role: 'status', 'aria-live': 'polite' });
  form.append(el('div', { class: 'btn-row' }, button('Save attendance', { type: 'submit' })), summary);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearErrors(form);
    const marks = {};
    for (const r of rows) {
      const checked = form.querySelector(`input[name="mark-${CSS.escape(r.student.id)}"]:checked`);
      if (checked) marks[r.student.id] = checked.value;
    }
    try {
      const counts = saveRegister(state.courseId, state.date, marks);
      state.dirty = false;
      toast('Attendance saved.', { type: 'success' });
      renderRegister();
      qs('#register-summary').textContent = `Saved: ${counts.present} present, ${counts.absent} absent, ${counts.leave} on leave.`;
      renderReport();
    } catch (err) {
      if (err instanceof ValidationError) showErrors(form, err.fieldErrors);
      else errorToast(err);
    }
  });
  holder.append(form);
}

// ---------- Report ----------
const report = { courseId: '', from: addDays(today(), -29), to: today() };

function renderReport() {
  const holder = qs('#report-results');
  clear(holder);
  if (!report.courseId) {
    holder.append(el('p', { class: 'muted' }, 'Choose a course to see its attendance.'));
    return;
  }
  let rows;
  try {
    rows = courseSummary(report.courseId, report);
  } catch (err) {
    holder.append(el('p', { class: 'notice notice--danger', role: 'alert' }, err instanceof ValidationError ? Object.values(err.fieldErrors)[0] : err.message));
    return;
  }
  renderTable(holder, {
    caption: `From ${formatDate(report.from)} to ${formatDate(report.to)}`,
    columns: [
      { key: 'date', label: 'Date', render: (r) => formatDate(r.date) },
      { key: 'present', label: 'Present', num: true, render: (r) => String(r.present) },
      { key: 'absent', label: 'Absent', num: true, render: (r) => String(r.absent) },
      { key: 'leave', label: 'Leave', num: true, render: (r) => String(r.leave) },
      {
        key: 'rate',
        label: 'Rate',
        num: true,
        render: (r) => (r.present + r.absent ? `${Math.round((r.present / (r.present + r.absent)) * 100)}%` : '—'),
      },
    ],
    rows,
    emptyState: emptyState({ title: 'No attendance saved in this period', iconName: 'calendar' }),
  });
}

function build() {
  const courses = listCourses();
  const app = qs('#app');
  if (!courses.length) {
    app.append(
      emptyState({
        title: 'No courses yet',
        text: 'Create a course and add students before marking attendance.',
        iconName: 'book',
        action: linkButton('Go to Courses', 'courses.html'),
      }),
    );
    return;
  }
  const options = [{ value: '', label: 'Choose a course' }, ...courses.map((c) => ({ value: c.id, label: c.name }))];

  // Register
  const picker = el(
    'form',
    { class: 'toolbar toolbar--3', 'aria-label': 'Choose register', novalidate: true, on: { submit: (e) => e.preventDefault() } },
    field({ name: 'courseId', label: 'Course', type: 'select', options }),
    field({ name: 'date', label: 'Date', type: 'date', value: state.date, attrs: { max: today() } }),
  );
  const courseSelect = picker.querySelector('[name="courseId"]');
  const dateInput = picker.querySelector('[name="date"]');
  const onPick = async (e) => {
    if (!(await confirmLeaveUnsaved())) {
      courseSelect.value = state.courseId;
      dateInput.value = state.date;
      return;
    }
    state.courseId = courseSelect.value;
    state.date = dateInput.value;
    qs('#register-summary').textContent = '';
    if (e.target === courseSelect && !report.courseId) {
      report.courseId = state.courseId;
      qs('#report-form [name="courseId"]').value = state.courseId;
      renderReport();
    }
    renderRegister();
  };
  courseSelect.addEventListener('change', onPick);
  dateInput.addEventListener('change', onPick);

  // Report
  const reportForm = el(
    'form',
    { class: 'toolbar', id: 'report-form', 'aria-label': 'Attendance report', novalidate: true },
    field({ name: 'courseId', label: 'Course', type: 'select', options }),
    field({ name: 'from', label: 'From', type: 'date', value: report.from, attrs: { max: today() } }),
    field({ name: 'to', label: 'To', type: 'date', value: report.to, attrs: { max: today() } }),
    el('div', { class: 'field' }, button('Show report', { type: 'submit', variant: 'secondary' })),
  );
  reportForm.addEventListener('submit', (e) => {
    e.preventDefault();
    Object.assign(report, Object.fromEntries(new FormData(reportForm).entries()));
    renderReport();
  });

  app.append(
    el(
      'section',
      { class: 'card', 'aria-labelledby': 'h-register' },
      el('div', { class: 'section__header' }, el('h2', { id: 'h-register' }, 'Mark attendance')),
      picker,
      el('p', { id: 'register-summary', class: 'notice', role: 'status', 'aria-live': 'polite', hidden: false }),
      el('div', { id: 'register' }, el('p', { class: 'muted' }, 'Choose a course to open its register.')),
    ),
    el(
      'section',
      { class: 'card section', 'aria-labelledby': 'h-report' },
      el('div', { class: 'section__header' }, el('h2', { id: 'h-report' }, 'Attendance report')),
      reportForm,
      el('div', { id: 'report-results' }),
    ),
  );
  renderReport();
}

if (initPage()) build();
