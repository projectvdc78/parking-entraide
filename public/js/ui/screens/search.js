// §8 / §9 / §15 — rechercher une place, attendre, recevoir une proposition.
import { html, useEffect, useRef, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Field, Section, Banner, Countdown, Card } from '../components.js';
import { LocationNotice } from '../location-notice.js';
import { COMFORT_OPTIONS, DISTANCE_OPTIONS, comfortChoice } from '../options.js';
import { searchAddress } from '../../services/geocode.js';
import { distanceText, minutesText, clockText, meters, pluralize } from '../../core/format.js';
import { distanceM, destinationPoint } from '../../core/geo.js';
import { RULES, COMFORT_LABELS } from '../../core/rules.js';
import { NavPanel } from '../navigation.js';
import { RatingBadge } from '../trust.js';

function DestinationPicker({ ctx, draft, setDraft }) {
  const [q, setQ] = useState(draft.dest?.label || '');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);

  const onInput = (e) => {
    const v = e.target.value;
    setQ(v);
    clearTimeout(timer.current);
    if (v.trim().length < 3) return setResults([]);
    timer.current = setTimeout(async () => {
      setLoading(true);
      const r = await searchAddress(v, { near: ctx.pos, providers: ctx.config.geocoders });
      setLoading(false);
      setResults(r);
    }, 350);
  };
  const choose = (d) => {
    setDraft({ ...draft, dest: d });
    setQ(d.label);
    setResults([]);
  };
  return html`<div>
    <${Field} label="Où allez-vous ?">
      <input class="input" value=${q} placeholder="Adresse, lieu…" autocomplete="off" onInput=${onInput} />
    </${Field}>
    ${loading ? html`<p class="muted small">Recherche…</p>` : null}
    ${results.length
      ? html`<div class="list suggestions">
          ${results.map((r) => html`<button type="button" class="list-item" onClick=${() => choose(r)}><b>${r.label}</b><span class="li-sub">${r.sub}</span></button>`)}
        </div>`
      : null}
    <div class="row">
      <${Btn}
        kind="ghost"
        onClick=${() =>
          ctx.setUi({
            pick: {
              label: 'Touchez votre destination sur la carte',
              onPick: (p) => {
                choose({ ...p, label: 'Point choisi sur la carte' });
                ctx.setUi({ pick: null });
              },
            },
          })}
      >Toucher la carte</${Btn}>
      <${Btn} kind="ghost" disabled=${!ctx.pos} onClick=${() => ctx.pos && choose({ lat: ctx.pos.lat, lng: ctx.pos.lng, label: 'Ma position actuelle' })}>Ici</${Btn}>
    </div>
    ${draft.dest && q !== draft.dest.label ? html`<p class="chosen">Destination retenue : <b>${draft.dest.label}</b></p>` : null}
  </div>`;
}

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
    await ctx.act('startSearch', {
      vehicleId: draft.vehicleId,
      dest: draft.dest,
      maxDistM: draft.maxDistM,
      comfort: draft.comfort,
      pos,
    });
  };

  return html`<div class="form">
    <${LocationNotice} ctx=${ctx} />
    <${Section} title="Je cherche une place">
      <${DestinationPicker} ctx=${ctx} draft=${draft} setDraft=${setDraft} />
    </${Section}>
    ${view.vehicles.length > 1
      ? html`<${Section} title="Avec quel véhicule ?">
          <${Chips}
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
    <${Section} title="Distance maximale entre la place et la destination">
      <${Chips} options=${DISTANCE_OPTIONS} value=${draft.maxDistM} onChange=${(m) => setDraft({ ...draft, maxDistM: m })} columns=${4} label="Distance" />
    </${Section}>
    <${Section} title="Votre marge pour vous garer">
      <${Chips} options=${COMFORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} value=${draft.comfort} onChange=${(c) => setDraft({ ...draft, comfort: c })} columns=${2} label="Marge" />
      <p class="hint-box">${vehicle.label} : ${meters(vehicle.lengthCm)} + ${margin} cm = besoin estimé de <b>${meters(vehicle.lengthCm + margin)}</b></p>
    </${Section}>
    <div class="sticky-actions">
      <${Btn} big kind="search" disabled=${!draft.dest} busy=${ctx.busy === 'startSearch'} onClick=${start}>Lancer la recherche</${Btn}>
      <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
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
  return html`<div class="searching">
    ${guiding
      ? html`<div class="nav-report">
          <div class="report-tag">PLACE SIGNALÉE – DISPONIBILITÉ NON GARANTIE</div>
          <${NavPanel} nav=${ctx.nav} onStop=${() => ctx.setUi({ nav: null })} />
          <p class="muted small">Votre recherche continue : si une place réservée se libère, elle s'affichera aussitôt.</p>
        </div>`
      : null}
    <div class="status-line">
      <span class="pulse" aria-hidden="true"></span>
      <div>
        <b>Recherche en cours…</b>
        <div class="muted small">depuis ${waited} min · ${s.dest.label || 'destination choisie'}</div>
      </div>
    </div>
    <${Card}>
      <div class="facts">
        <span>Rayon <b>${distanceText(s.maxDistM)}</b></span>
        <span>Marge <b>${COMFORT_LABELS[s.comfort]}</b></span>
        <span>Besoin <b>${meters(s.needCm)}</b></span>
      </div>
      <p class="muted small">
        ${s.departuresNearby
          ? `${pluralize(s.departuresNearby, 'départ annoncé', 'départs annoncés')} près de votre destination. Vous serez averti dès qu'une place compatible vous est attribuée.`
          : "Aucun départ annoncé pour l'instant près de votre destination. Nous vous prévenons dès qu'une place compatible se libère."}
      </p>
      <p class="muted small">Le cercle pointillé montre jusqu'où une place peut vous être proposée s'il y a peu de candidats.</p>
    </${Card}>
    ${view.reports.length
      ? html`<${Section} title="Places signalées près de la destination">${view.reports.slice(0, 5).map((r) => html`<${ReportItem} ctx=${ctx} r=${r} key=${r.id} />`)}</${Section}>`
      : null}
    <${Btn} kind="ghost" busy=${ctx.busy === 'cancelSearch'} onClick=${() => ctx.act('cancelSearch')}>Arrêter la recherche</${Btn}>
    <p class="safety">Ne manipulez pas le téléphone en conduisant : une alerte sonore vous prévient.</p>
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
        <p class="muted small">Sans réponse de sa part, la réservation sera confirmée automatiquement.</p>
      </${Card}>
    </div>`;
  }
  const delayText = p.mode === 'delay' && p.readyBy > ctx.now() + 60000 ? `Libération prévue au plus tard vers ${clockText(p.readyBy)}` : 'Le conducteur part maintenant';
  return html`<div class="proposal">
    <div class="proposal-card" role="alertdialog" aria-label="Proposition de place">
      <div class="proposal-title">Une place compatible va se libérer</div>
      <div class="proposal-big">À ${distanceText(p.distDestM)} de votre destination</div>
      <div class="proposal-big">Vous pouvez y arriver dans environ ${minutesText(p.etaMin)}</div>
      <div class="muted">${delayText}</div>
      ${p.giverRating ? html`<div class="small">Conducteur qui part : <${RatingBadge} rating=${p.giverRating} /></div>` : null}
      ${ctx.nav?.route ? html`<div class="muted small">Itinéraire sur la carte : ${distanceText(ctx.nav.route.distanceM)} par la route</div>` : null}
      ${p.outOfRadius
        ? html`<${Banner} tone="info" icon="↔">Vous aviez demandé ${distanceText(p.maxDistM)}. Voulez-vous quand même la voir ?</${Banner}>`
        : null}
      <${Countdown} until=${p.expiresAt} from=${p.expiresAt - RULES.offerTimeoutS * 1000} now=${ctx.now} label="Temps pour répondre" />
      <${Btn} big kind="search" busy=${ctx.busy === 'respondOffer'} onClick=${() => ctx.act('respondOffer', { offerId: p.offerId, accept: true })}>Je veux cette place</${Btn}>
      <${Btn} kind="ghost" onClick=${() => ctx.act('respondOffer', { offerId: p.offerId, accept: false })}>Non merci</${Btn}>
    </div>
  </div>`;
}
