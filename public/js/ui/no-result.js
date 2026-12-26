// Recherche sans résultat : créer une alerte à cet endroit, inviter des conducteurs du quartier.
import { html } from '../../vendor/htm-preact.js';
import { Btn, Banner } from './components.js';
import { share } from './referral.js';
import { editWatchDraft } from './screens/extras.js';
import { alertDraftFromSearch, watchNear } from '../core/alert-draft.js';

/** Les deux boutons. `search` : { dest, radiusM, since }. */
export function NoResultActions({ ctx, search }) {
  const { me } = ctx.view;
  const existing = watchNear(me.watches, search.dest);
  const code = ctx.backend.mode === 'online' ? me.referral?.code : null;
  return html`<div class=${code ? 'duo-even' : ''}>
    <${Btn} kind="primary" onClick=${() => ctx.go('alert-form', existing ? editWatchDraft(existing) : alertDraftFromSearch(search))}>${existing ? 'Voir mon alerte ici' : 'Créer une alerte ici'}</${Btn}>
    ${code ? html`<${Btn} kind="ghost" onClick=${() => share(ctx, code, { nearby: true })}>Inviter le quartier</${Btn}>` : null}
  </div>`;
}

const DISMISS_KEY = 'pe-search-ended-dismissed';
const SHOW_MS = 60 * 60000;

/** Dernière recherche arrêtée toute seule, sans place trouvée, pas encore refermée. */
export function searchEndedPending(view) {
  const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
  return [...(view.inbox || [])].reverse().find((n) => n.kind === 'search_ended' && n.data?.dest && n.id > dismissed && view.now - n.at < SHOW_MS) || null;
}

export function dismissSearchEnded(view) {
  const hit = searchEndedPending(view);
  if (hit) localStorage.setItem(DISMISS_KEY, String(hit.id));
}

/** Accueil : la recherche s'est arrêtée au bout de 45 min, que faire maintenant ? */
export function SearchEndedBanner({ ctx, onClose }) {
  const hit = searchEndedPending(ctx.view);
  if (!hit) return null;
  return html`<${Banner} tone="info">
    <div class="ended-head">
      <b>Aucune place trouvée cette fois.</b>
      <button type="button" class="icon-btn" aria-label="Fermer" onClick=${() => (dismissSearchEnded(ctx.view), onClose?.())}>✕</button>
    </div>
    <${NoResultActions} ctx=${ctx} search=${hit.data} />
  </${Banner}>`;
}
