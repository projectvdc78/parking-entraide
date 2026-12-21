// Choix de la langue de l'appli (premier écran et « Mon profil »).
import { html } from '../../vendor/htm-preact.js';
import { LANGS } from '../core/i18n.js';
import { getLang, setLang } from '../services/i18n-dom.js';

/** Boutons de langue. Le nom de chaque langue n'est jamais traduit (« English » reste « English »). */
export function LangPicker({ ctx, compact = false }) {
  const current = getLang();
  const choose = async (code) => {
    if (code === current) return;
    // langue des notifications envoyées par le serveur
    if (ctx?.data?.me) await ctx.backend.call('updateProfile', { settings: { lang: code } }).catch(() => {});
    setLang(code);
  };
  return html`<div class=${`lang-picker${compact ? ' compact' : ''}`} role="radiogroup" aria-label="Langue" data-no-i18n>
    ${LANGS.map(
      (l) => html`<button type="button" role="radio" aria-checked=${l.code === current ? 'true' : 'false'} class=${`lang${l.code === current ? ' on' : ''}`} lang=${l.code} onClick=${() => choose(l.code)}>
        <span aria-hidden="true">${l.flag}</span> ${l.label}
      </button>`,
    )}
  </div>`;
}
