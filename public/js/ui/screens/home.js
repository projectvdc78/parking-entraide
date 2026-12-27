// Accueil : les trois actions principales (§2), la place actuelle (§6) et le rappel (§11).
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Card, Banner } from '../components.js';
import { AddressLine } from '../place-picker.js';
import { donationUrl } from '../donate.js';
import { SPACE_OPTIONS } from '../options.js';
import { whenText, pluralize } from '../../core/format.js';
import { COMFORT_LABELS } from '../../core/rules.js';
import { LocationNotice } from '../location-notice.js';
import { PushCard } from '../push-card.js';
import { share } from '../referral.js';
import { InstallCard, useInstallState, shouldShowInstallCard } from '../install.js';
import { RateCard, SuspendedBanner, WarningBanner } from '../trust.js';
import { FounderWelcome, founderWelcomePending } from '../founder.js';
import { SearchEndedBanner, searchEndedPending } from '../no-result.js';
import { WatchBanner, watchPending, ParkingTools, WalkToCar, BESIDE_M } from './extras.js';
import { distanceM } from '../../core/geo.js';

const REMINDER_KEY = 'pe-reminder-dismissed';
const ACCOUNT_KEY = 'pe-account-later';

/** « Vous êtes garé ? Comment est l'espace autour de votre voiture ? » */
export function QualityPrompt({ ctx, compact = false, onDone }) {
  const send = async (quality) => {
    const r = await ctx.act('qualifyParking', { quality });
    if (r.ok && onDone) onDone();
  };
  return html`<${Card} tone="highlight">
    <p class="q-title">Vous êtes garé ? Comment est l'espace autour de votre voiture ?</p>
    <div class=${`q-grid${compact ? '' : ' q-three'}`}>
      ${SPACE_OPTIONS.map((o) => html`<button type="button" class="chip" title=${o.hint} onClick=${() => send(o.value)}><span class="chip-label">${o.label}</span></button>`)}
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
  const founderNew = !toRate && !ctx.modal && founderWelcomePending(view.me);
  const watchesOn = (view.me.watches || []).filter((w) => w.on).length;
  const invite = ctx.backend.mode === 'online' ? view.me.referral : null;
  const donation = donationUrl(ctx.config);
  const beside = !!pk && !!ctx.pos && distanceM(ctx.pos, pk) < BESIDE_M;
  const askSpace = !!pk && ((!pk.quality && !pk.deferredAt) || requal);

  // Un seul message à la fois, du plus urgent au moins urgent : les boutons restent toujours visibles.
  let notice = null;
  if (view.me.warning) notice = html`<${WarningBanner} ctx=${ctx} />`;
  else if (watchPending(view)) notice = html`<${WatchBanner} ctx=${ctx} onClose=${() => force((x) => x + 1)} />`;
  else if (searchEndedPending(view)) notice = html`<${SearchEndedBanner} ctx=${ctx} onClose=${() => force((x) => x + 1)} />`;
  else if (askSpace) notice = html`<${QualityPrompt} ctx=${ctx} compact=${requal} onDone=${() => setRequal(false)} />`;
  else if (toRate) notice = html`<${RateCard} key=${toRate.resId} ctx=${ctx} item=${toRate} onStart=${() => setRated(toRate)} onDone=${() => setRated(null)} />`;
  else if (showReminder)
    notice = html`<${Banner} tone="info" icon="⏱">
      <b>Vous allez bientôt reprendre votre voiture ?</b> Annoncez votre départ quelques minutes avant.
      <div class="row">
        <${Btn} kind="give" onClick=${() => go('give-form')}>Annoncer</${Btn}>
        <${Btn} kind="ghost" onClick=${() => (localStorage.setItem(REMINDER_KEY, String(Date.now())), force((x) => x + 1))}>Plus tard</${Btn}>
      </div>
    </${Banner}>`;
  else if (installCard) notice = html`<${InstallCard} ctx=${ctx} />`;
  else if (view.me.account === 'device' && view.me.points > 0 && Date.now() - Number(localStorage.getItem(ACCOUNT_KEY) || 0) > 7 * 86400000)
    notice = html`<${Banner} tone="info" icon="🔒">
      <b>Gardez vos points</b> si vous changez de téléphone : créez votre compte.
      <div class="row">
        <${Btn} kind="primary" onClick=${() => ctx.setUi({ overlay: 'profile', openAccount: true })}>Créer mon compte</${Btn}>
        <${Btn} kind="ghost" onClick=${() => (localStorage.setItem(ACCOUNT_KEY, String(Date.now())), force((x) => x + 1))}>Plus tard</${Btn}>
      </div>
    </${Banner}>`;
  else notice = html`<${PushCard} ctx=${ctx} place="home" />`;

  return html`<div class="home">
    <${LocationNotice} ctx=${ctx} />
    <${SuspendedBanner} ctx=${ctx} />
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
    ${notice}
    ${askSpace
      ? null
      : pk
        ? html`<div class="parking">
            <span class="parking-icon" aria-hidden="true">🚗</span>
            <div class="parking-text">
              <b>${pk.vehicle?.label || 'Ma voiture'}</b>
              <div class="parking-addr"><${AddressLine} p=${pk} /></div>
              <div class="muted small">Garée depuis ${whenText(pk.since, ctx.now())}${pk.quality ? ` · espace ${COMFORT_LABELS[pk.quality].toLowerCase()}` : ''}${beside ? ' · juste à côté de vous' : ''}</div>
            </div>
          </div>
          <${ParkingTools} ctx=${ctx} onSpace=${() => setRequal(true)} />`
        : html`<${Btn} kind="ghost" class="btn-wide park-here" disabled=${!ctx.pos} onClick=${() => ctx.pos && ctx.act('setParking', { lat: ctx.pos.lat, lng: ctx.pos.lng })}>Ma voiture est garée à ma position</${Btn}>`}
    <div class="home-links">
      <${Tile} icon="🔔" label="Alertes" badge=${watchesOn || null} title=${watchesOn ? pluralize(watchesOn, 'alerte active', 'alertes actives') : null} onClick=${() => go('alert-form')} />
      <${Tile} icon="🏆" label="Classement" onClick=${() => go('leaderboard')} />
      ${invite?.code ? html`<${Tile} icon="🎁" label="Inviter" onClick=${() => share(ctx, invite.code)} />` : null}
      <${Tile} icon="💬" label="Votre avis" onClick=${() => go('feedback')} />
      ${donation ? html`<a class="home-link" href=${donation} target="_blank" rel="noopener"><span class="home-link-icon" aria-hidden="true">♥</span><b>Soutenir</b></a>` : null}
    </div>
    <p class="home-foot">
      ${view.nearby && (view.nearby.searchers || view.nearby.departures)
        ? html`${pluralize(view.nearby.searchers, 'conducteur cherche', 'conducteurs cherchent')} · ${pluralize(view.nearby.departures, 'départ annoncé', 'départs annoncés')} à moins de 2 km`
        : "Au volant : réglages à l'arrêt, jamais en double file."}
    </p>
    ${founderNew && !view.me.warning ? html`<${FounderWelcome} ctx=${ctx} onClose=${() => (force((x) => x + 1), ctx.setUi({}))} />` : null}
  </div>`;
}

const Tile = ({ icon, label, badge, title, onClick }) => html`<button type="button" class="home-link" aria-label=${title ? `${label} : ${title}` : undefined} onClick=${onClick}>
  <span class="home-link-icon" aria-hidden="true">${icon}${badge ? html`<span class="tool-badge">${badge}</span>` : null}</span><b>${label}</b>
</button>`;
