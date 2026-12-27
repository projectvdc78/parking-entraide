// §10 / §14 / §16 / §33 — annoncer son départ et suivre son annonce.
import { html, useEffect, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Section, Stepper, Banner, Countdown, Card, Modal } from '../components.js';
import { LocationNotice } from '../location-notice.js';
import { SPACE_OPTIONS, DELAY_OPTIONS } from '../options.js';
import { clockText, minutesText, meters, pluralize } from '../../core/format.js';
import { destinationPoint } from '../../core/geo.js';
import { RULES } from '../../core/rules.js';
import { RatingBadge } from '../trust.js';
import { KindFields, SpotKind } from '../spot-kind.js';
import { PlacePicker, AddressLine } from '../place-picker.js';

export function GiveForm({ ctx }) {
  const { view, ui, setUi, go } = ctx;
  const pk = view.parking;
  const def = view.vehicles.find((v) => v.id === view.me.defaultVehicleId) || view.vehicles[0];
  const draft = ui.draft || { car: null, vehicleId: pk?.vehicle?.id || def.id, quality: pk?.quality && pk.quality !== 'perso' ? pk.quality : null, price: pk?.price || null, zone: pk?.zone || null, delay: null, customDelay: 12 };
  const setDraft = (d) => setUi({ draft: d });
  useEffect(() => {
    if (!ui.draft) setDraft(draft);
  }, []);

  const car = pk || draft.car;
  const delayValue = draft.delay === 'perso' ? draft.customDelay : draft.delay;

  const submit = async (wait = true) => {
    const payload = {
      delayMin: delayValue,
      wait,
      quality: draft.quality,
      price: draft.price,
      zone: draft.zone,
    };
    if (!pk) Object.assign(payload, { lat: car.lat, lng: car.lng, vehicleId: draft.vehicleId });
    const r = await ctx.act('announceDeparture', payload);
    if (r.ok && wait && ctx.pos?.sim && ctx.position.mode === 'sim') {
      // Position simulée (tests) : vous êtes « au restaurant », à 250 m de votre voiture
      ctx.position.setSimPosition(destinationPoint(car, 250, Math.random() * 360));
    }
    if (r.ok && !wait) go('home');
  };

  return html`<div class="form">
    <${LocationNotice} ctx=${ctx} />
    <${Section} title="Où est votre voiture ?" step="1">
      ${pk
        ? html`<div class="place-chosen">
            <span class="place-ico" aria-hidden="true">🚗</span>
            <span class="place-text">
              <b>${pk.vehicle?.label || 'Ma voiture'}</b>
              <${AddressLine} p=${pk} />
            </span>
          </div>`
        : html`<div>
            ${view.vehicles.length > 1
              ? html`<${Chips} options=${view.vehicles.map((v) => ({ value: v.id, label: v.label }))} value=${draft.vehicleId} onChange=${(id) => setDraft({ ...draft, vehicleId: id })} label="Véhicule" />`
              : null}
            <${PlacePicker}
              ctx=${ctx}
              placeholder="Adresse où elle est garée"
              pickTitle="Où est votre voiture ?"
              value=${draft.car}
              onChange=${(p) => setUi((u) => ({ draft: { ...(u.draft || draft), car: p } }))}
            />
          </div>`}
    </${Section}>

    ${car
      ? html`<${Section} title="Espace autour de votre voiture" step="2">
          <${Chips} options=${SPACE_OPTIONS} value=${draft.quality} onChange=${(q) => setDraft({ ...draft, quality: q })} columns=${2} label="Espace autour de la voiture" />
        </${Section}>`
      : null}

    ${car && draft.quality
      ? html`<${Section} title="Gratuite ou payante ?" step="3"><${KindFields} draft=${draft} setDraft=${setDraft} /></${Section}>`
      : null}

    ${car && draft.quality && draft.price
      ? html`<${Section} title="Vous partez au plus tard dans…" step="4">
          <${Chips} options=${DELAY_OPTIONS} value=${draft.delay} onChange=${(d) => setDraft({ ...draft, delay: d })} columns=${4} label="Délai" />
          ${draft.delay === 'perso'
            ? html`<${Stepper} value=${draft.customDelay} min=${1} max=${60} step=${1} unit="min" onChange=${(v) => setDraft({ ...draft, customDelay: v })} />`
            : null}
          ${draft.delay === 'now' ? null : html`<p class="muted small">Comptez le temps de rejoindre votre voiture.</p>`}
        </${Section}>`
      : null}

    ${draft.delay === 'now'
      ? html`<div>
          <${Banner} tone="warn" icon="!">Des points seulement si un conducteur de l'application prend votre place. Sinon, un simple « Merci ».</${Banner}>
          <div class="sticky-actions">
            <${Btn} big kind="give" busy=${ctx.busy === 'announceDeparture'} onClick=${() => submit(true)}>J'attends un conducteur</${Btn}>
            <div class="duo-even">
              <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
              <${Btn} kind="ghost" onClick=${() => submit(false)}>Je pars sans attendre</${Btn}>
            </div>
          </div>
        </div>`
      : html`<div class="sticky-actions duo">
          <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
          <${Btn} big kind="give" disabled=${!car || !draft.quality || !draft.price || draft.delay == null} busy=${ctx.busy === 'announceDeparture'} onClick=${() => submit(true)}>Annoncer mon départ</${Btn}>
        </div>`}
  </div>`;
}

