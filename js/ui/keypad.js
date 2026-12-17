import { button, el } from './dom.js';

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00'];

// data-yen の欄は3桁ごとに区切って見せる
function setDigits(field, digits) {
  const limited = digits.slice(0, Number(field.dataset.keypad));
  field.value = 'yen' in field.dataset && limited ? Number(limited).toLocaleString('ja-JP') : limited;
  field.dispatchEvent(new CustomEvent('digits', { bubbles: true }));
}

const digitsOf = (field) => field.value.normalize('NFKC').replace(/\D/g, '');

/**
 * root の中の data-keypad="桁数" が付いた欄に、.keypad の数字ボタンで入力する。
 * ボタンを押すと欄から入力位置が外れる機種があるため、対象の欄はこちらで覚える。
 */
export function attachKeypad(root) {
  const fields = [...root.querySelectorAll('[data-keypad]')];
  let active = fields[0];
  const activate = (field) => {
    active = field;
    for (const f of fields) f.classList.toggle('is-active', f === field);
  };
  for (const field of fields) {
    field.addEventListener('focus', () => activate(field));
    field.addEventListener('input', () => setDigits(field, digitsOf(field)));
  }
  activate(active);

  const press = (key) => {
    const digits = digitsOf(active);
    const next = digits + key;
    if (next.length <= Number(active.dataset.keypad)) setDigits(active, next);
  };
  root.querySelector('.keypad').append(
    ...KEYS.map((key) => button(key, () => press(key))),
    el('button', {
      type: 'button', 'aria-label': '1文字消す', onclick: () => setDigits(active, digitsOf(active).slice(0, -1)),
    }, '⌫'),
    button('全部消す', () => setDigits(active, ''), 'keypad-wide'),
  );
  return { activate };
}
