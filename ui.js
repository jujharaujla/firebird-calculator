import { mountPanel, releasePanel } from './device-ui.js';
export const $ = id => document.getElementById(id);
export const escape = value => String(value).replace(/[&<>"']/g,
  c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const paths = {
  user: '<circle cx="12" cy="8" r="3.7"/><path d="M4.5 20c.5-4 3-6 7.5-6s7 2 7.5 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  help: '<circle cx="12" cy="12" r="9.4"/><path d="M9 9c.5-4 7-3.7 6.2.4-.3 1.8-3.2 2-3.2 4M12 17v-.1"/>',
  saved: '<path d="M6 18a4.8 4.8 0 0 1-.6-9.5A6.8 6.8 0 0 1 18.6 8a5.1 5.1 0 0 1 .4 10M8.5 14.6l2.6 2.6 5-5.4"/>',
  save: '<path d="M4 3h13l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM7 21v-8h10v8M7 3v5h9V3"/>',
  keyboard: '<rect x="1.5" y="5" width="21" height="14" rx="2.5"/><path d="M5 9h.1M8.5 9h.1M12 9h.1M15.5 9h.1M19 9h.1M5 12h.1M8.5 12h.1M12 12h.1M15.5 12h.1M19 12h.1M8 15.2h8"/>',
  settings: '<path d="m10 2-.5 2.3-2.2 1.2-2.2-.7-2.2 3.8L4.6 10v3.4l-1.7 1.8L5 19l2.4-.7 2 1.2L10 22h4l.6-2.5 2-1.2 2.4.7 2.1-3.8-1.7-1.8V10l1.7-1.4-2.2-3.8-2.2.7-2.2-1.2L14 2Z"/><circle cx="12" cy="12" r="3.2"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  shrink: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  folder: '<path d="M3 17V5a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v2M3 19l2.5-9h17L20 19a1.4 1.4 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/>',
  camera: '<path d="M3 6.5h4L9 4h6l2 2.5h4c.6 0 1 .5 1 1.3V19a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.8c0-.8.4-1.3 1-1.3Z"/><circle cx="12" cy="13" r="4"/>',
  restart: '<path d="M3.5 4v5H9M4 9a8.5 8.5 0 1 1 0 6"/>',
  power: '<path d="M12 2v10m5-7a8.7 8.7 0 1 1-10 0"/>',
  home: '<path d="m1 12 11-10 5 4V3h3v6l3 3M4 10v11h5v-7h6v7h5V10" stroke-linejoin="miter"/>',
  scratch: '<g transform="translate(5 1) skewX(-13)" stroke-width="1.15"><path d="M2 19V7M4 17V5" stroke="#3297d2"/><rect x="6" y="3" width="13" height="17" rx="1.5" fill="white"/><path d="M8 5h9v4H8Z" fill="currentColor" stroke-width=".7"/><path d="M8 12h1m2 0h1m2 0h2M8 15h1m2 0h1m2 0h2M8 18h1m2 0h1m2 0h2" stroke-width="1.4"/></g>',
  scratchGraph: '<g stroke-width="1.14"><path d="M2 14h20M13 2v20M14.5 3.5 13 2l-1.5 1.5" stroke="#434343"/><path stroke="#257ebf" d="M5 3q1 17 8 17"/><path d="M7.6 3q.2 15 5.5 15T19 3" stroke-width="1.65"/></g>',
  scratchTrace: '<g stroke-width="1.2"><path d="M2 13h20M12 2v20M3 20C4 2 9 2 12 15s7-1 9-8"/><path d="M6 4V22" stroke="#247dc3"/><circle cx="6" cy="7" r="2" fill="white"/></g>',
  graph: '<path d="M2 17h20M12 2v20M3 4c1.5 13 3 16 6 16s4-14 8-14c2 0 3 3 4 10"/>',
  template: '<path d="M1 8v8M9 8v8M3 10h4v4H3zm16-6h4v4h-4zm0 12h4v4h-4zM17 2c-5 0 0 10-5 10 5 0 0 10 5 10" stroke-width="1.35"/>',
  fraction: '<path d="M8 2h8v7H8z" fill="currentColor"/><path d="M8 15h8v7H8zm-5-3h18"/>',
  grab: '<path d="M21 19h-4L7 22c-1 .3-6-6-5-7 1-2 5 3 6 2l4-5-4-3-5 2c-2 1-3-1-2-3l4-5 7-1 8 8h2zm-18-12 3-2 5-.2 6 5M2 9l5-2 3 .3 5 5" stroke-width="1.25"/><path d="M20 10h3v10h-3z" fill="currentColor"/>',
  nextPage: '<path d="M2 4h15l5 5v11H2zm15 0v5h5"/><path d="m11 8 4 4-4 4z" fill="currentColor" stroke="none"/>',
  prevPage: '<path d="M2 4h15l5 5v11H2zm15 0v5h5"/><path d="m12 8-4 4 4 4z" fill="currentColor" stroke="none"/>',
  sorter: '<path d="M1 16q1-7 7-7l-2-2m2 2-2 3"/><path fill="currentColor" stroke="none" d="M10 7h4v3h-4zm5 0h4v3h-4zm5 0h4v3h-4zM10 11h4v3h-4zm5 0h4v3h-4z"/>',
  pageReturn: '<path d="M2 7h10l3 3v8H2zm10 0v3h3m8-5q0 6-5 7l2-3m-2 3 3 1" stroke-width="1.35"/>',
  context: '<path d="M12 18H2V2h19v10M6 6h11M6 10h6M6 14h6"/><path d="m15 10 8 7-3 .3 2 4-1 .5-2-4-4 2z" fill="currentColor" stroke-width="1"/>',
  book: '<path d="M1.5 5q5-3 10.5 0 5.5-3 10.5 0v14q-5-3-10.5 0-5.5-3-10.5 0ZM12 5v14"/>',
  flag: '<path d="M4 22V3c5-3 10 4 16 0v11c-6 4-11-3-16 0"/>',
  pointer: '<path d="m10 10 12 5-4 1 5 5-2 2-5-5-1 4z" fill="currentColor" stroke="none"/><path d="M2 10h4M10 2v4M4 4l3 3M4 16l3-3m6-6 3-3" stroke-width="1.3"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  download: '<path d="M12 2v13m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  trash: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  warning: '<path d="m12 2 10 19H2zM12 9v4m0 4v-.2"/>',
};
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? ''}</svg>`;
}
export function insertIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
}

export function download(data, name, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([data], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

let noticeTimer;
export function notice(message, error = false) {
  const el = $('notice');
  el.textContent = message;
  el.hidden = false;
  el.classList.toggle('bad', error);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { el.hidden = true; }, error ? 7000 : 2500);
}

export function showError(error) {
  const message = error.name === 'QuotaExceededError'
    ? 'Storage is full. Export a backup and free some browser space.' : error.message ?? String(error);
  if (!$('dialog').open) return notice(message, true);
  const errorField = document.querySelector('.form-error');
  errorField.hidden = false;
  errorField.textContent = message;
  errorField.scrollIntoView({block: 'nearest'});
}

export function dialog(title, html, submit) {
  const modal = $('dialog');
  $('dialog-title').textContent = title;
  $('dialog-body').innerHTML = html;
  const error = modal.querySelector('.form-error');
  error.hidden = true;
  error.textContent = '';
  const form = modal.querySelector('form');
  if (form) form.onsubmit = async event => {
    event.preventDefault();
    if (form.ariaBusy === 'true') return;
    form.ariaBusy = 'true';
    error.hidden = true;
    error.textContent = '';
    const button = form.querySelector('[type=submit]');
    if (button) button.disabled = true;
    try { await submit(new FormData(form), form); }
    catch (error) { showError(error); }
    finally {
      form.ariaBusy = 'false';
      if (button) button.disabled = false;
    }
  };
  if (!modal.open) modal.show();
  mountPanel(modal);
  return $('dialog-body');
}

export function close() {
  releasePanel();
  $('dialog').close();
  $('dialog-body').replaceChildren();
}

export function layout(wide) {
  document.body.classList.toggle('wide',wide);
  const expand = document.querySelector('[data-action=expand]');
  expand.dataset.tip = expand.ariaLabel = wide ? 'Handheld view' : 'Enlarge screen';
  expand.innerHTML = icon(wide?'shrink':'expand');
  expand.setAttribute('aria-pressed',String(wide));
}
