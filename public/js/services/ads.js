// Publicité Google AdSense (facultative) : public/config.js > adsense.
//
// Le script d'AdSense n'est chargé que si un identifiant éditeur est configuré. Le consentement
// (RGPD) est demandé par le message « Confidentialité et messages » d'AdSense, que Google affiche
// lui-même avant toute annonce personnalisée.
import CONFIG from '../../config.js';
import { isNativeApp } from './native.js';

const SRC = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';

export function adsConfig() {
  // AdSense est réservé aux sites web : l'application iPhone utilisera AdMob.
  if (isNativeApp) return null;
  const a = CONFIG.adsense || {};
  return /^ca-pub-\d{10,20}$/.test(a.client || '') && /^\d{4,20}$/.test(String(a.slot || '')) ? { client: a.client, slot: String(a.slot) } : null;
}

let loading = null;
function loadScript(client) {
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.async = true;
    s.src = `${SRC}?client=${encodeURIComponent(client)}`;
    s.crossOrigin = 'anonymous';
    s.onload = resolve;
    s.onerror = () => reject(new Error('adsense'));
    document.head.appendChild(s);
  });
  return loading;
}

/** Remplit `el` avec un bloc d'annonces (une seule fois). Renvoie false si la publicité est désactivée. */
export function fillAd(el) {
  const cfg = adsConfig();
  if (!cfg || !el || el.dataset.filled) return false;
  el.dataset.filled = '1';
  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.style.display = 'block';
  ins.dataset.adClient = cfg.client;
  ins.dataset.adSlot = cfg.slot;
  ins.dataset.adFormat = 'auto';
  ins.dataset.fullWidthResponsive = 'true';
  el.appendChild(ins);
  loadScript(cfg.client).catch(() => {}); // bloqueur de publicité : on n'insiste pas
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    /* rien */
  }
  return true;
}
