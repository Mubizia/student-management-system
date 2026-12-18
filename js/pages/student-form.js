// Shared add/edit student dialog (used by the list and details pages).

import { el, linkButton } from '../ui/dom.js';
import { field, radioGroup, openFormDialog } from '../ui/form.js';
import { openModal } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { today } from '../core/dates.js';
import { rollLabel } from '../core/ids.js';
import { listCourses } from '../domain/courses.js';
import { createStudent, updateStudent, GENDER_LABELS } from '../domain/students.js';

export function openStudentForm({ student, onSaved } = {}) {
  const courses = listCourses();
  if (!student && !courses.length) {
    openModal({
      title: 'Add a course first',
      description: 'Every student is enrolled in a course. Create a course, then come back to add students.',
      footer: [linkButton('Go to Courses', 'courses.html', { iconName: 'book' })],
    });
    return;
  }
  const max = today();
  openFormDialog({
    title: student ? `Edit ${student.fullName}` : 'Add student',
    description: student ? `Roll number ${student.rollLabel}. Use "Change course" or "Change status" on the details page for those changes.` : null,
    size: '46rem',
    fields: [
      field({ name: 'fullName', label: 'Full name', required: true, value: student?.fullName, attrs: { maxlength: 100, autocomplete: 'off' } }),
      field({ name: 'guardianName', label: 'Father / guardian name', required: true, value: student?.guardianName, attrs: { maxlength: 100, autocomplete: 'off' } }),
      radioGroup({
        name: 'gender',
        legend: 'Gender',
        required: true,
        value: student?.gender,
        options: Object.entries(GENDER_LABELS).map(([value, label]) => ({ value, label })),
      }),
      field({ name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: true, value: student?.dateOfBirth, attrs: { max } }),
      field({
        name: 'phone',
        label: 'Mobile number',
        type: 'tel',
        required: true,
        hint: 'Format: 03001234567',
        value: student?.phone,
        attrs: { inputmode: 'tel', autocomplete: 'off', maxlength: 16 },
      }),
      field({ name: 'email', label: 'Email', type: 'email', hint: 'Optional', value: student?.email, attrs: { autocomplete: 'off', maxlength: 254 } }),
      field({ name: 'address', label: 'Address', type: 'textarea', hint: 'Optional', value: student?.address, full: true, attrs: { maxlength: 250, rows: 2 } }),
      student
        ? null
        : field({
            name: 'courseId',
            label: 'Course',
            type: 'select',
            required: true,
            options: [{ value: '', label: 'Choose a course' }, ...courses.map((c) => ({ value: c.id, label: c.name }))],
          }),
      student ? null : field({ name: 'admissionDate', label: 'Admission date', type: 'date', required: true, value: max, attrs: { max } }),
    ],
    submitLabel: student ? 'Save changes' : 'Add student',
    onSubmit: (values) => {
      if (student) {
        const saved = updateStudent(student.id, values);
        toast(`${saved.fullName} updated.`, { type: 'success' });
        onSaved?.(saved);
      } else {
        const saved = createStudent(values);
        toast(`${saved.fullName} added with roll number ${rollLabel(saved.rollNo)}.`, {
          type: 'success',
          action: el('a', { href: `student.html?id=${encodeURIComponent(saved.id)}` }, 'View details'),
        });
        onSaved?.(saved);
      }
    },
  });
}
