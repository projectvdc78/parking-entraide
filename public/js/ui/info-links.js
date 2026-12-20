// Liens vers les pages d'information (contenu lisible sans l'application, utile aussi pour AdSense et Google).
import { html } from '../../vendor/htm-preact.js';

export function InfoLinks() {
  return html`<nav class="info-links" aria-label="Informations">
    <a href="a-propos.html">Comment ça marche</a>
    <a href="confidentialite.html">Confidentialité</a>
    <a href="mentions-legales.html">Mentions légales</a>
  </nav>`;
}
