// §8 / §9 / §15 — rechercher une place, attendre, recevoir une proposition.
import { html, useEffect, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Section, Banner, Countdown, Card } from '../components.js';
import { LocationNotice } from '../location-notice.js';
import { COMFORT_OPTIONS, DISTANCE_OPTIONS, comfortChoice } from '../options.js';
import { PlacePicker } from '../place-picker.js';
import { distanceText, minutesText, clockText, meters, pluralize } from '../../core/format.js';
import { distanceM, destinationPoint } from '../../core/geo.js';
import { RULES, COMFORT_LABELS } from '../../core/rules.js';
import { ExternalNav } from '../navigation.js';
import { SpotKind } from '../spot-kind.js';
import { WantsFields, loadWants, saveWants } from '../wants.js';
import { RatingBadge } from '../trust.js';
import { NoResultAlert, dismissSearchEnded } from '../no-result.js';

export function SearchForm({ ctx }) {
  const { view, ui, setUi, go } = ctx;
  const defVehicle = view.vehicles.find((v) => v.id === view.me.defaultVehicleId) || view.vehicles[0];
  const draft = ui.draft || { dest: null, maxDistM: 400, vehicleId: defVehicle.id, comfort: comfortChoice(defVehicle.comfort) };
  const setDraft = (d) => setUi({ draft: d });
  useEffect(() => {
    if (!ui.draft) setDraft(draft);
  }, []);
  const vehicle = view.vehicles.find((v) => v.id === draft.vehicleId) || defVehicle;
  const margin = RULES.comfortMarginCm[draft.comfort];

  const wants = draft.wants || loadWants(view.me.id);

  const start = async () => {
    let pos = ctx.pos;
    if (!pos) return ctx.toast('Position inconnue : activez la localisation ou la position simulée (profil).', 'warn');
    // En simulation, on vous place à 1,2 km de la destination pour rendre le trajet réaliste
    if (pos.sim && distanceM(pos, draft.dest) < 600) {
      const p = destinationPoint(draft.dest, 1200, Math.random() * 360);
      ctx.position.setSimPosition(p);
      pos = { ...p, acc: 5, sim: true };
      ctx.toast('Position simulée placée à 1,2 km de votre destination.', 'info');
    }
    dismissSearchEnded(view); // nouvelle recherche : l'ancienne n'a plus à être rappelée
    saveWants(view.me.id, wants);
    await ctx.act('startSearch', {
      wants,
      vehicleId: draft.vehicleId,
      dest: draft.dest,
      maxDistM: draft.maxDistM,
      comfort: draft.comfort,
      pos: { lat: pos.lat, lng: pos.lng, acc: pos.acc, sim: pos.sim },
    });
  };

  return html`<div class="form">
    <${LocationNotice} ctx=${ctx} />
    <${Section} title="Où allez-vous ?">
      <${PlacePicker}
        ctx=${ctx}
        placeholder="Adresse, gare, magasin…"
        pickTitle="Où allez-vous ?"
        value=${draft.dest}
        onChange=${(d) => setUi((u) => ({ draft: { ...(u.draft || draft), dest: d } }))}
      />
    </${Section}>
    ${view.vehicles.length > 1
      ? html`<${Section} title="Avec quel véhicule ?">
          <${Chips}
            columns=${2}
            options=${view.vehicles.map((v) => ({ value: v.id, label: v.label }))}
            value=${draft.vehicleId}
            onChange=${(id) => {
              const v = view.vehicles.find((x) => x.id === id);
              setDraft({ ...draft, vehicleId: id, comfort: comfortChoice(v.comfort) });
            }}
            label="Véhicule"
          />
        </${Section}>`
      : null}
    <${Section} title="Place à moins de…">
      <${Chips} options=${DISTANCE_OPTIONS} value=${draft.maxDistM} onChange=${(m) => setDraft({ ...draft, maxDistM: m })} columns=${4} label="Distance" />
    </${Section}>
    <${Section} title="Votre marge pour vous garer">
      <${Chips} options=${COMFORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} value=${draft.comfort} onChange=${(c) => setDraft({ ...draft, comfort: c })} columns=${2} label="Marge" />
      <p class="muted small hint-line">${vehicle.label} : ${meters(vehicle.lengthCm)} + ${margin} cm = <b>${meters(vehicle.lengthCm + margin)}</b></p>
    </${Section}>
    <${Section} title="Quelles places ?">
      <${WantsFields} value=${wants} onChange=${(w) => setDraft({ ...draft, wants: w })} />
    </${Section}>
    <div class="sticky-actions duo">
      <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
      <${Btn} big kind="search" disabled=${!draft.dest} busy=${ctx.busy === 'startSearch'} onClick=${start}>Lancer la recherche</${Btn}>
    </div>
  </div>`;
}

