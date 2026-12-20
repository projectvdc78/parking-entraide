// Conducteurs virtuels du mode démo.
//
// Ils utilisent exactement les mêmes actions que les vrais utilisateurs (dispatch) :
// ils ne trichent pas avec les règles. Ils permettent de tester seul, sur un seul
// téléphone, les deux rôles :
//   - quand vous CHERCHEZ une place, des conducteurs virtuels annoncent leur départ
//     près de votre destination (et parfois un peu en dehors du rayon) ;
//   - quand vous LIBÉREZ votre place, des conducteurs virtuels la cherchent, roulent
//     vers elle, arrivent et confirment la transmission.
// Le « comportement » permet de tester les cas difficiles (retard, voiture trop grande…).

import { RULES } from './rules.js';
import {
  registerUser,
  dispatch,
  activeSearchOf,
  activeSpotOf,
  activeReservationOf,
  updatePosition,
} from './engine.js';
import { findVehicleById } from './vehicles-db.js';
import { destinationPoint, distanceM, moveTowards } from './geo.js';

export const BEHAVIORS = {
  ponctuel: 'Ponctuels',
  retard: 'En retard',
  trop_grand: 'Voiture trop grande',
  annule: 'Annulent leur réservation',
};

const SEEKER_BOTS = [
  { pseudo: 'Léa', db: 'peugeot-208-ii', color: 'blanc', points: 520, reliability: 96, comfort: 'normal' },
  { pseudo: 'Karim', db: 'renault-clio-v', color: 'gris', points: 300, reliability: 92, comfort: 'serre' },
  { pseudo: 'Sophie', db: 'toyota-yaris-iv', color: 'rouge', points: 80, reliability: 88, comfort: 'normal' },
  { pseudo: 'Marc', db: 'volkswagen-tiguan-ii', color: 'noir', points: 410, reliability: 85, comfort: 'aise' },
  { pseudo: 'Inès', db: 'fiat-500-ii', color: 'bleu', points: 150, reliability: 98, comfort: 'serre' },
];
const GIVER_BOTS = [
  { pseudo: 'Paul', db: 'renault-captur-ii', color: 'rouge', points: 260, reliability: 94, comfort: 'normal' },
  { pseudo: 'Hugo', db: 'tesla-model-3-highland', color: 'blanc', points: 230, reliability: 90, comfort: 'normal' },
  { pseudo: 'Chloé', db: 'citroen-c3-iii', color: 'orange', points: 60, reliability: 100, comfort: 'normal' },
  { pseudo: 'Yanis', db: 'dacia-sandero-iii', color: 'gris', points: 120, reliability: 76, comfort: 'normal' },
  { pseudo: 'Emma', db: 'volkswagen-golf-viii', color: 'vert', points: 45, reliability: 99, comfort: 'normal' },
];

