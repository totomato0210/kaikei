import { needsReminder } from './backup.js';
import { createStore } from './db.js';
import { createArtistsView } from './ui/artists.js';
import { createBackupView } from './ui/backup.js';
import { createDailyView } from './ui/daily.js';
import { createMonthlyView } from './ui/monthly.js';
import { createRegisterView } from './ui/register.js';

const VIEW_NAMES = ['register', 'daily', 'monthly', 'artists'];
const store = createStore();
const register = createRegisterView({ onNext: () => updateReminder() });
const artists = createArtistsView();
const backup = createBackupView({
  draft: register,
  onChange: () => Promise.all([artists.show(), updateReminder()]),
});
const views = {
  register,
  daily: createDailyView(),
  monthly: createMonthlyView(),
  artists: { show: () => Promise.all([artists.show(), backup.show()]) },
};
const reminder = document.getElementById('backup-reminder');
const failure = document.getElementById('failure');

async function updateReminder() {
  const [lastBackupAt, activity] = await Promise.all([store.getMeta('lastBackupAt'), store.getActivity()]);
  reminder.hidden = !needsReminder({ lastBackupAt: lastBackupAt ?? null, ...activity, now: new Date() });
}

async function showView(name) {
  for (const view of VIEW_NAMES) {
    const selected = view === name;
    document.getElementById(`view-${view}`).hidden = !selected;
    document.getElementById(`tab-${view}`).setAttribute('aria-selected', String(selected));
  }
  await Promise.all([views[name].show(), updateReminder()]);
}

// 画面の処理で拾えなかった失敗を、黙って見過ごさない
window.addEventListener('unhandledrejection', (event) => {
  console.error(event.reason);
  failure.hidden = false;
});
failure.querySelector('button').addEventListener('click', () => { failure.hidden = true; });

for (const name of ['register', 'daily', 'monthly']) {
  views[name].mount(document.getElementById(`view-${name}`), store);
}
artists.mount(document.getElementById('artists'), store);
backup.mount(document.getElementById('backup'), store);
reminder.querySelector('button').addEventListener('click', async () => {
  await showView('artists');
  document.getElementById('backup').scrollIntoView();
});
for (const name of VIEW_NAMES) {
  document.getElementById(`tab-${name}`).addEventListener('click', () => showView(name));
}
showView('register');
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') updateReminder();
});

// 端末の空き容量が減っても記録を消されにくくする
navigator.storage?.persist?.().catch(() => {});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.error('通信なしで使う準備に失敗しました', error);
  });
}
