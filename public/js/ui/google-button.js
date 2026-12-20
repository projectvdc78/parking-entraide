// Bouton « Continuer avec Google » (rendu par Google) avec gestion des erreurs.
import { html, useEffect, useRef, useState } from '../../vendor/htm-preact.js';
import { renderGoogleButton } from '../services/google.js';

/**
 * @param {object} p
 * @param {string} p.clientId
 * @param {(credential: string) => Promise<void>} p.onCredential
 * @param {string} [p.text]  'continue_with' | 'signin_with' | 'signup_with'
 */
export function GoogleButton({ clientId, onCredential, text = 'continue_with' }) {
  const el = useRef(null);
  const handler = useRef(onCredential);
  handler.current = onCredential;
  const [state, setState] = useState('loading'); // loading | ready | unavailable | busy
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    renderGoogleButton(el.current, {
      clientId,
      text,
      onCredential: async (credential) => {
        setError(null);
        setState('busy');
        try {
          await handler.current(credential);
        } catch (e) {
          if (alive) setError(e.message || 'Connexion impossible.');
        } finally {
          if (alive) setState('ready');
        }
      },
    }).then(
      () => alive && setState('ready'),
      () => alive && setState('unavailable'),
    );
    return () => {
      alive = false;
    };
  }, [clientId, text]);

  // le bouton est dessiné par Google dans la div « google-slot » : aucune prop variable dessus
  return html`<div class=${`google-login${state === 'busy' ? ' busy' : ''}`} aria-busy=${state === 'busy' ? 'true' : 'false'}>
    <div class="google-slot" ref=${el}></div>
    ${state === 'loading' ? html`<p class="muted small center">Chargement de la connexion Google…</p>` : null}
    ${state === 'busy' ? html`<p class="muted small center">Connexion en cours…</p>` : null}
    ${state === 'unavailable' ? html`<p class="form-error">Connexion Google indisponible pour le moment (réseau ou bloqueur de contenu).</p>` : null}
    ${error ? html`<p class="form-error" role="alert">${error}</p>` : null}
  </div>`;
}
