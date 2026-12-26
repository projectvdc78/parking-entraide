// Faux calculateur d'itinéraire (format OSRM) : trajet en « L » — d'abord nord/sud, puis
// est/ouest — avec un virage au coin. Sert aux tests unitaires et aux tests dans le navigateur.
const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const x = rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2));
  const y = rad(b.lat - a.lat);
  return Math.hypot(x, y) * R;
}
function densify(a, b, stepM = 40) {
  const n = Math.max(1, Math.ceil(dist(a, b) / stepM));
  const out = [];
  for (let i = 1; i <= n; i++) out.push({ lat: a.lat + ((b.lat - a.lat) * i) / n, lng: a.lng + ((b.lng - a.lng) * i) / n });
  return out;
}

export function fakeOsrm(from, to, { first = 'Rue du Départ', second = 'Rue de la Place' } = {}) {
  const corner = { lat: to.lat, lng: from.lng };
  const pts = [from, ...densify(from, corner), ...densify(corner, to)];
  const d1 = dist(from, corner);
  const d2 = dist(corner, to);
  const right = Math.sign(to.lat - from.lat) * Math.sign(to.lng - from.lng) > 0;
  const ll = (p) => [p.lng, p.lat];
  return {
    code: 'Ok',
    routes: [
      {
        distance: d1 + d2,
        duration: (d1 + d2) / 8.3,
        geometry: { type: 'LineString', coordinates: pts.map(ll) },
        legs: [
          {
            steps: [
              { name: first, maneuver: { type: 'depart', location: ll(from) } },
              { name: second, maneuver: { type: 'turn', modifier: right ? 'right' : 'left', location: ll(corner) } },
              { name: second, maneuver: { type: 'arrive', modifier: 'right', location: ll(to) } },
            ],
          },
        ],
      },
    ],
  };
}

/** Coordonnées « lng,lat;lng,lat » d'une adresse de requête OSRM. */
export function parseOsrmUrl(url) {
  const m = /\/(-?[\d.]+),(-?[\d.]+);(-?[\d.]+),(-?[\d.]+)/.exec(url);
  if (!m) return null;
  return { from: { lng: +m[1], lat: +m[2] }, to: { lng: +m[3], lat: +m[4] } };
}

/** Même trajet au format de l'IGN (Géoplateforme), avec ses noms de rues en capitales. */
export function fakeIgn(from, to, { first = 'R DU DEPART', second = 'R DE LA PLACE' } = {}) {
  const r = fakeOsrm(from, to, { first, second }).routes[0];
  const steps = r.legs[0].steps.map((s) => ({
    geometry: { type: 'LineString', coordinates: [s.maneuver.location, s.maneuver.location] },
    attributes: { name: s.name },
    instruction: { type: s.maneuver.type, modifier: s.maneuver.modifier },
  }));
  return { distance: r.distance, duration: r.duration, geometry: r.geometry, portions: [{ steps }] };
}

/** Points demandés à l'IGN (paramètres start et end). */
export function parseIgnUrl(url) {
  const q = new URL(url).searchParams;
  const point = (k) => {
    const [lng, lat] = q.get(k).split(',').map(Number);
    return { lng, lat };
  };
  return { from: point('start'), to: point('end'), foot: q.get('profile') === 'pedestrian' };
}
