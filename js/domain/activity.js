// Recent-activity log shown on the dashboard (latest 50 kept).

import { get } from '../core/storage.js';
import { newId } from '../core/ids.js';
import { nowIso } from '../core/dates.js';

const MAX_ENTRIES = 50;

export function entry(type, text, ref = null) {
  return { id: newId(), type, text, at: nowIso(), ref };
}

export function prepend(list, item) {
  return [item, ...list].slice(0, MAX_ENTRIES);
}

/** Add an activity entry to a set of changes about to be committed. */
export function withActivity(changes, type, text, ref = null) {
  return { ...changes, activity: prepend(get('activity'), entry(type, text, ref)) };
}

export function recent(n = 5) {
  return get('activity').slice(0, n);
}
