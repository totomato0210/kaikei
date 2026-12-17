const bySoldAt = (a, b) => a.soldAt.localeCompare(b.soldAt);
const isValid = (sale) => !sale.voidedAt;

export function dailyReport(sales) {
  const valid = sales.filter(isValid);
  return {
    sales: [...sales].sort(bySoldAt),
    count: valid.reduce((sum, sale) => sum + sale.items.length, 0),
    total: valid.reduce((sum, sale) => sum + sale.total, 0),
  };
}

/** 作家さんに渡すまとめ。売れた日は載せない */
export function monthlyReport(sales, artists) {
  const names = new Map(artists.map((a) => [a.number, a.name]));
  const reports = new Map();
  for (const sale of sales.filter(isValid).sort(bySoldAt)) {
    for (const { artistNumber, workNumber, price } of sale.items) {
      if (!reports.has(artistNumber)) {
        reports.set(artistNumber, { artistNumber, artistName: names.get(artistNumber) ?? '', rows: [], count: 0, total: 0 });
      }
      const report = reports.get(artistNumber);
      report.rows.push({ workNumber, price });
      report.count += 1;
      report.total += price;
    }
  }
  const list = [...reports.values()].sort((a, b) => Number(a.artistNumber) - Number(b.artistNumber));
  for (const report of list) report.rows.sort((a, b) => Number(a.workNumber) - Number(b.workNumber));
  return list;
}
