/*
 * What a person has typed and not saved yet.
 *
 * Every form in this app is a dialog, so one watcher covers them all: Cancel, the close button, Escape and a
 * click beside the dialog ask before typed text is thrown away, and so does the browser on a reload.
 * A form counts from three boxes on; a single remark or a password is not worth a question.
 */
const QUESTION = 'What you typed is not saved. Close anyway?';
const BOX = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea:not([aria-hidden=true]), [contenteditable=true], [role=combobox]';

const typed = new Set();

const filled = (el) => el.isConnected && !!(el.isContentEditable ? el.textContent : el.value)?.trim();
const typedNow = () => {
  typed.forEach((el) => { if (!el.isConnected) typed.delete(el); });
  return [...typed].filter(filled);
};
const isForm = (dialog) => dialog.querySelectorAll(BOX).length >= 3 && !dialog.querySelector('input[type=password]');
const isDirty = (dialog) => !!dialog && isForm(dialog) && typedNow().some((el) => dialog.contains(el));

/** Whether leaving this page now would lose typed text, in a form or in the step of a record. */
export const hasTypedText = () => typedNow().length > 0;

/** After a change was saved. */
export const forgetTypedText = () => typed.clear();

const topDialog = () => [...document.querySelectorAll('.MuiDialog-root [role=dialog]')].pop();

// eslint-disable-next-line no-alert
const keep = () => !window.confirm(QUESTION);
const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

export const watchTypedForms = () => {
  const onInput = (e) => {
    const el = e.target;
    if (!e.isTrusted || el.type === 'password' || el.type === 'search') return;
    if (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName)) typed.add(el);
  };
  const onClick = (e) => {
    const button = e.target.closest?.('button');
    const dialog = button ? button.closest('.MuiDialog-root [role=dialog]')
      : e.target.classList?.contains('MuiDialog-container') ? e.target.querySelector('[role=dialog]') : null;
    if (!dialog) return;
    const closes = !button || /^(cancel|close|discard)$/i.test((button.getAttribute('aria-label') || button.textContent).trim());
    if (closes && isDirty(dialog)) { if (keep()) stop(e); else forgetTypedText(); }
  };
  const onKey = (e) => {
    if (e.key !== 'Escape' || document.querySelector('[role=listbox], [role=menu]')) return;
    if (isDirty(topDialog())) { if (keep()) stop(e); else forgetTypedText(); }
  };
  const onUnload = (e) => {
    if (![...document.querySelectorAll('.MuiDialog-root [role=dialog]')].some(isDirty)) return;
    e.preventDefault();
    e.returnValue = '';
  };
  window.addEventListener('input', onInput, true);
  window.addEventListener('click', onClick, true);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('beforeunload', onUnload);
  return () => {
    window.removeEventListener('input', onInput, true);
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('beforeunload', onUnload);
  };
};
