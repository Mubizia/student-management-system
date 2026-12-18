// Printable receipt for one payment (FR-019).

import { initPage } from '../ui/nav.js';
import { el, qs, button, linkButton, getParam, emptyState } from '../ui/dom.js';
import { NotFoundError } from '../core/errors.js';
import { formatDate, formatMonth, formatDateTime } from '../core/dates.js';
import { formatRs } from '../core/money.js';
import { receiptData, METHOD_LABELS } from '../domain/fees.js';

function render(data) {
  const { payment } = data;
  document.title = `${data.receiptLabel} – SMIT Student Management`;
  qs('h1').textContent = `Receipt ${data.receiptLabel}`;
  qs('#page-actions').append(
    linkButton('Back to fees', 'fees.html', { variant: 'secondary' }),
    button('Print', { iconName: 'print', onClick: () => window.print() }),
  );
  const rows = [
    ['Student', data.studentName],
    ['Roll number', data.rollLabel || '—'],
    ['Father / guardian', data.guardianName || '—'],
    ['Course', data.courseName || '—'],
    ['Paid on', formatDate(payment.paidOn)],
    ['Method', METHOD_LABELS[payment.method]],
    payment.note ? ['Note', payment.note] : null,
  ].filter(Boolean);
  qs('#app').append(
    el(
      'article',
      { class: 'card receipt' },
      el(
        'div',
        { class: 'receipt__head' },
        el('div', {}, el('h2', {}, 'SMIT – Fee receipt'), el('p', { class: 'muted' }, 'Student Management System')),
        el('div', {}, el('p', {}, el('strong', {}, 'Receipt: '), el('span', { class: 'mono' }, data.receiptLabel)), el('p', {}, el('strong', {}, 'Date: '), formatDate(payment.paidOn))),
      ),
      payment.voided ? el('p', { class: 'void-stamp', role: 'note' }, `VOID – ${payment.voided.reason}`) : null,
      el('dl', { class: 'details-list' }, rows.map(([dt, dd]) => [el('dt', {}, dt), el('dd', {}, dd)])),
      el(
        'div',
        { class: 'table-wrap section' },
        el(
          'table',
          {},
          el('caption', {}, 'Months covered'),
          el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Month'), el('th', { scope: 'col', class: 'num' }, 'Amount'))),
          el(
            'tbody',
            {},
            payment.allocations.map((a) => el('tr', {}, el('td', {}, formatMonth(a.month)), el('td', { class: 'num' }, formatRs(a.amount)))),
          ),
          el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, 'Total'), el('td', { class: 'num' }, el('strong', {}, formatRs(payment.amount))))),
        ),
      ),
      el('p', { class: 'muted section' }, `Recorded ${formatDateTime(payment.createdAt)}. This is a computer-generated receipt.`),
    ),
  );
}

if (initPage()) {
  try {
    render(receiptData(getParam('id')));
  } catch (err) {
    if (!(err instanceof NotFoundError)) throw err;
    qs('#app').append(
      emptyState({
        title: 'Receipt not found',
        text: 'The payment may belong to a student who was deleted.',
        iconName: 'money',
        action: linkButton('Back to fees', 'fees.html', { variant: 'secondary' }),
      }),
    );
  }
}
