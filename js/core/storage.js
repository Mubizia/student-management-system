// The ONLY module that touches localStorage (constitution Principle II).
// Keeps an in-memory copy of every collection; domain modules never mutate it in place,
// they build new values and pass them to commit().

import { StorageCorruptError, StorageFullError } from './errors.js';
import { CURRENT_SCHEMA_VERSION, migrate } from './migrations.js';
import { nowIso } from './dates.js';

export const PREFIX = 'smit:';
export const COLLECTIONS = ['meta', 'courses', 'students', 'attendance', 'payments', 'activity'];
// Children first, parents last, meta (counters) at the very end.
const WRITE_ORDER = ['activity', 'attendance', 'payments', 'students', 'courses', 'meta'];
export const BUDGET_CHARS = 5_000_000;

let backend = globalThis.localStorage;
let cache = null;
const listeners = new Map();

/** Swap the storage backend (dev self-test uses an in-memory object). */
export function useBackend(obj) {
  backend = obj;
  cache = null;
}

/** In-memory backend with the localStorage methods storage.js uses. */
export function memoryBackend() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

export function defaultMeta() {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    nextRollNo: 1,
    nextReceiptNo: 1,
    createdAt: nowIso(),
    lastBackupAt: null,
  };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function readAll() {
  const data = {};
  for (const name of COLLECTIONS) {
    const key = PREFIX + name;
    const raw = backend.getItem(key);
    if (raw === null) {
      data[name] = name === 'meta' ? defaultMeta() : [];
      continue;
    }
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new StorageCorruptError({ key });
    }
    const ok = name === 'meta' ? isObject(value) && Number.isInteger(value.schemaVersion) : Array.isArray(value);
    if (!ok) throw new StorageCorruptError({ key });
    data[name] = value;
  }
  return data;
}

/** Read every collection once (cached). Throws StorageCorruptError or AppError (newer version). */
export function load({ force = false } = {}) {
  if (cache && !force) return cache;
  let data = readAll();
  const from = data.meta.schemaVersion;
  if (from !== CURRENT_SCHEMA_VERSION) {
    data = migrate(data, from);
    cache = null;
    commit(data);
  }
  cache = data;
  return cache;
}

export function get(name) {
  return load()[name];
}

/** Is the cache populated? (false when loading failed) */
export const isLoaded = () => cache !== null;

function isQuotaError(err) {
  return (
    err instanceof DOMException &&
    (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014)
  );
}

/**
 * Save several collections as one change: { students: [...], activity: [...] }.
 * On any failure every key already written is restored and nothing in the cache changes.
 * Passing every collection (backup import, recovery) works even when stored data is unreadable.
 */
export function commit(changes) {
  const replacesAll = COLLECTIONS.every((n) => n in changes);
  if (!cache && !replacesAll) load();
  const names = WRITE_ORDER.filter((n) => n in changes);
  const previous = {};
  const written = [];
  try {
    for (const name of names) {
      const key = PREFIX + name;
      previous[name] = backend.getItem(key);
      backend.setItem(key, JSON.stringify(changes[name]));
      written.push(name);
    }
  } catch (err) {
    for (const name of written) {
      try {
        if (previous[name] === null) backend.removeItem(PREFIX + name);
        else backend.setItem(PREFIX + name, previous[name]);
      } catch {
        /* best effort: the original value fitted before, so this should not fail */
      }
    }
    if (isQuotaError(err)) throw new StorageFullError({ usage: usage() });
    throw err;
  }
  if (!cache) cache = {};
  for (const name of names) cache[name] = changes[name];
}

/** Reserve the next roll or receipt number. Include the returned meta in the same commit. */
export function reserve(counter) {
  const meta = get('meta');
  const number = meta[counter];
  return { number, meta: { ...meta, [counter]: number + 1 } };
}

/** Characters used by the app's keys, and percent of the ~5M character budget. */
export function usage() {
  let chars = 0;
  for (const name of COLLECTIONS) {
    const raw = backend.getItem(PREFIX + name);
    if (raw !== null) chars += PREFIX.length + name.length + raw.length;
  }
  return { chars, percent: Math.round((chars / BUDGET_CHARS) * 1000) / 10 };
}

/** Raw stored strings, for downloading unreadable data during recovery. */
export function readRaw() {
  const out = {};
  for (const name of COLLECTIONS) out[PREFIX + name] = backend.getItem(PREFIX + name);
  return out;
}

export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
}

function emit(event, detail) {
  for (const fn of listeners.get(event) ?? []) fn(detail);
}

// Another tab changed our data: drop the cache so the next read is fresh, and tell the page.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (backend !== globalThis.localStorage) return;
    if (e.key === null || e.key.startsWith(PREFIX)) {
      cache = null;
      emit('data-changed', { key: e.key });
    }
  });
}
