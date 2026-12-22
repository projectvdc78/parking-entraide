// Pages d'information : lien de dons s'il est réglé (public/config.js > donationUrl).
import CONFIG from '../config.js';
import { donationUrl } from './services/donation.js';

const donate = donationUrl(CONFIG);
if (donate) {
  for (const a of document.querySelectorAll('a[data-donate]')) a.href = donate;
  for (const el of document.querySelectorAll('[data-donate-box]')) el.hidden = false;
}
