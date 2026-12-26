// Démarrage : connexion au serveur, position, interface.
import { startTranslation, t } from './services/i18n-dom.js'; // en premier : la langue est connue de tous les modules
import CONFIG from '../config.js';
import { RemoteBackend, busyMessage } from './backend/remote.js';
import { PositionService } from './services/position.js';
import { mount } from './ui/app.js';
import { isNativeApp } from './services/native.js';
import { captureUrlParams } from './services/invite.js';
import './services/install.js'; // écoute tôt l'invitation d'installation du navigateur

startTranslation(); // langue choisie (ou celle du téléphone) : tout l'écran est traduit

function fatal(msg) {
  const el = document.getElementById('app');
  el.innerHTML = `<div class="fatal"><h1>Parkavoo</h1><p>${t(msg)}</p><button onclick="location.reload()">${t('Recharger')}</button></div>`;
}

// Position simulée : jamais pour les vrais utilisateurs (on pourrait tricher sur sa position).
// Seulement en développement sur cet ordinateur (localhost) ou si config.js l'autorise.
const isLocalDev = ['localhost', '127.0.0.1'].includes(location.hostname) && !isNativeApp;

// Badge « Powered by Netlify » (offre gratuite, impossible à masquer) : on lui laisse la place en bas.
if (document.querySelector('script[data-nf-variant="public"][data-account-tier="free"]')) {
  document.documentElement.classList.add('host-badge');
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
  // Un compte existe sur ce téléphone : on démarre même si le serveur tarde à répondre
  // (sinon un rafraîchissement pendant un démarrage lent ferait « tout perdre »).
  const hasAccount = !!localStorage.getItem('pe-online-token');
  if (probe.busy && !(hasAccount && localStorage.getItem('pe-online-view'))) {
    fatal(busyMessage());
    return;
  }
  if (!probe.online && !hasAccount) {
    fatal('Le service est momentanément indisponible. Vérifiez votre connexion, puis réessayez dans quelques instants.');
    return;
  }

  const simAllowed = !!CONFIG.allowSimulatedPosition || isLocalDev;
  const backend = new RemoteBackend(apiBase);
  const position = new PositionService({ defaultCenter: CONFIG.defaultCenter, allowSim: simAllowed, defaultMode: 'gps', scope: 'online' });
  if (position.mode === 'sim') position.seedSimFromGps();
  backend.positionProvider = () => position.forServer();

  // Écran déjà connu : affichage immédiat, actualisation en arrière-plan
  if (backend.lastView) backend.init().catch(() => {});
  else await backend.init();

  el.innerHTML = '';
  const modeInfo = {
    simAllowed,
    // bouton « Continuer avec Google » : si le serveur est configuré.
    // Pas dans l'application iPhone : Google y refuse la connexion web (connexion native à venir).
    googleClientId: !isNativeApp ? probe.google : null,
    nativeApp: isNativeApp,
  };
  mount(el, { backend, position, modeInfo });
}

window.addEventListener('error', (e) => console.error('[parkavoo]', e.error || e.message));
boot().catch((e) => {
  console.error(e);
  fatal("L'application n'a pas pu démarrer. Vérifiez votre connexion puis rechargez la page.");
});

// (l'application iPhone contient déjà tous ses fichiers : pas de service worker)
// (https en ligne ; localhost pour le développement et les tests)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname)) && !isNativeApp) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
