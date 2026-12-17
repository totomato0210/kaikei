import { shiftDate, toLocalDate } from './dates.js';
import { MAX_PAID, MAX_PRICE } from './money.js';

const FORMAT = 'kaikei-backup';
const VERSION = 1;
const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export function createBackup({ artists, sales }, now) {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), artists, sales });
}

// Android の共有が .json を受け付けないため .txt にする
export function backupFileName(now) {
  const time = [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, '0')).join('');
  return `会計控え_${toLocalDate(now)}_${time}.txt`;
}

const isText = (value) => typeof value === 'string' && value !== '';
const isInstant = (value) => isText(value) && !Number.isNaN(Date.parse(value));
const isAmount = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && shiftDate(value, 0) === value;
const isUnique = (values) => new Set(values).size === values.length;

const isArtist = (a) => /^\d{1,4}$/.test(a.number) && isText(a.number) && isText(a.name) && typeof a.active === 'boolean';

function isSale(sale, numbers) {
  return isText(sale.id) && isDate(sale.date) && isInstant(sale.soldAt)
    && (sale.voidedAt === null || isInstant(sale.voidedAt))
    && sale.items.length > 0
    && sale.items.every((i) => numbers.has(i.artistNumber) && isText(i.workNumber) && /^\d{1,6}$/.test(i.workNumber)
      && isAmount(i.price, 1, MAX_PRICE))
    && sale.total === sale.items.reduce((sum, i) => sum + i.price, 0)
    && isAmount(sale.paid, sale.total, MAX_PAID)
    && sale.change === sale.paid - sale.total;
}

/** 少しでも合わないところがあれば読み込まない。お金の記録を壊れた内容で置き換えないため */
export function parseBackup(text) {
  try {
    const { format, version, exportedAt, artists, sales } = JSON.parse(text);
    const numbers = new Set(artists.map((a) => a.number));
    const valid = format === FORMAT && version === VERSION && isInstant(exportedAt)
      && artists.every(isArtist) && isUnique(artists.map((a) => Number(a.number)))
      && sales.every((s) => isSale(s, numbers)) && isUnique(sales.map((s) => s.id));
    if (valid) return { ok: true, data: { exportedAt, artists, sales } };
  } catch {
    // 読めないファイルは下の共通の返答にする
  }
  return { ok: false, message: 'この控えは読み込めません' };
}

/** 置き換えると失われる会計の数(置き換え先にない会計と、取り消しの状態が違う会計) */
export function countLost(currentSales, nextSales) {
  const next = new Map(nextSales.map((s) => [s.id, s]));
  return currentSales.filter((s) => !next.has(s.id) || next.get(s.id).voidedAt !== s.voidedAt).length;
}

export function needsReminder({ lastBackupAt, firstSaleAt, latestChangeAt, now }) {
  const since = lastBackupAt ?? firstSaleAt;
  if (!since || !latestChangeAt) return false;
  if (lastBackupAt && Date.parse(latestChangeAt) <= Date.parse(lastBackupAt)) return false;
  return now.getTime() - Date.parse(since) >= REMIND_AFTER_MS;
}
