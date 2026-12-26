// Calcul de l'itinéraire en voiture jusqu'à la place, et liens vers les applis de navigation.
import CONFIG from '../../config.js';
import { parseIgn, parseOsrm } from '../core/route.js';
import { isIos } from './push.js';

const TIMEOUT_MS = 6000; // au-delà, on passe au service suivant

async function getJson(url, signal) {
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  const t = setTimeout(stop, TIMEOUT_MS);
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Itinéraire indisponible (${res.status})`);
    return await res.json();
  } finally {
    clearTimeout(t);
    signal?.removeEventListener('abort', stop);
  }
}

const lngLat = (p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`;

async function ignRoute(from, to, mode, signal) {
  const u = new URL(CONFIG.routing.url);
  const params = {
    resource: 'bdtopo-osrm',
    profile: mode === 'foot' ? 'pedestrian' : 'car',
    optimization: 'fastest',
    start: lngLat(from),
    end: lngLat(to),
    getSteps: 'true',
    geometryFormat: 'geojson',
    distanceUnit: 'meter',
    timeUnit: 'second',
    crs: 'EPSG:4326',
  };
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const route = parseIgn(await getJson(u, signal), { from, to, mode });
  return route && { ...route, credit: CONFIG.routing.credit };
}

async function osrmRoute(from, to, mode, signal) {
  const { fallbackUrl, fallbackFootUrl, fallbackCredit } = CONFIG.routing;
  const base = mode === 'foot' ? fallbackFootUrl : fallbackUrl;
  if (!base) return null;
  const route = parseOsrm(await getJson(`${base}${lngLat(from)};${lngLat(to)}?overview=full&geometries=geojson&steps=true&alternatives=false`, signal));
  return route && { ...route, credit: fallbackCredit };
}

/**
 * Itinéraire le plus rapide en voiture (ou à pied : mode 'foot'), ou null s'il n'y en a pas.
 * L'IGN d'abord ; OSRM / FOSSGIS si l'IGN ne répond pas, ou hors de France.
 */
export async function fetchRoute(from, to, { signal, mode = 'car' } = {}) {
  if (!CONFIG.routing) return null;
  if (CONFIG.routing.url) {
    try {
      const route = await ignRoute(from, to, mode, signal);
      if (route) return route;
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  return osrmRoute(from, to, mode, signal);
}

/** Ouvrir le guidage dans une autre appli (voix, trafic) : Waze, Google Maps, Plans sur iPhone. */
export function externalNavLinks(to, mode = 'car') {
  const ll = `${to.lat.toFixed(6)},${to.lng.toFixed(6)}`;
  const foot = mode === 'foot';
  const links = [];
  if (!foot) links.push({ id: 'waze', label: 'Waze', href: `https://waze.com/ul?ll=${ll}&navigate=yes` }); // Waze : voiture seulement
  links.push({ id: 'gmaps', label: 'Google Maps', href: `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=${foot ? 'walking' : 'driving'}&dir_action=navigate` });
  if (isIos()) links.push({ id: 'apple', label: 'Plans', href: `https://maps.apple.com/?daddr=${ll}&dirflg=${foot ? 'w' : 'd'}` });
  return links;
}