/** Pseudo-aléatoire déterministe à partir d'une chaîne (0 <= x < 1). */
function rnd(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

const SEC = 1000;
const DRIVE_M_PER_MIN = (RULES.citySpeedKmh * 1000) / 60 / RULES.detourFactor; // vitesse « à vol d'oiseau »
const WALK_M_PER_MIN = RULES.walkMPerMin / 1.2;

export function initDemo(state, { enabled = true, behavior = 'ponctuel' } = {}) {
  state.demo ||= { enabled, behavior, bots: {}, nextGiverAt: 0, nextReportAt: 0, spawnCount: 0 };
  return state.demo;
}

// Plaques fictives (format AB-123-CD) pour les conducteurs virtuels.
const PLATE_LETTERS = 'ABCDEFGHJKLMNPRSTVXYZ';
function botPlate(i) {
  const L = (k) => PLATE_LETTERS[k % PLATE_LETTERS.length];
  return `${L(i * 3 + 5)}${L(i * 7 + 2)}-${String(100 + ((i * 137) % 900)).padStart(3, '0')}-${L(i * 5 + 11)}${L(i * 11 + 3)}`;
}

function ensureBots(state, now) {
  const d = state.demo;
  const all = [...SEEKER_BOTS.map((b) => ({ ...b, role: 'seeker' })), ...GIVER_BOTS.map((b) => ({ ...b, role: 'giver' }))];
  for (const [i, def] of all.entries()) {
    if (Object.values(d.bots).some((b) => b.pseudo === def.pseudo)) continue;
    const id = registerUser(state, { pseudo: def.pseudo, bot: true, points: def.points, reliability: def.reliability }, now);
    const entry = findVehicleById(def.db);
    dispatch(
      state,
      id,
      'addVehicle',
      {
        brand: entry.brand,
        model: entry.model,
        generation: entry.generation,
        year: entry.to ?? 2024,
        color: def.color,
        lengthCm: entry.lengthCm,
        widthCm: entry.widthCm,
        source: 'base',
        dbId: entry.id,
        comfort: def.comfort,
        plate: botPlate(i),
      },
      now,
    );
    d.bots[id] = { id, pseudo: def.pseudo, role: def.role, comfort: def.comfort, nextAt: now + rnd(id) * 6 * SEC, lastAt: now };
  }
}

const humans = (state) => Object.values(state.users).filter((u) => !u.bot);

function act(state, botId, action, payload, now) {
  try {
    return dispatch(state, botId, action, payload, now);
  } catch {
    return undefined;
  }
}

function step(st, now) {
  const dt = Math.min(Math.max(now - (st.lastAt || now), 0), 10 * SEC);
  st.lastAt = now;
  return dt / 60000; // minutes
}

function botPos(state, id) {
  return state.positions?.[id] || null;
}

// --- Conducteurs virtuels qui CHERCHENT (pour tester le rôle de donneur) ----------

function seekerTick(state, st, humanSpots, now) {
  const d = state.demo;
  const dtMin = step(st, now);
  const res = activeReservationOf(state, st.id);
  const search = activeSearchOf(state, st.id);

  if (res) {
    const spot = state.spots[res.spotId];
    const pos = botPos(state, st.id) || search?.pos;
    if (!pos) return;
    const behavior = st.behavior || d.behavior;
    if (behavior === 'annule' && now - res.createdAt > 15 * SEC) {
      act(state, st.id, 'cancelReservation', {}, now);
      st.nextAt = now + 20 * SEC;
      return;
    }
    const dist = distanceM(pos, spot);
    if (dist > 8) {
      const speed = behavior === 'retard' ? DRIVE_M_PER_MIN * 0.3 : DRIVE_M_PER_MIN;
      updatePosition(state, st.id, { ...moveTowards(pos, spot, speed * dtMin), acc: 10 }, now);
      return;
    }
    updatePosition(state, st.id, { lat: spot.lat, lng: spot.lng, acc: 8 }, now);
    if (!res.seekerArrivedAt) return; // la détection de proximité se fait au prochain tick
    if (behavior === 'trop_grand') {
      if (now - res.seekerArrivedAt > 3 * SEC) act(state, st.id, 'cantPark', { reason: 'too_short', sizeHint: 'bit' }, now);
      return;
    }
    const readySince = res.giverConfirmedAt || res.giverReadyAt;
    if (readySince && now - readySince > 4 * SEC) act(state, st.id, 'confirmTransmission', {}, now);
    return;
  }

  if (search) {
    // Les conducteurs virtuels ne cherchent que près d'une place annoncée par un humain.
    const target = humanSpots.find((s) => distanceM(s, search.dest) < 2500);
    if (!target || !d.enabled) {
      act(state, st.id, 'cancelSearch', {}, now);
      st.nextAt = now + 5 * SEC;
      return;
    }
    if (search.status === 'offered') {
      const o = state.offers[search.currentOfferId];
      if (o && o.status === 'pending' && now - o.createdAt > (2 + rnd(o.id) * 3) * SEC) {
        st.behavior = d.behavior;
        act(state, st.id, 'respondOffer', { offerId: o.id, accept: true }, now);
      }
    }
    const pos = botPos(state, st.id);
    if (pos) updatePosition(state, st.id, pos, now); // garde la position « fraîche »
    return;
  }

  // Au repos : un conducteur garé finit par repartir
  if (state.parkings[st.id] && now - state.parkings[st.id].since > 60 * SEC) act(state, st.id, 'clearParking', {}, now);
  if (!d.enabled || !humanSpots.length || now < st.nextAt) return;
  const target = humanSpots[Math.floor(rnd(st.id + now) * humanSpots.length)];
  const r1 = rnd(`${st.id}:${now}:a`);
  const r2 = rnd(`${st.id}:${now}:b`);
  const dest = destinationPoint(target, 40 + r1 * 220, r2 * 360);
  const start = destinationPoint(target, 450 + r2 * 1100, r1 * 360);
  updatePosition(state, st.id, { ...start, acc: 15 }, now);
  act(
    state,
    st.id,
    'startSearch',
    { dest: { ...dest, label: 'Destination' }, maxDistM: [300, 400, 600, 800][Math.floor(r1 * 4)], comfort: st.comfort, pos: start },
    now,
  );
  st.nextAt = now + 8 * SEC;
}

// --- Conducteurs virtuels qui LIBÈRENT leur place (pour tester le rôle de chercheur) --

function giverTick(state, st, now) {
  const d = state.demo;
  const dtMin = step(st, now);
  const spot = activeSpotOf(state, st.id);
  if (!spot) {
    if (state.parkings[st.id]) act(state, st.id, 'clearParking', {}, now);
    return;
  }
  const res = activeReservationOf(state, st.id);
  const pos = botPos(state, st.id);

  // Le conducteur virtuel rejoint sa voiture à pied (§18 : « Paul rejoint son véhicule »)
  if (pos && res) {
    const dist = distanceM(pos, spot);
    const next = dist > 5 ? moveTowards(pos, spot, WALK_M_PER_MIN * 1.6 * dtMin) : { lat: spot.lat, lng: spot.lng };
    updatePosition(state, st.id, { ...next, acc: 10 }, now);
    if (distanceM(next, spot) <= 10 && !res.giverReady) act(state, st.id, 'giverReady', {}, now);
  } else if (pos) {
    updatePosition(state, st.id, pos, now);
  }

  if (spot.status === 'offered') {
    const o = state.offers[spot.currentOfferId];
    if (o && o.status === 'seeker_accepted' && now - o.seekerAcceptedAt > (2 + rnd(o.id) * 2) * SEC) {
      act(state, st.id, 'giverRespond', { offerId: o.id, accept: true }, now);
    }
  }

  if (res) {
    if (res.latePromptOpen) {
      if (res.waitExtensions < 1) act(state, st.id, 'giverWaitMore', { minutes: 2 }, now);
      else act(state, st.id, 'giverStopWaiting', {}, now);
    }
    const seekerDone = res.seekerConfirmedAt && now - res.seekerConfirmedAt > 2 * SEC;
    const seekerHere = res.seekerArrivedAt && now - res.seekerArrivedAt > 8 * SEC;
    if (res.giverReady && (seekerDone || seekerHere)) act(state, st.id, 'confirmTransmission', {}, now);
  }
}

function spawnGiver(state, humanSearch, now) {
  const d = state.demo;
  const idle = Object.values(d.bots).filter(
    (b) => b.role === 'giver' && !activeSpotOf(state, b.id) && !activeReservationOf(state, b.id),
  );
  if (!idle.length) return;
  const bot = idle[Math.floor(rnd(`${now}:pick`) * idle.length)];
  d.spawnCount += 1;
  const r1 = rnd(`${bot.id}:${now}:1`);
  const r2 = rnd(`${bot.id}:${now}:2`);
  const max = humanSearch.maxDistM;
  // Une annonce sur trois est placée un peu en dehors du rayon pour montrer le rayon intelligent (§9)
  const outside = d.spawnCount % 3 === 0;
  const radius = outside ? max * (1.1 + r1 * 0.3) : max * (0.25 + r1 * 0.65);
  const car = destinationPoint(humanSearch.dest, radius, r2 * 360);
  const q = r1 < 0.6 ? 'aise' : 'normal';
  act(state, bot.id, 'setParking', { lat: car.lat, lng: car.lng, quality: q }, now);
  const walker = destinationPoint(car, 120 + r2 * 180, r1 * 360);
  updatePosition(state, bot.id, { ...walker, acc: 20 }, now);
  const delays = ['now', 'now', 5, 5, 10];
  const delay = delays[Math.floor(r2 * delays.length)];
  act(state, bot.id, 'announceDeparture', { delayMin: delay, wait: true }, now);
}

function spawnReport(state, humanSearch, now) {
  const d = state.demo;
  const reporters = Object.values(d.bots).filter((b) => b.role === 'giver');
  const bot = reporters[Math.floor(rnd(`${now}:rep`) * reporters.length)];
  const r1 = rnd(`${now}:r1`);
  const p = destinationPoint(humanSearch.dest, 80 + r1 * humanSearch.maxDistM, rnd(`${now}:r2`) * 360);
  act(state, bot.id, 'reportSpot', { lat: p.lat, lng: p.lng, quality: r1 < 0.5 ? 'normal' : 'aise' }, now);
}

/** À appeler après engine.tick() en mode démo. */
export function demoTick(state, now) {
  const d = state.demo;
  if (!d) return;
  ensureBots(state, now);
  const people = humans(state);
  const humanSpots = people.map((u) => activeSpotOf(state, u.id)).filter((s) => s && s.status !== 'reserved');
  const humanSearches = people
    .map((u) => activeSearchOf(state, u.id))
    .filter((s) => s && (s.status === 'active' || s.status === 'offered'));

  for (const st of Object.values(d.bots)) {
    if (st.role === 'seeker') seekerTick(state, st, humanSpots, now);
    else giverTick(state, st, now);
  }

  if (!d.enabled) return;
  for (const hs of humanSearches) {
    const openNear = Object.values(state.spots).filter(
      (s) =>
        s.kind === 'depart' &&
        ['open', 'offered'].includes(s.status) &&
        state.users[s.userId]?.bot &&
        distanceM(s, hs.dest) <= hs.maxDistM * 1.6,
    ).length;
    if (openNear < 2 && now >= d.nextGiverAt) {
      spawnGiver(state, hs, now);
      d.nextGiverAt = now + (10 + rnd(`${now}:g`) * 12) * SEC;
    }
    const reportsNear = Object.values(state.spots).filter((s) => s.status === 'report' && distanceM(s, hs.dest) <= hs.maxDistM * 1.5).length;
    if (reportsNear < 2 && now >= d.nextReportAt) {
      spawnReport(state, hs, now);
      d.nextReportAt = now + (30 + rnd(`${now}:rp`) * 30) * SEC;
    }
  }
}
