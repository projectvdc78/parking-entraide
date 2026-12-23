// Premier lancement : principe, pseudonyme (ou compte Google), puis premier véhicule.
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Field, Section, Banner, Card } from '../components.js';
import { VehicleWizard } from './vehicle.js';
import { InfoLinks } from '../info-links.js';
import { GoogleButton } from '../google-button.js';
import { LocationNotice } from '../location-notice.js';
import { pendingReferral } from '../../services/invite.js';
import { LangPicker } from '../lang-picker.js';
import { TermsCheck } from '../terms.js';
import { RULES } from '../../core/rules.js';
import { FounderPromo } from '../founder.js';

export function Onboarding({ ctx }) {
  const { view, backend, modeInfo } = ctx;
  const [pseudo, setPseudo] = useState('');
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(null); // nouveau compte Google : { credential } en attente du pseudo
  const [noGoogle, setNoGoogle] = useState(false);
  const [terms, setTerms] = useState(false);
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
      const opts = { terms: RULES.termsVersion };
      if (google) await backend.loginGoogle(google.credential, { pseudo: pseudo.trim(), ...opts });
      else await backend.register(pseudo.trim(), opts);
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

  const ready = pseudo.trim().length >= 2 && terms;
  const pseudoForm = (title) => html`<${Section} title=${title}>
    <${Field} label="Pseudonyme" hint="Visible par les conducteurs avec qui vous échangez une place. Pas de nom complet ni de téléphone.">
      <input class="input" maxlength="24" value=${pseudo} placeholder="ex. Paul" onInput=${(e) => setPseudo(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && ready && create()} />
    </${Field}>
    <${TermsCheck} checked=${terms} onChange=${setTerms} />
    <${Btn} big kind="primary" disabled=${!ready} busy=${busy} onClick=${create}>Créer mon profil</${Btn}>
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

  return html`<div class="onboarding">
    <${LangPicker} ctx=${ctx} compact />
    <div class="hero">
      <h1 class="wordmark"><i class="pk">P</i>arkav<i class="oo">oo</i></h1>
      <p class="tagline">Transmettez votre place à un conducteur qui en cherche une.</p>
    </div>
    ${backend.mode === 'online' && pendingReferral()
      ? html`<${Banner} tone="success" icon="🎁">Un ami vous invite (code <b>${pendingReferral()}</b>) : il sera enregistré à la création de votre profil, et vous recevrez des points de bienvenue après votre premier échange.</${Banner}>`
      : null}
    <${FounderPromo} ctx=${ctx} />
    <div class="principle">
      <b>J'aide les autres</b> → <b>je gagne des points</b> → <b>je suis prioritaire</b> quand j'ai besoin d'une place.
    </div>
    <ul class="how">
      <li><span class="how-dot blue" aria-hidden="true">⌕</span><span><b>Je cherche une place</b> près de ma destination.</span></li>
      <li><span class="how-dot green" aria-hidden="true">⇥</span><span><b>Je vais libérer ma place</b> : l'appli trouve le bon conducteur.</span></li>
      <li><span class="how-dot amber" aria-hidden="true">!</span><span><b>Je signale une place libre</b> vue en passant.</span></li>
      <li><span class="how-dot violet" aria-hidden="true">🚶</span><span><b>Je retrouve ma voiture</b> garée, à pied.</span></li>
    </ul>

    <${LocationNotice} ctx=${ctx} waiting />
    ${account}
    <${InfoLinks} />
  </div>`;
}
