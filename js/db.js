const VERSION = 1;
const BEFORE_RESTORE = 'beforeRestore';

const wait = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export function openDb(name = 'kaikei') {
  const request = indexedDB.open(name, VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    db.createObjectStore('artists', { keyPath: 'number' });
    db.createObjectStore('sales', { keyPath: 'id' }).createIndex('date', 'date');
    db.createObjectStore('meta', { keyPath: 'key' });
  };
  return wait(request);
}

/** 書き込みの完了は、要求の成功ではなく transaction の complete で判断する */
function run(db, stores, mode, work) {
  // strict は、電池切れでも残るよう端末への書き込みまで待つ指定
  const tx = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : {});
  return new Promise((resolve, reject) => {
    let result;
    let failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('記録の処理が中断されました'));
    work(tx).then(
      (value) => { result = value; },
      (error) => {
        failure = error;
        try { tx.abort(); } catch { reject(error); }
      },
    );
  });
}

const byNumber = (a, b) => Number(a.number) - Number(b.number);

export function saveSale(db, sale) {
  return run(db, ['sales'], 'readwrite', async (tx) => {
    const sales = tx.objectStore('sales');
    if (await wait(sales.get(sale.id))) return 'duplicate';
    await wait(sales.add(sale));
    return 'saved';
  });
}

export function getSale(db, id) {
  return run(db, ['sales'], 'readonly', (tx) => wait(tx.objectStore('sales').get(id)));
}

export function voidSale(db, id, voidedAt) {
  return run(db, ['sales'], 'readwrite', async (tx) => {
    const sales = tx.objectStore('sales');
    const sale = await wait(sales.get(id));
    if (!sale) throw new Error('取り消す会計が見つかりません');
    if (!sale.voidedAt) await wait(sales.put({ ...sale, voidedAt }));
  });
}

const salesInRange = (db, range) =>
  run(db, ['sales'], 'readonly', (tx) => wait(tx.objectStore('sales').index('date').getAll(range)));

export function getSalesByDate(db, date) {
  return salesInRange(db, IDBKeyRange.only(date));
}

export function getSalesByMonth(db, month) {
  return salesInRange(db, IDBKeyRange.bound(`${month}-01`, `${month}-31`));
}

export async function listArtists(db) {
  const artists = await run(db, ['artists'], 'readonly', (tx) => wait(tx.objectStore('artists').getAll()));
  return artists.sort(byNumber);
}

export function addArtist(db, artist) {
  return run(db, ['artists'], 'readwrite', async (tx) => {
    const store = tx.objectStore('artists');
    const numbers = await wait(store.getAllKeys());
    // 「3」と「03」の取り違えを防ぐため、数として比べる
    if (numbers.some((n) => Number(n) === Number(artist.number))) return 'duplicate';
    await wait(store.add(artist));
    return 'saved';
  });
}

export function updateArtist(db, artist) {
  return run(db, ['artists'], 'readwrite', async (tx) => {
    await wait(tx.objectStore('artists').put(artist));
  });
}

async function readAll(tx) {
  const artists = await wait(tx.objectStore('artists').getAll());
  const sales = await wait(tx.objectStore('sales').getAll());
  return { artists, sales };
}

async function writeAll(tx, { artists, sales }) {
  for (const [name, rows] of [['artists', artists], ['sales', sales]]) {
    const store = tx.objectStore(name);
    await wait(store.clear());
    for (const row of rows) await wait(store.add(row));
  }
}

export function exportAll(db) {
  return run(db, ['artists', 'sales'], 'readonly', readAll);
}

export function replaceAll(db, data) {
  return run(db, ['artists', 'sales', 'meta'], 'readwrite', async (tx) => {
    const current = await readAll(tx);
    await wait(tx.objectStore('meta').put({ key: BEFORE_RESTORE, value: current }));
    await writeAll(tx, data);
  });
}

export function undoReplace(db) {
  return run(db, ['artists', 'sales', 'meta'], 'readwrite', async (tx) => {
    const meta = tx.objectStore('meta');
    const previous = await wait(meta.get(BEFORE_RESTORE));
    if (!previous) return false;
    const current = await readAll(tx);
    await wait(meta.put({ key: BEFORE_RESTORE, value: current }));
    await writeAll(tx, previous.value);
    return true;
  });
}

export async function getActivity(db) {
  const { sales } = await exportAll(db);
  const sold = sales.map((s) => s.soldAt).sort();
  const changes = [...sold, ...sales.map((s) => s.voidedAt).filter(Boolean)].sort();
  return { firstSaleAt: sold[0] ?? null, latestChangeAt: changes.at(-1) ?? null };
}

export function getMeta(db, key) {
  return run(db, ['meta'], 'readonly', async (tx) => (await wait(tx.objectStore('meta').get(key)))?.value);
}

export function setMeta(db, key, value) {
  return run(db, ['meta'], 'readwrite', async (tx) => {
    await wait(tx.objectStore('meta').put({ key, value }));
  });
}

const OPERATIONS = {
  saveSale, getSale, voidSale, getSalesByDate, getSalesByMonth,
  listArtists, addArtist, updateArtist,
  exportAll, replaceAll, undoReplace, getActivity, getMeta, setMeta,
};

// アプリが裏に回っている間に接続が切れる機種がある
const isDisconnected = (error) => ['InvalidStateError', 'UnknownError'].includes(error?.name);

/** 接続を持ち続け、切れていたら1回だけ開き直してやり直す */
export function createStore(name = 'kaikei', open = openDb) {
  let connection = null;
  const connect = () => {
    connection ??= open(name).catch((error) => { connection = null; throw error; });
    return connection;
  };
  const store = {};
  for (const [key, operation] of Object.entries(OPERATIONS)) {
    store[key] = async (...args) => {
      try {
        return await operation(await connect(), ...args);
      } catch (error) {
        if (!isDisconnected(error)) throw error;
        connection = null;
        return operation(await connect(), ...args);
      }
    };
  }
  return store;
}
