// Emplacement publicitaire. À n'utiliser que sur des écrans consultés à l'arrêt (accueil, profil) :
// jamais pendant une recherche, un départ ou une réservation, ni dans une fenêtre de proposition.
import { html, useEffect, useRef } from '../../vendor/htm-preact.js';
import { adsConfig, fillAd } from '../services/ads.js';

export function AdSlot({ ctx }) {
  const slot = useRef(null);
  const on = ctx.backend.mode === 'online' && !!adsConfig();
  useEffect(() => {
    if (on) fillAd(slot.current);
  }, [on]);
  if (!on) return null;
  // le contenu de .ad-unit est géré par AdSense : Preact n'y touche jamais
  return html`<aside class="ad" aria-label="Publicité">
    <span class="ad-label">Publicité</span>
    <div class="ad-unit" ref=${slot}></div>
  </aside>`;
}
