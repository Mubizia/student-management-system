// Accessible modal dialogs built on native <dialog> (focus trap and Esc come for free).

import { el, icon } from './dom.js';

let dialogCount = 0;

/**
 * Build and open a modal. Returns { dialog, body, close }.
 * Focus returns to the element that was focused before opening; the dialog is removed on close.
 */
export function openModal({ title, description, content = [], footer = [], onClose, size } = {}) {
  dialogCount += 1;
  const titleId = `dialog-title-${dialogCount}`;
  const descId = description ? `dialog-desc-${dialogCount}` : null;
  const opener = document.activeElement;
  const closeBtn = el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close' }, icon('close'));
  const body = el('div', { class: 'dialog__body' }, description ? el('p', { id: descId }, description) : null, content);
  const dialog = el(
    'dialog',
    { 'aria-labelledby': titleId, 'aria-describedby': descId, style: size ? `width:min(${size}, calc(100vw - 1.5rem))` : null },
    el('div', { class: 'dialog__header' }, el('h2', { id: titleId }, title), closeBtn),
    body,
    footer.length ? el('div', { class: 'dialog__footer' }, footer) : null,
  );
  // Clean up directly rather than relying only on the async "close" event,
  // which some embedded browsers do not dispatch. finish() runs once.
  let finished = false;
  let result = '';
  const finish = () => {
    if (finished) return;
    finished = true;
    if (dialog.open) dialog.close(result);
    dialog.remove();
    onClose?.(result);
    if (opener && document.contains(opener)) opener.focus();
  };
  const close = (value = '') => {
    result = value;
    finish();
  };
  closeBtn.addEventListener('click', () => close('cancel'));
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close('cancel');
  });
  dialog.addEventListener('close', () => {
    result = result || dialog.returnValue;
    finish();
  });
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, body, close };
}

/** Resolves true when confirmed, false on Cancel / Esc / close. */
export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false, details } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const cancel = el('button', { type: 'button', class: 'btn btn--secondary' }, 'Cancel');
    const ok = el('button', { type: 'button', class: `btn${danger ? ' btn--danger' : ''}` }, confirmLabel);
    const modal = openModal({
      title,
      description: message,
      content: details ? [details] : [],
      footer: [cancel, ok],
      onClose: () => resolve(result),
    });
    cancel.addEventListener('click', () => modal.close('cancel'));
    ok.addEventListener('click', () => {
      result = true;
      modal.close('ok');
    });
    // Safer default for destructive actions: focus Cancel.
    (danger ? cancel : ok).focus();
  });
}

/** Ask for a line of text (e.g. a void reason). Resolves the trimmed text or null. */
export function promptDialog({ title, message, label, minLength = 1, maxLength = 200, confirmLabel = 'OK', danger = false }) {
  return new Promise((resolve) => {
    let result = null;
    const inputId = `prompt-${dialogCount + 1}`;
    const errorId = `${inputId}-error`;
    const input = el('input', { id: inputId, type: 'text', maxlength: maxLength, 'aria-describedby': errorId, autocomplete: 'off' });
    const error = el('p', { class: 'field-error', id: errorId, hidden: true });
    const form = el(
      'form',
      { class: 'form', novalidate: true },
      el('div', { class: 'field' }, el('label', { for: inputId }, label), input, error),
    );
    const cancel = el('button', { type: 'button', class: 'btn btn--secondary' }, 'Cancel');
    const ok = el('button', { type: 'submit', class: `btn${danger ? ' btn--danger' : ''}` }, confirmLabel);
    form.append(el('div', { class: 'btn-row', style: 'justify-content:flex-end' }, cancel, ok));
    const modal = openModal({ title, description: message, content: [form], onClose: () => resolve(result) });
    cancel.addEventListener('click', () => modal.close('cancel'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = input.value.trim();
      if (value.length < minLength) {
        error.textContent = `Enter at least ${minLength} characters.`;
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      result = value;
      modal.close('ok');
    });
    input.focus();
  });
}
