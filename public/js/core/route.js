// Itinéraire jusqu'à la place : lecture de la réponse du calculateur d'itinéraire (IGN, ou OSRM en secours),
// consignes en français (« Dans 200 mètres, tournez à droite, rue de Rivoli ») et suivi de la
// progression du conducteur sur le trajet. Module pur : utilisable dans le navigateur et les tests.

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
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
  const steps = (r.legs || []).flatMap((leg) => leg.steps || []).map((s) => {
    const m = s.maneuver || {};
    return { type: m.type, modifier: m.modifier || null, exit: m.exit || null, name: s.name || '', ref: s.ref || '', location: m.location };
  });
  return buildRoute(coords, steps, r.distance, r.duration);
}

/** coords : [[lng, lat]…] ; rawSteps : étapes avec le point de la manœuvre (location : [lng, lat]). */
function buildRoute(coords, rawSteps, distanceM, durationS) {
  const line = coords.map(([lng, lat]) => [lat, lng]);
  const lat0 = line[0][0];
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + dist(line[i - 1], line[i], lat0));
  const steps = [];
  let from = 0;
  for (const { location, ...step } of rawSteps) {
    if (!Array.isArray(location)) continue;
    const at = [location[1], location[0]];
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
    steps.push({ ...step, at, along: cum[best] });
  }
  return { distanceM, durationS, line, cum, lat0, steps };
}

// Noms de rues de l'IGN : souvent en capitales, abrégés et sans accents (« BD DE SEBASTOPOL »).
const WAY = {
  R: 'Rue', AV: 'Avenue', BD: 'Boulevard', PL: 'Place', QU: 'Quai', RTE: 'Route', ALL: 'Allée', CHE: 'Chemin', CHEM: 'Chemin',
  CRS: 'Cours', PAS: 'Passage', IMP: 'Impasse', SQ: 'Square', RPT: 'Rond-point', MTE: 'Montée', SEN: 'Sentier', VOI: 'Voie',
  GR: 'Grande Rue', CAR: 'Carrefour', PTE: 'Porte', PROM: 'Promenade', VLA: 'Villa', ESP: 'Esplanade', FG: 'Faubourg', COR: 'Corniche',
  RLE: 'Ruelle', VEN: 'Venelle', RES: 'Résidence', PTR: 'Petite Rue', ACH: 'Ancien Chemin',
};
const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'aux', 'au', 'sur', 'sous', 'en', 'à']);
// accents rendus aux mots courants (la voix les prononcerait mal), sans deviner les autres
const ACCENTED = new Map(
  (
    'Général Maréchal République Libération Résistance Liberté Égalité Fraternité Église Évêché Hôtel Hôpital École Écoles Théâtre Musée Château ' +
    'Frères Père Abbé Élysées Étoile Étienne Émile Édouard Eugène Hélène François Françoise André René Léon Honoré Gérard Frédéric Joséphine ' +
    'Barthélemy Jaurès Sébastopol Pyrénées Réaumur Mégisserie Fossés Célestins Rapée Kléber Déportés Départ Forêt Opéra Comédie Côte Périphérique ' +
    'Vélodrome Gambetta Médicis Blériot Marché Curé Armée Trône Molière Béranger Voltaire Allée Montée Vallée Vallées'
  )
    .split(' ')
    .map((w) => [w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), w]),
);

/** « BD DE SEBASTOPOL » -> « Boulevard de Sébastopol ». Un nom déjà bien écrit, ou un numéro (« D36 »), ne change pas. */
export function streetName(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (/^(C|VC|CR|CTE)\s?\d/.test(s)) return ''; // numéros des chemins communaux : écrits sur aucun panneau
  if (/^[A-Z]{1,2}\d/.test(s) || /[a-zà-ÿ]/.test(s)) return s;
  return s
    .split(' ')
    .map((word, i) => {
      if (i === 0 && WAY[word] && s.includes(' ')) return WAY[word];
      return word
        .toLowerCase()
        .replace(/[a-zà-ÿœæ]+/g, (w, at, all) => {
          const elided = /^[dl]$/.test(w) && all[at + 1] === "'";
          if (i > 0 && at === 0 && (SMALL.has(w) || elided)) return w;
          return ACCENTED.get(w) || (/^[ivx]{2,}$/.test(w) ? w.toUpperCase() : cap(w));
        });
    })
    .join(' ');
}

const IGN_MAX_SNAP_M = 400;
const WALK_M_PER_S = 1.25; // 4,5 km/h

/**
 * Réponse de l'IGN (Géoplateforme, ressource bdtopo-osrm) -> même itinéraire que parseOsrm.
 * Hors de France, l'IGN ne refuse pas : il part du point français le plus proche. D'où `from` et `to` :
 * un trajet qui commence ou finit loin des points demandés est refusé (null).
 */
export function parseIgn(json, { from, to, mode = 'car' } = {}) {
  const coords = json?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const far = (p, c) => p && dist([p.lat, p.lng], [c[1], c[0]], p.lat) > IGN_MAX_SNAP_M;
  if (far(from, coords[0]) || far(to, coords[coords.length - 1])) return null;
  const steps = [];
  let inside = false; // dans un rond-point : l'IGN le découpe en plusieurs virages, sans numéro de sortie
  for (const s of (json.portions || []).flatMap((p) => p.steps || [])) {
    const { type, modifier = null } = s.instruction || {};
    const raw = s.attributes?.name;
    const name = streetName(typeof raw === 'string' ? raw : '');
    const step = { type, modifier, exit: null, name, ref: '', location: s.geometry?.coordinates?.[0] };
    const circle = /^rond-point\b/i.test(name);
    if (type !== 'depart' && type !== 'arrive') {
      if (circle && inside) continue;
      if (circle) Object.assign(step, { type: 'roundabout', name: '' });
      else if (inside) step.type = 'exit roundabout';
    }
    inside = circle;
    steps.push(step);
  }
  // à pied, l'IGN compte 3,6 km/h : trop lent
  return buildRoute(coords, steps, json.distance, mode === 'foot' ? json.distance / WALK_M_PER_S : json.duration);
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
