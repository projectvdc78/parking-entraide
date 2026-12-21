// Parrainage : code personnel, lien à partager, amis invités, saisie d'un code reçu.
import { html, useState } from '../../vendor/htm-preact.js';
import { Btn, Section } from './components.js';
import { shareInvite, cleanCode } from '../services/invite.js';

async function share(ctx, code) {
  const r = await shareInvite(code);
  if (r === 'copied') ctx.toast('Lien d’invitation copié : collez-le dans un message.', 'success');
  else if (r === 'failed') ctx.toast(`Votre code : ${code}. Envoyez-le à vos amis.`, 'info', 8000);
}

/** Carte discrète sur l'accueil. */
export function InviteCard({ ctx }) {
  const ref = ctx.view.me.referral;
  if (ctx.backend.mode !== 'online' || !ref?.code) return null;
  return html`<div class="invite-card">
    <span class="invite-icon" aria-hidden="true">🎁</span>
    <div class="invite-text"><b>Invitez un ami</b><span class="muted small">+${ref.sponsorPoints} points après son premier échange</span></div>
    <button type="button" class="btn btn-ghost btn-sm" onClick=${() => share(ctx, ref.code)}>Inviter</button>
  </div>`;
}

export function ReferralSection({ ctx }) {
  const ref = ctx.view.me.referral;
  const [code, setCode] = useState('');
  if (ctx.backend.mode !== 'online' || !ref?.code) return null;
  const apply = async () => {
    const r = await ctx.act('useReferral', { code });
    if (r.ok) {
      setCode('');
      ctx.toast(`Code de ${r.result?.sponsor || 'votre ami'} enregistré : +${ref.welcomePoints} points après votre premier échange.`, 'success');
    }
  };
  return html`<${Section} title="Parrainage">
    <p>
      Invitez vos amis : quand l'un d'eux réussit son premier échange de place, vous gagnez <b>+${ref.sponsorPoints} points</b>
      et lui <b>+${ref.welcomePoints}</b>.
    </p>
    <div class="ref-code">
      <span class="muted small">Votre code</span>
      <b data-ref-code>${ref.code}</b>
    </div>
    <${Btn} kind="primary" onClick=${() => share(ctx, ref.code)}>Partager mon lien d'invitation</${Btn}>
    ${ref.invitedCount
      ? html`<p class="small ref-stats">
            ${ref.invitedCount} ami${ref.invitedCount > 1 ? 's' : ''} inscrit${ref.invitedCount > 1 ? 's' : ''} · ${ref.rewardedCount} premier${ref.rewardedCount > 1 ? 's' : ''} échange${ref.rewardedCount > 1 ? 's' : ''} · +${ref.pointsEarned} points gagnés
          </p>
          <ul class="ref-list">
            ${ref.invited.map((f) => html`<li>${f.pseudo} <span class=${f.done ? 'ok' : 'muted'}>${f.done ? '✓ premier échange fait' : 'en attente du premier échange'}</span></li>`)}
          </ul>`
      : html`<p class="muted small">Aucun ami inscrit avec votre code pour l'instant.</p>`}
    <p class="muted small">Récompense limitée à ${ref.maxRewarded} amis. Un échange entre un parrain et son filleul ne compte pas.</p>
    ${ref.sponsor
      ? html`<p class="small">Parrainé par <b>${ref.sponsor}</b>. ${ref.rewarded ? '✓ Bonus de bienvenue reçu.' : `Faites votre premier échange pour recevoir +${ref.welcomePoints} points.`}</p>`
      : ref.canApply
        ? html`<div class="ref-apply">
            <label class="muted small" for="ref-input">Un ami vous a invité ? Saisissez son code :</label>
            <div class="row nowrap">
              <input id="ref-input" class="input" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="Ex. K7M3QX" value=${code} onInput=${(e) => setCode(cleanCode(e.target.value))} />
              <${Btn} kind="ghost" disabled=${code.length !== 6} busy=${ctx.busy === 'useReferral'} onClick=${apply}>Valider</${Btn}>
            </div>
          </div>`
        : null}
  </${Section}>`;
}
