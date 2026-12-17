import { button, el } from './dom.js';

function openDialog(build) {
  return new Promise((resolve) => {
    const dialog = el('dialog', { class: 'dialog' });
    let result = null;
    const close = (value) => { result = value; dialog.close(); };
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
    build(dialog, close);
    document.body.append(dialog);
    dialog.showModal();
  });
}

const paragraphs = (message) => message.split('\n').map((line) => el('p', {}, line));

/** 確認を求める。okLabel を押したときだけ true */
export async function confirmDialog(message, okLabel, cancelLabel = 'やめる') {
  const result = await openDialog((dialog, close) => {
    dialog.append(
      ...paragraphs(message),
      el('div', { class: 'dialog-actions' },
        button(cancelLabel, () => close(false)),
        button(okLabel, () => close(true), 'primary')),
    );
  });
  return result === true;
}

/** 名前などの1行を直す。やめたときは null */
export function editDialog(title, label, value) {
  return openDialog((dialog, close) => {
    const input = el('input', { type: 'text', value, required: true, maxlength: '40' });
    const submit = (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (text) close(text);
      else input.focus();
    };
    dialog.append(el('form', { onsubmit: submit, novalidate: true },
      el('p', {}, title),
      el('label', { class: 'field' }, label, input),
      el('div', { class: 'dialog-actions' },
        button('やめる', () => close(null)),
        el('button', { type: 'submit', class: 'primary' }, '保存する'))));
  });
}
