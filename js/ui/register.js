import { addItem, buildSale, calcPayment, cartTotal, createCart, removeItem, validateItem } from '../cart.js';
import { MAX_PAID, formatYen, parseYen } from '../money.js';
import { button, el } from './dom.js';
import { attachKeypad } from './keypad.js';

const sameSale = (a, b) => Boolean(a) && a.paid === b.paid && JSON.stringify(a.items) === JSON.stringify(b.items);

// 「会計を確定」の続けて押しが「次の会計へ」に当たり、おつりが消えるのを防ぐ時間
const NEXT_DELAY_MS = 1000;

export function createRegisterView({ onNext = () => {} } = {}) {
  let store;
  let cart = createCart();
  let state = 'editing'; // editing → saving → done
  const ui = {};
  let keypad;

  const paid = () => parseYen(ui.paid.value, MAX_PAID);

  function render() {
    const total = cartTotal(cart);
    const payment = calcPayment(total, paid());
    const editing = state === 'editing';
    ui.entry.disabled = !editing;
    ui.slip.disabled = !editing;
    ui.items.replaceChildren(...cart.items.map((item, index) => el('tr', {},
      el('td', {}, item.artistNumber),
      el('td', { class: 'grow' }, `No.${item.workNumber}`),
      el('td', { class: 'money' }, formatYen(item.price)),
      el('td', {}, button('削除', () => { cart = removeItem(cart, index); render(); })))));
    ui.empty.hidden = cart.items.length > 0;
    ui.total.textContent = formatYen(total);
    ui.change.textContent = payment.change === null ? '' : formatYen(payment.change);
    ui.shortage.textContent = payment.shortage === null ? '' : `${formatYen(payment.shortage)}足りません`;
    ui.confirm.disabled = !payment.canConfirm;
    ui.confirm.textContent = state === 'saving' ? '記録しています' : '会計を確定';
    ui.confirm.hidden = state === 'done';
    ui.next.hidden = state !== 'done';
    ui.root.classList.toggle('is-done', state === 'done');
  }

  function add() {
    const result = validateItem({
      artistNumber: ui.artist.value, workNumber: ui.work.value, priceText: ui.price.value,
    });
    ui.entryError.textContent = result.ok ? '' : result.message;
    if (!result.ok) return;
    cart = addItem(cart, result.item);
    ui.saveError.textContent = '';
    ui.work.value = '';
    ui.price.value = '';
    keypad.activate(ui.work);
    render();
    ui.items.lastElementChild.scrollIntoView({ block: 'nearest' });
  }

  async function confirm() {
    if (state !== 'editing' || !calcPayment(cartTotal(cart), paid()).canConfirm) return;
    if (ui.work.value || ui.price.value) {
      ui.saveError.textContent = 'まだ追加していない商品があります。「追加」を押すか、作品番号と値段を消してください';
      return;
    }
    const sale = buildSale(cart, paid(), new Date());
    state = 'saving';
    ui.saveError.textContent = '';
    render();
    try {
      const result = await store.saveSale(sale);
      if (result === 'saved' || sameSale(await store.getSale(sale.id), sale)) {
        state = 'done';
        ui.next.disabled = true;
        setTimeout(() => { ui.next.disabled = false; }, NEXT_DELAY_MS);
      } else {
        // 前の保存が実は成功していた場合。識別番号を変え、確かめた後に確定し直せるようにする
        cart = { ...cart, id: createCart().id };
        state = 'editing';
        ui.saveError.textContent = '直前の内容がすでに記録されています。「日ごとの売上」で確かめ、不要なら取り消してから確定してください';
      }
    } catch (error) {
      console.error(error);
      state = 'editing';
      ui.saveError.textContent = '記録できませんでした。入力は残っています。もう一度「会計を確定」を押してください';
    }
    render();
  }

  function next() {
    cart = createCart();
    state = 'editing';
    for (const field of [ui.work, ui.price, ui.paid]) field.value = '';
    ui.artist.value = '';
    ui.entryError.textContent = '';
    ui.saveError.textContent = '';
    keypad.activate(ui.work);
    render();
  }

  async function show() {
    const artists = (await store.listArtists()).filter((a) => a.active);
    const selected = ui.artist.value;
    ui.artist.replaceChildren(
      el('option', { value: '' }, '選んでください'),
      ...artists.map((a) => el('option', { value: a.number }, `${a.number} ${a.name}`)),
    );
    ui.artist.value = artists.some((a) => a.number === selected) ? selected : '';
    ui.noArtists.hidden = artists.length > 0;
    render();
  }

  const digitField = (digits, yen) => el('input', {
    type: 'text', inputmode: 'none', autocomplete: 'off', 'data-keypad': String(digits), ...(yen ? { 'data-yen': '' } : {}),
  });

  function mount(root, givenStore) {
    store = givenStore;
    ui.root = root;
    ui.artist = el('select', { onchange: () => keypad.activate(ui.work) });
    ui.work = digitField(6);
    ui.price = digitField(7, true);
    ui.paid = digitField(8, true);
    ui.noArtists = el('p', { class: 'notice', hidden: true }, '先に作家を登録してください。上の「作家の登録」から登録できます。');
    ui.entryError = el('p', { class: 'error', role: 'alert' });
    ui.saveError = el('p', { class: 'error', role: 'alert' });
    ui.items = el('tbody');
    ui.empty = el('p', { class: 'empty' }, '商品を追加すると、ここに並びます');
    ui.total = el('output', { 'data-testid': 'total' });
    ui.change = el('output', { 'data-testid': 'change' });
    ui.shortage = el('p', { class: 'shortage', 'aria-live': 'polite' });
    ui.confirm = button('会計を確定', confirm, 'confirm');
    ui.next = button('次の会計へ', () => { next(); onNext(); }, 'next');

    ui.entry = el('fieldset', { class: 'entry' },
      ui.noArtists,
      el('label', { class: 'field' }, '作家番号', ui.artist),
      el('div', { class: 'pair' },
        el('label', { class: 'field' }, '作品番号', ui.work),
        el('label', { class: 'field' }, '値段', ui.price)),
      el('div', { class: 'keypad' }),
      ui.entryError,
      button('追加', add, 'primary add'));
    ui.slip = el('fieldset', { class: 'slip-body' },
      el('div', { class: 'items' }, el('table', { class: 'table' }, ui.items), ui.empty),
      el('div', { class: 'totals' },
        el('div', { class: 'tag' }, el('span', {}, '合計'), ui.total),
        el('label', { class: 'field paid' }, 'お預かり', ui.paid),
        el('div', { class: 'change' }, el('span', {}, 'おつり'), ui.change),
        ui.shortage),
      ui.confirm);
    root.append(el('div', { class: 'register' }, ui.entry, el('div', { class: 'slip' }, ui.slip, ui.saveError, ui.next)));
    root.addEventListener('digits', () => { ui.saveError.textContent = ''; render(); });
    keypad = attachKeypad(root);
    render();
  }

  // 控えの復元で記録が入れ替わるときに使う
  const hasItems = () => state !== 'done' && cart.items.length > 0;

  return { mount, show, hasItems, reset: next };
}
