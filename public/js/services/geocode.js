// Recherche d'adresses et de lieux, et adresse d'un point (comme dans une appli de cartes).
// Services utilisés dans l'ordre : Géoplateforme de l'IGN (France), puis Nominatim (OpenStreetMap).
import { distanceM } from '../core/geo.js';

const GEOPF = 'https://data.geopf.fr/geocodage';

const first = (v) => (Array.isArray(v) ? v[0] : v) || '';
// « Paris 12e Arrondissement » plutôt que « Paris » quand les deux sont donnés
const cityOf = (v) => (Array.isArray(v) ? [...v].sort((a, b) => b.length - a.length)[0] : v) || '';

/** Résultat de la Géoplateforme → { title, sub, label, lat, lng, kind } */
export function fromGeopf(f) {
  const p = f.properties || {};
  const [lng, lat] = f.geometry?.coordinates || [];
  if (p._type === 'poi') {
    const title = p.toponym || first(p.name);
    const city = cityOf(p.city);
    const cat = first(p.category);
    return {
      kind: 'poi',
      title,
      sub: [city, cat].filter(Boolean).join(' · '),
      label: city ? `${title}, ${city}` : title,
      lat,
      lng,
    };
  }
  const where = [p.postcode, p.city].filter(Boolean).join(' ');
  const title = p.name || p.label || where;
  return {
    kind: 'address',
    title,
    sub: p.type === 'municipality' ? p.context || '' : where,
    label: p.label || title,
    lat,
    lng,
  };
}

const PROVIDERS = {
  async geopf(q, near) {
    const u = new URL(`${GEOPF}/search`);
    u.searchParams.set('q', q);
    u.searchParams.set('limit', '8');
    u.searchParams.set('index', 'address,poi');
    if (near) {
      u.searchParams.set('lat', near.lat.toFixed(5));
      u.searchParams.set('lon', near.lng.toFixed(5));
    }
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok) throw new Error('geopf');
    const j = await r.json();
    return (j.features || []).map((f) => ({ ...fromGeopf(f), score: f.properties?.score || 0 }));
  },
  async nominatim(q) {
    const u = new URL('https://nominatim.openstreetmap.org/search');
    u.searchParams.set('q', q);
    u.searchParams.set('format', 'jsonv2');
    u.searchParams.set('limit', '6');
    u.searchParams.set('accept-language', 'fr');
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok) throw new Error('nominatim');
    const j = await r.json();
    return j.map((x) => {
      const parts = x.display_name.split(',').map((s) => s.trim());
      return { kind: 'address', title: parts.slice(0, 2).join(', '), sub: parts.slice(2, 5).join(', '), label: parts.slice(0, 3).join(', '), lat: Number(x.lat), lng: Number(x.lon) };
    });
  },
};

/** Classe les résultats : pertinence, puis un bonus pour ce qui est près de vous. */
export function rankPlaces(list, near, max = 6) {
  const seen = new Set();
  return list
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng) && r.title)
    .map((r, i) => {
      const d = near ? distanceM(near, r) : null;
      const bonus = d == null ? 0 : d < 5000 ? 0.12 : d < 30000 ? 0.06 : 0;
      return { r, i, s: (r.score ?? 1 - i * 0.01) + bonus };
    })
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map(({ r }) => {
      const { score, ...rest } = r;
      return rest;
    })
    .filter((r) => {
      const k = `${r.title}|${r.sub}`.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, max);
}

/** Recherche d'adresses et de lieux (gare, magasin, monument…). */
export async function searchPlaces(q, { near, providers = ['geopf', 'nominatim'] } = {}) {
  const query = String(q || '').trim();
  if (query.length < 3) return [];
  for (const name of providers) {
    try {
      const out = await PROVIDERS[name]?.(query, near);
      if (out && out.length) return rankPlaces(out, near);
    } catch {
      /* service suivant */
    }
  }
  return [];
}
export const searchAddress = searchPlaces;

// ── Adresse d'un point ────────────────────────────────────────────────────────
const cache = new Map();
const keyOf = (p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`; // ≈ 10 m

const REVERSE = {
  async geopf(p) {
    const u = new URL(`${GEOPF}/reverse`);
    u.searchParams.set('lat', p.lat.toFixed(6));
    u.searchParams.set('lon', p.lng.toFixed(6));
    u.searchParams.set('limit', '1');
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok) throw new Error('geopf');
    const f = (await r.json()).features?.[0];
    if (!f) return null;
    const a = fromGeopf(f);
    const far = (f.properties?.distance ?? 0) > 150;
    return { title: far ? `Près de ${a.title}` : a.title, sub: a.sub, label: a.label };
  },
  async nominatim(p) {
    const u = new URL('https://nominatim.openstreetmap.org/reverse');
    u.searchParams.set('lat', p.lat.toFixed(6));
    u.searchParams.set('lon', p.lng.toFixed(6));
    u.searchParams.set('format', 'jsonv2');
    u.searchParams.set('zoom', '18');
    u.searchParams.set('accept-language', 'fr');
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok) throw new Error('nominatim');
    const j = await r.json();
    const a = j.address || {};
    const street = [a.house_number, a.road || a.pedestrian || a.square].filter(Boolean).join(' ');
    const city = [a.postcode, a.city || a.town || a.village].filter(Boolean).join(' ');
    if (!street && !city) return null;
    return { title: street || city, sub: street ? city : '', label: [street, city].filter(Boolean).join(', ') };
  },
};

/** Adresse la plus proche d'un point : { title, sub, label } ou null. */
export async function reverseAddress(p, { providers = ['geopf', 'nominatim'] } = {}) {
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
  const k = keyOf(p);
  if (cache.has(k)) return cache.get(k);
  const job = (async () => {
    for (const name of providers) {
      try {
        const out = await REVERSE[name]?.(p);
        if (out) return out;
      } catch {
        /* service suivant */
      }
    }
    return null;
  })();
  cache.set(k, job);
  const out = await job;
  if (!out) cache.delete(k); // réessayer plus tard (hors connexion…)
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return out;
}
