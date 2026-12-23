// Guidage jusqu'à la place : trajet sur la carte, prochaine consigne en grand, voix,
// recalcul si l'on s'écarte du trajet, et ouverture possible dans Waze / Google Maps / Plans.
import { html, useEffect, useRef, useState } from '../../vendor/htm-preact.js';
import CONFIG from '../../config.js';
import { fetchRoute, externalNavLinks } from '../services/routing.js';
import { routeProgress, isOffRoute, stepText, spokenDistance, stepIcon } from '../core/route.js';
import { distanceM } from '../core/geo.js';
import { distanceText, minutesText } from '../core/format.js';
import { speak, voiceEnabled, setVoiceEnabled, voiceSupported, unlockSpeech } from '../services/voice.js';

const REROUTE_EVERY_MS = 10000; // au plus un recalcul toutes les 10 s
const RETRY_AFTER_MS = 30000; // service indisponible : nouvel essai après 30 s
const ARRIVED_M = { car: 30, foot: 20 };
const GOAL = {
  spot: { here: 'la place est ici', to: "jusqu'à la place", aria: "Guidage jusqu'à la place" },
  car: { here: 'votre voiture est ici', to: "jusqu'à votre voiture", aria: "Guidage à pied jusqu'à votre voiture" },
};
const goalOf = (target) => GOAL[target?.goal] || GOAL.spot;

/** Itinéraire vers `target` depuis `pos`, recalculé quand le conducteur quitte le trajet. */
export function useRoute(target, pos) {
  const [st, setSt] = useState({ key: null, route: null, status: 'idle', n: 0 });
  const meta = useRef({ key: null, at: 0, busy: false });
  const mode = target?.mode === 'foot' ? 'foot' : 'car';
  const key = target ? `${mode}:${target.lat.toFixed(5)},${target.lng.toFixed(5)}` : null;

  useEffect(() => {
    const m = meta.current;
    if (!key || !pos || m.busy) return;
    const now = Date.now();
    const cur = st.key === key ? st : null;
    let need = false;
    if (m.key !== key) need = true; // nouvelle destination
    else if (cur?.route) need = now - m.at > REROUTE_EVERY_MS && isOffRoute(routeProgress(cur.route, pos), pos.acc);
    else if (cur?.status === 'error') need = now - m.at > RETRY_AFTER_MS;
    if (!need) return;
    m.key = key;
    m.at = now;
    m.busy = true;
    fetchRoute(pos, target, { mode })
      .then((route) => setSt((s) => ({ key, route: route || (s.key === key ? s.route : null), status: route ? 'ok' : 'error', n: s.n + 1 })))
      .catch(() => setSt((s) => ({ key, route: s.key === key ? s.route : null, status: s.key === key && s.route ? 'ok' : 'error', n: s.n })))
      .finally(() => {
        m.busy = false;
      });
  }, [key, pos?.lat, pos?.lng, st]);

  if (!key) return null;
  const s = st.key === key ? st : { status: 'loading', route: null, n: 0 };
  return {
    target,
    route: s.route,
    status: s.status === 'idle' ? 'loading' : s.status,
    version: s.n,
    progress: s.route && pos ? routeProgress(s.route, pos) : null,
    mode,
    arrived: !!(pos && distanceM(pos, target) <= ARRIVED_M[mode]),
  };
}

const ARROWS = { left: '↰', right: '↱', straight: '↑', uturn: '↶', roundabout: '⟲', arrive: 'P' };

