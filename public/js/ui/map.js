// Carte (Leaflet + OpenStreetMap).
import { html, useEffect, useRef } from '../../vendor/htm-preact.js';
import * as L from '../../vendor/leaflet/leaflet-src.esm.js';
import CONFIG from '../../config.js';

const ICONS = {
  me: (o) => `<div class="pin-me${o.sim ? ' sim' : ''}"></div>`,
  dest: () => '<div class="pin pin-dest">🏁</div>',
  spot: (o) => `<div class="pin pin-spot">P${o.label ? `<span>${o.label}</span>` : ''}</div>`,
  parking: (o) => `<div class="pin pin-parking${o.gold ? ' gold' : ''}">🚗</div>`,
  report: (o) => `<div class="pin pin-report${o.compatible === false ? ' dim' : ''}">P?</div>`,
  car: (o) => `<div class="pin pin-car${o.gold ? ' gold' : ''}" style="--c:${o.color || '#334155'}">🚘</div>`,
  walker: () => '<div class="pin pin-walker">🚶</div>',
  pick: () => '<div class="pin pin-pick">＋</div>',
};

function icon(type, o) {
  return L.divIcon({ className: 'pe-icon', html: ICONS[type](o), iconSize: [36, 36], iconAnchor: [18, 18] });
}

/**
 * @param {object} p
 * @param {Array} p.layers   éléments à dessiner
 * @param {{key:string, points:Array}} [p.fit]  recadrage quand `key` change
 * @param {boolean} [p.picking]  choix d'un endroit : repère fixe au centre, on déplace la carte
 * @param {Function} [p.onCenter]  centre de la carte pendant le choix (à chaque arrêt du déplacement)
 * @param {{key:any, lat:number, lng:number, zoom?:number}} [p.centerOn]  recentrage quand `key` change
 * @param {string} [p.size]  'full' | 'large' | 'medium' | 'small' | 'hidden'
 */
export function MapView({ layers = [], fit, picking = false, onCenter, centerOn, size = 'medium', center, follow = null }) {
  const el = useRef(null);
  const map = useRef(null);
  const group = useRef(null);
  const lastFit = useRef(null);
  const fitTimer = useRef(null);
  const centerRef = useRef(onCenter);
  centerRef.current = onCenter;
  const moveTimer = useRef(null);
  const touched = useRef(0); // dernier déplacement de la carte par l'utilisateur
  const pickingRef = useRef(picking);
  pickingRef.current = picking;

  useEffect(() => {
    const c = center || CONFIG.defaultCenter;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([c.lat, c.lng], 15);
    L.tileLayer(CONFIG.tiles.url, { maxZoom: CONFIG.tiles.maxZoom || 19, attribution: CONFIG.tiles.attribution }).addTo(m);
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
    const touch = () => (touched.current = Date.now());
    el.current.addEventListener('pointerdown', touch, { passive: true });
    el.current.addEventListener('wheel', touch, { passive: true });
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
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
        const style = l.preview ? { color: '#2563eb', weight: 5, opacity: 0.55, dashArray: '8 8' } : { color: '#2563eb', weight: 6, opacity: 0.9 };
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
      if (l.type === 'accuracy') {
        L.circle(ll, { radius: l.radiusM, color: '#2563eb', weight: 0, fillOpacity: 0.1, interactive: false }).addTo(g);
        continue;
      }
      const mk = L.marker(ll, { icon: icon(l.type, l), zIndexOffset: l.type === 'me' ? 1000 : 0, keyboard: false });
      if (l.title) mk.bindTooltip(l.title, { direction: 'top', offset: [0, -16] });
      if (l.onClick) mk.on('click', l.onClick);
      mk.addTo(g);
    }
  }, [layers]);

  useEffect(() => {
    const m = map.current;
    if (!m || !fit || !fit.key || fit.key === lastFit.current) return;
    const pts = (fit.points || []).filter((p) => p && Number.isFinite(p.lat));
    if (!pts.length) return;
    lastFit.current = fit.key;
    const apply = (animate) => {
      m.invalidateSize({ pan: false });
      if (pts.length === 1) m.setView([pts[0].lat, pts[0].lng], fit.zoom || 16, { animate });
      else m.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 17, animate });
    };
    apply(true);
    // la carte peut changer de hauteur en même temps (transition CSS) : on recadre une fois stabilisée
    // (minuteur gardé dans une ref : les re-rendus fréquents ne doivent pas l'annuler)
    clearTimeout(fitTimer.current);
    const key = fit.key;
    fitTimer.current = setTimeout(() => map.current === m && lastFit.current === key && apply(false), 320);
  }, [fit && fit.key, fit && fit.points]);

  // Guidage : la carte suit la voiture quand elle approche du bord
  // (sauf si l'utilisateur vient de déplacer la carte lui-même)
  useEffect(() => {
    const m = map.current;
    if (!m || !follow || !Number.isFinite(follow.lat) || Date.now() - touched.current < 15000) return;
    const ll = L.latLng(follow.lat, follow.lng);
    if (m.getBounds().pad(-0.25).contains(ll)) return;
    m.panTo(ll, { animate: true });
  }, [follow && follow.lat, follow && follow.lng]);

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
