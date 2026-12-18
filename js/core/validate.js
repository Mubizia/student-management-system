// Field rules. Each rule takes a value and returns an error message or null.
// Rules other than `required` pass empty values, so optional fields only need format rules.

import { ValidationError } from './errors.js';
import { isFuture, isValidDate, isValidMonth } from './dates.js';

const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';

export const required = (v) => (isEmpty(v) ? 'This field is required.' : null);

export const length = (min, max) => (v) => {
  if (isEmpty(v)) return null;
  const n = String(v).trim().length;
  if (n < min) return `Enter at least ${min} characters.`;
  if (n > max) return `Enter no more than ${max} characters.`;
  return null;
};

export const oneOf = (list, message = 'Choose one of the options.') => (v) =>
  !isEmpty(v) && !list.includes(v) ? message : null;

/** "0300-123 4567", "+923001234567" or "923001234567" → "03001234567". */
export function normalizePhone(v) {
  let s = String(v ?? '').replace(/[\s()-]/g, '');
  if (s.startsWith('+92')) s = `0${s.slice(3)}`;
  else if (s.startsWith('92') && s.length === 12) s = `0${s.slice(2)}`;
  return s;
}

export const phonePk = (v) =>
  isEmpty(v) || /^03\d{9}$/.test(normalizePhone(v)) ? null : 'Enter a mobile number like 03001234567.';

export const email = (v) =>
  isEmpty(v) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()) ? null : 'Enter a valid email address.';

export const date = (v) => (isEmpty(v) || isValidDate(v) ? null : 'Enter a valid date.');

export const notFuture = (v) => (!isEmpty(v) && isValidDate(v) && isFuture(v) ? 'The date cannot be in the future.' : null);

export const notBefore = (other, message) => (v) =>
  !isEmpty(v) && other && isValidDate(v) && v < other ? message : null;

export const month = (v) => (isEmpty(v) || isValidMonth(v) ? null : 'Enter a valid month.');

/** Whole rupees between min and max (inclusive). */
export const wholeRupees = ({ min = 0, max = 10_000_000 } = {}) => (v) => {
  if (isEmpty(v)) return null;
  const s = String(v).trim().replace(/,/g, '');
  if (!/^\d+$/.test(s)) return 'Enter a whole number of rupees, without decimals.';
  const n = Number(s);
  if (n < min) return min === 1 ? 'The amount must be more than zero.' : `Enter at least ${min}.`;
  if (n > max) return `Enter no more than ${max.toLocaleString('en-PK')}.`;
  return null;
};

/** Custom check: returns `message` when `condition(value)` is true. */
export const when = (condition, message) => (v) => (condition(v) ? message : null);

/**
 * Run rules shaped { field: [value, ...rules] }. The first failing rule per field wins.
 * `extra` adds errors found elsewhere. Throws ValidationError with every field error at once.
 */
export function collect(rules, extra = {}) {
  const fieldErrors = {};
  for (const [field, [value, ...checks]] of Object.entries(rules)) {
    for (const check of checks) {
      const message = check(value);
      if (message) {
        fieldErrors[field] = message;
        break;
      }
    }
  }
  for (const [field, message] of Object.entries(extra)) {
    if (message && !fieldErrors[field]) fieldErrors[field] = message;
  }
  if (Object.keys(fieldErrors).length) throw new ValidationError({ fieldErrors });
}

export const clean = (v) => (v === undefined || v === null ? '' : String(v).trim());
