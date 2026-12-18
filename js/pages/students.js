// Students list: search, filter, sort, add, edit, delete (US1).

import { initPage } from '../ui/nav.js';
import { el, qs, button, emptyState, debounce, badge, plural } from '../ui/dom.js';
import { renderTable } from '../ui/table.js';
import { field } from '../ui/form.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast, errorToast } from '../ui/toast.js';
import { formatDate } from '../core/dates.js';
import { listCourses } from '../domain/courses.js';
import { listStudents, deleteStudent, STATUS_LABELS } from '../domain/students.js';
import { openStudentForm } from './student-form.js';

const state = { text: '', courseId: '', status: 'active', sort: 'roll', dir: 'asc' };
let resultsNode;

function buildToolbar() {
  const courses = listCourses();
  const search = field({ name: 'text', label: 'Search', type: 'search', hint: 'Name, roll number or phone', attrs: { autocomplete: 'off' } });
  const course = field({
    name: 'courseId',
    label: 'Course',
    type: 'select',
    options: [{ value: '', label: 'All courses' }, ...courses.map((c) => ({ value: c.id, label: c.name }))],
  });
  const status = field({
    name: 'status',
    label: 'Status',
    type: 'select',
    value: state.status,
    options: [
      { value: 'active', label: 'Active' },
      { value: 'inactive', label: 'Inactive' },
      { value: 'all', label: 'All' },
    ],
  });
  const sort = field({
    name: 'sort',
    label: 'Sort by',
    type: 'select',
    options: [
      { value: 'roll', label: 'Roll number' },
      { value: 'name', label: 'Name' },
      { value: 'admission', label: 'Admission date' },
    ],
  });
  const form = el('form', { class: 'toolbar', role: 'search', 'aria-label': 'Filter students', on: { submit: (e) => e.preventDefault() } }, search, course, status, sort);
  const update = () => {
    const values = Object.fromEntries(new FormData(form).entries());
    if (values.sort !== state.sort) state.dir = 'asc';
    Object.assign(state, values);
    render();
  };
  form.querySelector('[name="text"]').addEventListener('input', debounce(update, 200));
  for (const name of ['courseId', 'status', 'sort']) form.querySelector(`[name="${name}"]`).addEventListener('change', update);
  return form;
}

async function onDelete(student) {
  const ok = await confirmDialog({
    title: `Delete ${student.fullName} (${student.rollLabel})?`,
    message: `This also deletes ${student.fullName}'s attendance records and fee payments. It cannot be undone.`,
    confirmLabel: 'Delete student',
    danger: true,
  });
  if (!ok) return;
  try {
    const { attendanceRemoved, paymentsRemoved } = deleteStudent(student.id);
    toast(`${student.fullName} deleted, with ${plural(attendanceRemoved, 'attendance record')} and ${plural(paymentsRemoved, 'payment')}.`, { type: 'success' });
    render();
    // The row (and its Delete button) is gone, so keep keyboard focus somewhere sensible.
    resultsNode.focus();
  } catch (err) {
    errorToast(err);
  }
}

function onSort(key) {
  if (state.sort === key) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
  else {
    state.sort = key;
    state.dir = 'asc';
  }
  qs('[name="sort"]').value = key;
  render();
}

function render() {
  const rows = listStudents(state);
  const total = listStudents({}).length;
  resultsNode.textContent = total ? `Showing ${rows.length.toLocaleString('en-PK')} of ${plural(total, 'student')}` : '';
  const filtered = state.text || state.courseId || state.status !== 'all';
  renderTable(qs('#results'), {
    caption: 'Students',
    sort: { key: state.sort, dir: state.dir },
    onSort,
    columns: [
      { key: 'roll', label: 'Roll No', sortable: true, render: (s) => el('span', { class: 'mono nowrap' }, s.rollLabel) },
      {
        key: 'name',
        label: 'Name',
        sortable: true,
        render: (s) => el('a', { href: `student.html?id=${encodeURIComponent(s.id)}`, class: 'truncate', title: s.fullName }, s.fullName),
      },
      { key: 'guardian', label: 'Guardian', render: (s) => el('span', { class: 'truncate', title: s.guardianName }, s.guardianName) },
      { key: 'course', label: 'Course', render: (s) => s.courseName },
      { key: 'phone', label: 'Phone', render: (s) => el('span', { class: 'nowrap' }, s.phone) },
      { key: 'admission', label: 'Admitted', sortable: true, render: (s) => formatDate(s.admissionDate) },
      { key: 'status', label: 'Status', render: (s) => badge(s.status, STATUS_LABELS[s.status]) },
      {
        key: 'actions',
        label: 'Actions',
        cardLabel: '',
        render: (s) =>
          el(
            'div',
            { class: 'cell-actions' },
            button('Edit', { variant: 'link', iconName: 'edit', 'aria-label': `Edit ${s.fullName}`, onClick: () => openStudentForm({ student: s, onSaved: render }) }),
            button('Delete', { variant: 'link btn--danger-link', iconName: 'trash', 'aria-label': `Delete ${s.fullName}`, onClick: () => onDelete(s) }),
          ),
      },
    ],
    rows,
    emptyState: total
      ? emptyState({ title: 'No matching students', text: 'Try a different search or change the filters.', iconName: 'search' })
      : emptyState({
          title: 'No students yet',
          text: 'Add your first student to get started.',
          iconName: 'users',
          action: button('Add student', { iconName: 'plus', onClick: () => openStudentForm({ onSaved: render }) }),
        }),
  });
  if (!filtered) resultsNode.textContent = total ? plural(total, 'student') : '';
}

if (initPage()) {
  qs('#page-actions').append(button('Add student', { iconName: 'plus', onClick: () => openStudentForm({ onSaved: render }) }));
  resultsNode = el('p', { class: 'muted', role: 'status', 'aria-live': 'polite', tabindex: '-1' });
  qs('#app').append(buildToolbar(), resultsNode, el('div', { id: 'results' }));
  render();
}
