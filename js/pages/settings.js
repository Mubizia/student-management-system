// Settings: backup export/import, storage usage, and recovery when saved data is unreadable (US5).

import { initPage } from '../ui/nav.js';
import { el, qs, clear, button, download, getParam } from '../ui/dom.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast, errorToast } from '../ui/toast.js';
import { ImportError, StorageCorruptError } from '../core/errors.js';
import { get, usage, readRaw, isLoaded } from '../core/storage.js';
import { formatDateTime, today } from '../core/dates.js';
import { exportData, validateBackup, importData } from '../domain/backup.js';

function lastBackupText() {
  if (!isLoaded()) return 'Unknown';
  const at = get('meta').lastBackupAt;
  return at ? formatDateTime(at) : 'Never';
}

function onExport() {
  try {
    const { filename, blob } = exportData();
    download(filename, blob);
    qs('#last-backup').textContent = lastBackupText();
    toast(`Backup downloaded as ${filename}. Keep it somewhere safe, off this device.`, { type: 'success' });
  } catch (err) {
    errorToast(err);
  }
}

function onDownloadRaw() {
  const blob = new Blob([JSON.stringify(readRaw(), null, 2)], { type: 'application/json' });
  download(`smit-raw-data-${today()}.json`, blob);
}

function restoreSection({ recovering }) {
  const inputId = 'restore-file';
  const input = el('input', { type: 'file', id: inputId, accept: '.json,application/json', 'aria-describedby': 'restore-hint' });
  const result = el('div', { 'aria-live': 'polite' });
  input.addEventListener('change', async () => {
    clear(result);
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    let summary;
    try {
      summary = validateBackup(text);
    } catch (err) {
      if (!(err instanceof ImportError)) {
        errorToast(err);
        return;
      }
      result.append(
        el(
          'div',
          { class: 'notice notice--danger', role: 'alert' },
          el('p', {}, el('strong', {}, `${file.name} cannot be imported. Your current data has not been changed.`)),
          el('ul', {}, err.problems.map((p) => el('li', {}, p))),
        ),
      );
      input.value = '';
      return;
    }
    result.append(
      el(
        'p',
        { class: 'notice' },
        `${file.name} is valid: ${summary.courses} courses, ${summary.students} students, ${summary.registers} attendance registers and ${summary.payments} payments, exported ${formatDateTime(summary.exportedAt)}.`,
      ),
    );
    const ok = await confirmDialog({
      title: 'Replace all current data?',
      message: recovering
        ? 'The unreadable data on this device will be replaced by this backup.'
        : 'Everything currently stored on this device will be replaced by this backup. Export a backup of the current data first if you might need it.',
      confirmLabel: 'Replace data',
      danger: true,
    });
    if (!ok) {
      input.value = '';
      clear(result);
      return;
    }
    try {
      importData(text);
      toast('Backup restored.', { type: 'success' });
      if (recovering) location.href = 'index.html';
      else location.reload();
    } catch (err) {
      errorToast(err);
    }
  });
  return el(
    'section',
    { class: 'card section stack', 'aria-labelledby': 'h-restore' },
    el('h2', { id: 'h-restore' }, 'Restore from a backup'),
    el('div', { class: 'field' }, el('label', { for: inputId }, 'Backup file'), el('p', { class: 'hint', id: 'restore-hint' }, 'Choose a smit-backup-….json file exported from this app. It is checked before anything is replaced.'), input),
    result,
  );
}

function renderRecovery(err) {
  const app = qs('#app');
  const key = err instanceof StorageCorruptError ? err.details.key : null;
  app.append(
    el(
      'section',
      { class: 'card stack', 'aria-labelledby': 'h-recovery' },
      el('h2', { id: 'h-recovery' }, 'Recover your data'),
      el('p', { class: 'notice notice--danger' }, err.message),
      el(
        'p',
        {},
        key
          ? `The saved value "${key}" is damaged, so the app cannot open your data. Nothing has been deleted.`
          : 'The app cannot open your data. Nothing has been deleted.',
      ),
      el('p', {}, 'First download the raw data for safe keeping, then restore your most recent backup below.'),
      el('div', { class: 'btn-row' }, button('Download raw data', { variant: 'secondary', iconName: 'download', onClick: onDownloadRaw })),
    ),
    restoreSection({ recovering: true }),
  );
}

function renderSettings() {
  const app = qs('#app');
  const u = usage();
  app.append(
    el(
      'section',
      { class: 'card stack', 'aria-labelledby': 'h-backup' },
      el('h2', { id: 'h-backup' }, 'Back up'),
      el(
        'p',
        {},
        'All data is stored only in this browser on this device. Clearing browser data, or losing the device, deletes it. Download a backup regularly and keep it somewhere safe.',
      ),
      el('p', {}, el('strong', {}, 'Last backup: '), el('span', { id: 'last-backup' }, lastBackupText())),
      el('div', { class: 'btn-row' }, button('Download backup', { iconName: 'download', onClick: onExport })),
    ),
    restoreSection({ recovering: false }),
    el(
      'section',
      { class: 'card section stack', 'aria-labelledby': 'h-storage' },
      el('h2', { id: 'h-storage' }, 'Storage'),
      el('label', { for: 'storage-meter' }, `${u.percent}% of the available space is used (${u.chars.toLocaleString('en-PK')} of about 5,000,000 characters).`),
      el('meter', { id: 'storage-meter', min: '0', max: '100', low: '60', high: '80', optimum: '0', value: String(u.percent) }, `${u.percent}%`),
      u.percent > 80
        ? el('p', { class: 'notice notice--warning' }, 'Storage is nearly full. Download a backup now. New changes may fail to save until space is freed.')
        : null,
    ),
  );
}

const result = initPage({ recovery: true });
if (result === true) {
  if (getParam('recover')) qs('#app').append(el('p', { class: 'notice' }, 'Your data loaded normally, so no recovery is needed.'));
  renderSettings();
} else {
  qs('h1').textContent = 'Settings – data recovery';
  renderRecovery(result);
}
