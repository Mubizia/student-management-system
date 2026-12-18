// Calendar helpers. Dates are local "YYYY-MM-DD" strings, months "YYYY-MM".
// Never use toISOString() for calendar dates: it is UTC and can shift the day.

const pad = (n) => String(n).padStart(2, '0');
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toDateString(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const today = () => toDateString(new Date());

export const currentMonth = () => today().slice(0, 7);

export const toMonth = (date) => date.slice(0, 7);

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export const isValidMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

// ISO date strings compare correctly as plain strings.
export const isFuture = (date) => date > today();

export const compareDates = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Inclusive list of months from `from` to `to`. Empty when from > to. */
export function monthsBetween(from, to) {
  const out = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}

export const firstOfMonth = (month) => `${month}-01`;

export function lastOfMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(new Date(y, m, 0).getDate())}`;
}

export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return toDateString(new Date(y, m - 1, d + n));
}

/** Whole years between dateOfBirth and `on`. */
export function ageOn(dateOfBirth, on) {
  const [y1, m1, d1] = dateOfBirth.split('-').map(Number);
  const [y2, m2, d2] = on.split('-').map(Number);
  let age = y2 - y1;
  if (m2 < m1 || (m2 === m1 && d2 < d1)) age -= 1;
  return age;
}

export function formatDate(date) {
  if (!date) return '—';
  const [y, m, d] = date.split('-');
  return `${d}-${m}-${y}`;
}

export function formatMonth(month) {
  const [y, m] = month.split('-');
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
}

export const nowIso = () => new Date().toISOString();

/** Full ISO timestamp → "DD-MM-YYYY HH:MM" in local time. */
export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${formatDate(toDateString(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Full ISO timestamp → "just now", "5 min ago", "Yesterday", or a date. */
export function formatRelative(iso) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const day = toDateString(d);
  if (day === today()) return `${Math.round(mins / 60)} h ago`;
  if (day === addDays(today(), -1)) return 'Yesterday';
  return formatDate(day);
}
