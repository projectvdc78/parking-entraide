// Place gratuite, payante ou en zone spéciale : le choix (départ, signalement) et l'affichage à celui qui cherche.
import { html } from '../../vendor/htm-preact.js';
import { Chips } from './components.js';
import { PRICE_OPTIONS, ZONE_OPTIONS } from './options.js';
import { SPOT_PRICES, SPOT_ZONES } from '../core/rules.js';

/** Un deuxième appui sur la zone choisie l'enlève. */
export function KindFields({ draft, setDraft }) {
  return html`<${Chips} options=${PRICE_OPTIONS} value=${draft.price} onChange=${(price) => setDraft({ ...draft, price })} columns=${3} label="Gratuite ou payante" />
    <p class="muted small">Zone spéciale ? Touchez-la, sinon passez.</p>
    <${Chips} options=${ZONE_OPTIONS} value=${draft.zone} onChange=${(z) => setDraft({ ...draft, zone: draft.zone === z ? null : z })} columns=${3} label="Zone spéciale" />`;
}

export function SpotKind({ spot }) {
  const price = SPOT_PRICES[spot?.price];
  const zone = SPOT_ZONES[spot?.zone];
  if (!price && !zone) return null;
  return html`<div class="spot-kind">
    ${price ? html`<span class=${`kind-tag kind-${spot.price}`}>${price.label}</span>` : null}
    ${zone ? html`<span class="kind-tag kind-zone">${zone.label}</span><span class="kind-hint">${zone.hint}</span>` : null}
  </div>`;
}
