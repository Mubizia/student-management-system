// Toast messages announced to screen readers. Errors stay until closed.

import { el, icon } from './dom.js';

function region() {
  let node = document.getElementById('toasts');
  if (!node) {
    node = el('div', { id: 'toasts', class: 'toasts', 'aria-live': 'polite' });
    document.body.append(node);
  }
  return node;
}

/** toast('Saved', { type: 'success', action: linkNode }) */
export function toast(message, { type = 'info', action } = {}) {
  const close = el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Dismiss message' }, icon('close'));
  const node = el(
    'div',
    { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' },
    el('p', { class: 'toast__text' }, message, action ? ' ' : null, action ?? null),
    close,
  );
  close.addEventListener('click', () => node.remove());
  region().append(node);
  if (type !== 'error') setTimeout(() => node.remove(), 6000);
  return node;
}

export function errorToast(err) {
  return toast(err?.message || 'Something went wrong.', { type: 'error' });
}

const FLASH_KEY = 'smit-flash';

/** Show a message on the next page (e.g. after deleting and redirecting). */
export function flashNext(message, type = 'success') {
  sessionStorage.setItem(FLASH_KEY, JSON.stringify({ message, type }));
}

export function showFlash() {
  const raw = sessionStorage.getItem(FLASH_KEY);
  if (!raw) return;
  sessionStorage.removeItem(FLASH_KEY);
  try {
    const { message, type } = JSON.parse(raw);
    toast(message, { type });
  } catch {
    /* ignore */
  }
}
