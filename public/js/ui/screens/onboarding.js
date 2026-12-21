// Premier lancement : principe, choix du mode, pseudonyme, puis premier véhicule.
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Field, Section, Banner, Card } from '../components.js';
import { VehicleWizard } from './vehicle.js';
import { InfoLinks } from '../info-links.js';
import { GoogleButton } from '../google-button.js';
import { LocationNotice } from '../location-notice.js';
import { pendingReferral } from '../../services/invite.js';

/** Accès au mode démo réservé aux testeurs : lien discret, puis saisie du code. */
export function DemoUnlock({ ctx }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!ctx.modeInfo?.demoUnlockable) return null;
  if (!open) return html`<button type="button" class="link center small" onClick=${() => setOpen(true)}>Accès démo (testeurs)</button>`;
  const submit = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await ctx.onUnlockDemo(code.trim());
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return html`<div class="demo-unlock">
    <${Field} label="Code d'accès démo" hint="Le mode démo (conducteurs virtuels) est réservé aux testeurs.">
      <input
        class="input"
        type="password"
        autocomplete="off"
        maxlength="100"
        value=${code}
        onInput=${(e) => setCode(e.target.value)}
        onKeyDown=${(e) => e.key === 'Enter' && submit()}
      />
    </${Field}>
    ${error ? html`<p class="form-error" role="alert">${error}</p>` : null}
    <div class="row">
      <${Btn} kind="ghost" onClick=${() => (setOpen(false), setError(null))}>Annuler</${Btn}>
      <${Btn} kind="primary" disabled=${!code.trim()} busy=${busy} onClick=${submit}>Ouvrir la démo</${Btn}>
    </div>
  </div>`;
}

