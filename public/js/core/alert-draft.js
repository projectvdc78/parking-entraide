// Alerte pré-remplie à partir d'une recherche sans résultat : même endroit, mêmes jours, même heure.
import { distanceM } from './geo.js';

const ALERT_RADII = [300, 500, 800]; // distances proposées pour une alerte
const HOURS = 2; // durée de la plage proposée
const SAME_PLACE_M = 100;

const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/**
 * Brouillon du formulaire d'alerte. `since` : début de la recherche (ms), à l'heure du téléphone.
 * La plage commence à la demi-heure qui précède et dure 2 h ; en semaine ou le week-end selon le jour.
 */
export function alertDraftFromSearch({ dest, radiusM, since }) {
  const d = new Date(since);
  const from = Math.floor((d.getHours() * 60 + d.getMinutes()) / 30) * 30;
  const weekend = d.getDay() === 0 || d.getDay() === 6;
  const title = dest.label || 'Endroit choisi';
  return {
    alert: true,
    id: null,
    // « Ma position » : le formulaire enregistrera l'adresse, plus parlante
    place: { kind: dest.label === 'Ma position' ? 'me' : 'map', lat: dest.lat, lng: dest.lng, title, sub: '', label: title },
    radiusM: ALERT_RADII.find((r) => r >= radiusM) || ALERT_RADII[ALERT_RADII.length - 1],
    days: weekend ? [5, 6] : [0, 1, 2, 3, 4],
    from: hhmm(from),
    to: hhmm((from + HOURS * 60) % 1440),
  };
}

/** Alerte déjà active à cet endroit (pour ne pas en proposer une deuxième). */
export function watchNear(watches, dest) {
  return (watches || []).find((w) => w.on && distanceM(w.place, dest) <= SAME_PLACE_M) || null;
}
