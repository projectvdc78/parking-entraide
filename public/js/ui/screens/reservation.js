// §17 à §28 — échange en cours, côté donneur et côté conducteur qui arrive.
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Banner, Card, Modal, Swatch, Stepper, Plate } from '../components.js';
import { COLOR_SWATCH, clockText, minutesText, distanceText } from '../../core/format.js';
import { distanceM } from '../../core/geo.js';
import { RULES } from '../../core/rules.js';
import { NavPanel } from '../navigation.js';
import { RatingBadge } from '../trust.js';
import { FounderBadge } from '../founder.js';

function VehicleToSpot({ vehicle, pseudo, reliabilityLabel, rating, founder }) {
  return html`<div class="spot-vehicle">
    <${Swatch} color=${COLOR_SWATCH[vehicle?.color] || '#94a3b8'} />
    <div>
      <div class="muted small">À reconnaître</div>
      <b class="vehicle-label">${vehicle?.label || 'Véhicule'}</b>
      ${vehicle?.plateHint ? html`<div class="plate-line"><span class="muted small">Plaque</span> <${Plate} plate=${vehicle.plateHint} /></div>` : null}
      <div class="muted small">${pseudo} · fiabilité ${reliabilityLabel.toLowerCase()}</div>
      <${RatingBadge} rating=${rating} />
      <${FounderBadge} n=${founder} />
    </div>
  </div>`;
}

/** Signaler l'autre conducteur pendant l'échange (absent, agressif, véhicule différent…). */
function FlagLink({ ctx, r }) {
  return html`<button type="button" class="link-btn flag-link" onClick=${() => ctx.setModal({ type: 'flag', data: { resId: r.id, pseudo: r.other.pseudo } })}>
    Signaler un problème avec ${r.other.pseudo}
  </button>`;
}

function SimControls({ ctx }) {
  if (ctx.position.mode !== 'sim') return null;
  const s = ctx.position.speed;
  const set = (v) => {
    ctx.position.setSpeed(v);
    ctx.setUi({});
  };
  return html`<div class="sim-controls">
    <span class="muted small">Trajet simulé :</span>
    <button class=${`btn btn-sm ${s === 0 ? 'btn-primary' : 'btn-ghost'}`} onClick=${() => set(0)}>Arrêt</button>
    <button class=${`btn btn-sm ${s === 1 ? 'btn-primary' : 'btn-ghost'}`} onClick=${() => set(1)}>Normal</button>
    <button class=${`btn btn-sm ${s === 4 ? 'btn-primary' : 'btn-ghost'}`} onClick=${() => set(4)}>Rapide</button>
  </div>`;
}

function CantParkSheet({ ctx, onClose }) {
  const [reason, setReason] = useState(null);
  const send = async (r, sizeHint) => {
    const res = await ctx.act('cantPark', { reason: r, sizeHint });
    onClose();
    return res;
  };
  return html`<${Modal} onClose=${onClose}>
    <h2>Je ne peux pas me garer</h2>
    ${reason === 'too_short'
      ? html`<p>Votre véhicule est…</p>
          <div class="stack">
            <${Btn} kind="ghost" onClick=${() => send('too_short', 'bit')}>Un peu trop grand</${Btn}>
            <${Btn} kind="ghost" onClick=${() => send('too_short', 'much')}>Beaucoup trop grand</${Btn}>
            <${Btn} kind="ghost" onClick=${() => send('too_short', 'unknown')}>Je ne sais pas</${Btn}>
          </div>`
      : html`<p class="muted">Sans malus si le GPS confirme que vous êtes sur place.</p>
          <div class="stack">
            <${Btn} kind="ghost" onClick=${() => setReason('too_short')}>Place trop courte</${Btn}>
            <${Btn} kind="ghost" onClick=${() => send('access')}>Accès impossible / trop étroit</${Btn}>
            <${Btn} kind="ghost" onClick=${() => send('other')}>Autre problème</${Btn}>
          </div>`}
    <${Btn} kind="ghost" onClick=${onClose}>Retour</${Btn}>
  </${Modal}>`;
}

