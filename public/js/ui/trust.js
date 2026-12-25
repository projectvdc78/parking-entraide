// Confiance entre conducteurs : noter en étoiles, signaler, bloquer, « Vous aimez Parkavoo ? ».
import { html, useState } from '../../vendor/htm-preact.js';
import { Btn, Banner, Card, Chips, Modal, Section } from './components.js';
import { FLAG_REASONS, RULES } from '../core/rules.js';
import { pluralize } from '../core/format.js';

const dayText = (ts) => new Date(ts).toLocaleDateString(globalThis.__peLang === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long' });
const avgText = (avg) => avg.toFixed(1).replace('.', ',');

/** Choix de 1 à 5 étoiles (gros boutons). */
export function Stars({ value, onChange }) {
  return html`<div class="stars" role="radiogroup" aria-label="Note de 1 à 5 étoiles">
    ${[1, 2, 3, 4, 5].map(
      (n) => html`<button
        type="button"
        role="radio"
        aria-checked=${value === n ? 'true' : 'false'}
        aria-label=${`${n} ${n > 1 ? 'étoiles' : 'étoile'} sur 5`}
        class=${`star${n <= value ? ' on' : ''}`}
        onClick=${() => onChange(n)}
      >★</button>`,
    )}
  </div>`;
}

/** Note d'un autre conducteur, telle que tout le monde la voit. */
export function RatingBadge({ rating }) {
  if (!rating) return null;
  if (rating.avg == null) return html`<span class="rating-badge muted">${rating.count ? "Peu d'avis pour l'instant" : 'Pas encore noté'}</span>`;
  return html`<span class="rating-badge" title="Note moyenne donnée par les autres conducteurs"><span class="rating-star" aria-hidden="true">★</span> ${avgText(rating.avg)} · ${pluralize(rating.count, 'avis', 'avis')}</span>`;
}

/** « Et Parkavoo, vous aimez ? » */
export function LikePrompt({ ctx }) {
  const [done, setDone] = useState(null);
  const send = async (like) => {
    const r = await ctx.act('setAppLike', { like });
    if (r.ok) setDone(like);
  };
  if (done === true) return html`<p class="like-thanks">Merci ! Parlez-en autour de vous : plus on est nombreux, plus on trouve de places.</p>`;
  if (done === false)
    return html`<p class="like-thanks">Merci pour votre franchise. Dites-nous ce qui ne va pas : <a href=${`mailto:${ctx.config.contactEmail}?subject=Mon avis sur Parkavoo`}>${ctx.config.contactEmail}</a></p>`;
  return html`<div class="like-prompt">
    <p class="like-q">Et Parkavoo, vous aimez ?</p>
    <div class="row">
      <${Btn} kind="ghost" onClick=${() => send(true)}>👍 Oui</${Btn}>
      <${Btn} kind="ghost" onClick=${() => send(false)}>👎 Pas vraiment</${Btn}>
    </div>
  </div>`;
}

/**
 * Noter l'autre conducteur après un échange réussi. item : { resId, pseudo }
 * Un seul bouton à la fois : sans étoile, on peut passer ; avec des étoiles, on envoie. Impossible de croire
 * la note envoyée en touchant le bouton d'à côté. Fenêtre fermée sans noter : l'accueil le repropose.
 */
export function RateCard({ ctx, item, onStart, onDone, inModal = false }) {
  const [stars, setStars] = useState(0);
  const [sent, setSent] = useState(0);
  const [askLike] = useState(ctx.view.me.appLike == null); // décidé une fois : la réponse ne fait pas disparaître le merci
  const send = async () => {
    onStart && onStart(); // la carte reste affichée quand l'échange quitte la liste « à noter »
    const r = await ctx.act('rateExchange', { resId: item.resId, stars });
    if (r.ok) setSent(stars);
  };
  const skip = async () => {
    if (!inModal) await ctx.act('skipRating', { resId: item.resId });
    onDone && onDone();
  };
  const body = sent
    ? html`<div class="rate-done">
        <p><b>Merci !</b> Votre note reste anonyme : ${item.pseudo} ne saura pas qui l'a donnée.</p>
        ${sent <= 2
          ? html`<p>Un problème avec ${item.pseudo} ?</p>
              <${Btn} kind="danger" onClick=${() => ctx.setModal({ type: 'flag', data: { resId: item.resId, pseudo: item.pseudo } })}>Signaler ${item.pseudo}</${Btn}>`
          : null}
        ${askLike ? html`<${LikePrompt} ctx=${ctx} />` : null}
        <${Btn} kind=${inModal ? 'primary' : 'ghost'} big=${inModal} onClick=${() => onDone && onDone()}>Fermer</${Btn}>
      </div>`
    : html`<div class="rate">
        <p class="rate-q">Comment s'est passé l'échange avec <b>${item.pseudo}</b> ?</p>
        <${Stars} value=${stars} onChange=${setStars} />
        ${stars
          ? html`<${Btn} kind="primary" big=${inModal} class="btn-wide" busy=${ctx.busy === 'rateExchange'} onClick=${send}>Envoyer ma note</${Btn}>`
          : html`<p class="muted small rate-hint">Touchez les étoiles pour noter.</p>
              <${Btn} kind="ghost" class="btn-wide" onClick=${skip}>${inModal ? 'Plus tard' : 'Ne pas noter'}</${Btn}>`}
      </div>`;
  return inModal ? body : html`<${Card} tone="highlight" class="rate-card">${body}</${Card}>`;
}

/** Signaler un conducteur (avec qui on a eu un échange). data : { resId, pseudo } */
export function FlagModal({ ctx, data, onClose }) {
  const [reason, setReason] = useState(data.reason || null);
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState(true);
  const needDetails = reason === 'other' && details.trim().length < 5;
  const send = async () => {
    const r = await ctx.act('flagUser', { resId: data.resId, reason, details, block });
    if (r.ok) {
      ctx.toast(block ? `Signalement envoyé. Vous ne serez plus mis en relation avec ${data.pseudo}.` : 'Signalement envoyé. Merci.', 'success', 6000);
      onClose();
    }
  };
  return html`<${Modal} onClose=${onClose}>
    <h2>Signaler ${data.pseudo}</h2>
    <p class="muted small">Votre signalement est anonyme. Vos messages avec ${data.pseudo} y sont joints : notre équipe vérifie, puis avertit ou suspend le compte.</p>
    <${Chips}
      options=${Object.entries(FLAG_REASONS).map(([value, label]) => ({ value, label }))}
      value=${reason}
      onChange=${setReason}
      columns=${1}
      size="sm"
      label="Motif du signalement"
    />
    <label class="field">
      <span class="field-label">${reason === 'other' ? 'Que s’est-il passé ? (obligatoire)' : 'Précisions (facultatif)'}</span>
      <textarea rows="3" maxlength="300" value=${details} onInput=${(e) => setDetails(e.target.value)} placeholder="Quelques mots suffisent"></textarea>
    </label>
    <label class="check">
      <input type="checkbox" checked=${block} onChange=${(e) => setBlock(e.target.checked)} />
      <span>Ne plus jamais être mis en relation avec ${data.pseudo}</span>
    </label>
    <p class="muted small">En cas de danger immédiat, appelez le 17 (police) ou le 112.</p>
    <div class="row">
      <${Btn} kind="ghost" onClick=${onClose}>Annuler</${Btn}>
      <${Btn} kind="danger" disabled=${!reason || needDetails} busy=${ctx.busy === 'flagUser'} onClick=${send}>Envoyer le signalement</${Btn}>
    </div>
  </${Modal}>`;
}

/** Avertissement de l'équipe après un signalement vérifié : affiché jusqu'à « J'ai compris ». */
export function WarningBanner({ ctx }) {
  const w = ctx.view.me.warning;
  if (!w) return null;
  return html`<${Banner} tone="danger" icon="!">
    <b>Avertissement de l'équipe Parkavoo.</b> Un conducteur a signalé un problème, confirmé après vérification : ${w.reason}. Si cela se reproduit, votre compte pourra être suspendu.
    Une erreur ? <a href=${`mailto:${ctx.config.contactEmail}?subject=Avertissement sur mon compte Parkavoo`}>${ctx.config.contactEmail}</a>
    <div class="row"><${Btn} kind="ghost" onClick=${() => ctx.act('ackWarning')}>J'ai compris</${Btn}></div>
  </${Banner}>`;
}

/** Compte suspendu après des signalements. */
export function SuspendedBanner({ ctx }) {
  const until = ctx.view.me.suspendedUntil;
  if (!until) return null;
  return html`<${Banner} tone="danger" icon="!">
    <b>Compte suspendu jusqu'au ${dayText(until)}.</b> Plusieurs conducteurs ont signalé un problème : vous ne pouvez ni chercher, ni annoncer, ni signaler de place
    d'ici là. Une erreur ? Écrivez-nous : <a href=${`mailto:${ctx.config.contactEmail}?subject=Suspension de mon compte Parkavoo`}>${ctx.config.contactEmail}</a>
  </${Banner}>`;
}

const OUTCOME = (x) => (x.done ? (x.role === 'giver' ? 'vous lui avez laissé votre place' : 'vous avez récupéré sa place') : "l'échange n'a pas abouti");

/** « Mon profil » : ma note, mes derniers échanges (noter, signaler, bloquer), personnes bloquées, mon avis. */
export function TrustSection({ ctx }) {
  const { view } = ctx;
  const me = view.me;
  const r = me.rating;
  return html`<${Section} title="Notes et signalements">
    <p>
      ${r.avg != null
        ? html`Votre note : <b class="rating-big">★ ${avgText(r.avg)} / 5</b> (${pluralize(r.count, 'avis', 'avis')})`
        : html`Votre note s'affichera à partir de ${r.minToShow} avis (${pluralize(r.count, 'avis reçu', 'avis reçus')}).`}
    </p>
    <p class="muted small">Après chaque échange réussi, chacun note l'autre de 1 à 5 étoiles. Les notes sont anonymes.</p>
    <h4 class="sub-title">Mes derniers échanges</h4>
    ${view.exchanges.length
      ? html`<ul class="exchanges">
          ${view.exchanges.map(
            (x) => html`<li>
              <div><b>${x.pseudo}</b> <span class="muted small">· ${dayText(x.at)} · ${OUTCOME(x)}</span></div>
              <div class="row">
                ${x.canRate
                  ? html`<${Btn} kind="primary" class="btn-sm" onClick=${() => ctx.setModal({ type: 'rate', data: x })}>Noter</${Btn}>`
                  : x.stars
                    ? html`<span class="muted small">Votre note : ${'★'.repeat(x.stars)}</span>`
                    : null}
                ${x.flagged
                  ? html`<span class="muted small">Signalé</span>`
                  : html`<${Btn} kind="ghost" class="btn-sm" onClick=${() => ctx.setModal({ type: 'flag', data: x })}>Signaler</${Btn}>`}
                ${x.blocked
                  ? html`<span class="muted small">Bloqué</span>`
                  : html`<${Btn} kind="ghost" class="btn-sm" onClick=${() => ctx.act('blockUser', { resId: x.resId }, { okToast: `Vous ne serez plus mis en relation avec ${x.pseudo}.` })}>Bloquer</${Btn}>`}
              </div>
            </li>`,
          )}
        </ul>`
      : html`<p class="muted small">Vos échanges des ${RULES.partners.keepDays} derniers jours apparaîtront ici : vous pourrez noter, signaler ou bloquer l'autre conducteur.</p>`}
    ${me.blocked.length
      ? html`<h4 class="sub-title">Personnes bloquées</h4>
          <ul class="exchanges">
            ${me.blocked.map(
              (b) => html`<li>
                <div><b>${b.pseudo}</b> <span class="muted small">· depuis le ${dayText(b.at)}</span></div>
                <${Btn} kind="ghost" class="btn-sm" onClick=${() => ctx.act('unblockUser', { key: b.key })}>Débloquer</${Btn}>
              </li>`,
            )}
          </ul>`
      : null}
    ${me.appLike != null || view.exchanges.length
      ? html`<h4 class="sub-title">Votre avis sur Parkavoo</h4>
          <div class="row">
            <${Btn} kind=${me.appLike === true ? 'primary' : 'ghost'} class="btn-sm" onClick=${() => ctx.act('setAppLike', { like: me.appLike === true ? null : true })}>👍 J'aime</${Btn}>
            <${Btn} kind=${me.appLike === false ? 'primary' : 'ghost'} class="btn-sm" onClick=${() => ctx.act('setAppLike', { like: me.appLike === false ? null : false })}>👎 Pas vraiment</${Btn}>
          </div>`
      : null}
  </${Section}>`;
}