export function Onboarding({ ctx }) {
  const { view, backend, modeInfo } = ctx;
  const [pseudo, setPseudo] = useState('');
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(null); // nouveau compte Google : { credential } en attente du pseudo
  const [noGoogle, setNoGoogle] = useState(false);
  const googleId = backend.mode === 'online' ? modeInfo.googleClientId : null;

  if (view?.me && !view.vehicles.length) {
    return html`<div class="onboarding">
      <p class="hello">Bienvenue ${view.me.pseudo} ! Dernière étape : votre véhicule.</p>
      <${VehicleWizard} ctx=${ctx} first />
    </div>`;
  }

  const create = async () => {
    setBusy(true);
    try {
      if (google) await backend.loginGoogle(google.credential, { pseudo: pseudo.trim() });
      else await backend.register(pseudo.trim());
    } catch (e) {
      ctx.toast(e.message, 'warn');
      if (google && /expir|invalide/i.test(e.message)) setGoogle(null); // reconnexion Google nécessaire
    } finally {
      setBusy(false);
    }
  };

  // Compte existant : la session s'ouvre directement. Nouveau compte : on demande un pseudonyme.
  const onGoogle = async (credential) => {
    const r = await backend.loginGoogle(credential);
    if (r.needPseudo) {
      setGoogle({ credential });
      setPseudo(r.suggestion || '');
    }
  };

  const pseudoForm = (title) => html`<${Section} title=${title}>
    <${Field} label="Pseudonyme" hint="Visible par les conducteurs avec qui vous échangez une place. Pas de nom complet ni de téléphone.">
      <input class="input" maxlength="24" value=${pseudo} placeholder="ex. Paul" onInput=${(e) => setPseudo(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && pseudo.trim().length >= 2 && create()} />
    </${Field}>
    <${Btn} big kind="primary" disabled=${pseudo.trim().length < 2} busy=${busy} onClick=${create}>Créer mon profil</${Btn}>
  </${Section}>`;

  let account;
  if (googleId && google) {
    account = html`${pseudoForm('Choisissez votre pseudonyme')}
      <p class="muted small">Connecté avec Google. Votre adresse e-mail n'est jamais montrée aux autres conducteurs.</p>`;
  } else if (googleId && !noGoogle) {
    account = html`<${Section} title="Votre compte">
      <p class="muted">Connectez-vous pour retrouver votre profil, vos véhicules et vos points sur n'importe quel téléphone.</p>
      <${GoogleButton} clientId=${googleId} onCredential=${onGoogle} />
      <p class="muted small">Les autres conducteurs ne voient que votre pseudonyme, jamais votre nom ni votre e-mail.</p>
      <button type="button" class="link center small" onClick=${() => setNoGoogle(true)}>Continuer sans compte Google</button>
    </${Section}>`;
  } else {
    account = html`${pseudoForm('Votre profil')}
      ${googleId
        ? html`<${Banner} tone="warn" icon="!">Sans compte Google, votre profil reste sur ce téléphone : en changer ou effacer les données du navigateur le fait perdre. Vous pourrez lier Google plus tard dans « Mon profil ».</${Banner}>
            <button type="button" class="link center small" onClick=${() => setNoGoogle(false)}>Revenir à la connexion Google</button>`
        : null}`;
  }

  const humans = backend.mode === 'demo' ? view?.demo?.humans || backend.demoInfo?.(backend.load())?.humans || [] : [];

  return html`<div class="onboarding">
    <div class="hero">
      <div class="hero-logo" aria-hidden="true">P</div>
      <h1>Parklib</h1>
      <p class="tagline">Transmettez votre place à un conducteur qui en cherche une.</p>
    </div>
    ${backend.mode === 'online' && pendingReferral()
      ? html`<${Banner} tone="success" icon="🎁">Un ami vous invite (code <b>${pendingReferral()}</b>) : il sera enregistré à la création de votre profil, et vous recevrez des points de bienvenue après votre premier échange.</${Banner}>`
      : null}
    <div class="principle">
      <b>J'aide les autres</b> → <b>je gagne des points</b> → <b>je suis prioritaire</b> quand j'ai besoin d'une place.
    </div>
    <ul class="how">
      <li><span class="how-dot blue" aria-hidden="true">⌕</span><span><b>Je cherche une place</b> près de ma destination.</span></li>
      <li><span class="how-dot green" aria-hidden="true">⇥</span><span><b>Je vais libérer ma place</b> : l'appli trouve le bon conducteur.</span></li>
      <li><span class="how-dot amber" aria-hidden="true">!</span><span><b>Je signale une place libre</b> vue en passant.</span></li>
    </ul>

    ${modeInfo.demoAllowed
      ? html`<${Section} title="Mode">
      <div class="mode-cards">
        <button type="button" class=${`mode-card${modeInfo.current === 'online' ? ' on' : ''}`} disabled=${!modeInfo.onlineAvailable} onClick=${() => ctx.onSwitchMode('online')}>
          <b>En ligne</b>
          <span>Avec de vrais conducteurs : testez la transmission entre deux téléphones.</span>
          ${!modeInfo.onlineAvailable ? html`<em>Indisponible sur cet hébergement (voir README : déploiement Netlify).</em>` : null}
        </button>
        <button type="button" class=${`mode-card${modeInfo.current === 'demo' ? ' on' : ''}`} onClick=${() => ctx.onSwitchMode('demo')}>
          <b>Démo</b>
          <span>Des conducteurs virtuels jouent l'autre rôle. Tout fonctionne sur ce téléphone, sans serveur.</span>
        </button>
      </div>
    </${Section}>`
      : null}

    ${humans.length
      ? html`<${Card}>
          <p class="muted">Profils de démo déjà créés sur cet appareil :</p>
          <div class="row wrap">
            ${humans.map((h) => html`<${Btn} kind="ghost" onClick=${() => backend.switchUser(h.id)}>Reprendre « ${h.pseudo} »</${Btn}>`)}
          </div>
        </${Card}>`
      : null}

    <${LocationNotice} ctx=${ctx} waiting />
    ${account}
    <${DemoUnlock} ctx=${ctx} />
    ${backend.mode === 'demo'
      ? html`<${Banner} tone="info" icon="i">Astuce : ouvrez l'appli dans deux fenêtres de ce navigateur avec deux profils différents pour simuler deux téléphones.</${Banner}>`
      : null}
    <${InfoLinks} />
  </div>`;
}
