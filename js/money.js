export const MAX_PRICE = 9999999;
export const MAX_PAID = 99999999;

/** 入力された文字を金額(1円以上の整数)として読む。読めなければ null */
export function parseYen(text, max = MAX_PRICE) {
  const digits = String(text).normalize('NFKC').replaceAll(',', '').trim();
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  return value >= 1 && value <= max ? value : null;
}

const formatter = new Intl.NumberFormat('ja-JP');

export function formatYen(n) {
  return `${formatter.format(n)}円`;
}
