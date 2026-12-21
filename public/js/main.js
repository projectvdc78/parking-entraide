// Démarrage : choix du mode (en ligne / démo), position, interface.
import CONFIG from '../config.js';
import { LocalBackend } from './backend/local.js';
import { RemoteBackend } from './backend/remote.js';
import { PositionService } from './services/position.js';
import { mount } from './ui/app.js';
import { isNativeApp } from './services/native.js';
import { captureUrlParams } from './services/invite.js';
import './services/install.js'; // écoute tôt l'invitation d'installation du navigateur

const MODE_KEY = 'pe-mode';
const DEMO_UNLOCK_KEY = 'pe-demo-unlocked';

function fatal(msg) {
  const el = document.getElementById('app');
  el.innerHTML = `<div class="fatal"><h1>Parklib</h1><p>${msg}</p><button onclick="location.reload()">Recharger</button></div>`;
}

/**
 * Le mode démo n'est proposé que si config.js le permet :
 *  - 'open' : à tous ;
 *  - 'code' : à ceux qui ont saisi le bon code (vérifié par le serveur, variable DEMO_CODE).
 *    Si le serveur n'a plus de code configuré, l'accès est retiré.
 */
function demoAccess(probe) {
  const setting = CONFIG.demo || 'code';
  if (setting === 'open') return { allowed: true, unlockable: false };
  if (setting !== 'code') return { allowed: false, unlockable: false };
  const unlocked = localStorage.getItem(DEMO_UNLOCK_KEY) === '1';
  if (probe.online && !probe.demo) {
    localStorage.removeItem(DEMO_UNLOCK_KEY);
    return { allowed: false, unlockable: false };
  }
  return { allowed: unlocked, unlockable: !unlocked && probe.online && probe.demo };
}

async function boot() {
  captureUrlParams(); // ?parrain=CODE, ?installer=1
  const el = document.getElementById('app');
  // Site : l'API est sur le même domaine. Application iPhone : adresse complète (config.js).
  const apiBase = isNativeApp ? CONFIG.appApiBase : CONFIG.apiBase;
  if (!apiBase) {
    fatal("Adresse du serveur non configurée (public/config.js &gt; appApiBase).");
    return;
  }
  const probe = await RemoteBackend.probe(apiBase);
  const onlineAvailable = probe.online;
  const demo = demoAccess(probe);
  // Un compte en ligne existe sur ce téléphone : on reste en ligne même si le serveur tarde
  // à répondre (sinon un rafraîchissement pendant un démarrage lent ferait « tout perdre »).
  const hasOnlineAccount = !!localStorage.getItem('pe-online-token');
  let mode = localStorage.getItem(MODE_KEY);
  if (mode === 'demo' && !demo.allowed) mode = null;
  if (!mode) mode = onlineAvailable || hasOnlineAccount ? 'online' : demo.allowed ? 'demo' : null;
  else if (mode === 'online' && !onlineAvailable && !localStorage.getItem('pe-online-token')) mode = demo.allowed ? 'demo' : 'online';
  if (!mode) {
    fatal('Le service est momentanément indisponible. Réessayez dans quelques instants.');
    return;
  }

  const simAllowed = mode === 'demo' || !!CONFIG.allowSimulatedPosition;
  const backend = mode === 'online' ? new RemoteBackend(apiBase) : new LocalBackend();
  const position = new PositionService({
    defaultCenter: CONFIG.defaultCenter,
    // En démo (testeurs, aucune donnée réelle), la position simulée reste toujours permise ;
    // en ligne, elle dépend de config.js (à désactiver pour les vrais utilisateurs).
    allowSim: simAllowed,
    defaultMode: mode === 'demo' ? 'sim' : 'gps',
    timeScale: () => (backend.mode === 'demo' ? backend.scale || 1 : 1),
    scope: mode,
  });
  if (position.mode === 'sim') position.seedSimFromGps();
  backend.positionProvider = () => position.get();

  // En ligne avec un écran déjà connu : affichage immédiat, actualisation en arrière-plan
  if (backend.mode === 'online' && backend.lastView) backend.init().catch(() => {});
  else await backend.init();
  if (backend.mode === 'demo') backend.emit();

  const onSwitchMode = (m) => {
    if (m === mode) return;
    localStorage.setItem(MODE_KEY, m);
    location.reload();
  };
  // Saisie du code démo : vérifié par le serveur, puis l'appli redémarre en mode démo.
  const onUnlockDemo = async (code) => {
    await RemoteBackend.unlockDemo(apiBase, code);
    localStorage.setItem(DEMO_UNLOCK_KEY, '1');
    localStorage.setItem(MODE_KEY, 'demo');
    location.reload();
  };
  el.innerHTML = '';
  const modeInfo = {
    current: mode,
    onlineAvailable,
    demoAllowed: demo.allowed,
    demoUnlockable: demo.unlockable,
    simAllowed,
    // bouton « Continuer avec Google » : seulement en ligne, si le serveur est configuré.
    // Pas dans l'application iPhone : Google y refuse la connexion web (connexion native à venir).
    googleClientId: mode === 'online' && !isNativeApp ? probe.google : null,
    nativeApp: isNativeApp,
  };
  mount(el, { backend, position, modeInfo, onSwitchMode, onUnlockDemo });
}

window.addEventListener('error', (e) => console.error('[parklib]', e.error || e.message));
boot().catch((e) => {
  console.error(e);
  fatal("L'application n'a pas pu démarrer. Vérifiez votre connexion puis rechargez la page.");
});

// (l'application iPhone contient déjà tous ses fichiers : pas de service worker)
// (https en ligne ; localhost pour le développement et les tests)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname)) && !isNativeApp) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
