// Courses page: list, add, edit, change fee, delete (FR-001, FR-002).

import { initPage } from '../ui/nav.js';
import { el, qs, button, emptyState, plural } from '../ui/dom.js';
import { renderTable } from '../ui/table.js';
import { field, openFormDialog } from '../ui/form.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast, errorToast } from '../ui/toast.js';
import { get } from '../core/storage.js';
import { formatRs, toRupees } from '../core/money.js';
import { currentMonth, formatMonth } from '../core/dates.js';
import { listCourses, createCourse, updateCourse, changeFee, deleteCourse, currentFee } from '../domain/courses.js';
import { currentCourseId, currentStatus } from '../domain/students.js';

function activeCounts() {
  const counts = new Map();
  for (const s of get('students')) {
    if (currentStatus(s) !== 'active') continue;
    const id = currentCourseId(s);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

function openCourseForm(course) {
  openFormDialog({
    title: course ? `Edit ${course.name}` : 'Add course',
    fields: [
      field({ name: 'name', label: 'Course name', required: true, value: course?.name, full: true, attrs: { maxlength: 80, autocomplete: 'off' } }),
      field({ name: 'timing', label: 'Timing', hint: 'Optional, e.g. Mon/Wed/Fri 6–8 pm', value: course?.timing, full: true, attrs: { maxlength: 80 } }),
      course
        ? null
        : field({ name: 'monthlyFee', label: 'Monthly fee (Rs)', required: true, hint: 'Whole rupees, e.g. 2000', attrs: { inputmode: 'numeric' } }),
    ],
    submitLabel: course ? 'Save changes' : 'Add course',
    onSubmit: (values) => {
      if (course) {
        updateCourse(course.id, values);
        toast(`${values.name} updated.`, { type: 'success' });
      } else {
        const created = createCourse(values);
        toast(`${created.name} added.`, { type: 'success' });
      }
      render();
    },
  });
}

function openFeeForm(course) {
  openFormDialog({
    title: `Change fee for ${course.name}`,
    description: `Current fee: ${formatRs(currentFee(course))} per month. Months before the effective month keep their old fee.`,
    fields: [
      field({ name: 'amount', label: 'New monthly fee (Rs)', required: true, value: String(toRupees(currentFee(course))), attrs: { inputmode: 'numeric' } }),
      field({ name: 'from', label: 'Effective from month', type: 'month', required: true, value: currentMonth() }),
    ],
    submitLabel: 'Change fee',
    onSubmit: (values) => {
      changeFee(course.id, values);
      toast(`Fee for ${course.name} changed from ${formatMonth(values.from)}.`, { type: 'success' });
      render();
    },
  });
}

async function onDelete(course) {
  const ok = await confirmDialog({
    title: `Delete ${course.name}?`,
    message: 'This cannot be undone.',
    confirmLabel: 'Delete course',
    danger: true,
  });
  if (!ok) return;
  try {
    deleteCourse(course.id);
    toast(`${course.name} deleted.`, { type: 'success' });
    qs('#page-actions button')?.focus();
    render();
  } catch (err) {
    errorToast(err);
  }
}

function render() {
  const courses = listCourses();
  const counts = activeCounts();
  renderTable(qs('#app'), {
    caption: plural(courses.length, 'course'),
    columns: [
      { key: 'name', label: 'Course', render: (c) => el('strong', {}, c.name) },
      { key: 'timing', label: 'Timing', render: (c) => c.timing || '—' },
      { key: 'fee', label: 'Monthly fee', num: true, render: (c) => formatRs(currentFee(c)) },
      { key: 'active', label: 'Active students', num: true, render: (c) => String(counts.get(c.id) ?? 0) },
      {
        key: 'actions',
        label: 'Actions',
        cardLabel: '',
        render: (c) =>
          el(
            'div',
            { class: 'cell-actions' },
            button('Edit', { variant: 'link', iconName: 'edit', onClick: () => openCourseForm(c), 'aria-label': `Edit ${c.name}` }),
            button('Change fee', { variant: 'link', iconName: 'money', onClick: () => openFeeForm(c), 'aria-label': `Change fee for ${c.name}` }),
            button('Delete', { variant: 'link btn--danger-link', iconName: 'trash', onClick: () => onDelete(c), 'aria-label': `Delete ${c.name}` }),
          ),
      },
    ],
    rows: courses,
    emptyState: emptyState({
      title: 'No courses yet',
      text: 'Add your first course to start enrolling students.',
      action: button('Add course', { iconName: 'plus', onClick: () => openCourseForm() }),
    }),
  });
}

if (initPage()) {
  qs('#page-actions').append(button('Add course', { iconName: 'plus', onClick: () => openCourseForm() }));
  render();
}