function SeekerView({ ctx, r }) {
  const [sheet, setSheet] = useState(null);
  const g = r.giverStatus;
  const lateLeft = Math.max(0, Math.ceil((r.toleranceUntil - ctx.now()) / 1000));
  return html`<div class="reservation">
    <div class="res-head">
      <span class="res-tag">Place trouvée</span>
      <span class="muted small">Arrivée prévue ${clockText(r.expectedAt)} · tolérance jusqu'à ${clockText(r.toleranceUntil)}</span>
    </div>
    ${ctx.nav && !r.myConfirmed ? html`<${NavPanel} nav=${ctx.nav} />` : null}
    <${VehicleToSpot} vehicle=${r.other.vehicle} pseudo=${r.other.pseudo} reliabilityLabel=${r.other.reliabilityLabel} rating=${r.other.rating} founder=${r.other.founder} />
    <div class=${`giver-status gs-${g.code}`}>
      <span class="gs-dot" aria-hidden="true"></span><b>${g.text}</b>
    </div>
    ${ctx.nav?.progress?.next && !ctx.nav.arrived && !r.seeker.arrived && !r.myConfirmed
      ? null // le guidage affiche déjà la distance et le temps par la route : pas deux chiffres différents
      : html`<div class="eta-line">Vous : <b>${r.seeker.arrived ? 'à proximité de la place' : `environ ${minutesText(r.seeker.etaMin)}`}</b>${r.seeker.distM != null && !r.seeker.arrived ? html` <span class="muted">(${distanceText(r.seeker.distM)})</span>` : null}</div>`}

    ${r.lateWarning
      ? html`<${Banner} tone="danger" icon="!">Vous avez du retard. L'échange risque d'être annulé si vous n'arrivez pas dans les ${Math.ceil(lateLeft / 60)} prochaines minutes.</${Banner}>`
      : null}
    ${r.dontBlock
      ? html`<${Banner} tone="warn" icon="↻">${r.other.pseudo} n'est pas encore prêt. Ne bloquez pas la rue : continuez et refaites un tour si nécessaire. L'échange reste actif.</${Banner}>`
      : null}
    ${r.otherConfirmed && !r.myConfirmed ? html`<${Banner} tone="success" icon="✓">${r.other.pseudo} confirme « Place transmise ». Garez-vous puis confirmez.</${Banner}>` : null}
    ${r.other.position?.approx ? html`<p class="muted small">Position de ${r.other.pseudo} approximative tant qu'il n'est pas près de sa voiture (confidentialité).</p>` : null}

    ${r.myConfirmed
      ? html`<${Banner} tone="info" icon="…">En attente de la confirmation de ${r.other.pseudo} (« Place transmise »). Sans réponse, la transmission sera validée automatiquement dans ${RULES.singleConfirmCloseMin} min.</${Banner}>`
      : html`<${Btn} big kind="search" disabled=${!r.nearSpot && !r.seeker.arrived} busy=${ctx.busy === 'confirmTransmission'} onClick=${() => ctx.act('confirmTransmission')}>
          Je suis garé
        </${Btn}>`}
    ${!r.nearSpot && !r.seeker.arrived && !r.myConfirmed ? html`<p class="muted small center">Disponible quand le GPS vous détecte à proximité de la place.</p>` : null}
    <div class="row">
      <${Btn} kind="ghost" onClick=${() => setSheet('cant')}>Je ne peux pas me garer</${Btn}>
      <${Btn} kind="ghost" onClick=${() => setSheet('cancel')}>Annuler l'échange</${Btn}>
    </div>
    <${FlagLink} ctx=${ctx} r=${r} />
    <${SimControls} ctx=${ctx} />
    ${sheet === 'cant' ? html`<${CantParkSheet} ctx=${ctx} onClose=${() => setSheet(null)} />` : null}
    ${sheet === 'cancel'
      ? html`<${Modal} onClose=${() => setSheet(null)}>
          <h2>Annuler l'échange ?</h2>
          <p>${r.other.pseudo} vous attend peut-être. Une annulation très rapide n'a pas d'impact ; une annulation tardive fait baisser votre fiabilité.</p>
          <div class="row">
            <${Btn} kind="ghost" onClick=${() => setSheet(null)}>Garder</${Btn}>
            <${Btn} kind="danger" onClick=${() => (setSheet(null), ctx.act('cancelReservation'))}>Annuler</${Btn}>
          </div>
        </${Modal}>`
      : null}
  </div>`;
}

function GiverView({ ctx, r }) {
  const [sheet, setSheet] = useState(null);
  const [custom, setCustom] = useState(4);
  // Même règle que le serveur (§20) : le bouton « prêt » attend que le GPS vous place près de la voiture.
  const carDist = ctx.pos ? distanceM(ctx.pos, r.spot) : null;
  const farFromCar = carDist != null && carDist > RULES.giverPreciseWithinM + Math.min(ctx.pos.acc || 0, RULES.maxAccuracyBonusM);
  return html`<div class="reservation">
    <div class="res-head">
      <span class="res-tag green">${`${r.other.pseudo} vient prendre votre place`}</span>
      <span class="muted small">Arrivée prévue ${clockText(r.expectedAt)}</span>
    </div>
    <${VehicleToSpot} vehicle=${r.other.vehicle} pseudo=${r.other.pseudo} reliabilityLabel=${r.other.reliabilityLabel} rating=${r.other.rating} founder=${r.other.founder} />
    <div class=${`giver-status ${r.seeker.arrived ? 'gs-pret' : 'gs-rejoint'}`}><span class="gs-dot" aria-hidden="true"></span><b>${r.seeker.text}</b></div>

    ${r.giverReminder && !r.giverReady
      ? html`<${Banner} tone="warn" icon="⏱">Votre conducteur arrive dans environ ${minutesText(r.seeker.etaMin)}. Pensez à rejoindre votre voiture.</${Banner}>`
      : null}
    ${r.seeker.arrived && !r.myConfirmed ? html`<${Banner} tone="success" icon="📍">${r.other.pseudo} est à proximité : vérifiez que c'est bien la ${r.other.vehicle?.label || 'bonne voiture'}${r.other.vehicle?.plateHint ? ` (plaque ${r.other.vehicle.plateHint})` : ''}.</${Banner}>` : null}
    ${r.otherConfirmed && !r.myConfirmed ? html`<${Banner} tone="success" icon="✓">${r.other.pseudo} confirme « Je suis garé ».</${Banner}>` : null}

    ${!r.giverReady
      ? html`<${Btn} big kind="give" disabled=${farFromCar} busy=${ctx.busy === 'giverReady'} onClick=${() => ctx.act('giverReady')}>Je suis dans ma voiture et prêt à partir</${Btn}>
          ${farFromCar ? html`<p class="muted small center">Rejoignez d'abord votre voiture (encore ${distanceText(carDist)}).</p>` : null}`
      : html`<p class="ready-ok">✓ Vous êtes prêt : ${r.other.pseudo} le voit sur son écran.</p>`}
    ${r.myConfirmed
      ? html`<${Banner} tone="info" icon="…">En attente de la confirmation de ${r.other.pseudo} (« Je suis garé »). Vous pouvez reprendre la route : la transmission sera validée automatiquement dans ${RULES.singleConfirmCloseMin} min.</${Banner}>`
      : html`<${Btn} big kind="primary" disabled=${!r.seeker.arrived} busy=${ctx.busy === 'confirmTransmission'} onClick=${() => ctx.act('confirmTransmission')}>Place transmise</${Btn}>`}
    ${!r.seeker.arrived ? html`<p class="muted small center">« Place transmise » sera disponible quand ${r.other.pseudo} sera à proximité.</p>` : null}
    ${r.noPoints && !r.myConfirmed ? html`<${Banner} tone="info" icon="★">${`Cet échange ne rapportera pas de points : ${r.noPoints}. Merci de continuer à aider !`}</${Banner}>` : null}
    <div class="row">
      <${Btn} kind="ghost" onClick=${() => setSheet('leave')}>Je dois partir</${Btn}>
    </div>
    <${FlagLink} ctx=${ctx} r=${r} />
    <${SimControls} ctx=${ctx} />

    ${r.latePrompt
      ? html`<${Modal} tone="highlight">
          <h2>Votre conducteur a ${Math.max(1, Math.round(r.lateMin))} min de retard</h2>
          <p>Voulez-vous continuer à l'attendre ?</p>
          ${sheet === 'wait'
            ? html`<div class="stack">
                ${r.waitOptions.map((m) => html`<${Btn} kind="give" onClick=${() => (setSheet(null), ctx.act('giverWaitMore', { minutes: m }))}>+${m} min</${Btn}>`)}
                <div class="row">
                  <${Stepper} value=${custom} min=${1} max=${30} step=${1} unit="min" onChange=${setCustom} />
                  <${Btn} kind="give" onClick=${() => (setSheet(null), ctx.act('giverWaitMore', { minutes: custom }))}>Valider</${Btn}>
                </div>
              </div>`
            : html`<div class="stack">
                <${Btn} big kind="give" onClick=${() => setSheet('wait')}>Oui, j'attends encore</${Btn}>
                <${Btn} big kind="danger" onClick=${() => ctx.act('giverStopWaiting')}>Non, chercher un autre conducteur</${Btn}>
              </div>`}
        </${Modal}>`
      : null}
    ${sheet === 'leave'
      ? html`<${Modal} onClose=${() => setSheet(null)}>
          <h2>Vous devez partir ?</h2>
          <p>${r.other.pseudo} est en route. Partir maintenant peut faire baisser votre fiabilité (sauf annulation très rapide). La place deviendra un simple signalement.</p>
          <div class="stack">
            <${Btn} kind="danger" onClick=${() => (setSheet(null), ctx.act('giverCancel', { leave: true }))}>Je pars sans attendre</${Btn}>
            <${Btn} kind="ghost" onClick=${() => (setSheet(null), ctx.act('giverCancel', { leave: false }))}>J'annule mon départ (je reste garé)</${Btn}>
            <${Btn} kind="ghost" onClick=${() => setSheet(null)}>Retour</${Btn}>
          </div>
        </${Modal}>`
      : null}
  </div>`;
}

export function Reservation({ ctx }) {
  const r = ctx.view.reservation;
  return r.role === 'seeker' ? html`<${SeekerView} ctx=${ctx} r=${r} />` : html`<${GiverView} ctx=${ctx} r=${r} />`;
}
