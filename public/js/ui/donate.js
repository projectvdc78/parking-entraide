// Dons pour soutenir Parkoala (lien vers la page de dons, réglé dans public/config.js > donationUrl).
// Un don ne donne ni points ni priorité.
import { html } from '../../vendor/htm-preact.js';
import { donationUrl } from '../services/donation.js';

export { donationUrl };

/** Bloc « Soutenir Parkoala » (profil). */
export function DonateBlock({ ctx }) {
  const url = donationUrl(ctx.config);
  if (!url) return null;
  return html`<div class="donate">
    <p>
      Parkoala est <b>gratuit et sans abonnement</b>. Si l'appli vous rend service, un petit don nous aide à payer
      l'hébergement et à continuer de l'améliorer.
    </p>
    <a class="btn btn-donate" href=${url} target="_blank" rel="noopener">♥ Faire un don</a>
    <p class="muted small">Le paiement se fait sur la page de dons, pas dans Parkoala. Un don ne donne ni points ni priorité : tout le monde est traité pareil.</p>
  </div>`;
}

/** Petit lien discret (accueil, fin d'un échange). */
export function DonateLink({ ctx, children = 'Parkoala est gratuit : soutenez-nous' }) {
  const url = donationUrl(ctx.config);
  if (!url) return null;
  return html`<p class="donate-link"><a href=${url} target="_blank" rel="noopener">♥ ${children}</a></p>`;
}
