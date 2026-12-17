import { backupFileName, countLost, createBackup, parseBackup } from '../backup.js';
import { formatDate, formatTime, toLocalDate } from '../dates.js';
import { confirmDialog } from './dialog.js';
import { button, el } from './dom.js';

const when = (iso) => `${formatDate(toLocalDate(new Date(iso)))} ${formatTime(iso)}`;

const confirmSaved = () => confirmDialog(
  '控えのファイルを作りました。\nタブレットが壊れても残るよう、クラウドやメールなどタブレットの外に保存してください。保存しましたか?',
  '保存した', 'まだ',
);

/** タブレットの外に保存できたと確かめられたら true、やめたら false、失敗なら例外 */
async function handOver(text, now) {
  const file = new File([text], backupFileName(now), { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name === 'AbortError') return false;
      throw error;
    }
    // 共有先にタブレットの中を選べるため、成功しても外に保存したとは限らない
    return confirmSaved();
  }
  const url = URL.createObjectURL(file);
  const link = el('a', { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return confirmSaved();
}

/**
 * draft は入力中の会計。復元後にいない作家の商品が残らないよう、記録を入れ替えたら空にする。
 * onChange は控えや記録の状態が変わったときに呼ぶ。
 */
export function createBackupView({ draft, onChange }) {
  let store;
  const ui = {};

  const say = (text) => { ui.status.textContent = text; };

  async function show() {
    const last = await store.getMeta('lastBackupAt');
    say(last ? `前回の控え: ${when(last)}` : 'まだ控えを書き出していません');
    ui.undo.hidden = !await store.getMeta('beforeRestore');
  }

  async function exportBackup() {
    ui.exportButton.disabled = true;
    try {
      const now = new Date();
      const saved = await handOver(createBackup(await store.exportAll(), now), now);
      if (saved) await store.setMeta('lastBackupAt', now.toISOString());
      await show();
      await onChange();
    } catch (error) {
      console.error(error);
      say('控えを書き出せませんでした。もう一度「控えを書き出す」を押してください');
    } finally {
      ui.exportButton.disabled = false;
    }
  }

  function warnings(current, next) {
    const lost = countLost(current.sales, next.sales);
    return [
      ...(lost ? [`注意: ${lost}件の記録が失われます。`] : []),
      ...(draft.hasItems() ? ['会計の画面で入力中の会計は消えます。'] : []),
    ];
  }

  async function finish(message, lastBackupAt) {
    draft.reset();
    await store.setMeta('lastBackupAt', lastBackupAt);
    await show();
    await onChange();
    say(message);
  }

  async function restore() {
    const [file] = ui.file.files;
    if (!file) return;
    const result = parseBackup(await file.text());
    ui.file.value = ''; // 同じファイルをもう一度選べるようにする
    if (!result.ok) { say(result.message); return; }
    const current = await store.exportAll();
    const message = [
      '今の記録を、控えの内容に置き換えますか?',
      `今の記録: 会計${current.sales.length}件、作家${current.artists.length}人`,
      `控え: 会計${result.data.sales.length}件、作家${result.data.artists.length}人(${when(result.data.exportedAt)} 書き出し)`,
      ...warnings(current, result.data),
    ].join('\n');
    if (!await confirmDialog(message, '復元する')) return;
    await store.replaceAll({ artists: result.data.artists, sales: result.data.sales });
    await finish('控えから復元しました', result.data.exportedAt);
  }

  async function undo() {
    const [current, previous] = await Promise.all([store.exportAll(), store.getMeta('beforeRestore')]);
    const message = [
      '復元する前の記録に戻しますか?',
      `今の記録: 会計${current.sales.length}件 / 復元前の記録: 会計${previous.sales.length}件`,
      ...warnings(current, previous),
    ].join('\n');
    if (!await confirmDialog(message, '復元を取り消す')) return;
    await store.undoReplace();
    await finish('復元する前の記録に戻しました', null);
  }

  function mount(root, givenStore) {
    store = givenStore;
    ui.status = el('p', { 'data-testid': 'backup-status', role: 'status' });
    ui.exportButton = button('控えを書き出す', exportBackup, 'primary');
    ui.file = el('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', hidden: true, onchange: restore });
    ui.undo = button('復元を取り消す', undo);
    root.append(
      el('h2', {}, '記録の控え'),
      el('p', {}, '作家と全ての売上を1つのファイルにします。記録はこのタブレットの中にしかないため、控えは外に保存してください。'),
      ui.status,
      el('div', { class: 'row-actions' },
        ui.exportButton, button('控えから復元', () => ui.file.click()), ui.undo, ui.file),
    );
  }

  return { mount, show };
}
