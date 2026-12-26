// Carte (Leaflet + Plan IGN, OpenStreetMap hors de France).
import { html, useEffect, useRef } from '../../vendor/htm-preact.js';
import * as L from '../../vendor/leaflet/leaflet-src.esm.js';
import CONFIG from '../../config.js';

const ICONS = {
  dest: () => '<div class="pin pin-dest">🏁</div>',
  spot: (o) => `<div class="pin pin-spot">P${o.label ? `<span>${o.label}</span>` : ''}</div>`,
  parking: (o) => `<div class="pin pin-parking${o.gold ? ' gold' : ''}">🚗</div>`,
  report: (o) => `<div class="pin pin-report${o.compatible === false ? ' dim' : ''}">P?</div>`,
  car: (o) => `<div class="pin pin-car${o.gold ? ' gold' : ''}" style="--c:${o.color || '#334155'}">🚘</div>`,
  walker: () => '<div class="pin pin-walker">🚶</div>',
  pick: () => '<div class="pin pin-pick">＋</div>',
};

function icon(type, o) {
  return L.divIcon({ className: 'pe-icon', html: ICONS[type](o), iconSize: [40, 40], iconAnchor: [20, 20] });
}

// Ma position : une flèche tournée dans le sens de la marche, un point quand le cap est inconnu
const ME_HTML = `<div class="me-mark"><div class="me-halo"></div><div class="me-turn">
  <svg class="me-arrow" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#fff"/><path d="M24 8 36.5 37 24 30.8 11.5 37z" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>
  </div><div class="me-dot"></div></div>`;
const AHEAD = 0.2; // en suivi : part de la carte gardée libre devant soi
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {object} p
 * @param {Array} p.layers   éléments à dessiner
 * @param {{key:string, points:Array}} [p.fit]  recadrage quand `key` change
 * @param {boolean} [p.picking]  choix d'un endroit : repère fixe au centre, on déplace la carte
 * @param {Function} [p.onCenter]  centre de la carte pendant le choix (à chaque arrêt du déplacement)
 * @param {{key:any, lat:number, lng:number, zoom?:number}} [p.centerOn]  recentrage quand `key` change
 * @param {string} [p.size]  'full' | 'large' | 'medium' | 'small' | 'hidden'
 * @param {{lat:number, lng:number, acc?:number, heading?:number|null, sim?:boolean}} [p.me]  ma position (glisse d'un point à l'autre)
 * @param {{key:any, zoom:number, ahead?:boolean}} [p.follow]  la carte reste centrée sur moi ; key : redemander le zoom prévu
 * @param {Function} [p.onDrag]  la personne a déplacé la carte à la main
 * @param {string} [p.credit]  source de l'itinéraire affiché
 */
