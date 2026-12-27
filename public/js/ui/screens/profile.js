// §3 — profil, points, fiabilité, véhicules, réglages (à faire à l'arrêt, §34).
import { html, useEffect, useRef, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Section, Card, Banner, Plate } from '../components.js';
import { PlateInput } from './vehicle.js';
import { normalizePlate } from '../../core/plate.js';
import { COMFORT_OPTIONS, comfortChoice } from '../options.js';
import { meters, whenText } from '../../core/format.js';
import { COMFORT_LABELS, RULES } from '../../core/rules.js';
import { soundEnabled, setSoundEnabled, systemNotificationsState, askSystemNotifications } from '../../services/notify.js';
import { GoogleButton } from '../google-button.js';
import { googleSignedOut } from '../../services/google.js';
import { InfoLinks } from '../info-links.js';
import { PushCard } from '../push-card.js';
import { forgetPushHere } from '../../services/push.js';
import { forgetWants } from '../wants.js';
import { FounderSection } from '../founder.js';
import { ReferralSection } from '../referral.js';
import { TrustSection } from '../trust.js';
import { FavoritesSection, AlertsSection } from './extras.js';
import { DonateBlock, donationUrl } from '../donate.js';
import { InstallSteps, useInstallState } from '../install.js';
import { LangPicker } from '../lang-picker.js';
import { AccountForm } from '../account-form.js';