function ReportItem({ ctx, r }) {
  return html`<div class="report-item">
    <div>
      <div class="report-tag">PLACE SIGNALÉE – DISPONIBILITÉ NON GARANTIE</div>
      <div class="muted small">
        à ${distanceText(r.distM)} · ${r.origin === 'giver_left' ? 'laissée par un conducteur' : 'vue par un passant'} · expire vers ${clockText(r.expiresAt)}
        ${r.compatible === false ? html` · <b>probablement trop petite</b>` : ''}
      </div>
      <${SpotKind} spot=${r} />
    </div>
    ${r.mine
      ? html`<span class="muted small">Votre signalement</span>`
      : html`<div class="row nowrap">
          ${ctx.ui.nav?.id === r.id
            ? html`<span class="muted small">Guidage en cours</span>`
            : html`<button class="btn btn-primary btn-sm" onClick=${() => (ctx.setUi({ nav: { id: r.id } }), ctx.panelTop?.())}>Y aller</button>`}
          <button class="btn btn-ghost btn-sm" disabled=${r.thanked} onClick=${() => ctx.act('thankReport', { spotId: r.id })}>${r.thanked ? 'Merci ✓' : '👍 Merci'}</button>
          <button class="btn btn-ghost btn-sm" disabled=${r.flagged} onClick=${() => ctx.act('flagReport', { spotId: r.id, kind: 'gone' }, { okToast: 'Merci, signalement mis à jour.' })}>Déjà prise</button>
          <button class="btn btn-ghost btn-sm" disabled=${r.flagged} onClick=${() => ctx.act('flagReport', { spotId: r.id, kind: 'fake' }, { okToast: 'Merci, signalement contesté.' })}>Introuvable</button>
        </div>`}
  </div>`;
}

