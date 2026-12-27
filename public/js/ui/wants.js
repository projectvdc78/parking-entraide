// Places souhaitées : gratuites seulement, droit aux places handicap ou de recharge.
// La carte handicap est une information sensible : elle reste sur ce téléphone, et n'est envoyée
// qu'avec une recherche (effacée du serveur dans l'heure qui suit la fin de celle-ci) ou avec une
// alerte (gardée par le serveur, qui doit trier appli fermée, jusqu'à la suppression de l'alerte).
import { html } from '../../vendor/htm-preact.js';
import { Chips } from './components.js';

const KEY = 'pe-wants';
const NONE = { freeOnly: false, pmr: false, electric: false };

export function loadWants(userId) {
  try {
    const { id, ...w } = JSON.parse(localStorage.getItem(KEY) || '{}');
    return id === userId ? { ...NONE, ...w } : NONE;
  } catch {
    return NONE;
  }
}
export function saveWants(userId, w) {
  if (w.freeOnly || w.pmr || w.electric) localStorage.setItem(KEY, JSON.stringify({ id: userId, ...w }));
  else localStorage.removeItem(KEY);
}
export const forgetWants = () => localStorage.removeItem(KEY);

export function WantsFields({ value, onChange, note = null }) {
  const check = (key, label) => html`<label class="check">
    <input type="checkbox" checked=${value[key]} onChange=${(e) => onChange({ ...value, [key]: e.target.checked })} />
    <span>${label}</span>
  </label>`;
  return html`<${Chips}
      options=${[{ value: false, label: 'Gratuites et payantes' }, { value: true, label: 'Gratuites seulement' }]}
      value=${value.freeOnly}
      onChange=${(freeOnly) => onChange({ ...value, freeOnly })}
      columns=${2}
      label="Places souhaitées"
    />
    ${check('pmr', "J'ai la carte de stationnement handicap")} ${check('electric', 'Ma voiture est électrique')}
    <p class="muted small">Sans ces cases, les places handicap et de recharge ne vous sont pas proposées.</p>
    ${note ? html`<p class="muted small">${note}</p>` : null}`;
}
