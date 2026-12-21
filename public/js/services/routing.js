// Calcul de l'itinéraire en voiture jusqu'à la place, et liens vers les applis de navigation.
import CONFIG from '../../config.js';
import { parseOsrm } from '../core/route.js';
import { isIos } from './push.js';

/** Itinéraire le plus rapide en voiture (ou à pied : mode 'foot'), ou null si le service ne répond pas. */
export async function fetchRoute(from, to, { signal, mode = 'car' } = {}) {
  const base = mode === 'foot' ? CONFIG.routing?.footUrl : CONFIG.routing?.url;
  if (!base) return null;
  const pts = `${from.lng.toFixed(6)},${from.lat.toFixed(6)};${to.lng.toFixed(6)},${to.lat.toFixed(6)}`;
  const res = await fetch(`${base}${pts}?overview=full&geometries=geojson&steps=true&alternatives=false`, { signal });
  if (!res.ok) throw new Error(`Itinéraire indisponible (${res.status})`);
  return parseOsrm(await res.json());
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