export function MapView({ layers = [], fit, picking = false, onCenter, centerOn, size = 'medium', center, me = null, follow = null, onDrag, credit = null }) {
  const el = useRef(null);
  const map = useRef(null);
  const group = useRef(null);
  const lastFit = useRef(null);
  const fitTimer = useRef(null);
  const refit = useRef(null); // cadrage en cours, refait si la carte change de hauteur
  const centerRef = useRef(onCenter);
  centerRef.current = onCenter;
  const moveTimer = useRef(null);
  const dragRef = useRef(onDrag);
  dragRef.current = onDrag;
  // marqueur « moi » : gardé d'une position à l'autre (contrairement aux autres repères, redessinés)
  const mine = useRef({ marker: null, ring: null, shown: null, turn: null, raf: 0, at: 0 });
  // suivi : zoom voulu, et zoom choisi par la personne (gardé jusqu'au prochain recentrage)
  const chase = useRef({ on: false, key: null, asked: null, manual: false });
  const pickingRef = useRef(picking);
  pickingRef.current = picking;

  useEffect(() => {
    const c = center || CONFIG.defaultCenter;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([c.lat, c.lng], 15);
    const tiles = L.tileLayer(CONFIG.tiles.url, { maxZoom: CONFIG.tiles.maxZoom || 19, attribution: CONFIG.tiles.attribution }).addTo(m);
    // tuile absente (hors de France) : une seule nouvelle demande, au fond de carte de secours
    tiles.on('tileerror', ({ tile, coords }) => {
      if (!CONFIG.tiles.fallbackUrl || tile.dataset.fallback) return;
      tile.dataset.fallback = '1';
      tile.src = L.Util.template(CONFIG.tiles.fallbackUrl, coords);
    });
    m.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    // pendant le choix d'un endroit : toucher la carte y amène le repère
    m.on('click', (e) => {
      if (pickingRef.current) m.panTo(e.latlng, { animate: true });
    });
    const emitCenter = () => {
      if (!pickingRef.current || !centerRef.current) return;
      const c = m.getCenter();
      centerRef.current({ lat: c.lat, lng: c.lng });
    };
    m.on('movestart', () => el.current?.parentElement?.classList.add('moving'));
    m.on('moveend', () => {
      el.current?.parentElement?.classList.remove('moving');
      emitCenter();
    });
    group.current = L.layerGroup().addTo(m);
    m.on('dragstart', () => dragRef.current?.());
    // zoom changé à la main pendant le suivi : on garde ce zoom
    m.on('zoomend', () => {
      const c = chase.current;
      if (c.on && c.asked != null && m.getZoom() !== c.asked) c.manual = true;
    });
    map.current = m;
    const ro = new ResizeObserver(() => {
      m.invalidateSize({ pan: true, animate: false });
      if (chase.current.on) keepCentered.current(0);
      else refit.current?.();
    });
    ro.observe(el.current);
    // zoom à la main (molette, deux doigts, boutons) sur une carte cadrée : on ne la recadre plus toute seule
    const byHand = (e) => {
      const zoomed = e.type === 'wheel' || (e.type === 'touchstart' && e.touches.length > 1) || (e.type === 'click' && e.target.closest?.('.leaflet-control-zoom'));
      if (zoomed && !chase.current.on) dragRef.current?.();
    };
    for (const t of ['wheel', 'touchstart', 'click']) el.current.addEventListener(t, byHand, { passive: true, capture: true });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(mine.current.raf);
      m.remove();
    };
  }, []);

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    g.clearLayers();
    for (const l of layers) {
      if (l?.type === 'route') {
        // itinéraire : liseré blanc + trait bleu, sous les marqueurs
        if (!l.points?.length) continue;
        const style = l.preview ? { color: '#2563eb', weight: 5, opacity: 0.55, dashArray: '8 8' } : { color: '#2563eb', weight: 8, opacity: 0.95 };
        L.polyline(l.points, { color: '#fff', weight: style.weight + 4, opacity: 0.9, interactive: false, className: 'route-casing' }).addTo(g);
        L.polyline(l.points, { ...style, interactive: false, className: 'route-line' }).addTo(g);
        continue;
      }
      if (!l || !Number.isFinite(l.lat)) continue;
      const ll = [l.lat, l.lng];
      if (l.type === 'radius') {
        L.circle(ll, { radius: l.radiusM, color: l.color || '#1d4ed8', weight: 2, fillOpacity: 0.06, dashArray: l.dashed ? '6 6' : null, interactive: false }).addTo(g);
        continue;
      }
      if (l.type === 'approx') {
        L.circle(ll, { radius: l.radiusM, color: '#7c3aed', weight: 1, fillOpacity: 0.12, dashArray: '4 4', interactive: false }).addTo(g);
        L.marker(ll, { icon: icon('walker', l), interactive: false }).addTo(g);
        continue;
      }
      const mk = L.marker(ll, { icon: icon(l.type, l), zIndexOffset: l.type === 'spot' ? 500 : 0, keyboard: false });
      if (l.title) mk.bindTooltip(l.title, { direction: 'top', offset: [0, -16] });
      if (l.onClick) mk.on('click', l.onClick);
      mk.addTo(g);
    }
  }, [layers]);

  useEffect(() => {
    const m = map.current;
    if (!fit) refit.current = null;
    if (!m || !fit || !fit.key || fit.key === lastFit.current) return;
    const pts = (fit.points || []).filter((p) => p && Number.isFinite(p.lat));
    if (!pts.length) return;
    lastFit.current = fit.key;
    const apply = (animate) => {
      m.invalidateSize({ pan: false });
      if (pts.length === 1) m.setView([pts[0].lat, pts[0].lng], fit.zoom || 16, { animate });
      else {
        // la consigne en haut et les boutons à droite ne doivent rien cacher
        const top = el.current.parentElement?.parentElement?.querySelector('.nav-banner')?.offsetHeight || 0;
        const v = Math.min(34, Math.max(8, (m.getSize().y - top - 80) / 2));
        m.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), { paddingTopLeft: [36, v + top], paddingBottomRight: [58, v], maxZoom: 17, animate });
      }
    };
    refit.current = () => apply(false);
    apply(true);
    // la carte peut changer de hauteur en même temps (transition CSS) : on recadre une fois stabilisée
    // (minuteur gardé dans une ref : les re-rendus fréquents ne doivent pas l'annuler)
    clearTimeout(fitTimer.current);
    const key = fit.key;
    fitTimer.current = setTimeout(() => map.current === m && lastFit.current === key && apply(false), 320);
  }, [fit && fit.key, fit && fit.points]);

  // Ma position : le repère glisse jusqu'au nouveau point au lieu de sauter
  const glideMs = useRef(0);
  useEffect(() => {
    const m = map.current;
    const S = mine.current;
    if (!m) return;
    if (!me || !Number.isFinite(me.lat)) {
      cancelAnimationFrame(S.raf);
      S.marker?.remove();
      S.ring?.remove();
      Object.assign(S, { marker: null, ring: null, shown: null, turn: null });
      return;
    }
    const to = { lat: me.lat, lng: me.lng };
    if (!S.marker) {
      S.marker = L.marker([to.lat, to.lng], { icon: L.divIcon({ className: 'pe-icon', html: ME_HTML, iconSize: [48, 48], iconAnchor: [24, 24] }), zIndexOffset: 1000, interactive: false, keyboard: false }).addTo(m);
      S.shown = to;
    }
    const node = S.marker.getElement()?.querySelector('.me-mark');
    if (node) {
      node.classList.toggle('sim', !!me.sim);
      node.classList.toggle('turned', me.heading != null);
      if (me.heading != null) {
        // par le plus court : de 350° à 10°, on tourne de 20°, pas de 340°
        S.turn = S.turn == null ? me.heading : S.turn + ((((me.heading - S.turn) % 360) + 540) % 360) - 180;
        node.querySelector('.me-turn').style.transform = `rotate(${S.turn.toFixed(1)}deg)`;
      }
    }
    const showRing = me.acc > 30 && !me.sim;
    if (showRing && !S.ring) S.ring = L.circle([to.lat, to.lng], { radius: me.acc, color: '#2563eb', weight: 0, fillOpacity: 0.1, interactive: false }).addTo(m);
    else if (!showRing && S.ring) S.ring = (S.ring.remove(), null);
    if (S.ring) S.ring.setRadius(me.acc);
    const now = Date.now();
    const from = S.shown;
    const far = m.distance([from.lat, from.lng], [to.lat, to.lng]) > 400;
    const ms = far || document.hidden || reducedMotion() ? 0 : Math.min(1100, Math.max(250, now - S.at));
    S.at = now;
    glideMs.current = ms;
    cancelAnimationFrame(S.raf);
    const put = (p) => {
      S.shown = p;
      S.marker.setLatLng([p.lat, p.lng]);
      S.ring?.setLatLng([p.lat, p.lng]);
    };
    if (!ms || (from.lat === to.lat && from.lng === to.lng)) return put(to);
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      put({ lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k });
      if (k < 1) S.raf = requestAnimationFrame(step);
    };
    S.raf = requestAnimationFrame(step);
  }, [me?.lat, me?.lng, me?.heading, me?.acc, me?.sim]);

  // Suivi : je reste visible, la route devant moi aussi (la consigne en haut de la carte ne me cache pas)
  const keepCentered = useRef(() => {});
  keepCentered.current = (ms) => {
    const m = map.current;
    const c = chase.current;
    if (!m || !follow || !me || !Number.isFinite(me.lat)) return;
    const size = m.getSize();
    if (!size.x || !size.y) return;
    const top = el.current.parentElement?.parentElement?.querySelector('.nav-banner')?.offsetHeight || 0;
    const zoom = c.manual ? m.getZoom() : follow.zoom;
    let dx = 0;
    let dy = -top / 2;
    if (follow.ahead && me.heading != null) {
      const a = (me.heading * Math.PI) / 180;
      const reach = AHEAD * Math.min(size.x, Math.max(120, size.y - top));
      dx += Math.sin(a) * reach;
      dy -= Math.cos(a) * reach;
    }
    const target = m.unproject(m.project([me.lat, me.lng], zoom).add([dx, dy]), zoom);
    c.asked = zoom;
    if (m.getZoom() !== zoom) m.setView(target, zoom, { animate: !!ms });
    else if (ms) m.panTo(target, { animate: true, duration: ms / 1000, easeLinearity: 1, noMoveStart: true });
    else m.panTo(target, { animate: false });
  };
  useEffect(() => {
    const c = chase.current;
    if (!follow || picking) {
      c.on = false;
      return;
    }
    if (!c.on || c.key !== follow.key) Object.assign(c, { on: true, key: follow.key, manual: false });
    refit.current = null;
    lastFit.current = null; // au retour sur la vue d'ensemble, on recadre
    clearTimeout(fitTimer.current);
    keepCentered.current(glideMs.current || 300);
  }, [follow && follow.key, follow && follow.zoom, follow && follow.ahead, picking, me?.lat, me?.lng, me?.heading]);

  // Source de l'itinéraire, à côté de celle de la carte
  useEffect(() => {
    const ctl = map.current?.attributionControl;
    if (!ctl || !credit) return;
    ctl.addAttribution(credit);
    return () => void ctl.removeAttribution(credit);
  }, [credit]);

  // Recentrage demandé (début du choix d'un endroit, bouton « Ma position »…)
  useEffect(() => {
    const m = map.current;
    if (!m || !centerOn || centerOn.key == null || !Number.isFinite(centerOn.lat)) return;
    const go = () => {
      m.invalidateSize({ pan: false });
      m.setView([centerOn.lat, centerOn.lng], centerOn.zoom || Math.max(m.getZoom(), 17), { animate: false });
      const c = m.getCenter();
      if (pickingRef.current && centerRef.current) centerRef.current({ lat: c.lat, lng: c.lng });
    };
    go();
    // la carte s'agrandit en même temps (transition CSS) : on recentre une fois stabilisée
    clearTimeout(moveTimer.current);
    moveTimer.current = setTimeout(() => map.current === m && go(), 320);
  }, [centerOn && centerOn.key]);

  useEffect(
    () => () => {
      clearTimeout(fitTimer.current);
      clearTimeout(moveTimer.current);
    },
    [],
  );

  // Le conteneur Leaflet (div interne) n'a aucune prop variable : Preact n'y touche
  // jamais, sinon il effacerait les classes ajoutées par Leaflet (leaflet-container…).
  return html`<div class=${`map map-${size}${picking ? ' picking' : ''}`}>
    <div class="map-canvas" ref=${el} aria-label="Carte"></div>
    ${picking
      ? html`<div class="pick-center" aria-hidden="true"><div class="pick-pin"></div><div class="pick-shadow"></div></div>`
      : null}
  </div>`;
}
