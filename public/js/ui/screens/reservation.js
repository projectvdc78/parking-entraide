// §17 à §28 — échange en cours, côté donneur et côté conducteur qui arrive.
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Banner, Modal, Swatch, Stepper, Plate, Tools } from '../components.js';
import { COLOR_SWATCH, clockText, minutesText, distanceText } from '../../core/format.js';
import { distanceM } from '../../core/geo.js';
import { RULES } from '../../core/rules.js';
import { ExternalNav } from '../navigation.js';
import { SpotKind } from '../spot-kind.js';
import { RatingBadge } from '../trust.js';
import { ChatSheet, MessageStrip, unreadMessages } from '../chat.js';

/** La voiture à reconnaître : couleur, modèle, plaque, en une ligne. */
function VehicleToSpot({ other }) {
  const { vehicle, pseudo, reliabilityLabel, rating } = other;
  return html`<div class="spot-vehicle" role="group" aria-label="À reconnaître">
    <${Swatch} color=${COLOR_SWATCH[vehicle?.color] || '#94a3b8'} />
    <div class="spot-text">
      <b class="vehicle-label">${vehicle?.label || 'Véhicule'}</b>
      <div class="spot-who">
        <span class="muted small">${pseudo} · fiabilité ${reliabilityLabel.toLowerCase()}${rating?.avg != null ? html` · <${RatingBadge} rating=${rating} />` : null}</span>
        ${vehicle?.plateHint ? html`<${Plate} plate=${vehicle.plateHint} />` : null}
      </div>
    </div>
  </div>`;
}

const messageTool = (ctx, r) => ({ icon: '💬', label: 'Message', badge: unreadMessages(r.chat).length || null, onClick: () => ctx.setUi({ chat: true }) });
const flag = (ctx, r) => ctx.setModal({ type: 'flag', data: { resId: r.id, pseudo: r.other.pseudo } });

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
  const here = r.nearSpot || r.seeker.arrived;
  const guided = ctx.nav?.progress?.next && !ctx.nav.arrived && !here && !r.myConfirmed; // la carte affiche déjà distance et temps
  return html`<div class="reservation">
    <${MessageStrip} ctx=${ctx} r=${r} />
    ${r.otherConfirmed && !r.myConfirmed
      ? html`<${Banner} tone="success" icon="✓">${r.other.pseudo} confirme « Place transmise ». Garez-vous puis confirmez.</${Banner}>`
      : r.dontBlock
        ? html`<${Banner} tone="warn" icon="↻">${r.other.pseudo} n'est pas encore prêt. Ne bloquez pas la rue : refaites un tour si nécessaire. L'échange reste actif.</${Banner}>`
        : r.lateWarning
          ? html`<${Banner} tone="danger" icon="!">Vous avez du retard : prévenez ${r.other.pseudo}. Sans nouvelles, l'échange risque d'être annulé dans ${Math.max(1, Math.ceil(lateLeft / 60))} min.</${Banner}>`
          : null}
    <div class="res-head">
      <div class=${`giver-status gs-${g.code}`}><span class="gs-dot" aria-hidden="true"></span><b>${g.text}</b></div>
      <div class="muted small">
        <span class="res-tag">Place trouvée</span> · arrivée prévue ${clockText(r.expectedAt)} · tolérance jusqu'à ${clockText(r.toleranceUntil)}
        ${guided ? null : html` · ${r.seeker.arrived ? 'vous êtes à proximité' : `encore ${minutesText(r.seeker.etaMin)}`}`}
      </div>
      <${SpotKind} spot=${r.spot} />
    </div>
    <${VehicleToSpot} other=${r.other} />
    ${r.myConfirmed
      ? html`<${Banner} tone="info" icon="…">En attente de la confirmation de ${r.other.pseudo} (« Place transmise »). Sans réponse, la transmission sera validée automatiquement dans ${RULES.singleConfirmCloseMin} min.</${Banner}>`
      : html`<${Btn} big kind="search" disabled=${!here} busy=${ctx.busy === 'confirmTransmission'} onClick=${() => ctx.act('confirmTransmission')}>
          <span>Je suis garé${here ? null : html`<span class="btn-sub">à toucher une fois sur la place</span>`}</span>
        </${Btn}>`}
    <${Tools}
      items=${[
        messageTool(ctx, r),
        ctx.nav && { icon: '🧭', label: 'Waze, Maps', onClick: () => setSheet('gps') },
        { icon: '⚠️', label: 'Problème', onClick: () => setSheet('problem') },
        { icon: '✕', label: 'Annuler', tone: 'danger', onClick: () => setSheet('cancel') },
      ]}
    />
    <${SimControls} ctx=${ctx} />
    ${sheet === 'gps' && ctx.nav
      ? html`<${Modal} onClose=${() => setSheet(null)}>
          <h2>Ouvrir le trajet dans…</h2>
          <${Banner} tone="warn" icon="📍">${`Dans une autre appli, ${r.other.pseudo} ne vous voit plus avancer : votre position n'est plus envoyée tant que vous n'êtes pas revenu sur Parkavoo.`}</${Banner}>
          <div class="stack"><${ExternalNav} target=${ctx.nav.target} mode=${ctx.nav.mode} big /></div>
          <p class="muted small">Revenez sur Parkavoo en arrivant pour confirmer « Je suis garé ».</p>
          <${Btn} kind="ghost" class="btn-wide" onClick=${() => setSheet(null)}>Rester dans Parkavoo</${Btn}>
        </${Modal}>`
      : null}
    ${sheet === 'problem'
      ? html`<${Modal} onClose=${() => setSheet(null)}>
          <h2>Quel est le problème ?</h2>
          <div class="stack">
            <${Btn} kind="ghost" onClick=${() => setSheet('cant')}>Je ne peux pas me garer</${Btn}>
            <${Btn} kind="ghost" onClick=${() => (setSheet(null), flag(ctx, r))}>Signaler ${r.other.pseudo}</${Btn}>
            <${Btn} kind="ghost" onClick=${() => setSheet(null)}>Retour</${Btn}>
          </div>
        </${Modal}>`
      : null}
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

/** Celui qui attend ne doit pas croire que l'autre s'est arrêté : il a peut-être seulement changé d'appli. */
function lostText(r, now) {
  const why = `La position de ${r.other.pseudo} n'est plus à jour (Waze ou Maps ouvert ?).`;
  return now < r.toleranceUntil ? `${why} Ne partez pas avant ${clockText(r.toleranceUntil)}.` : why;
}

