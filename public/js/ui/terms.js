// Conditions d'utilisation : case à cocher à la création du profil, et écran d'acceptation pour un
// profil créé avant (ou quand une nouvelle version est publiée : RULES.termsVersion).
import { html, useState } from '../../vendor/htm-preact.js';
import { Btn, Section } from './components.js';
import { getLang } from '../services/i18n-dom.js';
import { RULES } from '../core/rules.js';
import { DeleteAccount } from './screens/profile.js';

/** Page des conditions dans la langue de l'appli. */
export const termsPage = () => (getLang() === 'en' ? 'terms.html' : 'conditions.html');

export function TermsCheck({ checked, onChange }) {
  return html`<label class="terms-check">
    <input type="checkbox" checked=${checked} onChange=${(e) => onChange(e.target.checked)} />
    <span>J'ai 18 ans ou plus et j'accepte les <a href=${termsPage()} target="_blank" rel="noopener">conditions d'utilisation</a>.</span>
  </label>`;
}

export function TermsGate({ ctx }) {
  const [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    try {
      await ctx.act('acceptTerms', { version: ctx.view.me.terms?.version || RULES.termsVersion });
    } finally {
      setBusy(false);
    }
  };
  return html`<div class="terms-gate">
    <${Section} title="Conditions d'utilisation">
      <p>Pour continuer à utiliser Parkavoo, lisez et acceptez nos conditions d'utilisation. En résumé :</p>
      <ul class="terms-summary">
        <li>Il faut avoir 18 ans ou plus et le droit de conduire.</li>
        <li>Parkavoo ne vend ni ne réserve aucune place : une place annoncée n'est jamais garantie.</li>
        <li>Pas d'argent entre conducteurs : les points ne s'achètent pas.</li>
        <li>On ne manipule pas son téléphone en conduisant, on respecte le code de la route et les autres conducteurs.</li>
        <li>Pas de triche ni de faux départ : les abus sont signalés et peuvent mener à une suspension.</li>
      </ul>
      <p><a href=${termsPage()} target="_blank" rel="noopener">Lire les conditions d'utilisation en entier</a></p>
      <${Btn} big kind="primary" busy=${busy} onClick=${accept}>J'ai 18 ans ou plus et j'accepte</${Btn}>
      <p class="muted small">Vous n'êtes pas d'accord ? Vous pouvez supprimer votre compte et toutes vos données.</p>
      <${DeleteAccount} ctx=${ctx} />
    </${Section}>
  </div>`;
}
