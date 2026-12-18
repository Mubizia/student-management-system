// Dashboard: key figures and recent activity (US4, FR-022/023).

import { initPage } from '../ui/nav.js';
import { el, qs, icon, linkButton, emptyState } from '../ui/dom.js';
import { get } from '../core/storage.js';
import { currentMonth, formatMonth, formatRelative } from '../core/dates.js';
import { formatRs } from '../core/money.js';
import { listStudents } from '../domain/students.js';
import { todaySummary } from '../domain/attendance.js';
import { collectedInMonth, totalOutstanding } from '../domain/fees.js';
import { recent } from '../domain/activity.js';

function stat({ href, iconName, label, value, note }) {
  return el(
    'a',
    { class: 'stat', href },
    el('span', { class: 'stat__label' }, icon(iconName), label),
    el('span', { class: 'stat__value' }, value),
    note ? el('span', { class: 'stat__note' }, note) : null,
  );
}

function activityHref(item) {
  if (!item.ref) return null;
  if (item.type.startsWith('student.')) return `student.html?id=${encodeURIComponent(item.ref)}`;
  if (item.type.startsWith('payment.')) return `receipt.html?id=${encodeURIComponent(item.ref)}`;
  if (item.type === 'attendance.save') return 'attendance.html';
  if (item.type.startsWith('course.')) return 'courses.html';
  return null;
}

function render() {
  const app = qs('#app');
  const hasCourses = get('courses').length > 0;
  const hasStudents = get('students').length > 0;
  if (!hasCourses && !hasStudents) {
    app.append(
      el(
        'div',
        { class: 'card' },
        emptyState({
          title: 'Welcome to SMIT Student Management',
          text: 'Start by adding a course, then add your first student. Everything is saved on this device.',
          iconName: 'logo',
          action: el(
            'div',
            { class: 'btn-row', style: 'justify-content:center' },
            linkButton('Add a course', 'courses.html', { iconName: 'book' }),
            linkButton('Add a student', 'students.html', { variant: 'secondary', iconName: 'users' }),
          ),
        }),
      ),
    );
    return;
  }

  const active = listStudents({ status: 'active' }).length;
  const total = get('students').length;
  const att = todaySummary();
  const month = currentMonth();
  const collected = collectedInMonth(month);
  const outstanding = totalOutstanding();

  app.append(
    el(
      'section',
      { 'aria-label': 'Key figures', class: 'grid grid--4' },
      stat({ href: 'students.html', iconName: 'users', label: 'Active students', value: String(active), note: `${total} in total` }),
      stat({
        href: 'attendance.html',
        iconName: 'calendar',
        label: "Today's attendance",
        value: att.marked === 0 ? 'Not marked yet' : att.rate === null ? '—' : `${Math.round(att.rate * 100)}%`,
        note: att.marked === 0 ? 'No register saved today' : `${att.present} present, ${att.absent} absent of ${att.marked} marked`,
      }),
      stat({ href: 'fees.html#payments', iconName: 'money', label: 'Collected this month', value: formatRs(collected), note: formatMonth(month) }),
      stat({ href: 'fees.html#dues', iconName: 'alert', label: 'Outstanding dues', value: formatRs(outstanding), note: 'All students, up to this month' }),
    ),
  );

  const items = recent(5);
  app.append(
    el(
      'section',
      { class: 'card section', 'aria-labelledby': 'h-activity' },
      el('div', { class: 'section__header' }, el('h2', { id: 'h-activity' }, 'Recent activity')),
      items.length
        ? el(
            'ul',
            { class: 'activity-list' },
            items.map((item) => {
              const href = activityHref(item);
              return el(
                'li',
                {},
                href ? el('a', { href }, item.text) : el('span', {}, item.text),
                el('time', { class: 'muted', datetime: item.at }, formatRelative(item.at)),
              );
            }),
          )
        : el('p', { class: 'muted' }, 'Nothing yet.'),
    ),
  );
}

if (initPage()) render();