/** Compte : retrouvable partout (e-mail, Google) ou seulement sur ce téléphone. */
function AccountSection({ ctx }) {
  const { backend, view, modeInfo } = ctx;
  const [open, setOpen] = useState(!!ctx.ui.openAccount); // ouvert directement depuis l'accueil
  const top = useRef(null);
  useEffect(() => {
    if (!ctx.ui.openAccount) return;
    top.current?.scrollIntoView();
    ctx.setUi({ openAccount: false });
  }, []);
  if (backend.mode !== 'online') return null;
  const { account, email } = view.me;
  const google = account === 'google';
  const link = async (credential) => {
    await backend.loginGoogle(credential, { link: true });
    ctx.toast('Compte Google lié : vous retrouverez ce profil sur tous vos téléphones.', 'success');
  };
  const saved = ({ changed }) => {
    setOpen(false);
    ctx.toast(changed ? 'Enregistré. Vos autres téléphones devront se reconnecter.' : 'Compte créé : vous retrouverez ce profil sur tous vos téléphones.', 'success');
  };
  return html`<div ref=${top}></div><${Section} title="Mon compte">
    ${google
      ? html`<p class="account-ok">✓ Lié à votre compte Google</p>
          <p class="muted small">Sur un autre téléphone, choisissez « Continuer avec Google » pour retrouver ce profil, vos véhicules et vos points.</p>`
      : null}
    ${email
      ? html`<p class="account-ok">✓ <span data-no-i18n>${email}</span></p>
          <p class="muted small">Sur un autre téléphone, touchez « J'ai déjà un compte » pour retrouver ce profil, vos véhicules et vos points.</p>`
      : null}
    ${account === 'device' ? html`<p class="muted">Ce profil n'existe que sur ce téléphone : en changer ou effacer les données du navigateur le fait perdre. Créez un compte pour le garder (points et véhicules conservés).</p>` : null}
    ${open
      ? html`<${AccountForm} ctx=${ctx} mode="attach" email=${email || ''} onDone=${saved} />
          <button type="button" class="link center small" onClick=${() => setOpen(false)}>Annuler</button>`
      : account === 'device'
        ? html`<${Btn} kind="primary" class="btn-wide" onClick=${() => setOpen(true)}>Créer un compte avec mon e-mail</${Btn}>`
        : html`<button type="button" class="link small" onClick=${() => setOpen(true)}>${email ? "Changer l'e-mail ou le mot de passe" : 'Ajouter un e-mail et un mot de passe'}</button>`}
    ${!google && !open && modeInfo.googleClientId
      ? html`<div class="or"><span>ou</span></div><${GoogleButton} clientId=${modeInfo.googleClientId} onCredential=${link} text="signin_with" />`
      : null}
  </${Section}>`;
}

/** « Supprimer mon compte » : deux étapes, et refusé par le serveur pendant une activité en cours. */
export function DeleteAccount({ ctx }) {
  const [open, setOpen] = useState(false);
  const { backend, view } = ctx;
  if (!open) {
    return html`<button type="button" class="link danger-link" onClick=${() => setOpen(true)}>Supprimer mon compte</button>`;
  }
  const remove = async () => {
    const r = await ctx.act('deleteAccount', { confirm: 'SUPPRIMER' });
    if (!r.ok) return;
    forgetWants();
    await forgetPushHere(backend, { server: false });
    if (backend.mode === 'online') googleSignedOut();
    backend.logout();
    location.reload();
  };
  return html`<div class="delete-account">
    <p><b>Supprimer définitivement votre compte ?</b></p>
    <p class="muted small">
      Pseudonyme, véhicules et plaques, points (${view.me.points}), fiabilité, historique et place enregistrée sont effacés du serveur.
      ${view.me.account === 'google' ? ' Le lien avec votre compte Google est supprimé aussi.' : ''}${view.me.email ? ' Votre e-mail et votre mot de passe sont effacés aussi.' : ''} Cette action est irréversible.
    </p>
    <div class="row">
      <${Btn} kind="ghost" onClick=${() => setOpen(false)}>Annuler</${Btn}>
      <${Btn} kind="danger" busy=${ctx.busy === 'deleteAccount'} onClick=${remove}>Supprimer définitivement</${Btn}>
    </div>
  </div>`;
}

function VehicleRow({ ctx, v, isDefault }) {
  const [edit, setEdit] = useState(false); // false | 'marge' | 'plaque'
  const [plate, setPlate] = useState(v.plate || '');
  const [comfort, setComfort] = useState(comfortChoice(v.comfort));
  return html`<div class="vehicle-row">
    <div class="vr-main">
      <b>${v.label}</b>${isDefault ? html` <span class="badge">par défaut</span>` : null}
      <div class="plate-line">
        ${v.plate ? html`<${Plate} plate=${v.plate} />` : html`<span class="badge badge-warn">Plaque à ajouter</span>`}
      </div>
      <div class="muted small">
        ${v.generation ? `${v.generation} · ` : ''}${v.year ? `${v.year} · ` : ''}${meters(v.lengthCm)} × ${meters(v.widthCm)}
        ${v.source === 'base' ? ' · dimensions : base automobile' : ' · dimensions saisies par vous'} · préférence : ${COMFORT_LABELS[comfortChoice(v.comfort)].toLowerCase()}
      </div>
    </div>
    ${edit === 'plaque'
      ? html`<div class="vr-edit">
          <${PlateInput} value=${plate} onInput=${setPlate} />
          <div class="row">
            <${Btn} kind="ghost" onClick=${() => (setPlate(v.plate || ''), setEdit(false))}>Annuler</${Btn}>
            <${Btn}
              kind="primary"
              disabled=${!normalizePlate(plate)}
              onClick=${async () => {
                const r = await ctx.act('updateVehicle', { vehicleId: v.id, plate });
                if (r.ok) setEdit(false);
              }}
              >Enregistrer</${Btn}>
          </div>
        </div>`
      : edit
      ? html`<div class="vr-edit">
          <${Chips} options=${COMFORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} value=${comfort} onChange=${setComfort} columns=${2} label="Marge" />
          <div class="row">
            <${Btn} kind="ghost" onClick=${() => setEdit(false)}>Annuler</${Btn}>
            <${Btn}
              kind="primary"
              onClick=${async () => {
                const r = await ctx.act('updateVehicle', { vehicleId: v.id, comfort, comfortCustomCm: null });
                if (r.ok) setEdit(false);
              }}
              >Enregistrer</${Btn}>
          </div>
        </div>`
      : html`<div class="row">
          <button class="btn btn-ghost btn-sm" onClick=${() => setEdit('plaque')}>Plaque</button>
          <button class="btn btn-ghost btn-sm" onClick=${() => setEdit('marge')}>Marge</button>
          ${!isDefault ? html`<button class="btn btn-ghost btn-sm" onClick=${() => ctx.act('setDefaultVehicle', { vehicleId: v.id })}>Par défaut</button>` : null}
          <button class="btn btn-ghost btn-sm" onClick=${() => confirm(`Supprimer ${v.label} ?`) && ctx.act('deleteVehicle', { vehicleId: v.id })}>Supprimer</button>
        </div>`}
  </div>`;
}

export function Profile({ ctx, onClose }) {
  const { view, backend, position } = ctx;
  const me = view.me;
  const [pseudo, setPseudo] = useState(me.pseudo);
  const [, force] = useState(0);
  const refresh = () => force((x) => x + 1);
  const notif = systemNotificationsState();
  const installSt = useInstallState();

  return html`<div class="overlay">
    <div class="overlay-head">
      <h2>Mon profil</h2>
      <button class="btn btn-ghost" onClick=${onClose}>Fermer</button>
    </div>
    <p class="muted small">Les réglages se font à l'arrêt, jamais en conduisant.</p>

    <div class="score">
      <div class="score-box"><span class="score-num">★ ${me.points}</span><span>points d'entraide</span></div>
      <div class="score-box"><span class="score-num">${me.reliability}%</span><span>fiabilité ${me.reliabilityLabel.toLowerCase()}</span></div>
    </div>
    <p class="muted small">
      Les <b>points</b> récompensent les places réellement transmises (+${RULES.pointsPerTransmission}) et vous rendent prioritaire. La <b>fiabilité</b> baisse
      en cas d'annulations tardives, d'absences ou de retards répétés. Ce sont deux choses différentes.
    </p>
    <p class="muted small">${`Avec une même personne, vous gagnez des points ${RULES.pairRewardMaxPerMonth} fois par mois au maximum. Le compteur repart à zéro le 1er de chaque mois.`}</p>

    <${Section} title="Pseudonyme">
      <div class="row nowrap">
        <input class="input" maxlength="24" value=${pseudo} onInput=${(e) => setPseudo(e.target.value)} />
        <${Btn} kind="primary" disabled=${pseudo.trim() === me.pseudo} onClick=${() => ctx.act('updateProfile', { pseudo }, { okToast: 'Pseudonyme modifié.' })}>OK</${Btn}>
      </div>
    </${Section}>

    <${FounderSection} ctx=${ctx} />
    <${AccountSection} ctx=${ctx} />

    <${ReferralSection} ctx=${ctx} />
    <${TrustSection} ctx=${ctx} />

    <${Section} title="Mes véhicules">
      ${view.vehicles.map((v) => html`<${VehicleRow} ctx=${ctx} v=${v} isDefault=${v.id === me.defaultVehicleId} key=${v.id} />`)}
      ${view.vehicles.length < 5 ? html`<${Btn} kind="ghost" onClick=${() => ctx.setUi({ overlay: 'vehicle' })}>+ Ajouter un véhicule</${Btn}>` : null}
    </${Section}>

    <${FavoritesSection} ctx=${ctx} />
    <${AlertsSection} ctx=${ctx} />
    <${Section} title="Classement du quartier">
      <label class="check">
        <input type="checkbox" checked=${me.settings.leaderboard !== false} onChange=${(e) => ctx.act('updateProfile', { settings: { leaderboard: e.target.checked } })} />
        <span>Apparaître dans le classement du quartier (pseudonyme et nombre de places données)</span>
      </label>
      <${Btn} kind="ghost" onClick=${() => (ctx.setUi({ overlay: null }), ctx.go('leaderboard'))}>🏆 Voir le classement</${Btn}>
    </${Section}>
    <${Section} title="Langue">
      <${LangPicker} ctx=${ctx} />
    </${Section}>
    <${Section} title="Votre avis">
      <p class="muted small">Une idée pour améliorer Parkavoo, un problème ? Chaque message est lu.</p>
      <${Btn} kind="ghost" onClick=${() => (ctx.setUi({ overlay: null }), ctx.go('feedback'))}>💬 Donner mon avis</${Btn}>
    </${Section}>

    <${Section} title="Notifications">
      <label class="check">
        <input type="checkbox" checked=${me.settings.reminders} onChange=${(e) => ctx.act('updateProfile', { settings: { reminders: e.target.checked } })} />
        <span>Me rappeler d'annoncer mon départ quelques minutes avant de reprendre ma voiture</span>
      </label>
      <label class="check">
        <input type="checkbox" checked=${soundEnabled()} onChange=${(e) => (setSoundEnabled(e.target.checked), refresh())} />
        <span>Son pour les alertes importantes</span>
      </label>
      ${backend.mode === 'online'
        ? html`<${PushCard} ctx=${ctx} place="profile" />`
        : notif === 'default'
        ? html`<${Btn} kind="ghost" onClick=${async () => (await askSystemNotifications(), refresh())}>Autoriser les notifications du téléphone</${Btn}>`
        : html`<p class="muted small">Notifications du téléphone : ${notif === 'granted' ? 'autorisées' : notif === 'denied' ? 'refusées (modifiable dans les réglages du navigateur)' : 'non disponibles'}.</p>`}
    </${Section}>

    <${Section} title="Position">
      ${ctx.modeInfo.simAllowed
        ? html`<${Chips}
            options=${[
              { value: 'gps', label: 'GPS du téléphone' },
              { value: 'sim', label: 'Position simulée' },
            ]}
            value=${position.mode}
            onChange=${(m) => (position.setMode(m), refresh())}
            columns=${2}
            label="Source de position"
          />`
        : null}
      <p class="muted small">
        ${position.mode === 'sim'
          ? 'Simulation : déplacez-vous sur la carte, et le trajet vers la place se fait tout seul pendant un échange.'
          : `GPS : ${ { ok: 'actif', pending: 'en attente…', denied: 'refusé — autorisez la localisation pour ce site', error: 'erreur', idle: 'pas encore demandé', unavailable: 'indisponible' }[position.status()] }. La position n'est partagée que pendant un échange, puis ne l'est plus.`}
      </p>
      ${position.mode === 'sim'
        ? html`<${Btn}
            kind="ghost"
            onClick=${() => {
              onClose();
              ctx.setUi({ pick: { label: 'Touchez la carte pour vous y placer', onPick: (p) => (position.setSimPosition(p), ctx.setUi({ pick: null })) } });
            }}
            >Me placer sur la carte</${Btn}>`
        : null}
    </${Section}>

    <${Section} title="Historique">
      ${view.history.length
        ? html`<ul class="history">
            ${view.history.map(
              (h) => html`<li>
                <span class="muted small">${whenText(h.at, ctx.now())}</span>
                <span>${h.label}</span>
                ${h.points ? html`<b class="plus">+${h.points}</b>` : null}
                ${h.reliability ? html`<b class=${h.reliability > 0 ? 'plus' : 'minus'}>${h.reliability > 0 ? '+' : ''}${h.reliability}%</b>` : null}
              </li>`,
            )}
          </ul>`
        : html`<p class="muted small">Rien pour l'instant.</p>`}
    </${Section}>


    ${donationUrl(ctx.config)
      ? html`<${Section} title="Soutenir Parkavoo">
          <${DonateBlock} ctx=${ctx} />
        </${Section}>`
      : null}

    <${Section} title="Application">
      ${installSt !== 'installed' ? html`<p class="q-title small">📲 Installer Parkavoo sur ce téléphone</p><${InstallSteps} st=${installSt} ctx=${ctx} />` : null}
      ${backend.mode === 'online'
        ? html`<${Btn}
            kind="ghost"
            onClick=${() =>
              confirm(
                me.account === 'google'
                  ? 'Se déconnecter de ce téléphone ? Vous pourrez revenir avec « Continuer avec Google ».'
                  : me.email
                    ? 'Se déconnecter de ce téléphone ? Vous pourrez revenir avec votre e-mail et votre mot de passe.'
                    : 'Se déconnecter ? Ce profil n’a pas de compte : il ne pourra pas être récupéré.',
              ) && forgetPushHere(backend).finally(() => (googleSignedOut(), backend.logout(), location.reload()))}
            >Se déconnecter</${Btn}>`
        : null}
      <${DeleteAccount} ctx=${ctx} />
      <${InfoLinks} />
      <p class="muted small">Parkavoo · Fond de carte © IGN, OpenStreetMap.</p>
    </${Section}>
  </div>`;
}
