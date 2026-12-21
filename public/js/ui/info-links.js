// Liens vers les pages d'information (contenu lisible sans l'application, utile aussi pour AdSense et Google).
import { html } from '../../vendor/htm-preact.js';
import { getLang } from '../services/i18n-dom.js';

// Pages en anglais : about.html, privacy.html, legal-notice.html
const PAGES = {
  fr: ['a-propos.html', 'confidentialite.html', 'mentions-legales.html'],
  en: ['about.html', 'privacy.html', 'legal-notice.html'],
};

export function InfoLinks() {
  const [about, privacy, legal] = PAGES[getLang()] || PAGES.fr;
  return html`<nav class="info-links" aria-label="Informations">
    <a href=${about}>Comment ça marche</a>
    <a href=${privacy}>Confidentialité</a>
    <a href=${legal}>Mentions légales</a>
  </nav>`;
}
