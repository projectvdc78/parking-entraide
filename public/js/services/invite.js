// Liens d'invitation (parrainage) et d'installation : lus dans l'adresse à l'ouverture.
//   ?parrain=K7M3QX  -> code gardé jusqu'à la création du profil, puis enregistré
//   ?installer=1     -> aide à l'installation de l'appli affichée
import CONFIG from '../../config.js';
import { isNativeApp } from './native.js';
import { translate } from '../core/i18n.js';
import { getLang } from './i18n-dom.js';

const REF_KEY = 'pe-ref';
const INSTALL_KEY = 'pe-install-help';
const REF_MAX_AGE = 30 * 24 * 3600 * 1000;

export const cleanCode = (c) =>
  String(c ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);

/** À appeler au démarrage : mémorise les paramètres utiles puis les retire de l'adresse. */
export function captureUrlParams() {
  let url;
  try {
    url = new URL(location.href);
  } catch {
    return;
  }
  const code = cleanCode(url.searchParams.get('parrain') || url.searchParams.get('ref'));
  if (/^[A-Z2-9]{6}$/.test(code)) localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }));
  if (url.searchParams.get('installer')) sessionStorage.setItem(INSTALL_KEY, '1');
  // (?lang= est lu par services/i18n-dom.js, avant ce nettoyage)
  const KEYS = ['parrain', 'ref', 'installer', 'lang'];
  if (KEYS.some((k) => url.searchParams.has(k))) {
    for (const k of KEYS) url.searchParams.delete(k);
    history.replaceState(history.state, '', url.pathname + (url.search || '') + url.hash);
  }
}

export function pendingReferral() {
  try {
    const r = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
    if (r?.code && Date.now() - r.at < REF_MAX_AGE) return r.code;
  } catch {
    /* ignoré */
  }
  return null;
}

export function clearPendingReferral() {
  localStorage.removeItem(REF_KEY);
}

export const installHelpRequested = () => sessionStorage.getItem(INSTALL_KEY) === '1';
export const clearInstallHelp = () => sessionStorage.removeItem(INSTALL_KEY);

/** Lien d'invitation : site de présentation s'il est configuré, sinon l'application. */
export function inviteLink(code) {
  const base = CONFIG.siteUrl || (isNativeApp ? CONFIG.publicUrl : new URL('./', location.href).href);
  return `${base}${base.includes('?') ? '&' : '?'}parrain=${encodeURIComponent(code)}`;
}

/** `nearby` : message pour les conducteurs du quartier (après une recherche sans résultat).
 * Partage (menu du téléphone) ou, à défaut, copie du lien. Renvoie 'shared' | 'copied' | 'cancelled' | 'failed'. */
export async function shareInvite(code, { nearby = false } = {}) {
  const url = inviteLink(code);
  const text = translate(
    nearby
      ? `Je cherche souvent une place dans le quartier. Rejoins-moi sur Parkavoo, l'appli d'entraide entre conducteurs : on se prévient quand on libère une place. Mon code de parrainage : ${code}`
      : `Je t'invite sur Parkavoo, l'appli d'entraide entre conducteurs pour se passer les places de stationnement. Mon code de parrainage : ${code}`,
    getLang(),
  );
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Parkavoo', text, url });
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}