export function Searching({ ctx }) {
  const { view } = ctx;
  const s = view.search;
  const waited = Math.max(0, Math.round((ctx.now() - s.createdAt) / 60000));
  const guiding = ctx.nav?.target.kind === 'report';
  const noResult = !s.departuresNearby && !view.reports.length;
  return html`<div class="searching">
    ${guiding
      ? html`<div class="nav-report">
          <div class="report-tag">PLACE SIGNALÉE – DISPONIBILITÉ NON GARANTIE</div>
          <p class="muted small">Votre recherche continue : si un conducteur vous propose sa place, elle s'affichera aussitôt.</p>
          <div class="row"><${ExternalNav} target=${ctx.nav.target} mode=${ctx.nav.mode} /><${Btn} kind="ghost" onClick=${() => ctx.setUi({ nav: null })}>Arrêter le guidage</${Btn}></div>
        </div>`
      : null}
    <div class="status-line">
      <span class="pulse" aria-hidden="true"></span>
      <div>
        <b>Recherche en cours…</b>
        <div class="muted small">depuis ${waited} min · ${s.dest.label || 'destination choisie'}</div>
      </div>
    </div>
    <div class="search-facts">
      <div class="facts">
        <span>Rayon <b>${distanceText(s.maxDistM)}</b></span>
        <span>Marge <b>${COMFORT_LABELS[s.comfort]}</b></span>
        <span>Besoin <b>${meters(s.needCm)}</b></span>
        ${s.freeOnly ? html`<b>Gratuites seulement</b>` : null}
      </div>
      <p class="muted small">
        ${s.departuresNearby
          ? `${pluralize(s.departuresNearby, 'départ annoncé', 'départs annoncés')} près de votre destination. Vous serez averti dès qu'une place compatible vous est attribuée.`
          : "Aucun départ annoncé pour l'instant près de votre destination. Nous vous prévenons dès qu'une place compatible se libère."}
      </p>
      ${noResult ? html`<${NoResultAlert} ctx=${ctx} search=${{ dest: s.dest, radiusM: s.maxDistM, since: s.createdAt }} />` : null}
    </div>
    ${view.reports.length
      ? html`<${Section} title="Places signalées près de la destination">${view.reports.slice(0, 5).map((r) => html`<${ReportItem} ctx=${ctx} r=${r} key=${r.id} />`)}</${Section}>`
      : null}
    <div class="sticky-actions">
      <p class="muted small center">Au volant, ne touchez pas au téléphone : une alerte sonore vous prévient.</p>
      <${Btn} kind="ghost" class="btn-wide" busy=${ctx.busy === 'cancelSearch'} onClick=${() => ctx.act('cancelSearch')}>Arrêter la recherche</${Btn}>
    </div>
  </div>`;
}

export function Proposal({ ctx }) {
  const p = ctx.view.proposal;
  if (p.status === 'seeker_accepted') {
    return html`<div class="proposal">
      <${Card} tone="highlight">
        <h2>Demande envoyée</h2>
        <p>Le conducteur qui libère la place confirme votre arrivée…</p>
        <${Countdown} until=${p.giverExpiresAt} from=${p.giverExpiresAt - RULES.giverResponseTimeoutS * 1000} now=${ctx.now} label="Temps de réponse du donneur" />
        <p class="muted small">Sans réponse de sa part, l'échange sera confirmé automatiquement.</p>
      </${Card}>
    </div>`;
  }
  const delayText = p.mode === 'delay' && p.readyBy > ctx.now() + 60000 ? `Libération prévue au plus tard vers ${clockText(p.readyBy)}` : 'Le conducteur part maintenant';
  return html`<div class="proposal">
    <div class="proposal-card" role="alertdialog" aria-label="Proposition de place">
      <div class="proposal-title">Une place compatible va se libérer</div>
      <div class="proposal-big">${`À ${distanceText(p.distDestM)} de votre destination`}</div>
      <div class="proposal-big">Vous y seriez dans environ ${minutesText(p.etaMin)}</div>
      <${SpotKind} spot=${p.spot} />
      <div class="muted small">${delayText}</div>
      <div class="muted small proposal-more">
        ${ctx.nav?.route ? html`<span>Itinéraire sur la carte : ${distanceText(ctx.nav.route.distanceM)} par la route</span>` : null}
        ${p.giverRating?.avg != null ? html`<span>Conducteur qui part : <${RatingBadge} rating=${p.giverRating} /></span>` : null}
      </div>
      ${p.outOfRadius
        ? html`<${Banner} tone="info" icon="↔">Vous aviez demandé ${distanceText(p.maxDistM)}. Voulez-vous quand même la voir ?</${Banner}>`
        : null}
      <${Countdown} until=${p.expiresAt} from=${p.expiresAt - RULES.offerTimeoutS * 1000} now=${ctx.now} label="Temps pour répondre" />
      <div class="sticky-actions duo">
        <${Btn} kind="ghost" onClick=${() => ctx.act('respondOffer', { offerId: p.offerId, accept: false })}>Non merci</${Btn}>
        <${Btn} big kind="search" busy=${ctx.busy === 'respondOffer'} onClick=${() => ctx.act('respondOffer', { offerId: p.offerId, accept: true })}>Je veux cette place</${Btn}>
      </div>
    </div>
  </div>`;
}
