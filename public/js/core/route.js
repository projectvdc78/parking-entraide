// Itinéraire jusqu'à la place : lecture de la réponse du calculateur d'itinéraire (format OSRM),
// consignes en français (« Dans 200 mètres, tournez à droite, rue de Rivoli ») et suivi de la
// progression du conducteur sur le trajet. Module pur : utilisable dans le navigateur et les tests.

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

/** Coordonnées locales en mètres autour de lat0 (précis à quelques mètres sur quelques km). */
function toXY(p, lat0) {
  return { x: rad(p[1]) * R * Math.cos(rad(lat0)), y: rad(p[0]) * R };
}
function dist(a, b, lat0) {
  const A = toXY(a, lat0);
  const B = toXY(b, lat0);
  return Math.hypot(A.x - B.x, A.y - B.y);
}

/**
 * Réponse OSRM -> itinéraire : { distanceM, durationS, line: [[lat, lng]…], steps: [...] }.
 * Renvoie null si aucun itinéraire.
 */
export function parseOsrm(json) {
  const r = json && json.code === 'Ok' && Array.isArray(json.routes) ? json.routes[0] : null;
  const coords = r?.geometry?.coordinates;
  if (!r || !Array.isArray(coords) || coords.length < 2) return null;
  const line = coords.map(([lng, lat]) => [lat, lng]);
  const lat0 = line[0][0];
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + dist(line[i - 1], line[i], lat0));
  const steps = [];
  let from = 0;
  for (const leg of r.legs || []) {
    for (const s of leg.steps || []) {
      const m = s.maneuver || {};
      if (!Array.isArray(m.location)) continue;
      const at = [m.location[1], m.location[0]];
      // le point de la manœuvre est un sommet du tracé : on le cherche en avançant
      let best = from;
      let bestD = Infinity;
      for (let i = from; i < line.length; i++) {
        const d = dist(line[i], at, lat0);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
        if (bestD < 1) break;
      }
      from = best;
      steps.push({ type: m.type, modifier: m.modifier || null, exit: m.exit || null, name: s.name || '', ref: s.ref || '', at, along: cum[best] });
    }
  }
  return { distanceM: r.distance, durationS: r.duration, line, cum, lat0, steps };
}

