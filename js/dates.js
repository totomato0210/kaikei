const pad = (n) => String(n).padStart(2, '0');

// toISOString() は世界標準時になり、日本では朝9時まで前日になるため使わない
export function toLocalDate(d) {
  return `${toLocalMonth(d)}-${pad(d.getDate())}`;
}

export function toLocalMonth(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

const parts = (text) => text.split('-').map(Number);

export function shiftDate(date, days) {
  const [y, m, d] = parts(date);
  return toLocalDate(new Date(y, m - 1, d + days));
}

export function shiftMonth(month, months) {
  const [y, m] = parts(month);
  return toLocalMonth(new Date(y, m - 1 + months, 1));
}

/** 「2026年12月31日」または「2026年12月」 */
export function formatDate(text) {
  const [y, m, d] = parts(text);
  return `${y}年${m}月${d ? `${d}日` : ''}`;
}

export function formatTime(iso) {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
