// Pages d'information : bloc d'annonces AdSense s'il est configuré (public/config.js > adsense).
import { fillAd } from './services/ads.js';

for (const el of document.querySelectorAll('.ad-unit')) {
  if (fillAd(el)) el.closest('.ad').hidden = false;
}
