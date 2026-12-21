// Choix d'un endroit, comme dans une appli de cartes : barre de recherche (adresses et lieux),
// « Ma position », ou « Choisir sur la carte » (repère au centre de la carte, adresse affichée).
import { html, useEffect, useRef, useState } from '../../vendor/htm-preact.js';
import { searchPlaces, reverseAddress } from '../services/geocode.js';

/** Adresse d'un point : objet { title, sub, label }, null pendant la recherche, false si inconnue. */
export function useAddress(p) {
  const [a, setA] = useState(null);
  const key = p && Number.isFinite(p.lat) ? `${p.lat.toFixed(5)},${p.lng.toFixed(5)}` : '';
  useEffect(() => {
    if (!key) return setA(false);
    let on = true;
    setA(null);
    reverseAddress(p).then((r) => on && setA(r || false));
    return () => {
      on = false;
    };
  }, [key]);
  return a;
}

/** Ligne « 12 Rue de Rivoli, 75004 Paris » pour un point de la carte. */
export function AddressLine({ p, fallback = '' }) {
  const a = useAddress(p);
  if (a) return html`<span class="addr">${a.sub ? `${a.title}, ${a.sub}` : a.title}</span>`;
  return html`<span class="addr muted">${a === null ? 'Recherche de l’adresse…' : fallback}</span>`;
}

const iconFor = (r) => {
  if (r.kind === 'me') return '◎';
  if (r.kind === 'map') return '📌';
  const s = `${r.sub || ''}`.toLowerCase();
  if (r.kind === 'poi') {
    if (/parking/.test(s)) return '🅿️';
    if (/gare|station|métro|tram/.test(s)) return '🚉';
    if (/musée|monument|château|église/.test(s)) return '🏛️';
    if (/hôpital|clinique|santé/.test(s)) return '🏥';
    if (/école|collège|lycée|université/.test(s)) return '🏫';
    return '📍';
  }
  return '📍';
};

/**
 * @param {object} p
 * @param {object} p.ctx
 * @param {object|null} p.value   { lat, lng, title, sub, label, kind: 'me'|'address'|'poi'|'map' }
 * @param {Function} p.onChange   reçoit l'endroit choisi (ou null)
 * @param {string} p.label        question affichée au-dessus (« Où allez-vous ? »)
 * @param {string} p.placeholder
 * @param {string} p.pickTitle    titre pendant le choix sur la carte
 */
export function PlacePicker({ ctx, value, onChange, label, placeholder = 'Rechercher une adresse ou un lieu', pickTitle }) {
  const [q, setQ] = useState(null); // null : on affiche l'endroit choisi ; texte : saisie en cours
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [noResult, setNoResult] = useState(false);
  const timer = useRef(null);
  const seq = useRef(0);
  const input = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const shown = q ?? (value ? value.title || (value.kind === 'me' ? 'Ma position' : 'Point choisi sur la carte') : '');

  const onInput = (e) => {
    const v = e.target.value;
    setQ(v);
    setNoResult(false);
    clearTimeout(timer.current);
    if (v.trim().length < 3) {
      seq.current++;
      setLoading(false);
      return setResults([]);
    }
    timer.current = setTimeout(async () => {
      const n = ++seq.current;
      setLoading(true);
      const r = await searchPlaces(v, { near: ctx.pos || value, providers: ctx.config.geocoders });
      if (n !== seq.current) return;
      setLoading(false);
      setResults(r);
      setNoResult(!r.length);
    }, 300);
  };
  const choose = (place) => {
    seq.current++;
    clearTimeout(timer.current);
    setQ(null);
    setResults([]);
    setLoading(false);
    setNoResult(false);
    onChange(place);
  };
  const clear = () => {
    choose(null);
    setQ('');
    input.current?.focus();
  };
  const mine = () => ctx.pos && choose({ kind: 'me', lat: ctx.pos.lat, lng: ctx.pos.lng, title: 'Ma position', sub: '', label: 'Ma position' });
  const onMap = () =>
    ctx.setUi({
      pick: {
        title: pickTitle || label,
        start: value || ctx.pos || null,
        onPick: (p) => choose(p),
      },
    });

  return html`<div class="place-picker">
    ${label ? html`<div class="place-label">${label}</div>` : null}
    <div class="place-search">
      <span class="place-search-icon" aria-hidden="true">⌕</span>
      <input
        ref=${input}
        class="place-input"
        value=${shown}
        placeholder=${placeholder}
        aria-label=${label || placeholder}
        autocomplete="off"
        enterkeyhint="search"
        onInput=${onInput}
        onFocus=${(e) => q === null && value && e.target.select()}
        onKeyDown=${(e) => e.key === 'Enter' && results[0] && (e.preventDefault(), choose(results[0]))}
      />
      ${shown ? html`<button type="button" class="place-clear" aria-label="Effacer" onClick=${clear}>✕</button>` : null}
    </div>
    ${loading ? html`<p class="muted small place-status">Recherche…</p>` : null}
    ${noResult ? html`<p class="muted small place-status">Aucun résultat. Essayez une autre orthographe, ou choisissez sur la carte.</p>` : null}
    ${results.length
      ? html`<div class="list suggestions place-results" role="listbox">
          ${results.map(
            (r) => html`<button type="button" role="option" class="list-item place-result" onClick=${() => choose(r)}>
              <span class="place-ico" aria-hidden="true">${iconFor(r)}</span>
              <span class="place-text"><b>${r.title}</b><span class="li-sub">${r.sub}</span></span>
            </button>`,
          )}
        </div>`
      : null}
    <div class="place-actions">
      <button type="button" class=${`place-action${value?.kind === 'me' ? ' on' : ''}`} disabled=${!ctx.pos} onClick=${mine}>
        <span aria-hidden="true">◎</span> Ma position
      </button>
      <button type="button" class=${`place-action${value?.kind === 'map' ? ' on' : ''}`} onClick=${onMap}>
        <span aria-hidden="true">🗺️</span> Choisir sur la carte
      </button>
    </div>
    ${value && q === null
      ? html`<div class="place-chosen" role="status">
          <span class="place-ico" aria-hidden="true">${iconFor(value)}</span>
          <span class="place-text">
            <b>${value.title || 'Endroit choisi'}</b>
            ${value.kind === 'me' || !value.sub ? html`<${AddressLine} p=${value} />` : html`<span class="addr">${value.sub}</span>`}
          </span>
        </div>`
      : null}
  </div>`;
}
