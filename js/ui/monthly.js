import { formatDate, shiftMonth, toLocalDate, toLocalMonth } from '../dates.js';
import { formatYen } from '../money.js';
import { monthlyReport } from '../reports.js';
import { button, el } from './dom.js';

export function createMonthlyView() {
  let store;
  let month; // 表示している月。reports と必ず同じ月にする
  let requested;
  let reports = [];
  let selected = null;
  const ui = {};

  /** 作家1人分の用紙。見出しは thead に入れ、2枚目以降にも作家番号が出るようにする */
  function sheet(report) {
    return el('table', { class: 'sheet', 'data-testid': 'sheet' },
      el('thead', {},
        el('tr', {}, el('th', { colspan: '2', class: 'sheet-title' }, `${formatDate(month)} 売上のお知らせ`)),
        el('tr', { class: 'sheet-to' },
          el('th', {}, `作家番号 ${report.artistNumber} ${report.artistName} 様`),
          el('th', { class: 'money' }, `発行日 ${formatDate(toLocalDate(new Date()))}`)),
        el('tr', { class: 'sheet-columns' },
          el('th', { scope: 'col' }, '作品番号'), el('th', { scope: 'col', class: 'money' }, '値段'))),
      el('tbody', {},
        ...report.rows.map((row) => el('tr', {},
          el('td', {}, row.workNumber), el('td', { class: 'money' }, formatYen(row.price)))),
        el('tr', { class: 'sheet-total' },
          el('td', {}, `点数 ${report.count}点`), el('td', { class: 'money' }, `合計 ${formatYen(report.total)}`))));
  }

  function print(targets) {
    // print() は印刷が終わる前に戻る機種があるため、用紙は次の印刷まで残しておく
    ui.printArea.replaceChildren(...targets.map(sheet));
    window.print();
  }

  const current = () => reports.find((r) => r.artistNumber === selected);

  function render() {
    ui.month.textContent = formatDate(month);
    ui.printOne.disabled = reports.length === 0;
    ui.printAll.disabled = reports.length === 0;
    ui.empty.hidden = reports.length > 0;
    ui.body.hidden = reports.length === 0;
    ui.sum.textContent = reports.length
      ? `${reports.length}人 ${formatYen(reports.reduce((sum, r) => sum + r.total, 0))}` : '';
    ui.choices.replaceChildren(...reports.map((r) => el('button', {
      type: 'button', 'data-testid': 'artist-choice', 'aria-pressed': String(r.artistNumber === selected),
      onclick: () => { selected = r.artistNumber; render(); },
    }, el('span', {}, `${r.artistNumber} ${r.artistName}`), el('span', {}, formatYen(r.total)))));
    ui.preview.replaceChildren(...(current() ? [sheet(current())] : []));
  }

  async function load(wanted) {
    requested = wanted;
    let data;
    try {
      data = await Promise.all([store.getSalesByMonth(wanted), store.listArtists()]);
    } catch (error) {
      if (requested === wanted) requested = month;
      throw error;
    }
    if (requested !== wanted) return; // 読み込み中に別の月が選ばれた
    const [sales, artists] = data;
    month = wanted;
    reports = monthlyReport(sales, artists);
    if (!current()) selected = reports[0]?.artistNumber ?? null;
    render();
  }

  const move = (months) => load(shiftMonth(requested ?? toLocalMonth(new Date()), months));

  async function show() {
    await load(toLocalMonth(new Date()));
  }

  function mount(root, givenStore) {
    store = givenStore;
    ui.printArea = document.getElementById('print-area');
    ui.month = el('output', { class: 'month' });
    ui.sum = el('p', { class: 'sum' });
    ui.printOne = button('この作家を印刷', () => print([current()]));
    ui.printAll = button('全員分を印刷', () => print(reports), 'primary');
    ui.empty = el('p', { class: 'empty' }, 'この月の売上はありません');
    ui.choices = el('div', { class: 'choices' });
    ui.preview = el('div', { class: 'preview' });
    ui.body = el('div', { class: 'monthly' }, ui.choices, ui.preview);
    root.append(
      el('div', { class: 'report-head' },
        el('div', { class: 'stepper' }, button('前の月', () => move(-1)), ui.month, button('次の月', () => move(1))),
        ui.sum,
        el('div', { class: 'row-actions' }, ui.printOne, ui.printAll)),
      ui.empty,
      ui.body,
    );
  }

  return { mount, show };
}