export function Giving({ ctx }) {
  const { view } = ctx;
  const g = view.giving;
  const [confirmLeave, setConfirmLeave] = useState(false);
  const minutesLeft = Math.max(0, Math.ceil((g.readyBy - ctx.now()) / 60000));
  const cooldown = view.me.rewardCooldownUntil;
  return html`<div class="giving">
    <div class="status-line">
      <span class="pulse green" aria-hidden="true"></span>
      <div>
        <b>${g.status === 'offered' ? 'Une proposition est en cours…' : 'Votre place est proposée'}</b>
        <div class="muted small">
          ${g.mode === 'now' || g.urgent ? 'Départ immédiat' : `Libération au plus tard vers ${clockText(g.readyBy)} (dans ${minutesLeft} min)`} · ${g.vehicle?.label}
        </div>
      </div>
    </div>
    <${Card}>
      <${SpotKind} spot=${g.spot} />
      ${g.status === 'open'
        ? html`<p>${g.candidates ? `${pluralize(g.candidates, 'conducteur compatible cherche', 'conducteurs compatibles cherchent')} près d'ici.` : 'Aucun conducteur compatible pour l’instant. Nous continuons à chercher.'}</p>`
        : html`<p>Un conducteur compatible examine votre place.</p>`}
      <p class="muted small">
        ${g.priority === 'fast' ? 'Priorité au conducteur qui peut arriver le plus vite.' : 'Priorité aux conducteurs qui ont le plus aidé (points), parmi ceux qui peuvent arriver à temps.'}
        <br />Longueur estimée de votre place : ${meters(g.lengthCm)}.
      </p>
      ${g.maxNeedCm ? html`<p class="muted small">Le précédent véhicule ne rentrait pas : la place est reproposée à un véhicule plus petit.</p>` : null}
    </${Card}>
    ${cooldown
      ? html`<${Banner} tone="info" icon="★">Vous avez reçu des points récemment : une transmission avant ${clockText(cooldown)} ne rapportera pas de points (règle anti-triche). Merci de continuer à aider !</${Banner}>`
      : null}
    <div class="sticky-actions duo-even">
      <${Btn} kind="ghost" onClick=${() => setConfirmLeave(true)}>Je pars sans attendre</${Btn}>
      <${Btn} kind="ghost" onClick=${() => ctx.act('giverCancel', { leave: false })}>Finalement je reste</${Btn}>
    </div>

    ${g.request
      ? html`<${Modal} tone="highlight">
          <div class="request">
            <p class="request-text"><b>${g.request.vehicle.label}</b> souhaite récupérer votre place</p>
            <p class="request-eta">Arrivée estimée : ${minutesText(g.request.etaMin)}</p>
            <p class="request-rating"><${RatingBadge} rating=${g.request.rating} /></p>
            <${Countdown} until=${g.request.expiresAt} from=${g.request.expiresAt - RULES.giverResponseTimeoutS * 1000} now=${ctx.now} label="Temps pour répondre" />
            <div class="row">
              <${Btn} big kind="give" busy=${ctx.busy === 'giverRespond'} onClick=${() => ctx.act('giverRespond', { offerId: g.request.offerId, accept: true })}>Accepter</${Btn}>
              <${Btn} big kind="danger" onClick=${() => ctx.act('giverRespond', { offerId: g.request.offerId, accept: false })}>Refuser</${Btn}>
            </div>
            <p class="muted small">Sans réponse, l'échange sera confirmé automatiquement.</p>
          </div>
        </${Modal}>`
      : null}
    ${confirmLeave
      ? html`<${Modal} onClose=${() => setConfirmLeave(false)}>
          <h2>Partir sans attendre ?</h2>
          <p>Votre place restera visible quelques minutes comme <b>signalement non garanti</b>. Pas de transmission confirmée = pas de points, simplement un « Merci ».</p>
          <div class="row">
            <${Btn} kind="ghost" onClick=${() => setConfirmLeave(false)}>Rester</${Btn}>
            <${Btn} kind="give" onClick=${() => (setConfirmLeave(false), ctx.act('giverCancel', { leave: true }))}>Je pars</${Btn}>
          </div>
        </${Modal}>`
      : null}
  </div>`;
}
