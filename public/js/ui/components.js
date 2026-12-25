// Composants d'interface réutilisables (gros boutons, choix, fenêtres…).
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../vendor/htm-preact.js';

export function Btn({ kind = 'primary', big = false, disabled = false, onClick, children, label, class: cls = '', type = 'button', busy = false }) {
  return html`<button
    type=${type}
    class=${`btn btn-${kind}${big ? ' btn-big' : ''} ${cls}`}
    disabled=${disabled || busy}
    aria-label=${label}
    aria-busy=${busy ? 'true' : 'false'}
    onClick=${onClick}
  >
    ${busy ? html`<span class="spinner" aria-hidden="true"></span>` : null}${children}
  </button>`;
}

/** Rangée de gros choix (un seul sélectionné). options : [{value, label, hint}] */
export function Chips({ options, value, onChange, columns, size = 'md', label }) {
  return html`<div class=${`chips chips-${size}`} role="radiogroup" aria-label=${label} style=${columns ? `grid-template-columns:repeat(${columns},1fr)` : ''}>
    ${options.map(
      (o) => html`<button
        type="button"
        role="radio"
        aria-checked=${value === o.value ? 'true' : 'false'}
        class=${`chip${value === o.value ? ' on' : ''}${o.wide ? ' chip-wide' : ''}`}
        onClick=${() => onChange(o.value)}
      >
        <span class="chip-label">${o.label}</span>
        ${o.hint ? html`<span class="chip-hint">${o.hint}</span>` : null}
      </button>`,
    )}
  </div>`;
}

export function Card({ tone = '', children, class: cls = '' }) {
  return html`<div class=${`card ${tone ? `card-${tone}` : ''} ${cls}`}>${children}</div>`;
}

export function Banner({ tone = 'info', icon, children }) {
  return html`<div class=${`banner banner-${tone}`} role=${tone === 'danger' || tone === 'warn' ? 'alert' : 'status'}>
    ${icon ? html`<span class="banner-icon" aria-hidden="true">${icon}</span>` : null}
    <div>${children}</div>
  </div>`;
}

/**
 * Le clavier du téléphone ne réduit pas la page : il en cache le bas, et le téléphone la pousse vers le haut.
 * Sans cela, la croix ou le bouton d'une fenêtre peut se retrouver hors de l'écran. La fenêtre suit donc la
 * partie réellement visible (visualViewport).
 */
function useVisibleArea(ref) {
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;
    const fit = () => {
      const zoomed = vv.scale > 1.05; // zoom avec deux doigts : on ne touche à rien
      el.style.top = zoomed ? '' : `${Math.round(vv.offsetTop)}px`;
      el.style.height = zoomed ? '' : `${Math.round(vv.height)}px`;
      el.classList.toggle('tight', !zoomed && vv.height < 460);
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
      window.scrollTo(0, 0); // l'iPhone laisse parfois la page décalée quand le clavier se referme
    };
  }, []);
}

export function Modal({ children, onClose, tone = '' }) {
  const back = useRef(null);
  useVisibleArea(back);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return html`<div class="modal-back" ref=${back} onClick=${(e) => e.target === e.currentTarget && onClose && onClose()}>
    <div class=${`modal ${tone ? `modal-${tone}` : ''}`} role="dialog" aria-modal="true">${children}</div>
  </div>`;
}

/** Barre de temps restant jusqu'à `until` (horloge `now()` fournie). */
export function Countdown({ until, from, now, label }) {
  const [, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((x) => x + 1), 250);
    return () => clearInterval(id);
  }, []);
  const n = now();
  const left = Math.max(0, until - n);
  const total = Math.max(1, until - (from || n));
  const pct = Math.max(0, Math.min(100, (left / total) * 100));
  return html`<div class="countdown" aria-label=${label}>
    <div class="countdown-bar" style=${`width:${pct}%`}></div>
    <span class="countdown-text">${label ? `${label} : ` : ''}${Math.ceil(left / 1000)} s</span>
  </div>`;
}

/** Rangée de boutons « icône + mot », toujours tous visibles. items : [{ icon, label, onClick, badge, tone }] */
export function Tools({ items }) {
  return html`<div class="tools">
    ${items.filter(Boolean).map(
      (t) => html`<button type="button" class=${`tool${t.tone ? ` tool-${t.tone}` : ''}`} onClick=${t.onClick}>
        <span class="tool-ico" aria-hidden="true">${t.icon}${t.badge ? html`<span class="tool-badge">${t.badge}</span>` : null}</span>
        <span class="tool-label">${t.label}</span>
      </button>`,
    )}
  </div>`;
}

export function Field({ label, children, hint }) {
  return html`<label class="field">
    <span class="field-label">${label}</span>
    ${children}
    ${hint ? html`<span class="field-hint">${hint}</span>` : null}
  </label>`;
}

export function Section({ title, children, step }) {
  return html`<section class="section">
    ${title ? html`<h2 class="section-title">${step ? html`<span class="step">${step}</span>` : null}${title}</h2>` : null}
    ${children}
  </section>`;
}

export function Stepper({ value, onChange, min, max, step = 1, unit = '' }) {
  return html`<div class="stepper">
    <button type="button" class="btn btn-ghost" aria-label="Moins" onClick=${() => onChange(Math.max(min, +(value - step).toFixed(2)))}>−</button>
    <span class="stepper-value">${String(value).replace('.', ',')} ${unit}</span>
    <button type="button" class="btn btn-ghost" aria-label="Plus" onClick=${() => onChange(Math.min(max, +(value + step).toFixed(2)))}>+</button>
  </div>`;
}

export function Toasts({ items, onDismiss }) {
  return html`<div class="toasts" aria-live="polite">
    ${items.map(
      (t) => html`<div class=${`toast toast-${t.level}`} key=${t.id} onClick=${() => onDismiss(t.id)}>
        <span>${t.text}</span>
      </div>`,
    )}
  </div>`;
}

export function Swatch({ color }) {
  return html`<span class="swatch" style=${`background:${color}`} aria-hidden="true"></span>`;
}

/** Plaque d'immatriculation, présentée comme une vraie plaque (bande bleue « F » si format français). */
export function Plate({ plate, french }) {
  if (!plate) return null;
  const fr = french ?? (/^[A-Z•]{2}-[0-9•]{3}-[A-Z•]{2}$/.test(plate) || /^[0-9•]{1,4} [A-Z•]{1,3} [0-9A-Z•]{2,3}$/.test(plate));
  return html`<span class=${`plate${fr ? ' plate-fr' : ''}`} aria-label=${`Plaque ${plate}`}>${fr ? html`<span class="plate-band" aria-hidden="true">F</span>` : null}<span class="plate-text">${plate}</span></span>`;
}
