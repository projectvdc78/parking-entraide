// Installer Parkavoo sur le téléphone sans passer par l'App Store / Play Store :
// l'appli web s'ajoute à l'écran d'accueil (icône, plein écran, notifications).
//   Android, ordinateur (Chrome, Edge…) : le navigateur propose l'installation -> bouton « Installer ».
//   iPhone : Safari › Partager › « Sur l'écran d'accueil » (Apple n'autorise pas de bouton direct).
import { isNativeApp } from './native.js';

const LATER_KEY = 'pe-install-later';
let deferred = null; // invitation d'installation gardée pour notre bouton
let installed = false;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // pas de bandeau automatique : l'appli propose son propre bouton
    deferred = e;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    emit();
  });
}

export function onInstallChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const ua = () => navigator.userAgent || '';
export const isIosDevice = () => /iPhone|iPad|iPod/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/i.test(ua());
export const isStandalone = () => navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
/** Page ouverte dans une autre appli (lien d'un profil TikTok, Instagram…) : ni installation, ni connexion Google. */
export const inAppBrowser = (agent = ua()) => /FBAN|FBAV|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp|Line\/|GSA\//.test(agent);

/**
 * 'installed' : déjà installée (ou application iPhone) ;
 * 'prompt'    : le navigateur permet l'installation en un appui ;
 * 'ios'       : iPhone, ajout à l'écran d'accueil par le menu Partager ;
 * 'inapp'     : navigateur intégré (TikTok, Instagram…) : ouvrir dans Safari / Chrome d'abord ;
 * 'android'   : Android sans invitation du navigateur : menu ⋮ › Installer ;
 * 'desktop'   : ordinateur sans invitation : menu du navigateur.
 */
export function installState() {
  if (isNativeApp || installed || isStandalone()) return 'installed';
  if (inAppBrowser()) return 'inapp';
  if (deferred) return 'prompt';
  if (isIosDevice()) return 'ios';
  if (isAndroid()) return 'android';
  return 'desktop';
}

/** Affiche la fenêtre d'installation du navigateur. Renvoie true si l'utilisateur accepte. */
export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  e.prompt();
  const choice = await e.userChoice.catch(() => null);
  if (choice?.outcome === 'accepted') installed = true;
  emit();
  return choice?.outcome === 'accepted';
}

export const installLater = () => localStorage.setItem(LATER_KEY, String(Date.now()));
export const installPromptDue = () => Date.now() - Number(localStorage.getItem(LATER_KEY) || 0) > 7 * 24 * 3600 * 1000;
