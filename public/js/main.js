// Démarrage : choix du mode (en ligne / démo), position, interface.
import CONFIG from '../config.js';
import { LocalBackend } from './backend/local.js';
import { RemoteBackend } from './backend/remote.js';
import { PositionService } from './services/position.js';
import { mount } from './ui/app.js';

const MODE_KEY = 'pe-mode';

function fatal(msg) {
  const el = document.getElementById('app');
  el.innerHTML = `<div class="fatal"><h1>Parking Entraide</h1><p>${msg}</p><button onclick="location.reload()">Recharger</button></div>`;
}

async function boot() {
  const el = document.getElementById('app');
  const onlineAvailable = CONFIG.mode === 'demo' ? false : await RemoteBackend.probe(CONFIG.apiBase);
  let mode = localStorage.getItem(MODE_KEY);
  if (CONFIG.mode === 'demo' || CONFIG.mode === 'online') mode = CONFIG.mode;
  else if (!mode) mode = onlineAvailable ? 'online' : 'demo';
  else if (mode === 'online' && !onlineAvailable && !localStorage.getItem('pe-online-token')) mode = 'demo';

  const backend = mode === 'online' ? new RemoteBackend(CONFIG.apiBase) : new LocalBackend();
  const position = new PositionService({
    defaultCenter: CONFIG.defaultCenter,
    allowSim: CONFIG.allowSimulatedPosition,
    defaultMode: mode === 'demo' && CONFIG.allowSimulatedPosition ? 'sim' : 'gps',
    timeScale: () => (backend.mode === 'demo' ? backend.scale || 1 : 1),
    scope: mode,
  });
  if (position.mode === 'sim') position.seedSimFromGps();
  backend.positionProvider = () => position.get();

  await backend.init();
  if (backend.mode === 'demo') backend.emit();

  const onSwitchMode = (m) => {
    if (m === mode) return;
    localStorage.setItem(MODE_KEY, m);
    location.reload();
  };
  el.innerHTML = '';
  mount(el, { backend, position, modeInfo: { current: mode, onlineAvailable }, onSwitchMode });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && backend.sync) backend.sync().catch(() => {});
  });
}

window.addEventListener('error', (e) => console.error('[parking-entraide]', e.error || e.message));
boot().catch((e) => {
  console.error(e);
  fatal("L'application n'a pas pu démarrer. Vérifiez votre connexion puis rechargez la page.");
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