const TURN = {
  left: 'tournez à gauche',
  right: 'tournez à droite',
  'slight left': 'serrez à gauche',
  'slight right': 'serrez à droite',
  'sharp left': 'tournez franchement à gauche',
  'sharp right': 'tournez franchement à droite',
  straight: 'continuez tout droit',
  uturn: 'faites demi-tour',
};
const ORD = ['', '1re', '2e', '3e', '4e', '5e', '6e', '7e', '8e'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Consigne d'une étape, sans la distance. */
export function stepText(step) {
  const street = step.name || step.ref;
  const onto = street ? `, ${street}` : '';
  switch (step.type) {
    case 'depart':
      return street ? `Partez sur ${street}` : 'Partez';
    case 'arrive':
      return step.modifier?.includes('left') ? 'Arrivée à la place, sur votre gauche' : step.modifier?.includes('right') ? 'Arrivée à la place, sur votre droite' : 'Arrivée à la place';
    case 'roundabout':
    case 'rotary':
    case 'roundabout turn':
      return step.exit ? `Au rond-point, prenez la ${ORD[step.exit] || `${step.exit}e`} sortie${onto}` : `Prenez le rond-point${onto}`;
    case 'exit roundabout':
    case 'exit rotary':
      return `Sortez du rond-point${onto}`;
    case 'new name':
    case 'continue':
      if (!step.modifier || step.modifier === 'straight') return street ? `Continuez sur ${street}` : 'Continuez tout droit';
      return cap(`${TURN[step.modifier] || 'continuez'}${onto}`);
    case 'merge':
      return cap(`rejoignez la voie${onto}`);
    case 'fork':
      return cap(`${step.modifier?.includes('left') ? 'à la fourche, restez à gauche' : step.modifier?.includes('right') ? 'à la fourche, restez à droite' : 'à la fourche, continuez'}${onto}`);
    default:
      return cap(`${TURN[step.modifier] || 'continuez'}${onto}`);
  }
}

/** « 200 mètres », « 1,2 kilomètre » : arrondis comme un GPS. */
export function spokenDistance(m) {
  if (m >= 1000) {
    const km = Math.round(m / 100) / 10;
    return `${String(km).replace('.', ',')} kilomètre${km >= 2 ? 's' : ''}`;
  }
  const r = m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50;
  return `${r} mètres`;
}

/** Sens de la flèche affichée : left, right, straight, uturn, roundabout, arrive. */
export function stepIcon(step) {
  if (!step) return 'straight';
  if (step.type === 'arrive') return 'arrive';
  if (['roundabout', 'rotary', 'roundabout turn'].includes(step.type)) return 'roundabout';
  const m = step.modifier || 'straight';
  if (m === 'uturn') return 'uturn';
  if (m.includes('left')) return 'left';
  if (m.includes('right')) return 'right';
  return 'straight';
}

/**
 * Où en est le conducteur : distance parcourue le long du trajet, écart au trajet,
 * prochaine manœuvre et distance jusqu'à elle, distance et durée restantes.
 */
export function routeProgress(route, pos) {
  const { line, cum, lat0 } = route;
  const P = toXY([pos.lat, pos.lng], lat0);
  let best = { off: Infinity, along: 0 };
  for (let i = 1; i < line.length; i++) {
    const A = toXY(line[i - 1], lat0);
    const B = toXY(line[i], lat0);
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / len2)) : 0;
    const off = Math.hypot(P.x - (A.x + t * dx), P.y - (A.y + t * dy));
    if (off < best.off) best = { off, along: cum[i - 1] + t * Math.sqrt(len2) };
  }
  const total = cum[cum.length - 1];
  // prochaine manœuvre devant le conducteur (le départ ne compte pas)
  const next = route.steps.find((s) => s.type !== 'depart' && s.along > best.along + 8) || route.steps[route.steps.length - 1] || null;
  const remainingM = Math.max(0, total - best.along);
  return {
    offRouteM: best.off,
    alongM: best.along,
    remainingM,
    remainingS: total > 0 ? (route.durationS * remainingM) / total : 0,
    next,
    nextIndex: next ? route.steps.indexOf(next) : -1,
    toNextM: next ? Math.max(0, next.along - best.along) : remainingM,
  };
}

/** Le conducteur s'est écarté du trajet : il faut recalculer. */
export function isOffRoute(progress, accuracyM = 0) {
  return progress.offRouteM > 45 + Math.min(accuracyM || 0, 30);
}

/** Partie du trajet qui reste à parcourir (le tracé raccourcit au fil de la route). */
export function remainingLine(route, progress) {
  if (!progress) return route.line;
  const { line, cum } = route;
  let i = 1;
  while (i < line.length - 1 && cum[i] <= progress.alongM) i++;
  const a = line[i - 1];
  const b = line[i];
  const seg = cum[i] - cum[i - 1];
  const t = seg > 0 ? Math.max(0, Math.min(1, (progress.alongM - cum[i - 1]) / seg)) : 0;
  const start = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [start, ...line.slice(i)];
}

/** Point du trajet où se trouve le conducteur, et direction de la route à cet endroit (sur ~15 m). */
export function snapToRoute(route, progress) {
  const line = remainingLine(route, progress);
  const [start] = line;
  let end = line[1];
  for (let i = 1; i < line.length && dist(start, end, route.lat0) < 15; i++) end = line[i];
  if (!end || dist(start, end, route.lat0) < 2) return { lat: start[0], lng: start[1], heading: null };
  const A = toXY(start, route.lat0);
  const B = toXY(end, route.lat0);
  return { lat: start[0], lng: start[1], heading: ((Math.atan2(B.x - A.x, B.y - A.y) * 180) / Math.PI + 360) % 360 };
}