function GiverView({ ctx, r }) {
  const [sheet, setSheet] = useState(null);
  const [custom, setCustom] = useState(4);
  // Même règle que le serveur (§20) : le bouton « prêt » attend que le GPS vous place près de la voiture.
  const carDist = ctx.pos ? distanceM(ctx.pos, r.spot) : null;
  const farFromCar = carDist != null && carDist > RULES.giverPreciseWithinM + Math.min(ctx.pos.acc || 0, RULES.maxAccuracyBonusM);
  const now = ctx.now();
  const positionLost = r.seeker.positionLost && !r.myConfirmed;
  const plate = r.other.vehicle?.plateHint ? ` (plaque ${r.other.vehicle.plateHint.replaceAll('-', '\u2011')})` : '';
  return html`<div class="reservation">
    <${MessageStrip} ctx=${ctx} r=${r} />
    ${r.otherConfirmed && !r.myConfirmed
      ? html`<${Banner} tone="success" icon="✓">${r.other.pseudo} confirme « Je suis garé ».</${Banner}>`
      : r.seeker.arrived && !r.myConfirmed
        ? html`<${Banner} tone="success" icon="📍">${r.other.pseudo} est à proximité : vérifiez que c'est bien la ${r.other.vehicle?.label || 'bonne voiture'}${plate}.</${Banner}>`
        : positionLost
          ? html`<${Banner} tone="warn" icon="📍">${lostText(r, now)}</${Banner}>`
          : r.giverReminder && !r.giverReady
            ? html`<${Banner} tone="warn" icon="⏱">Votre conducteur arrive dans environ ${minutesText(r.seeker.etaMin)}. Pensez à rejoindre votre voiture.</${Banner}>`
            : null}
    <div class="res-head">
      <div class=${`giver-status ${r.seeker.arrived ? 'gs-pret' : 'gs-rejoint'}`}><span class="gs-dot" aria-hidden="true"></span><b>${r.seeker.text}</b></div>
      <div class="muted small"><span class="res-tag green">${`${r.other.pseudo} vient prendre votre place`}</span> · arrivée prévue ${clockText(r.expectedAt)}</div>
    </div>
    <${VehicleToSpot} other=${r.other} />
    ${r.giverReady
      ? html`<p class="ready-ok">✓ Vous êtes prêt : ${r.other.pseudo} le voit sur son écran.</p>`
      : html`<${Btn} big kind="give" disabled=${farFromCar} busy=${ctx.busy === 'giverReady'} onClick=${() => ctx.act('giverReady')}>
          <span>Je suis dans ma voiture et prêt${farFromCar ? html`<span class="btn-sub">rejoignez d'abord votre voiture (encore ${distanceText(carDist)})</span>` : null}</span>
        </${Btn}>`}
    ${r.myConfirmed
      ? html`<${Banner} tone="info" icon="…">En attente de la confirmation de ${r.other.pseudo} (« Je suis garé »). Vous pouvez reprendre la route : la transmission sera validée automatiquement dans ${RULES.singleConfirmCloseMin} min.</${Banner}>`
      : r.giverReady || r.seeker.arrived
        ? html`<${Btn} big kind="primary" disabled=${!r.seeker.arrived} busy=${ctx.busy === 'confirmTransmission'} onClick=${() => ctx.act('confirmTransmission')}>
            <span>Place transmise${r.seeker.arrived ? null : html`<span class="btn-sub">quand ${r.other.pseudo} sera à côté de vous</span>`}</span>
          </${Btn}>`
        : null}
    ${r.noPoints && !r.myConfirmed ? html`<p class="muted small center">${`Cet échange ne rapportera pas de points : ${r.noPoints}. Merci de continuer à aider !`}</p>` : null}
    <${Tools}
      items=${[
        messageTool(ctx, r),
        { icon: '⚠️', label: 'Signaler', onClick: () => flag(ctx, r) },
        { icon: '✕', label: 'Je dois partir', tone: 'danger', onClick: () => setSheet('leave') },
      ]}
    />
    <${SimControls} ctx=${ctx} />

    ${r.latePrompt
      ? html`<${Modal} tone="highlight">
          <h2>Votre conducteur a ${Math.max(1, Math.round(r.lateMin))} min de retard</h2>
          ${positionLost ? html`<p>${`La position de ${r.other.pseudo} n'est plus à jour : l'autre conducteur est peut-être tout près, avec Waze ou Maps ouvert.`}</p>` : null}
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
  return html`${r.role === 'seeker' ? html`<${SeekerView} ctx=${ctx} r=${r} />` : html`<${GiverView} ctx=${ctx} r=${r} />`}
    ${ctx.ui.chat ? html`<${ChatSheet} ctx=${ctx} r=${r} onClose=${() => ctx.setUi({ chat: false })} />` : null}`;
}
