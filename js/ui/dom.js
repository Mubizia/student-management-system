// DOM helpers. el() always inserts strings as text, never as HTML, so user data is XSS-safe.

const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'indeterminate']);
const SVG_NS = 'http://www.w3.org/2000/svg';

export function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
}

/**
 * el('button', { class: 'btn', on: { click: fn }, 'aria-label': 'Close' }, 'Text', childNode)
 * null/undefined/false attributes are skipped; true becomes an empty attribute.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === null || value === undefined) continue;
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'on') for (const [event, fn] of Object.entries(value)) node.addEventListener(event, fn);
    else if (PROPS.has(key)) node[key] = value;
    else if (value === false) continue;
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  return append(node, children);
}

/** Decorative icon from the SVG sprite. */
export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `assets/icons.svg#${name}`);
  svg.append(use);
  return svg;
}

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

export function clear(node) {
  node.replaceChildren();
  return node;
}

export function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

/** plural(1, 'student') → "1 student"; plural(3, 'student') → "3 students". */
export const plural = (n, word, many = `${word}s`) => `${n.toLocaleString('en-PK')} ${n === 1 ? word : many}`;

export const getParam = (name) => new URLSearchParams(location.search).get(name);

export function emptyState({ title, text, action, iconName = 'book' }) {
  return el(
    'div',
    { class: 'empty-state' },
    icon(iconName),
    el('h3', {}, title),
    text ? el('p', { class: 'muted' }, text) : null,
    action ?? null,
  );
}

export function badge(kind, text) {
  return el('span', { class: `badge badge--${kind}` }, text);
}

export function button(label, { variant, iconName, onClick, type = 'button', ...attrs } = {}) {
  return el(
    'button',
    { type, class: `btn${variant ? ` btn--${variant}` : ''}`, on: onClick ? { click: onClick } : undefined, ...attrs },
    iconName ? icon(iconName) : null,
    label,
  );
}

export function linkButton(label, href, { variant, iconName, ...attrs } = {}) {
  return el('a', { href, class: `btn${variant ? ` btn--${variant}` : ''}`, ...attrs }, iconName ? icon(iconName) : null, label);
}

/** Trigger a file download for a Blob. */
export function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
