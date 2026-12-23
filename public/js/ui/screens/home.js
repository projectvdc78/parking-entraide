// Accueil : les trois actions principales (§2), la place actuelle (§6) et le rappel (§11).
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Card, Banner } from '../components.js';
import { AddressLine } from '../place-picker.js';
import { DonateLink } from '../donate.js';
import { SPACE_OPTIONS } from '../options.js';
import { whenText, pluralize } from '../../core/format.js';
import { COMFORT_LABELS } from '../../core/rules.js';
import { LocationNotice } from '../location-notice.js';
import { PushCard } from '../push-card.js';
import { InviteCard } from '../referral.js';
import { InstallCard, useInstallState, shouldShowInstallCard } from '../install.js';
import { RateCard, SuspendedBanner } from '../trust.js';
import { FounderWelcome, founderWelcomePending } from '../founder.js';
import { WatchBanner, FindCarButton, WalkToCar } from './extras.js';

const REMINDER_KEY = 'pe-reminder-dismissed';

/** « Vous êtes garé ? Comment est l'espace autour de votre voiture ? » */
export function QualityPrompt({ ctx, compact = false, onDone }) {
  const send = async (quality) => {
    const r = await ctx.act('qualifyParking', { quality });
    if (r.ok && onDone) onDone();
  };
  return html`<${Card} tone="highlight">
    <p class="q-title">Vous êtes garé ? Comment est l'espace autour de votre voiture ?</p>
    <div class="q-grid">
      ${SPACE_OPTIONS.map((o) => html`<button type="button" class="chip" onClick=${() => send(o.value)}><span class="chip-label">${o.label}</span><span class="chip-hint">${o.hint}</span></button>`)}
      ${compact ? null : html`<button type="button" class="chip chip-later" onClick=${() => send('later')}><span class="chip-label">PLUS TARD</span></button>`}
    </div>
  </${Card}>`;
}

export function Home({ ctx }) {
  const { view, go } = ctx;
  const [, force] = useState(0);
  const [requal, setRequal] = useState(false);
  const [rated, setRated] = useState(null); // échange qui vient d'être noté : la carte reste pour dire merci
  // (pas de doublon derrière la fenêtre de fin d'échange, qui propose déjà de noter)
  const toRate = ctx.modal ? null : rated || view.toRate?.[0] || null;
  const installCard = shouldShowInstallCard(useInstallState()); // une carte à la fois : installer, puis notifications
  const pk = view.parking;
  const dismissed = Number(localStorage.getItem(REMINDER_KEY) || 0);
  const showReminder =
    pk && pk.quality && view.me.settings.reminders && ctx.now() - pk.since > 15 * 60000 && Date.now() - dismissed > 2 * 3600000;

  if (ctx.ui.walk && pk) {
    // guidage à pied jusqu'à la voiture : rien d'autre à l'écran
    return html`<div class="home">
      <${LocationNotice} ctx=${ctx} />
      <${WalkToCar} ctx=${ctx} />
    </div>`;
  }
  const founderNew = !toRate && founderWelcomePending(view.me);
  const watchesOn = (view.me.watches || []).filter((w) => w.on).length;

  return html`<div class="home">
    <${LocationNotice} ctx=${ctx} />
    <${SuspendedBanner} ctx=${ctx} />
    <${WatchBanner} ctx=${ctx} />
    ${toRate
      ? html`<${RateCard} key=${toRate.resId} ctx=${ctx} item=${toRate} onStart=${() => setRated(toRate)} onDone=${() => setRated(null)} />`
      : null}
    ${founderNew ? html`<${FounderWelcome} ctx=${ctx} onClose=${() => force((x) => x + 1)} />` : null}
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
      <${Btn} big kind="report" onClick=${() => go('report-form', { place: ctx.pos ? { kind: 'me', lat: ctx.pos.lat, lng: ctx.pos.lng, title: 'Ma position', sub: '', label: 'Ma position' } : null, quality: null })}>
        <span class="act-icon" aria-hidden="true">!</span><span>Je signale une place libre</span>
      </${Btn}>
    </div>
    <div class="home-links">
      <button type="button" class="home-link" onClick=${() => go('alert-form')}>
        <span class="home-link-icon" aria-hidden="true">🔔</span>
        <span><b>Alertes</b><span class="li-sub">${watchesOn ? pluralize(watchesOn, 'alerte active', 'alertes actives') : 'Prévenez-moi près de chez moi'}</span></span>
      </button>
      <button type="button" class="home-link" onClick=${() => go('leaderboard')}>
        <span class="home-link-icon" aria-hidden="true">🏆</span>
        <span><b>Classement</b><span class="li-sub">Qui aide le plus ici</span></span>
      </button>
    </div>

    ${pk
      ? html`<${Card}>
          <div class="parking">
            <span class="parking-icon" aria-hidden="true">🚗</span>
            <div>
              <b>${pk.vehicle?.label || 'Ma voiture'}</b>
              <div><${AddressLine} p=${pk} /></div>
              <div class="muted">Garée depuis ${whenText(pk.since, ctx.now())}${pk.quality ? ` · espace ${COMFORT_LABELS[pk.quality].toLowerCase()}` : ''}</div>
            </div>
          </div>
          <${FindCarButton} ctx=${ctx} />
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
          >Ma voiture est garée à ma position</${Btn}>
          ${!ctx.pos && !['denied', 'unavailable', 'error'].includes(ctx.posStatus) ? html`<p class="muted small">En attente de votre position…</p>` : null}
        </${Card}>`}

    ${installCard ? html`<${InstallCard} ctx=${ctx} />` : null}
    ${!installCard && (!pk || pk.quality || pk.deferredAt) ? html`<${PushCard} ctx=${ctx} place="home" />` : null}
    ${founderNew ? null : html`<${InviteCard} ctx=${ctx} />`}

    ${view.nearby && (view.nearby.searchers || view.nearby.departures)
      ? html`<p class="muted center small">
          ${pluralize(view.nearby.searchers, 'conducteur cherche', 'conducteurs cherchent')} · ${pluralize(view.nearby.departures, 'départ annoncé', 'départs annoncés')} à moins de 2 km
        </p>`
      : null}
    <p class="safety">Au volant : réglages à l'arrêt, jamais en double file. Les propositions arrivent avec un son.</p>
    <p class="center small"><button type="button" class="link-btn" onClick=${() => go('feedback')}>💬 Une idée ? Un problème ? Donnez-nous votre avis</button></p>
    <${DonateLink} ctx=${ctx} />
  </div>`;
}
