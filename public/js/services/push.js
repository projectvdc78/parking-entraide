// Notifications push : le téléphone est prévenu même quand Parkavoo est fermé
// (une place se libère pour vous, quelqu'un veut votre place, votre conducteur arrive…).
//
// Android / ordinateur : Chrome, Firefox, Edge. iPhone : seulement une fois Parkavoo ajouté à
// l'écran d'accueil (iOS 16.4 ou plus récent), c'est une règle d'Apple.
import { isNativeApp } from './native.js';
import { setPushActive } from './notify.js';

const ON_KEY = 'pe-push-on'; // notifications activées sur ce téléphone
const LATER_KEY = 'pe-push-later'; // « Plus tard » : on ne redemande pas tout de suite

export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;

/**
 * 'ok' : disponible ; 'ios-home' : iPhone, il faut d'abord ajouter Parkavoo à l'écran d'accueil ;
 * 'native' : application iPhone (notifications natives à venir) ; 'unsupported' : navigateur trop ancien.
 */
export function pushSupport() {
  if (isNativeApp) return 'native';
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (ok) return 'ok';
  return isIos() && !isStandalone() ? 'ios-home' : 'unsupported';
}

export function pushPermission() {
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

/** Activées sur ce téléphone (autorisation donnée et abonnement envoyé au serveur). */
export function pushEnabledHere() {
  return pushPermission() === 'granted' && localStorage.getItem(ON_KEY) === '1';
}

/** Les notifications avaient été activées ici (même si l'autorisation a été retirée depuis). */
export const pushWasOn = () => localStorage.getItem(ON_KEY) === '1';

export function pushPromptDue() {
  const later = Number(localStorage.getItem(LATER_KEY) || 0);
  return Date.now() - later > 3 * 24 * 3600 * 1000;
}
export function pushLater() {
  localStorage.setItem(LATER_KEY, String(Date.now()));
}

async function registration(timeoutMs = 6000) {
  if (!('serviceWorker' in navigator)) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), timeoutMs))]);
}

function b64urlToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToB64url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Abonne ce téléphone (sans redemander l'autorisation si elle est déjà donnée) et prévient le serveur. */
async function subscribe(backend) {
  const reg = await registration();
  if (!reg) throw new Error('Notifications indisponibles sur ce navigateur.');
  const { publicKey } = await backend.pushKey();
  let sub = await reg.pushManager.getSubscription();
  const key = sub?.options?.applicationServerKey;
  // la clé du serveur a changé : ancien abonnement inutilisable
  if (sub && key && bytesToB64url(key) !== publicKey) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(publicKey) });
  const r = await backend.call('pushSubscribe', { subscription: sub.toJSON() });
  if (r.error) throw new Error(r.error.message);
  localStorage.setItem(ON_KEY, '1');
  setPushActive(true);
}

/** Bouton « Activer les notifications » : demande l'autorisation puis abonne ce téléphone. */
export async function enablePush(backend) {
  if (pushSupport() !== 'ok') return { ok: false, reason: pushSupport() };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { ok: false, reason: perm };
  try {
    await subscribe(backend);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: 'error', message: e.message };
  }
}

export async function disablePush(backend, { server = true } = {}) {
  localStorage.removeItem(ON_KEY);
  setPushActive(false);
  const reg = await registration(3000);
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  if (server) await backend.call('pushUnsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/**
 * À l'ouverture et à chaque retour dans l'appli (au plus toutes les 10 min) : si les notifications
 * sont activées ici, on vérifie l'abonnement et on le renvoie au serveur (le téléphone le change
 * parfois, ou le supprime quand l'autorisation a été retirée puis redonnée).
 */
let refreshing = null;
export function refreshPush(backend) {
  if (!pushEnabledHere() || pushSupport() !== 'ok') return Promise.resolve();
  setPushActive(true);
  refreshing ||= (async () => {
    const last = Number(sessionStorage.getItem('pe-push-synced') || 0);
    // abonnement disparu (autorisation retirée puis redonnée…) : on se réabonne tout de suite
    const reg = await registration(3000);
    const missing = !!reg && !(await reg.pushManager.getSubscription().catch(() => null));
    if (!missing && Date.now() - last < 10 * 60000) return;
    sessionStorage.setItem('pe-push-synced', String(Date.now()));
    try {
      await subscribe(backend);
    } catch {
      sessionStorage.removeItem('pe-push-synced'); // nouvel essai au prochain retour dans l'appli
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** À la déconnexion : ce téléphone ne doit plus recevoir les notifications de ce compte. */
export async function forgetPushHere(backend, opts) {
  if (localStorage.getItem(ON_KEY) !== '1') return;
  await disablePush(backend, opts).catch(() => {});
  sessionStorage.removeItem('pe-push-synced');
}

/** Une notification push est arrivée pendant que l'appli est ouverte : actualiser tout de suite. */
export function onPushMessage(cb) {
  if (!('serviceWorker' in navigator)) return () => {};
  const h = (e) => e.data?.type === 'pe-push' && cb(e.data);
  navigator.serviceWorker.addEventListener('message', h);
  return () => navigator.serviceWorker.removeEventListener('message', h);
}

export { bytesToB64url };