/** Consignes vocales : « Dans 300 mètres… » puis « Tournez… » juste avant, et l'arrivée. */
function useVoiceGuidance(nav, active) {
  const said = useRef(new Set());
  const lastVersion = useRef(0);
  useEffect(() => {
    if (!active || !nav?.route) return;
    const p = nav.progress;
    if (nav.arrived) {
      if (!said.current.has('arrive')) {
        said.current.add('arrive');
        speak(`Vous êtes arrivé : ${goalOf(nav.target).here}.`);
      }
      return;
    }
    if (!p?.next) return;
    const v = nav.version;
    const k = (what) => `${v}:${p.nextIndex}:${what}`;
    const text = stepText(p.next);
    if (lastVersion.current !== v) {
      // premier calcul ou nouvel itinéraire après un écart
      const first = lastVersion.current === 0;
      lastVersion.current = v;
      said.current.add(k('far'));
      speak(`${first ? `C'est parti : ${minutesText(Math.max(1, Math.round(p.remainingS / 60)))} ${goalOf(nav.target).to}.` : 'Nouvel itinéraire.'} Dans ${spokenDistance(p.toNextM)}, ${text.charAt(0).toLowerCase()}${text.slice(1)}.`);
      return;
    }
    if (p.toNextM <= 45 && !said.current.has(k('near'))) {
      said.current.add(k('near'));
      said.current.add(k('far'));
      speak(`${text}.`);
    } else if (p.toNextM <= 300 && p.toNextM > 90 && !said.current.has(k('far'))) {
      said.current.add(k('far'));
      speak(`Dans ${spokenDistance(p.toNextM)}, ${text.charAt(0).toLowerCase()}${text.slice(1)}.`);
    }
  }, [active, nav?.version, nav?.progress?.nextIndex, Math.round((nav?.progress?.toNextM || 0) / 10), nav?.arrived]);
}

function ExternalNav({ target, mode }) {
  return externalNavLinks(target, mode).map((l) => html`<a class="btn btn-ghost btn-sm" href=${l.href} target="_blank" rel="noopener" data-nav=${l.id}>${l.label}</a>`);
}

/**
 * Panneau de guidage.
 * @param {{ nav: object, voice?: boolean, onStop?: Function }} p  voice : consignes lues à voix haute
 */
export function NavPanel({ nav, voice = true, onStop = null }) {
  const [, force] = useState(0);
  const voiceOn = voice && voiceSupported() && voiceEnabled();
  useVoiceGuidance(nav, voiceOn);
  if (!nav) return null;
  const p = nav.progress;
  let main;
  if (nav.arrived) {
    main = html`<div class="nav-next"><span class="nav-arrow" aria-hidden="true">${nav.target.goal === 'car' ? '🚗' : 'P'}</span><div class="nav-instruction">Vous êtes arrivé : ${goalOf(nav.target).here}.</div></div>`;
  } else if (p?.next) {
    main = html`<div class="nav-next">
        <span class="nav-arrow" aria-hidden="true">${ARROWS[stepIcon(p.next)]}</span>
        <div>
          <div class="nav-dist">${distanceText(p.toNextM)}</div>
          <div class="nav-instruction">${stepText(p.next)}</div>
        </div>
      </div>
      <div class="muted small nav-meta">Reste ${distanceText(p.remainingM)} · environ ${minutesText(Math.max(1, Math.round(p.remainingS / 60)))}</div>`;
  } else if (nav.status === 'error') {
    main = html`<p class="nav-instruction">Itinéraire indisponible pour le moment (nouvel essai automatique).</p>`;
  } else {
    main = html`<p class="muted">${p === null && nav.status === 'ok' ? 'En attente de votre position…' : 'Calcul de l’itinéraire…'}</p>`;
  }
  const foot = nav.mode === 'foot';
  return html`<div class=${`nav-panel${foot ? ' nav-foot' : ''}`} role="region" aria-label=${goalOf(nav.target).aria}>
    ${main}
    <div class="nav-actions">
      ${voice && voiceSupported()
        ? html`<button type="button" class="btn btn-ghost btn-sm" aria-pressed=${voiceOn ? 'true' : 'false'} onClick=${() => (unlockSpeech(), setVoiceEnabled(!voiceEnabled()), force((x) => x + 1))}>
            ${voiceOn ? '🔊 Voix' : '🔇 Voix coupée'}
          </button>`
        : null}
      <${ExternalNav} target=${nav.target} mode=${nav.mode} />
      ${onStop ? html`<button type="button" class="btn btn-ghost btn-sm" onClick=${onStop}>Arrêter le guidage</button>` : null}
    </div>
    ${foot ? null : html`<p class="muted small">Avec Waze ou Google Maps, revenez sur Parkavoo en arrivant pour confirmer.</p>`}
    ${CONFIG.routing?.attribution ? html`<p class="muted tiny">${CONFIG.routing.attribution}</p>` : null}
  </div>`;
}
