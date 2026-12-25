// Compte par e-mail et mot de passe : créer, se connecter, mot de passe oublié, ajouter à un profil existant.
import { html, useState } from '../../vendor/htm-preact.js';
import { Btn, Field } from './components.js';
import { TermsCheck } from './terms.js';
import { RULES } from '../core/rules.js';
import { cleanResetCode, normalizeEmail, passwordProblem } from '../core/account.js';

/** Même adresse que dans les pages d'information. */
const CONTACT = 'contact.parkavoo@gmail.com';

const EmailInput = ({ value, onInput }) => html`<${Field} label="Adresse e-mail">
  <input class="input" type="email" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck=${false} maxlength="254" placeholder="ex. paul@exemple.fr" value=${value} onInput=${(e) => onInput(e.target.value)} />
</${Field}>`;

/** Mot de passe, avec « Voir » : on vérifie ce qu'on tape, sans devoir l'écrire deux fois. */
function PasswordInput({ value, onInput, fresh, label }) {
  const [shown, setShown] = useState(false);
  return html`<${Field} label=${label} hint=${fresh ? '8 caractères au moins.' : null}>
    <div class="password">
      <input class="input" type=${shown ? 'text' : 'password'} autocomplete=${fresh ? 'new-password' : 'current-password'} autocapitalize="none" spellcheck=${false} maxlength="128" value=${value} onInput=${(e) => onInput(e.target.value)} />
      <button type="button" class="link small" aria-pressed=${shown ? 'true' : 'false'} onClick=${() => setShown(!shown)}>${shown ? 'Cacher' : 'Voir'}</button>
    </div>
  </${Field}>`;
}

/**
 * Formulaire commun. mode : 'create' (nouveau compte), 'open' (connexion), 'recover' (code de secours),
 * 'attach' (e-mail et mot de passe pour le profil de ce téléphone).
 */
export function AccountForm({ ctx, mode, email: first = '', onDone = () => {}, onMode = () => {} }) {
  const [email, setEmail] = useState(first);
  const [password, setPassword] = useState('');
  const [pseudo, setPseudo] = useState('');
  const [code, setCode] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fresh = mode !== 'open';
  const changing = mode === 'recover' || (mode === 'attach' && !!first);
  const label = { create: 'Créer mon compte', open: 'Me connecter', recover: 'Changer mon mot de passe', attach: 'Enregistrer' }[mode];

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const problem =
      mode === 'create' && pseudo.trim().length < 2
        ? 'Choisissez un pseudonyme (2 lettres au moins).'
        : !normalizeEmail(email)
          ? 'Adresse e-mail incorrecte.'
          : mode === 'recover' && cleanResetCode(code).length < 10
            ? 'Recopiez le code reçu par e-mail.'
            : fresh
              ? passwordProblem(password, email)
              : password
                ? null
                : 'Tapez votre mot de passe.';
    if (problem) return setError(problem);
    if (mode === 'create' && !terms) return setError("Cochez la case pour accepter les conditions d'utilisation.");
    setError(null);
    setBusy(true);
    try {
      const r = await ctx.backend.account(mode, { email, password, pseudo: pseudo.trim(), code: cleanResetCode(code), terms: RULES.termsVersion });
      onDone(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return html`<form class="account-form" novalidate onSubmit=${submit}>
    ${mode === 'create'
      ? html`<${Field} label="Pseudonyme" hint="Le seul nom que voient les autres conducteurs.">
          <input class="input" maxlength="24" autocomplete="nickname" value=${pseudo} placeholder="ex. Paul" onInput=${(e) => setPseudo(e.target.value)} />
        </${Field}>`
      : null}
    <${EmailInput} value=${email} onInput=${setEmail} />
    ${mode === 'recover'
      ? html`<${Field} label="Code reçu par e-mail">
          <input class="input" autocomplete="one-time-code" autocapitalize="characters" spellcheck=${false} maxlength="16" placeholder="ABCDE-FGHJK" value=${code} onInput=${(e) => setCode(e.target.value)} />
        </${Field}>`
      : null}
    <${PasswordInput} value=${password} onInput=${setPassword} fresh=${fresh} label=${changing ? 'Nouveau mot de passe' : 'Mot de passe'} />
    ${mode === 'create' ? html`<${TermsCheck} checked=${terms} onChange=${setTerms} />` : null}
    ${error ? html`<p class="form-error" role="alert">${error}</p>` : null}
    <${Btn} big type="submit" kind="primary" busy=${busy}>${label}</${Btn}>
    ${mode === 'open' ? html`<button type="button" class="link center small" onClick=${() => onMode('forgot', email)}>Mot de passe oublié ?</button>` : null}
  </form>`;
}

/** Mot de passe oublié : l'équipe envoie un code à l'adresse du compte (pas d'e-mail automatique). */
export function ForgotPassword({ email, onMode }) {
  const known = normalizeEmail(email);
  const subject = encodeURIComponent('Mot de passe oublié');
  return html`<div class="forgot">
    <ol class="steps-list">
      <li>Écrivez-nous <b>depuis l'adresse e-mail de votre compte</b>.</li>
      <li>Nous vous répondons avec un code, valable 48 heures.</li>
      <li>Tapez ce code ici et choisissez un nouveau mot de passe.</li>
    </ol>
    <a class="btn btn-primary btn-big" href=${`mailto:${CONTACT}?subject=${subject}`}>Demander un code</a>
    <${Btn} kind="ghost" class="btn-wide" onClick=${() => onMode('recover', known || '')}>J'ai reçu un code</${Btn}>
    <p class="muted small">Encore connecté sur un autre téléphone ? Changez-y le mot de passe dans « Mon profil », sans attendre.</p>
  </div>`;
}
