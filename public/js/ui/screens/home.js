// Accueil : les trois actions principales (§2), la place actuelle (§6) et le rappel (§11).
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Card, Banner, Field, Stepper } from '../components.js';
import { SPACE_OPTIONS } from '../options.js';
import { clockText, pluralize } from '../../core/format.js';
import { COMFORT_LABELS } from '../../core/rules.js';
import { AdSlot } from '../ad-slot.js';

const REMINDER_KEY = 'pe-reminder-dismissed';

/** « Vous êtes garé ? Comment est l'espace autour de votre voiture ? » */
export function QualityPrompt({ ctx, compact = false, onDone }) {
  const [perso, setPerso] = useState(false);
  const [cm, setCm] = useState(60);
  const send = async (quality, customCm) => {
    const r = await ctx.act('qualifyParking', { quality, customCm });
    if (r.ok && onDone) onDone();
  };
  return html`<${Card} tone="highlight">
    <p class="q-title">Vous êtes garé ? Comment est l'espace autour de votre voiture ?</p>
    ${perso
      ? html`<div>
          <${Field} label="Espace libre total (devant + derrière)"><${Stepper} value=${cm} min=${0} max=${300} step=${10} unit="cm" onChange=${setCm} /></${Field}>
          <div class="row">
            <${Btn} kind="ghost" onClick=${() => setPerso(false)}>Retour</${Btn}>
            <${Btn} kind="primary" onClick=${() => send('perso', cm)}>Valider</${Btn}>
          </div>
        </div>`
      : html`<div class="q-grid">
          ${SPACE_OPTIONS.map((o) => html`<button type="button" class="chip" onClick=${() => (o.value === 'perso' ? setPerso(true) : send(o.value))}><span class="chip-label">${o.label}</span></button>`)}
          ${compact ? null : html`<button type="button" class="chip chip-later" onClick=${() => send('later')}><span class="chip-label">PLUS TARD</span></button>`}
        </div>`}
  </${Card}>`;
}

export function Home({ ctx }) {
  const { view, go } = ctx;
  const [, force] = useState(0);
  const [requal, setRequal] = useState(false);
  const pk = view.parking;
  const dismissed = Number(localStorage.getItem(REMINDER_KEY) || 0);
  const showReminder =
    pk && pk.quality && view.me.settings.reminders && ctx.now() - pk.since > 15 * 60000 && Date.now() - dismissed > 2 * 3600000;

  return html`<div class="home">
    ${pk && ((!pk.quality && !pk.deferredAt) || requal) ? html`<${QualityPrompt} ctx=${ctx} compact=${requal} onDone=${() => setRequal(false)} />` : null}
    ${showReminder
      ? html`<${Banner} tone="info" icon="⏱">
          <b>Vous allez bientôt reprendre votre voiture ?</b> Annoncez votre départ quelques minutes avant pour nous laisser le temps de trouver un conducteur.
          <div class="row">
            <${Btn} kind="give" onClick=${() => go('give-form')}>Annoncer</${Btn}>
            <${Btn} kind="ghost" onClick=${() => (localStorage.setItem(REMINDER_KEY, String(Date.now())), force((x) => x + 1))}>Plus tard</${Btn}>
          </div>
        </${Banner}>`
      : null}

    <div class="actions">
      <${Btn} big kind="search" onClick=${() => go('search-form')}>
        <span class="act-icon" aria-hidden="true">⌕</span><span>Je cherche une place</span>
      </${Btn}>
      <${Btn} big kind="give" onClick=${() => go('give-form')}>
        <span class="act-icon" aria-hidden="true">⇥</span><span>Je vais libérer ma place</span>
      </${Btn}>
      <${Btn} big kind="report" onClick=${() => go('report-form', { place: ctx.pos ? { lat: ctx.pos.lat, lng: ctx.pos.lng } : null, quality: null })}>
        <span class="act-icon" aria-hidden="true">!</span><span>Je signale une place libre</span>
      </${Btn}>
    </div>

    ${pk
      ? html`<${Card}>
          <div class="parking">
            <span class="parking-icon" aria-hidden="true">🚗</span>
            <div>
              <b>${pk.vehicle?.label || 'Ma voiture'}</b>
              <div class="muted">Garée depuis ${clockText(pk.since)}${pk.quality ? ` · espace ${COMFORT_LABELS[pk.quality].toLowerCase()}` : ''}</div>
            </div>
          </div>
          <div class="row">
            <${Btn} kind="ghost" onClick=${() => setRequal(true)}>${pk.quality ? 'Modifier l’espace' : 'Qualifier ma place'}</${Btn}>
            <${Btn} kind="ghost" onClick=${() => ctx.act('clearParking')}>Je ne suis plus garé</${Btn}>
          </div>
        </${Card}>`
      : html`<${Card}>
          <p class="muted">Vous venez de vous garer ? Enregistrez votre place pour pouvoir l'annoncer en un appui.</p>
          <${Btn}
            kind="ghost"
            disabled=${!ctx.pos}
            onClick=${() => ctx.pos && ctx.act('setParking', { lat: ctx.pos.lat, lng: ctx.pos.lng })}
          >Ma voiture est garée ici</${Btn}>
          ${!ctx.pos ? html`<p class="muted small">${ctx.posStatus === 'denied' ? 'Localisation refusée : autorisez-la ou utilisez la position simulée (profil).' : 'En attente de votre position…'}</p>` : null}
        </${Card}>`}

    ${view.nearby
      ? html`<p class="muted center small">
          ${pluralize(view.nearby.searchers, 'conducteur cherche', 'conducteurs cherchent')} · ${pluralize(view.nearby.departures, 'départ annoncé', 'départs annoncés')} à moins de 2 km
        </p>`
      : null}
    <p class="safety">Au volant : réglages à l'arrêt, jamais en double file. Les propositions arrivent avec un son.</p>
    <${AdSlot} ctx=${ctx} />
  </div>`;
}
