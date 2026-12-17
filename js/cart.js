import { parseYen } from './money.js';
import { toLocalDate } from './dates.js';

/** 識別番号を最初に決めておくことで、同じ会計を2回保存しても1件になる */
export function createCart() {
  return { id: crypto.randomUUID(), items: [] };
}

export function validateItem({ artistNumber, workNumber, priceText }) {
  if (!artistNumber) return { ok: false, message: '作家番号を選んでください' };
  const work = String(workNumber).normalize('NFKC').trim();
  if (!/^\d{1,6}$/.test(work)) return { ok: false, message: '作品番号は数字1〜6桁で入力してください' };
  const price = parseYen(priceText);
  if (price === null) return { ok: false, message: '値段は1〜9,999,999円で入力してください' };
  return { ok: true, item: { artistNumber, workNumber: work, price } };
}

export function addItem(cart, item) {
  return { ...cart, items: [...cart.items, item] };
}

export function removeItem(cart, index) {
  return { ...cart, items: cart.items.filter((_, i) => i !== index) };
}

export function cartTotal(cart) {
  return cart.items.reduce((sum, item) => sum + item.price, 0);
}

export function calcPayment(total, paid) {
  if (total <= 0 || paid === null) return { canConfirm: false, change: null, shortage: null };
  if (paid < total) return { canConfirm: false, change: null, shortage: total - paid };
  return { canConfirm: true, change: paid - total, shortage: null };
}

export function buildSale(cart, paid, now) {
  const total = cartTotal(cart);
  return {
    id: cart.id,
    date: toLocalDate(now),
    soldAt: now.toISOString(),
    items: cart.items,
    total,
    paid,
    change: paid - total,
    voidedAt: null,
  };
}
