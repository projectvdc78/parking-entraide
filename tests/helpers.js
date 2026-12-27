// Outils communs aux tests : un « monde » avec une horloge contrôlée.
import { createState, registerUser, dispatch, tick, buildView, updatePosition } from '../public/js/core/engine.js';
import { destinationPoint } from '../public/js/core/geo.js';
import { RULES } from '../public/js/core/rules.js';

export const MIN = 60000;
export const SEC = 1000;
export const CENTER = { lat: 48.8566, lng: 2.3522 }; // Paris

export const CAPTUR = { plate: 'GH-482-KL', brand: 'Renault', model: 'Captur', generation: 'II', year: 2023, color: 'rouge', lengthCm: 423, widthCm: 180, source: 'base', comfort: 'normal' };
export const P208 = { plate: 'FT-317-BX', brand: 'Peugeot', model: '208', generation: 'II', year: 2021, color: 'blanc', lengthCm: 406, widthCm: 175, source: 'base', comfort: 'normal' };
export const TWINGO = { plate: 'DR-905-AZ', brand: 'Renault', model: 'Twingo', generation: 'III phase 2', year: 2020, color: 'jaune', lengthCm: 362, widthCm: 165, source: 'base', comfort: 'normal' };
export const ESPACE = { plate: 'EK-221-MP', brand: 'Renault', model: 'Espace', generation: 'V', year: 2018, color: 'noir', lengthCm: 486, widthCm: 189, source: 'base', comfort: 'normal' };
export const CLIO = { plate: 'CB-640-RT', brand: 'Renault', model: 'Clio', generation: 'V', year: 2022, color: 'gris', lengthCm: 405, widthCm: 180, source: 'base', comfort: 'normal' };

/** Distance (m) à vol d'oiseau correspondant à un temps de trajet en voiture (min). */
export function metersForEta(etaMin) {
  return (etaMin * (RULES.citySpeedKmh * 1000)) / 60 / RULES.detourFactor;
}

export function world(start = Date.UTC(2026, 5, 1, 16, 0, 0)) {
  let now = start;
  const state = createState(now);
  return {
    state,
    get now() {
      return now;
    },
    advance(ms) {
      now += ms;
      tick(state, now);
    },
    tick() {
      tick(state, now);
    },
    act(uid, action, payload) {
      return dispatch(state, uid, action, payload, now);
    },
    pos(uid, p, acc = 5) {
      updatePosition(state, uid, { lat: p.lat, lng: p.lng, acc }, now);
    },
    view(uid) {
      return buildView(state, uid, now);
    },
    user(pseudo, vehicle, extra = {}) {
      const id = registerUser(state, { pseudo, ...extra }, now);
      dispatch(state, id, 'addVehicle', vehicle, now);
      return id;
    },
    inbox(uid) {
      return (state.inbox[uid] || []).map((n) => n.text);
    },
  };
}

/** Place un donneur garé à `spot` qui annonce son départ. */
export function giverAt(w, pseudo, vehicle, spot, { quality = 'normal', delayMin = 10, extra = {} } = {}) {
  const id = w.user(pseudo, vehicle, extra);
  w.act(id, 'setParking', { lat: spot.lat, lng: spot.lng, quality });
  const spotId = w.act(id, 'announceDeparture', { delayMin });
  return { id, spotId };
}

/** Crée un chercheur dont la destination est près de `spot`, à `etaMin` minutes de route. */
export function seekerNear(w, pseudo, vehicle, spot, { etaMin = 5, points = 0, reliability = 100, maxDistM = 400, destOffsetM = 80, comfort, wants, bearing = 90 } = {}) {
  const id = w.user(pseudo, vehicle, { points, reliability });
  const dest = destinationPoint(spot, destOffsetM, 0);
  const pos = destinationPoint(spot, metersForEta(etaMin), bearing);
  w.pos(id, pos);
  const searchId = w.act(id, 'startSearch', { dest: { ...dest, label: 'Destination' }, maxDistM, pos, comfort, wants });
  return { id, searchId, pos };
}

/** Un échange complet réussi (nouveaux conducteurs, ou giverId / seekerId existants). */
export function exchange(w, giverName, seekerName, spot, { giverId, seekerId } = {}) {
  const s = seekerId ? { id: seekerId } : seekerNear(w, seekerName, P208, spot, { etaMin: 3 });
  if (seekerId) {
    w.pos(seekerId, destinationPoint(spot, 600, 90));
    w.act(seekerId, 'startSearch', { dest: { ...destinationPoint(spot, 80, 0), label: 'D' }, maxDistM: 400, pos: destinationPoint(spot, 600, 90) });
  }
  let g;
  if (giverId) {
    w.act(giverId, 'setParking', { lat: spot.lat, lng: spot.lng, quality: 'normal' });
    w.act(giverId, 'announceDeparture', { delayMin: 'now' });
    g = { id: giverId };
  } else g = giverAt(w, giverName, CAPTUR, spot, { delayMin: 'now' });
  w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
  w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
  w.pos(s.id, spot);
  w.pos(g.id, spot);
  w.advance(SEC);
  w.act(g.id, 'confirmTransmission');
  w.act(s.id, 'confirmTransmission');
  return { giver: g.id, seeker: s.id };
}
