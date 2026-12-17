import { formatTime, shiftDate, toLocalDate, toLocalMonth } from '../dates.js';
import { formatYen } from '../money.js';
import { dailyReport } from '../reports.js';
import { confirmDialog } from './dialog.js';
import { button, el } from './dom.js';

export function createDailyView() {
  let store;
  let date;
  const ui = {};

  function saleCard(sale) {
    return el('article', { class: `sale ${sale.voidedAt ? 'is-void' : ''}`, 'data-testid': 'sale' },
      el('header', {},
        el('span', { class: 'time' }, formatTime(sale.soldAt)),
        el('strong', { class: 'grow' }, formatYen(sale.total)),
        sale.voidedAt
          ? el('span', { class: 'void-mark' }, '取消')
          : button('この会計を取り消す', () => voidSale(sale))),
      el('table', { class: 'table' }, el('tbody', {}, ...sale.items.map((item) => el('tr', {},
        el('td', {}, item.artistNumber),
        el('td', { class: 'grow' }, `No.${item.workNumber}`),
        el('td', { class: 'money' }, formatYen(item.price)))))));
  }

  async function voidSale(sale) {
    const lines = [
      `${formatTime(sale.soldAt)} の会計 ${formatYen(sale.total)}(${sale.items.length}点)を取り消しますか?`,
      '取り消すと元に戻せません。',
    ];
    if (sale.date.slice(0, 7) < toLocalMonth(new Date())) {
      lines.push('先月以前の会計です。作家さんに渡した紙と食い違う場合があります。');
    }
    if (!await confirmDialog(lines.join('\n'), '取り消す')) return;
    await store.voidSale(sale.id, new Date().toISOString());
    await load();
  }

  async function load() {
    const wanted = date;
    const report = dailyReport(await store.getSalesByDate(wanted));
    if (wanted !== date) return; // 読み込み中に日付が変わった
    ui.date.value = date;
    ui.count.textContent = `${report.count}点`;
    ui.total.textContent = formatYen(report.total);
    ui.list.replaceChildren(...(report.sales.length
      ? report.sales.map(saleCard)
      : [el('p', { class: 'empty' }, 'この日の売上はありません')]));
  }

  const move = (days) => { date = shiftDate(date, days); return load(); };

  async function show() {
    date = toLocalDate(new Date());
    await load();
  }

  function mount(root, givenStore) {
    store = givenStore;
    // input だけを出すブラウザがあるため、両方を受ける
    const pick = () => { if (ui.date.value && ui.date.value !== date) { date = ui.date.value; load(); } };
    ui.date = el('input', {
      type: 'date', 'aria-label': '日付', oninput: pick,
      onchange: () => { if (ui.date.value) pick(); else ui.date.value = date; },
    });
    ui.count = el('output', { 'data-testid': 'day-count' });
    ui.total = el('output', { 'data-testid': 'day-total' });
    ui.list = el('div', { class: 'sales' });
    root.append(
      el('div', { class: 'report-head' },
        el('div', { class: 'stepper' }, button('前の日', () => move(-1)), ui.date, button('次の日', () => move(1))),
        el('p', { class: 'sum' }, ui.count, ui.total)),
      ui.list,
    );
  }

  return { mount, show };
}
