// Small helpers for building the page. Text is always added as text, never as HTML,
// so nothing a user types can run as code.

/** el('a', { href: '/', onclick: fn }, 'Home') builds an element. null and false children are skipped. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `#icon-${name}`);
  svg.append(use);
  return svg;
}

export function avatar({ name, color }, size = '') {
  const words = name.trim().split(/\s+/);
  const letters = [words[0], words.length > 1 ? words.at(-1) : ''].map((word) => [...word][0] ?? '');
  return el('span', { class: `avatar avatar--${color} ${size && `avatar--${size}`}`, 'aria-hidden': 'true' },
    letters.join('').toUpperCase());
}

export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function timeAgo(ms) {
  const minutes = Math.floor((Date.now() - ms) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))}d`;
  const date = new Date(ms);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: thisYear ? undefined : 'numeric' });
}

export const timeTag = (ms) =>
  el('time', { datetime: new Date(ms).toISOString(), title: new Date(ms).toLocaleString() }, timeAgo(ms));

let toastTimer;
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('is-visible'), 4000);
}

/** Runs an action with its button disabled, and shows any error as a toast. */
export async function withButton(button, action) {
  button.disabled = true;
  try {
    await action();
  } catch (err) {
    toast(err.message);
  } finally {
    button.disabled = false;
  }
}

/** Opens a modal dialog and removes it from the page once it closes. */
export function openDialog(label, ...content) {
  const dialog = el('dialog', { class: 'dialog', 'aria-label': label }, ...content);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/** Asks before something that can't be undone. Resolves to true or false. */
export function confirmDialog(title, text, action) {
  return new Promise((resolve) => {
    const close = (answer) => () => dialog.close(answer);
    const dialog = openDialog(title,
      el('div', { class: 'dialog__body' },
        el('h2', {}, title),
        el('p', { class: 'muted' }, text),
        el('div', { class: 'dialog__actions' },
          el('button', { type: 'button', class: 'button button--quiet', onclick: close('') }, 'Cancel'),
          el('button', { type: 'button', class: 'button button--danger', onclick: close('yes') }, action))));
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'));
  });
}
