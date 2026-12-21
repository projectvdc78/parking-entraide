// Bouton officiel « Continuer avec Google » (Google Identity Services).
// Google renvoie un jeton d'identité signé, que le serveur vérifie (server/google.js).
// Le script de Google n'est chargé que si l'écran affiche le bouton.

const GIS_SRC = 'https://accounts.google.com/gsi/client';
let loading = null;
let initializedFor = null;
let currentHandler = null;

function loadScript() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('gis')));
    s.onerror = () => {
      loading = null;
      reject(new Error('gis'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Affiche le bouton Google dans `el`. `onCredential(jeton)` est appelé après la connexion.
 * @returns {Promise<void>} rejetée si Google est injoignable
 */
export async function renderGoogleButton(el, { clientId, onCredential, text = 'continue_with' }) {
  const gis = await loadScript();
  currentHandler = onCredential;
  if (initializedFor !== clientId) {
    gis.initialize({
      client_id: clientId,
      callback: (resp) => resp?.credential && currentHandler?.(resp.credential),
      auto_select: false,
      cancel_on_tap_outside: true,
      itp_support: true,
      ux_mode: 'popup',
    });
    initializedFor = clientId;
  }
  el.innerHTML = '';
  gis.renderButton(el, {
    type: 'standard',
    theme: 'filled_blue',
    size: 'large',
    shape: 'pill',
    text,
    logo_alignment: 'left',
    locale: globalThis.__peLang === 'en' ? 'en' : 'fr',
    width: Math.max(200, Math.min(400, Math.floor(el.clientWidth || 320))),
  });
}

/** Après une déconnexion : Google ne reconnecte pas automatiquement ce compte. */
export function googleSignedOut() {
  try {
    window.google?.accounts?.id?.disableAutoSelect();
  } catch {
    /* rien */
  }
}
