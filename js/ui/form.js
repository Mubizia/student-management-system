// Form building, reading and error display (WCAG: labels, aria-describedby, error summary).

import { el } from './dom.js';
import { openModal } from './dialog.js';
import { errorToast } from './toast.js';
import { ValidationError } from '../core/errors.js';

let uid = 0;

/**
 * Labelled control with hint and error slot.
 * type: text | email | tel | date | month | number | select | textarea | search
 * options (select): [{ value, label }]
 */
export function field({ name, label, type = 'text', required = false, hint, options = [], value, full = false, attrs = {} }) {
  uid += 1;
  const id = `f-${name}-${uid}`;
  const hintId = hint ? `${id}-hint` : null;
  const errorId = `${id}-error`;
  const common = { id, name, 'aria-describedby': [hintId, errorId].filter(Boolean).join(' '), 'aria-required': required ? 'true' : null, ...attrs };
  let control;
  if (type === 'select') {
    control = el(
      'select',
      common,
      options.map((o) => el('option', { value: o.value, selected: String(o.value) === String(value ?? '') }, o.label)),
    );
  } else if (type === 'textarea') {
    control = el('textarea', common);
    control.value = value ?? '';
  } else {
    control = el('input', { type, ...common, value: value ?? '' });
  }
  return el(
    'div',
    { class: `field${full ? ' field--full' : ''}`, dataset: { field: name } },
    el('label', { for: id }, label, required ? el('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    hint ? el('p', { class: 'hint', id: hintId }, hint) : null,
    control,
    el('p', { class: 'field-error', id: errorId, hidden: true }),
  );
}

/** Radio group in a fieldset with legend. options: [{ value, label }] */
export function radioGroup({ name, legend, options, value, required = false, full = false }) {
  uid += 1;
  const errorId = `f-${name}-${uid}-error`;
  return el(
    'fieldset',
    { class: `field${full ? ' field--full' : ''}`, dataset: { field: name }, 'aria-describedby': errorId },
    el('legend', {}, legend, required ? el('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    el(
      'div',
      { class: 'choice-row' },
      options.map((o) =>
        el(
          'label',
          { class: 'choice' },
          el('input', { type: 'radio', name, value: o.value, checked: o.value === value }),
          o.label,
        ),
      ),
    ),
    el('p', { class: 'field-error', id: errorId, hidden: true }),
  );
}

/** Plain object of trimmed string values keyed by control name. */
export function readForm(form) {
  const out = {};
  for (const [key, value] of new FormData(form).entries()) {
    out[key] = typeof value === 'string' ? value.trim() : value;
  }
  return out;
}

export function fillForm(form, values) {
  for (const [name, value] of Object.entries(values)) {
    const control = form.elements[name];
    if (!control) continue;
    if (control instanceof RadioNodeList) {
      for (const radio of control) radio.checked = radio.value === value;
    } else {
      control.value = value ?? '';
    }
  }
}

export function clearErrors(form) {
  form.querySelector('.error-summary')?.remove();
  for (const node of form.querySelectorAll('.field-error')) {
    node.textContent = '';
    node.hidden = true;
  }
  for (const node of form.querySelectorAll('[aria-invalid]')) node.removeAttribute('aria-invalid');
}

/**
 * Show field errors next to their fields and a linked summary at the top of the form.
 * Errors for names with no matching field (e.g. "_form") appear in the summary only.
 */
export function showErrors(form, fieldErrors, { focusSummary = true } = {}) {
  clearErrors(form);
  const items = [];
  for (const [name, message] of Object.entries(fieldErrors)) {
    const wrap = form.querySelector(`[data-field="${CSS.escape(name)}"]`);
    let target = null;
    if (wrap) {
      const error = wrap.querySelector(':scope > .field-error');
      error.textContent = message;
      error.hidden = false;
      const controls = wrap.matches('fieldset') ? [wrap] : [...wrap.querySelectorAll('input, select, textarea')];
      for (const c of controls) c.setAttribute('aria-invalid', 'true');
      target = wrap.querySelector('input, select, textarea');
    }
    const labelText = wrap?.querySelector(':scope > label, :scope > legend')?.firstChild?.textContent ?? '';
    const text = labelText ? `${labelText}: ${message}` : message;
    items.push(
      target?.id
        ? el('li', {}, el('a', { href: `#${target.id}`, on: { click: (e) => { e.preventDefault(); target.focus(); } } }, text))
        : el('li', {}, text),
    );
  }
  const summary = el(
    'div',
    { class: 'error-summary', tabindex: '-1', role: 'alert' },
    el('h3', {}, 'There is a problem'),
    el('ul', {}, items),
  );
  form.prepend(summary);
  if (focusSummary) summary.focus();
}

/**
 * Modal form. onSubmit(values, form) saves and returns normally on success
 * (the dialog closes); ValidationError shows field errors; other errors show a toast.
 */
export function openFormDialog({ title, description, fields, submitLabel = 'Save', submitVariant, onSubmit, size }) {
  const form = el('form', { class: 'form', novalidate: true }, el('div', { class: 'form-grid' }, fields));
  const cancel = el('button', { type: 'button', class: 'btn btn--secondary' }, 'Cancel');
  const submit = el('button', { type: 'submit', class: `btn${submitVariant ? ` btn--${submitVariant}` : ''}` }, submitLabel);
  form.append(el('div', { class: 'btn-row', style: 'justify-content:flex-end' }, cancel, submit));
  const modal = openModal({ title, description, content: [form], size });
  cancel.addEventListener('click', () => modal.close('cancel'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await onSubmit(readForm(form), form);
      modal.close('ok');
    } catch (err) {
      if (err instanceof ValidationError) showErrors(form, err.fieldErrors);
      else errorToast(err);
    }
  });
  form.querySelector('input, select, textarea')?.focus();
  return { ...modal, form };
}
