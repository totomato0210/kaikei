import { button, el } from './dom.js';
import { editDialog } from './dialog.js';

export function createArtistsView() {
  let store;
  let list;
  let error;
  let numberInput;
  let nameInput;

  async function show() {
    const artists = await store.listArtists();
    if (artists.length === 0) {
      list.replaceChildren(el('p', { class: 'empty' }, 'まだ作家がいません。番号と名前を登録すると、会計で選べるようになります。'));
      return;
    }
    list.replaceChildren(el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ...['番号', '名前', '状態', '変更'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, ...artists.map(row))));
  }

  function row(artist) {
    const save = async (change) => {
      await store.updateArtist({ ...artist, ...change });
      await show();
    };
    const rename = async () => {
      const name = await editDialog(`作家番号 ${artist.number}`, '名前', artist.name);
      if (name) await save({ name });
    };
    return el('tr', { class: artist.active ? '' : 'is-stopped' },
      el('td', {}, artist.number),
      el('td', { class: 'grow' }, artist.name),
      el('td', {}, artist.active ? '使用中' : '停止中'),
      el('td', { class: 'row-actions' },
        button('名前を直す', rename),
        button(artist.active ? '使用停止にする' : '使用を再開する', () => save({ active: !artist.active }))));
  }

  async function register(event) {
    event.preventDefault();
    const number = numberInput.value.normalize('NFKC').trim();
    const name = nameInput.value.trim();
    error.textContent = '';
    if (!/^\d{1,4}$/.test(number)) { error.textContent = '番号は数字1〜4桁で入力してください'; return; }
    if (!name) { error.textContent = '名前を入力してください'; return; }
    if (await store.addArtist({ number, name, active: true }) === 'duplicate') {
      error.textContent = 'この番号は登録済みです';
      return;
    }
    numberInput.value = '';
    nameInput.value = '';
    numberInput.focus();
    await show();
  }

  function mount(root, givenStore) {
    store = givenStore;
    numberInput = el('input', { type: 'text', inputmode: 'numeric', class: 'short', autocomplete: 'off' });
    nameInput = el('input', { type: 'text', maxlength: '40', autocomplete: 'off' });
    error = el('p', { class: 'error', role: 'alert' });
    list = el('div');
    root.append(
      el('form', { class: 'toolbar', onsubmit: register, novalidate: true },
        el('label', { class: 'field' }, '番号', numberInput),
        el('label', { class: 'field grow' }, '名前', nameInput),
        el('button', { type: 'submit', class: 'primary' }, '登録する')),
      error,
      list,
    );
  }

  return { mount, show };
}
