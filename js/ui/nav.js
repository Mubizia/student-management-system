// Shared page start-up: navigation state, data loading, warnings, service worker.

import { load, usage, on } from '../core/storage.js';
import { StorageCorruptError } from '../core/errors.js';
import { el, qs, clear, linkButton, button, icon } from './dom.js';
import { showFlash } from './toast.js';

function markCurrentLink() {
  const page = location.pathname.split('/').pop() || 'index.html';
  const current = page === 'student.html' ? 'students.html' : page === 'receipt.html' ? 'fees.html' : page;
  for (const link of document.querySelectorAll('.site-nav a')) {
    if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function wireMenu() {
  const toggle = qs('.menu-toggle');
  const nav = qs('#site-nav');
  if (!toggle || !nav) return;
  const set = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.dataset.open = String(open);
  };
  set(false);
  toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      set(false);
      toggle.focus();
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {
      /* offline support is optional; the app still works online */
    });
  }
}

export function addBanner(id, ...content) {
  const holder = qs('#banners');
  if (!holder || document.getElementById(id)) return;
  holder.append(el('div', { class: 'banner', id, role: 'status' }, content));
}

function showLoadError(err) {
  const main = qs('#main');
  clear(main);
  const corrupt = err instanceof StorageCorruptError;
  main.append(
    el(
      'div',
      { class: 'card stack' },
      el('h1', {}, 'Your saved data could not be opened'),
      el('p', { class: 'notice notice--danger' }, err.message),
      corrupt
        ? el('p', {}, 'Nothing has been changed or deleted. Open Settings to download the raw data for safe keeping, or restore from a backup file.')
        : null,
      el('div', { class: 'btn-row' }, linkButton('Open recovery in Settings', 'settings.html?recover=1', { iconName: 'settings' })),
    ),
  );
  document.title = 'Data problem – SMIT Student Management';
}

/**
 * Call first on every page. Returns true when data loaded and the page can render.
 * With { recovery: true } a load failure is returned instead of shown (Settings recovery mode).
 */
export function initPage({ recovery = false } = {}) {
  markCurrentLink();
  wireMenu();
  registerServiceWorker();
  try {
    load();
  } catch (err) {
    if (recovery) return err;
    showLoadError(err);
    return false;
  }
  if (usage().percent > 80) {
    addBanner(
      'storage-warning',
      el('span', {}, icon('alert'), ` Storage is ${usage().percent}% full. Export a backup and remove old records.`),
      linkButton('Open Settings', 'settings.html', { variant: 'secondary' }),
    );
  }
  on('data-changed', () =>
    addBanner(
      'other-tab',
      el('span', {}, 'Data was changed in another tab or window.'),
      button('Reload page', { variant: 'secondary', onClick: () => location.reload() }),
    ),
  );
  showFlash();
  return true;
}
