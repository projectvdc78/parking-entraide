// Pages d'information : bloc d'annonces AdSense s'il est configuré (public/config.js > adsense),
// et lien de dons s'il est réglé (public/config.js > donationUrl).
import CONFIG from '../config.js';
import { fillAd } from './services/ads.js';
import { donationUrl } from './services/donation.js';

for (const el of document.querySelectorAll('.ad-unit')) {
  if (fillAd(el)) el.closest('.ad').hidden = false;
}

const donate = donationUrl(CONFIG);
if (donate) {
  for (const a of document.querySelectorAll('a[data-donate]')) a.href = donate;
  for (const el of document.querySelectorAll('[data-donate-box]')) el.hidden = false;
}
