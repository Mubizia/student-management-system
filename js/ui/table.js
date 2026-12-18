// Accessible data table with optional sorting and a card layout on phones.

import { el, clear } from './dom.js';

/**
 * renderTable(container, {
 *   caption, columns: [{ key, label, render?(row) → Node|string, sortable?, num? }],
 *   rows, emptyState: Node, sort: { key, dir }, onSort(key), cards = true, rowAttrs?(row)
 * })
 */
export function renderTable(container, { caption, columns, rows, emptyState, sort, onSort, cards = true, rowAttrs }) {
  clear(container);
  if (!rows.length) {
    container.append(el('div', { class: 'table-wrap' }, emptyState ?? el('p', { class: 'empty-state' }, 'Nothing to show.')));
    return;
  }
  const head = el(
    'tr',
    {},
    columns.map((col) => {
      const active = sort && sort.key === col.key;
      const ariaSort = col.sortable ? (active ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none') : null;
      const content = col.sortable && onSort
        ? el(
            'button',
            { type: 'button', class: 'sort-btn', on: { click: () => onSort(col.key) } },
            col.label,
            el('span', { 'aria-hidden': 'true' }, active ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : ' ↕'),
          )
        : col.label;
      return el('th', { scope: 'col', class: col.num ? 'num' : null, 'aria-sort': ariaSort }, content);
    }),
  );
  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    fragment.append(
      el(
        'tr',
        rowAttrs?.(row) ?? {},
        columns.map((col) => {
          const value = col.render ? col.render(row) : row[col.key];
          return el('td', { 'data-label': col.cardLabel ?? col.label, class: col.num ? 'num' : null }, value ?? '—');
        }),
      ),
    );
  }
  const table = el(
    'table',
    { class: cards ? 'table--cards' : null },
    caption ? el('caption', {}, caption) : null,
    el('thead', {}, head),
    el('tbody', {}, fragment),
  );
  container.append(el('div', { class: 'table-wrap' }, table));
}
