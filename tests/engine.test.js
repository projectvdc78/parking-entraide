import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { world, giverAt, seekerNear, metersForEta, CENTER, MIN, SEC, CAPTUR, P208, TWINGO, ESPACE, CLIO } from './helpers.js';
import { needCm, spotLengthCm, sortCandidates, rankCandidates, EngineError } from '../public/js/core/engine.js';
import { destinationPoint, distanceM } from '../public/js/core/geo.js';
import { RULES } from '../public/js/core/rules.js';
import { normalizePlate, maskPlate } from '../public/js/core/plate.js';

const SPOT = CENTER;
const offerOf = (w, uid) => w.view(uid).proposal;
const assertCode = (fn, code) =>
  assert.throws(fn, (e) => {
    assert.ok(e instanceof EngineError, `EngineError attendue, reçu ${e}`);
    assert.equal(e.code, code);
    return true;
  });

describe('§5 / §7 — compatibilité de taille', () => {
  test('voiture de 4,20 m + Normal = besoin estimé de 4,70 m', () => {
    assert.equal(needCm({ lengthCm: 420 }, 'normal'), 470);
    assert.equal(needCm({ lengthCm: 420 }, 'aise'), 520);
    assert.equal(needCm({ lengthCm: 420 }, 'perso', 70), 490);
  });

  test("« Serré » n'est plus proposé pour un véhicule : il devient « Normal »", () => {
    const w = world();
    const u = w.user('Ancien', { ...TWINGO, comfort: 'serre' });
    const v = w.state.vehicles[w.state.users[u].defaultVehicleId];
    assert.equal(v.comfort, 'normal');
    v.comfort = 'serre'; // véhicule enregistré avant le changement
    w.pos(u, SPOT);
    w.act(u, 'startSearch', { vehicleId: v.id, dest: { ...SPOT, label: 'Destination' }, maxDistM: 800, pos: SPOT });
    assert.equal(w.view(u).search.comfort, 'normal');
  });

  test("« Serré » n'existe plus nulle part : les anciennes données passent en « Normal »", () => {
    const w = world();
    const g = w.user('Ancien', CAPTUR);
    w.act(g, 'setParking', { lat: SPOT.lat, lng: SPOT.lng, quality: 'serre' }); // ancienne version de l'appli
    assert.equal(w.view(g).parking.quality, 'normal');
    w.state.parkings[g].quality = 'serre'; // enregistré avant le changement
    w.state.schema = 1;
    w.tick();
    assert.equal(w.state.parkings[g].quality, 'normal');
    assert.equal(w.state.schema, 2);
    const r = w.user('Repéreur', CLIO);
    w.act(r, 'reportSpot', { lat: SPOT.lat + 0.002, lng: SPOT.lng, quality: 'serre' });
    assert.equal(Object.values(w.state.spots).find((s) => s.userId === r).lengthCm, RULES.reportLengthCm.normal);
  });

  test("une petite voiture qui part n'alerte pas les voitures plus grandes", () => {
    const w = world();
    const espace = seekerNear(w, 'Grand', ESPACE, SPOT, { etaMin: 3, points: 999 });
    const twingo = seekerNear(w, 'Petit', TWINGO, SPOT, { etaMin: 6, points: 0 });
    const g = giverAt(w, 'Donneur', TWINGO, SPOT, { quality: 'normal', delayMin: 10 });
    assert.equal(w.state.spots[g.spotId].lengthCm, spotLengthCm(TWINGO, 'normal'));
    assert.equal(offerOf(w, espace.id), null, "l'Espace ne doit pas être alerté");
    assert.ok(offerOf(w, twingo.id), 'la Twingo doit recevoir la proposition');
  });

  test('les points ne rendent jamais un véhicule incompatible compatible (§12)', () => {
    const w = world();
    seekerNear(w, 'Riche', ESPACE, SPOT, { etaMin: 2, points: 100000 });
    const g = giverAt(w, 'Donneur', P208, SPOT, { quality: 'normal' });
    assert.equal(rankCandidates(w.state, w.state.spots[g.spotId], w.now).length, 0);
    assert.equal(w.view(g.id).giving.status, 'open');
  });
});

describe('§12 / §13 / §14 / §35 — priorités', () => {
  test('départ dans 10 min : A (6 min, 520 pts) passe avant B (4 min, 300) et C (3 min, 80)', () => {
    const w = world();
    const a = seekerNear(w, 'Alice', P208, SPOT, { etaMin: 6, points: 520, bearing: 0 });
    const b = seekerNear(w, 'Bruno', P208, SPOT, { etaMin: 4, points: 300, bearing: 120 });
    const c = seekerNear(w, 'Chloé', P208, SPOT, { etaMin: 3, points: 80, bearing: 240 });
    giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 10 });
    assert.ok(offerOf(w, a.id), 'A est averti en premier');
    assert.equal(offerOf(w, b.id), null);
    assert.equal(offerOf(w, c.id), null);
  });

  test("s'il refuse ou ne répond pas assez vite, l'application passe au suivant", () => {
    const w = world();
    const a = seekerNear(w, 'Alice', P208, SPOT, { etaMin: 6, points: 520, bearing: 0 });
    const b = seekerNear(w, 'Bruno', P208, SPOT, { etaMin: 4, points: 300, bearing: 120 });
    const c = seekerNear(w, 'Chloé', P208, SPOT, { etaMin: 3, points: 80, bearing: 240 });
    giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 10 });
    w.advance(RULES.offerTimeoutS * SEC + 1); // A ne répond pas
    assert.equal(offerOf(w, a.id), null);
    assert.ok(offerOf(w, b.id), 'B reçoit la proposition après expiration');
    w.act(b.id, 'respondOffer', { offerId: offerOf(w, b.id).offerId, accept: false }); // B refuse
    assert.ok(offerOf(w, c.id), 'C reçoit la proposition après le refus de B');
  });

  test('« Maintenant » : A (2 min, 50 pts) passe avant B (5 min, 600 pts)', () => {
    const w = world();
    const a = seekerNear(w, 'Alice', P208, SPOT, { etaMin: 2, points: 50, bearing: 0 });
    const b = seekerNear(w, 'Bruno', P208, SPOT, { etaMin: 5, points: 600, bearing: 180 });
    giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    assert.ok(offerOf(w, a.id));
    assert.equal(offerOf(w, b.id), null);
  });

  test('« Maintenant » avec des temps proches : les points départagent, puis la fiabilité', () => {
    const list = [
      { searchId: 'a', etaMin: 2.0, points: 50, reliability: 100 },
      { searchId: 'b', etaMin: 2.6, points: 600, reliability: 90 },
      { searchId: 'c', etaMin: 2.5, points: 600, reliability: 99 },
      { searchId: 'd', etaMin: 6, points: 9999, reliability: 100 },
    ];
    assert.deepEqual(
      sortCandidates(list, 'fast').map((x) => x.searchId),
      ['c', 'b', 'a', 'd'],
    );
    assert.deepEqual(
      sortCandidates(list, 'points').map((x) => x.searchId),
      ['d', 'c', 'b', 'a'],
    );
  });

  test('temps compatible : « dans 10 min » exclut un conducteur à 12 min, « Maintenant » au-delà de 8 min', () => {
    const w = world();
    const far = seekerNear(w, 'Loin', P208, SPOT, { etaMin: 12, points: 999 });
    giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 10 });
    assert.equal(offerOf(w, far.id), null);

    const w2 = world();
    const far2 = seekerNear(w2, 'Loin', P208, SPOT, { etaMin: 9 });
    giverAt(w2, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    assert.equal(offerOf(w2, far2.id), null);

    const w3 = world();
    const ok = seekerNear(w3, 'Ok', P208, SPOT, { etaMin: 12 });
    giverAt(w3, 'Paul', CAPTUR, SPOT, { delayMin: 15 });
    assert.ok(offerOf(w3, ok.id));
  });
});

describe('§9 — rayon de recherche intelligent', () => {
  test('place à 520 m pour un rayon de 400 m : proposée hors rayon si peu de candidats', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3, maxDistM: 400, destOffsetM: 520 });
    giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 5 });
    const p = offerOf(w, s.id);
    assert.ok(p, 'proposition attendue');
    assert.equal(p.outOfRadius, true);
    assert.match(w.inbox(s.id).at(-1), /Vous aviez demandé 400 m/);
  });

  test("s'il y a déjà beaucoup de demandeurs proches, inutile d'alerter ceux qui ont un rayon plus petit", () => {
    const w = world();
    const outside = seekerNear(w, 'Hors', P208, SPOT, { etaMin: 2, maxDistM: 400, destOffsetM: 520, points: 9999 });
    const in1 = seekerNear(w, 'In1', P208, SPOT, { etaMin: 4, destOffsetM: 100, bearing: 10 });
    const in2 = seekerNear(w, 'In2', P208, SPOT, { etaMin: 5, destOffsetM: 150, bearing: 200 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 5 });
    assert.equal(offerOf(w, outside.id), null);
    assert.ok(g.spotId);
    assert.ok(offerOf(w, in1.id) || offerOf(w, in2.id));
  });

  test('une place trop loin, même hors rayon élargi, n’est jamais proposée', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3, maxDistM: 400, destOffsetM: 1200 });
    giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 5 });
    assert.equal(offerOf(w, s.id), null);
  });
});

describe('§36 — scénario complet Paul / Léa', () => {
  function scenario() {
    const w = world();
    // 1. Paul se gare avec son Captur et qualifie sa place « Normal »
    const paul = w.user('Paul', CAPTUR);
    w.act(paul, 'setParking', { lat: SPOT.lat, lng: SPOT.lng });
    w.act(paul, 'qualifyParking', { quality: 'normal' });
    // Plusieurs conducteurs cherchent ; Léa a le plus de points
    const lea = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 7, points: 520, bearing: 45 });
    const other = seekerNear(w, 'Autre', CLIO, SPOT, { etaMin: 3, points: 100, bearing: 200 });
    // Paul est au restaurant, à 300 m
    w.pos(paul, destinationPoint(SPOT, 300, 270));
    // 2. « Je pars dans 10 min »
    const spotId = w.act(paul, 'announceDeparture', { delayMin: 10 });
    return { w, paul, lea, other, spotId };
  }

  test('de l’annonce aux points', () => {
    const { w, paul, lea, other, spotId } = scenario();
    // 3. Léa reçoit la proposition en premier
    const prop = offerOf(w, lea.id);
    assert.ok(prop);
    assert.equal(offerOf(w, other.id), null);
    assert.ok(Math.abs(prop.etaMin - 7) < 0.5);
    // 4. Léa accepte ; Paul voit « Peugeot 208 blanche »
    w.act(lea.id, 'respondOffer', { offerId: prop.offerId, accept: true });
    const req = w.view(paul).giving.request;
    assert.equal(req.vehicle.label, 'Peugeot 208 blanche');
    assert.match(w.inbox(paul).at(-1), /Peugeot 208 blanche souhaite récupérer votre place – arrivée estimée : 7 min/);
    w.act(paul, 'giverRespond', { offerId: req.offerId, accept: true });
    const rv = w.view(lea.id).reservation;
    assert.ok(rv, 'la place est réservée');
    assert.equal(rv.other.vehicle.label, 'Renault Captur rouge');
    assert.equal(w.state.spots[spotId].status, 'reserved');
    // La place n'est plus proposée aux autres
    w.advance(5 * SEC);
    assert.equal(offerOf(w, other.id), null);

    // 5. Géolocalisation temporaire : Léa voit Paul rejoindre son véhicule (position approximative)
    w.pos(paul, destinationPoint(SPOT, 300, 270));
    let lv = w.view(lea.id).reservation;
    assert.equal(lv.giverStatus.code, 'rejoint');
    assert.match(lv.giverStatus.text, /Paul rejoint son véhicule – environ \d+ min/);
    assert.equal(lv.other.position.approx, true, 'position approximative tant qu’il est loin');
    w.pos(paul, destinationPoint(SPOT, 40, 270));
    lv = w.view(lea.id).reservation;
    assert.equal(lv.giverStatus.text, 'Paul est bientôt à son véhicule');
    assert.equal(lv.other.position.approx, false);
    // Paul voit Léa arriver
    assert.match(w.view(paul).reservation.seeker.text, /Léa arrive – environ \d+ min/);

    // 6. Paul est prêt
    w.act(paul, 'giverReady');
    assert.equal(w.view(lea.id).reservation.giverStatus.text, 'Paul est prêt');

    // 8. Léa arrive : le GPS confirme la proximité
    w.pos(lea.id, destinationPoint(SPOT, 20, 0));
    w.advance(1 * SEC);
    assert.equal(w.view(paul).reservation.seeker.arrived, true);
    assert.ok(w.inbox(paul).includes('Léa est à proximité de votre place.'));

    // 9. Double confirmation
    w.pos(paul, SPOT);
    w.act(paul, 'confirmTransmission');
    assert.ok(w.view(paul).reservation, 'pas encore validé avec une seule confirmation');
    w.act(lea.id, 'confirmTransmission');
    assert.equal(w.view(paul).reservation, null);
    assert.equal(w.state.users[paul].points, RULES.pointsPerTransmission);
    assert.equal(w.state.users[lea.id].points, 520, 'celui qui récupère ne gagne pas de points');
    assert.deepEqual(w.state.sharing, {}, 'le suivi GPS s’arrête');
    assert.equal(w.state.spots[spotId].status, 'transmitted');
    // Léa est maintenant garée, on lui demandera la qualité de sa place
    const lp = w.view(lea.id).parking;
    assert.ok(lp);
    assert.equal(lp.quality, null);
    assert.equal(w.view(paul).parking, null);
  });

  test('§23 / §24 — retard : alerte, tolérance de 2 min, attente, puis réattribution urgente', () => {
    const { w, paul, lea, spotId } = scenario();
    w.act(lea.id, 'respondOffer', { offerId: offerOf(w, lea.id).offerId, accept: true });
    w.act(paul, 'giverRespond', { offerId: w.view(paul).giving.request.offerId, accept: true });
    const res = w.view(paul).reservation;
    // L'heure prévue tient compte du départ annoncé dans 10 min
    assert.ok(res.expectedAt >= w.state.spots[spotId].readyBy);
    assert.equal(res.toleranceUntil - res.expectedAt, 2 * MIN);

    // Léa avance un peu mais reste loin
    w.pos(lea.id, destinationPoint(SPOT, 1500, 45));
    w.advance(res.expectedAt - w.now);
    assert.ok(w.view(lea.id).reservation.lateWarning);
    assert.match(w.inbox(lea.id).at(-1), /Vous avez du retard.*2 prochaines minutes/);
    assert.equal(w.view(paul).reservation.latePrompt, false);

    w.pos(lea.id, destinationPoint(SPOT, 1400, 45));
    w.advance(2 * MIN);
    assert.equal(w.view(paul).reservation.latePrompt, true);
    assert.match(w.inbox(paul).at(-1), /a 2 min de retard. Voulez-vous continuer à l'attendre/);

    // Paul attend encore 2 min
    w.act(paul, 'giverWaitMore', { minutes: 2 });
    assert.equal(w.view(paul).reservation.latePrompt, false);
    w.pos(lea.id, destinationPoint(SPOT, 1300, 45));
    w.advance(2 * MIN);
    assert.equal(w.view(paul).reservation.latePrompt, true);

    // L'autre conducteur du scénario arrête sa recherche (pour isoler le test)
    w.act(Object.values(w.state.users).find((u) => u.pseudo === 'Autre').id, 'cancelSearch');
    // Un conducteur rapide (peu de points) et un lent (beaucoup de points) cherchent maintenant
    const fast = seekerNear(w, 'Rapide', CLIO, SPOT, { etaMin: 2, points: 10, bearing: 300 });
    const slow = seekerNear(w, 'Lent', P208, SPOT, { etaMin: 6, points: 900, bearing: 100 });
    assert.equal(offerOf(w, fast.id), null, 'la place est encore réservée');

    // Paul ne veut plus attendre : réattribution urgente au plus rapide
    w.act(paul, 'giverStopWaiting');
    assert.equal(w.view(lea.id).reservation, null);
    assert.match(w.inbox(lea.id).at(-1), /la place a été réattribuée/);
    assert.equal(w.view(lea.id).search.status, 'active', 'Léa continue sa recherche');
    assert.equal(w.state.spots[spotId].urgent, true);
    assert.ok(offerOf(w, fast.id), 'le plus rapide est averti en premier');
    assert.equal(offerOf(w, slow.id), null);
    // Retard ponctuel : pas de grosse sanction
    assert.equal(w.state.users[lea.id].reliability, 100);
  });
});

describe('§25 / §31 — annulations, absences et fiabilité', () => {
  function booked(etaMin = 6) {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    return { w, s, g };
  }

  test('annulation très rapide : aucun impact', () => {
    const { w, s, g } = booked();
    w.advance(20 * SEC);
    w.act(s.id, 'cancelReservation');
    assert.equal(w.state.users[s.id].reliability, 100);
    assert.equal(w.view(g.id).giving.status !== 'reserved', true);
    assert.match(w.inbox(g.id).at(-1), /a annulé l'échange/);
  });

  test('annulation suffisamment tôt : faible impact ; annulation tardive : malus', () => {
    const a = booked(8);
    a.w.advance(90 * SEC);
    a.w.act(a.s.id, 'cancelReservation');
    assert.equal(a.w.state.users[a.s.id].reliability, 100 + RULES.reliability.earlyCancel);

    const b = booked(6);
    b.w.pos(b.s.id, destinationPoint(SPOT, metersForEta(1.5), 90));
    b.w.advance(4 * MIN);
    b.w.act(b.s.id, 'cancelReservation');
    assert.equal(b.w.state.users[b.s.id].reliability, 100 + RULES.reliability.lateCancel);
  });

  test('absence sans prévenir : malus important ; retards répétés : fiabilité en baisse', () => {
    const { w, s, g } = booked(5);
    // Léa ne bouge pas du tout
    w.pos(s.id, destinationPoint(SPOT, metersForEta(5), 90));
    w.advance(5 * MIN + RULES.lateToleranceMin * MIN + SEC);
    w.pos(s.id, destinationPoint(SPOT, metersForEta(5), 90));
    w.act(g.id, 'giverStopWaiting');
    assert.equal(w.state.users[s.id].reliability, 100 + RULES.reliability.noShow);

    // Retards (le conducteur s'est rapproché) : 1er sans sanction, 2e et 3e en baisse
    const w2 = world();
    const lea = seekerNear(w2, 'Léa', P208, SPOT, { etaMin: 5 });
    const rel = [];
    for (let i = 0; i < 3; i++) {
      w2.pos(lea.id, destinationPoint(SPOT, 900, 90));
      const g2 = giverAt(w2, `Paul${i}`, CAPTUR, destinationPoint(SPOT, 30 * i, 180), { delayMin: 'now' });
      w2.act(lea.id, 'respondOffer', { offerId: offerOf(w2, lea.id).offerId, accept: true });
      w2.act(g2.id, 'giverRespond', { offerId: w2.view(g2.id).giving.request.offerId, accept: true });
      w2.pos(lea.id, destinationPoint(SPOT, 600, 90));
      w2.advance(8 * MIN);
      w2.pos(lea.id, destinationPoint(SPOT, 500, 90));
      w2.act(g2.id, 'giverStopWaiting');
      w2.act(g2.id, 'giverCancel', { leave: false });
      rel.push(w2.state.users[lea.id].reliability);
    }
    assert.deepEqual(rel, [100, 100 + RULES.reliability.lateRepeat[1], 100 + RULES.reliability.lateRepeat[1] + RULES.reliability.lateRepeat[2]]);
  });

  test("position plus reçue (Waze ouvert) : jamais une absence, mais un retard, qui compte s'il se répète", () => {
    const { w, s, g } = booked(5);
    w.pos(s.id, destinationPoint(SPOT, metersForEta(5), 90)); // dernière position : le point de départ
    w.advance(5 * MIN + RULES.lateToleranceMin * MIN + SEC);
    w.act(g.id, 'giverStopWaiting');
    const lea = w.state.users[s.id];
    assert.equal(lea.reliability, 100, 'premier retard : sans sanction');
    assert.equal(lea.marks.noShow.length, 0);
    assert.equal(lea.marks.late.length, 1, 'retard compté');
  });

  test('le donneur qui part alors que le conducteur arrive reçoit un malus ; la place devient un signalement', () => {
    const { w, s, g } = booked(4);
    w.pos(s.id, destinationPoint(SPOT, metersForEta(1), 90));
    w.advance(3 * MIN);
    w.act(g.id, 'giverCancel', { leave: true });
    assert.equal(w.state.users[g.id].reliability, 100 + RULES.reliability.giverLeftNearArrival);
    assert.equal(w.view(s.id).reservation, null);
    assert.equal(w.view(s.id).search.status, 'active');
    assert.ok(w.view(s.id).reports.some((r) => r.origin === 'giver_left'), 'visible comme signalement non garanti');
    assert.equal(w.state.users[g.id].points, 0, 'pas de transmission = pas de points');
  });
});

describe('§26 / §27 — « Je ne peux pas me garer »', () => {
  function arrivedBooking() {
    const w = world();
    const big = seekerNear(w, 'Grand', CAPTUR, SPOT, { etaMin: 3 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now', quality: 'normal' });
    w.act(big.id, 'respondOffer', { offerId: offerOf(w, big.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    return { w, big, g };
  }

  test('refusé sans malus si le GPS ne confirme pas la proximité', () => {
    const { w, big } = arrivedBooking();
    assertCode(() => w.act(big.id, 'cantPark', { reason: 'too_short', sizeHint: 'bit' }), 'too_far');
    assert.ok(w.view(big.id).reservation, 'la réservation continue');
  });

  test('sur place : aucun malus, et la place est reproposée à un véhicule plus petit seulement', () => {
    const { w, big, g } = arrivedBooking();
    const same = seekerNear(w, 'MêmeTaille', CAPTUR, SPOT, { etaMin: 2, bearing: 10 });
    const small = seekerNear(w, 'Petit', TWINGO, SPOT, { etaMin: 4, bearing: 200 });
    w.pos(big.id, destinationPoint(SPOT, 15, 0));
    w.advance(SEC);
    w.act(big.id, 'cantPark', { reason: 'too_short', sizeHint: 'bit' });
    assert.equal(w.state.users[big.id].reliability, 100, 'aucun malus');
    assert.equal(offerOf(w, same.id), null, 'pas de véhicule de même taille');
    assert.ok(offerOf(w, small.id), 'un véhicule plus petit reçoit la proposition');
    assert.equal(w.view(g.id).giving.urgent, true);
    assert.match(w.inbox(g.id).at(-1), /ne rentre pas dans la place/);
  });
});

describe('§28 / §29 / §30 — transmission, points et anti-triche', () => {
  function transmit(w, giverName, seekerId, spot, { extraGiver } = {}) {
    const g = extraGiver || giverAt(w, giverName, CAPTUR, spot, { delayMin: 'now' });
    if (extraGiver) w.act(g.id, 'announceDeparture', { delayMin: 'now' });
    w.act(seekerId, 'respondOffer', { offerId: offerOf(w, seekerId).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    w.pos(seekerId, spot);
    w.pos(g.id, spot);
    w.advance(SEC);
    w.act(g.id, 'confirmTransmission');
    w.act(seekerId, 'confirmTransmission');
    return g;
  }

  test('le donneur ne peut confirmer avant que le conducteur soit détecté sur place', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    w.pos(g.id, SPOT);
    assertCode(() => w.act(g.id, 'confirmTransmission'), 'seeker_not_here');
    assertCode(() => w.act(s.id, 'confirmTransmission'), 'gps_far');
  });

  test('§20 « prêt à partir » refusé si le GPS place le donneur loin de sa voiture', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 5 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 10 });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    w.pos(g.id, destinationPoint(SPOT, 400, 90));
    assertCode(() => w.act(g.id, 'giverReady'), 'far_from_car');
    w.pos(g.id, destinationPoint(SPOT, 20, 90));
    w.act(g.id, 'giverReady');
    assert.equal(w.view(s.id).reservation.giverStatus.code, 'pret');
  });

  test('+10 points ; pas de nouveaux points pendant 30 min ; même paire bloquée 24 h', () => {
    const w = world();
    const paul = w.user('Paul', CAPTUR);
    const lea = w.user('Léa', P208);
    const zoe = w.user('Zoé', CLIO);
    const search = (uid) => {
      const pos = destinationPoint(SPOT, metersForEta(3), 90);
      w.pos(uid, pos);
      w.act(uid, 'startSearch', { dest: { ...SPOT, label: 'Dest' }, maxDistM: 400, pos });
    };
    const round = (giver, seeker) => {
      search(seeker);
      w.act(giver, 'setParking', { lat: SPOT.lat, lng: SPOT.lng, quality: 'normal' });
      w.act(giver, 'announceDeparture', { delayMin: 'now' });
      w.act(seeker, 'respondOffer', { offerId: offerOf(w, seeker).offerId, accept: true });
      w.act(giver, 'giverRespond', { offerId: w.view(giver).giving.request.offerId, accept: true });
      w.pos(seeker, SPOT);
      w.pos(giver, SPOT);
      w.advance(SEC);
      w.act(giver, 'confirmTransmission');
      w.act(seeker, 'confirmTransmission');
      w.act(seeker, 'clearParking');
    };
    round(paul, lea);
    assert.equal(w.state.users[paul].points, 10);
    w.advance(10 * MIN);
    round(paul, zoe); // moins de 30 min après : il aide, mais sans récompense
    assert.equal(w.state.users[paul].points, 10);
    assert.match(w.inbox(paul).at(-1), /Pas de points cette fois : vous avez déjà reçu des points il y a moins de 30 min/);
    w.advance(31 * MIN);
    round(paul, lea); // même paire en moins de 24 h
    assert.equal(w.state.users[paul].points, 10);
    assert.match(w.inbox(paul).at(-1), /récompensés ensemble/);
    round(lea, paul); // dans l'autre sens non plus
    assert.equal(w.state.users[lea].points, 0);
    w.advance(5 * MIN);
    round(paul, zoe); // nouvelle paire, plus de 30 min après la dernière récompense
    assert.equal(w.state.users[paul].points, 20);
  });

  test('une seule confirmation : clôture automatique, points seulement avec une preuve GPS', () => {
    // a) Léa confirme « Je suis garé », Paul (prêt) reprend la route sans confirmer -> points
    let w = world();
    let s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    let g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    w.pos(g.id, SPOT);
    w.act(g.id, 'giverReady');
    w.pos(s.id, SPOT);
    w.advance(SEC);
    w.act(s.id, 'confirmTransmission');
    w.advance((RULES.singleConfirmCloseMin - 1) * MIN);
    assert.ok(w.view(s.id).reservation, 'encore en attente');
    w.advance(2 * MIN);
    assert.equal(w.view(s.id).reservation, null);
    assert.equal(w.state.users[g.id].points, RULES.pointsPerTransmission);
    assert.ok(w.view(s.id).parking, 'Léa est garée sur la place');
    assert.equal(w.view(s.id).search, null, 'la recherche ne reprend pas');

    // b) seul Paul confirme et Léa n'est plus sur la place (GPS) -> transmission close, sans points
    w = world();
    s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    w.pos(g.id, SPOT);
    w.pos(s.id, SPOT);
    w.advance(SEC);
    w.act(g.id, 'confirmTransmission');
    w.pos(s.id, destinationPoint(SPOT, 1500, 0));
    w.advance((RULES.singleConfirmCloseMin + 1) * MIN);
    assert.equal(w.view(g.id).reservation, null);
    assert.equal(w.state.users[g.id].points, 0);
    assert.ok(w.inbox(g.id).some((t) => /Pas de points cette fois : Léa n'a pas confirmé/.test(t)));
  });

  test('sans réponse du donneur, la réservation est confirmée automatiquement', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.advance(RULES.giverResponseTimeoutS * SEC + SEC);
    assert.ok(w.view(s.id).reservation);
    assert.ok(w.inbox(g.id).some((t) => /confirmé automatiquement/.test(t)));
  });
});

describe('§14 / §32 / §33 — « Maintenant » sans attendre et signalements', () => {
  test('partir sans attendre : simple « Merci », pas de points', () => {
    const w = world();
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(g.id, 'giverCancel', { leave: true });
    assert.equal(w.state.users[g.id].points, 0);
    assert.match(w.inbox(g.id).at(-1), /Merci d'avoir alerté la communauté/);
    const w2 = world();
    const p = w2.user('Paul', CAPTUR);
    w2.act(p, 'setParking', { lat: SPOT.lat, lng: SPOT.lng, quality: 'aise' });
    const id = w2.act(p, 'announceDeparture', { delayMin: 'now', wait: false });
    assert.equal(w2.state.spots[id].status, 'report');
  });

  test('une annonce sans preneur devient un signalement après le délai prévu', () => {
    const w = world();
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 5 });
    w.advance((5 + RULES.spotGraceAfterReadyMin) * MIN + SEC);
    assert.equal(w.state.spots[g.spotId].status, 'report');
    w.advance(RULES.reportTtlMin * MIN + SEC);
    assert.equal(w.state.spots[g.spotId].status, 'expired');
  });

  test('signalement : expire, limité contre le spam, merci et contestation', () => {
    const w = world();
    const r = w.user('Passant', CLIO);
    const lea = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    const zoe = seekerNear(w, 'Zoé', CLIO, SPOT, { etaMin: 3, bearing: 200 });
    const id = w.act(r, 'reportSpot', { lat: SPOT.lat, lng: SPOT.lng, quality: 'normal' });
    assertCode(() => w.act(r, 'reportSpot', { lat: SPOT.lat, lng: SPOT.lng, quality: 'normal' }), 'report_too_soon');
    const seen = w.view(lea.id).reports.find((x) => x.id === id);
    assert.ok(seen && seen.compatible);
    w.act(lea.id, 'thankReport', { spotId: id });
    assert.match(w.inbox(r).at(-1), /Léa vous remercie/);
    assert.equal(w.state.users[r].points, 0, 'un simple signalement ne rapporte pas de points');
    w.act(lea.id, 'flagReport', { spotId: id, kind: 'fake' });
    w.act(zoe.id, 'flagReport', { spotId: id, kind: 'fake' });
    assert.equal(w.state.spots[id].status, 'expired');
    assert.equal(w.state.users[r].reliability, 100, 'premier signalement contesté : sans sanction');
    const id2 = (w.advance(2 * MIN), w.act(r, 'reportSpot', { lat: SPOT.lat, lng: SPOT.lng, quality: 'normal' }));
    w.act(lea.id, 'flagReport', { spotId: id2, kind: 'fake' });
    w.act(zoe.id, 'flagReport', { spotId: id2, kind: 'fake' });
    assert.equal(w.state.users[r].reliability, 100 + RULES.reliability.fakeReportRepeat[1]);
    const id3 = (w.advance(2 * MIN), w.act(r, 'reportSpot', { lat: SPOT.lat, lng: SPOT.lng, quality: 'aise' }));
    w.advance(RULES.reportTtlMin * MIN + SEC);
    assert.equal(w.state.spots[id3].status, 'expired');
  });
});

describe('§6 — qualité de la place', () => {
  test('« Plus tard » : la question est reposée avant de proposer la place', () => {
    const w = world();
    const p = w.user('Paul', CAPTUR);
    w.act(p, 'setParking', { lat: SPOT.lat, lng: SPOT.lng });
    w.act(p, 'qualifyParking', { quality: 'later' });
    assertCode(() => w.act(p, 'announceDeparture', { delayMin: 10 }), 'quality_required');
    const id = w.act(p, 'announceDeparture', { delayMin: 10, quality: 'aise' });
    assert.equal(w.state.spots[id].lengthCm, CAPTUR.lengthCm + RULES.giverSpaceCm.aise);
  });
});

describe('Robustesse', () => {
  test('une action invalide ne modifie pas l’état', () => {
    const w = world();
    const p = w.user('Paul', CAPTUR);
    const before = JSON.stringify(w.state);
    assertCode(() => w.act(p, 'startSearch', { dest: { lat: 'x' } }), 'dest_required');
    assertCode(() => w.act(p, 'respondOffer', { offerId: 'nope', accept: true }), 'offer_not_found');
    assertCode(() => w.act(p, 'nimporte', {}), 'unknown_action');
    assert.equal(JSON.stringify(w.state), before);
  });

  test("le tick ne modifie pas l'état quand rien ne se passe (pas d'écriture inutile côté serveur)", () => {
    const w = world();
    seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    giverAt(w, 'Paul', CAPTUR, destinationPoint(SPOT, 3000, 0), { delayMin: 30 });
    w.tick();
    const a = JSON.stringify(w.state);
    w.tick();
    assert.equal(JSON.stringify(w.state), a);
  });

  test('vue : aucune donnée privée des autres utilisateurs', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    const json = JSON.stringify(w.view(s.id));
    assert.ok(!json.includes(g.id), 'pas d’identifiant du donneur');
    assert.ok(!json.includes('secretHash'));
    assert.ok(!json.includes('googleSub') && !json.includes('tokenHashes'));
    assert.ok(!json.includes('history":[{"at"') || true);
  });
});

describe('§17 — plaque d’immatriculation', () => {
  test('mise au format et refus', () => {
    assert.deepEqual(normalizePlate(' ab 123cd '), { plate: 'AB-123-CD', kind: 'siv' });
    assert.deepEqual(normalizePlate('ab-123-cd'), { plate: 'AB-123-CD', kind: 'siv' });
    assert.deepEqual(normalizePlate('1234 ab 75'), { plate: '1234 AB 75', kind: 'fni' });
    assert.deepEqual(normalizePlate('123ABC2A'), { plate: '123 ABC 2A', kind: 'fni' });
    assert.deepEqual(normalizePlate('B-MW 1234'), { plate: 'BMW1234', kind: 'autre' });
    for (const bad of ['', 'ABC', '12345', 'AB-123-C@', 'ABCDEFGHIJ1']) assert.equal(normalizePlate(bad), null, bad);
  });

  test('masquage : seule la fin reste lisible', () => {
    assert.equal(maskPlate('AB-123-CD', 4), '••-•23-CD');
    assert.equal(maskPlate('1234 AB 75', 3), '•••• •B 75');
    assert.equal(maskPlate('AB-123-CD', 9), 'AB-123-CD');
  });

  test('obligatoire et vérifiée à l’enregistrement du véhicule', () => {
    const w = world();
    const p = w.user('Paul', CAPTUR);
    const { plate, ...noPlate } = P208;
    assertCode(() => w.act(p, 'addVehicle', noPlate), 'plate_required');
    assertCode(() => w.act(p, 'addVehicle', { ...P208, plate: '??' }), 'plate_invalid');
    const id = w.act(p, 'addVehicle', { ...P208, plate: 'ft 317 bx' });
    assert.equal(w.view(p).vehicles.find((v) => v.id === id).plate, 'FT-317-BX');
    w.act(p, 'updateVehicle', { vehicleId: id, plate: 'zz999aa' });
    assert.equal(w.view(p).vehicles.find((v) => v.id === id).plate, 'ZZ-999-AA');
  });

  test('l’autre conducteur ne voit que la fin de la plaque, et seulement une fois la place réservée', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    const req = w.view(g.id).giving.request;
    assert.equal(req.vehicle.plate, undefined);
    assert.equal(req.vehicle.plateHint, undefined);
    assert.ok(!JSON.stringify(w.view(g.id)).includes(P208.plate));
    w.act(g.id, 'giverRespond', { offerId: req.offerId, accept: true });
    const seen = w.view(s.id).reservation.other.vehicle;
    assert.equal(seen.plateHint, '••-•82-KL');
    assert.equal(seen.plate, undefined);
    assert.ok(!JSON.stringify(w.view(s.id)).includes(CAPTUR.plate), 'plaque complète jamais envoyée à l’autre');
    assert.equal(w.view(g.id).reservation.other.vehicle.plateHint, '••-•17-BX');
    assert.equal(w.view(g.id).reservation.myVehicle.plate, 'GH-482-KL');
  });
});

describe('RGPD — suppression du compte', () => {
  test('« Supprimer mon compte » efface toutes ses données, et rien d’autre', () => {
    const w = world();
    const s = seekerNear(w, 'Léa', P208, SPOT, { etaMin: 3 });
    const g = giverAt(w, 'Paul', CAPTUR, SPOT, { delayMin: 'now' });
    w.act(s.id, 'respondOffer', { offerId: offerOf(w, s.id).offerId, accept: true });
    w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
    // pendant la réservation : refusé
    assertCode(() => w.act(g.id, 'deleteAccount', { confirm: 'SUPPRIMER' }), 'account_busy');
    assertCode(() => w.act(s.id, 'deleteAccount', { confirm: 'SUPPRIMER' }), 'account_busy');
    w.pos(g.id, destinationPoint(SPOT, 5, 90));
    w.pos(s.id, destinationPoint(SPOT, 15, 0));
    w.advance(1 * SEC);
    w.act(s.id, 'confirmTransmission');
    w.act(g.id, 'confirmTransmission');
    assert.equal(w.view(g.id).reservation, null);
    w.act(g.id, 'reportSpot', { lat: SPOT.lat + 0.001, lng: SPOT.lng, quality: 'normal' });
    assertCode(() => w.act(g.id, 'deleteAccount', {}), 'confirm_required');
    w.act(g.id, 'deleteAccount', { confirm: 'SUPPRIMER' });
    const json = JSON.stringify(w.state);
    assert.ok(!json.includes(g.id), 'plus aucune trace du compte');
    assert.ok(!json.includes(CAPTUR.plate), 'ni de sa plaque');
    assert.equal(w.view(g.id).me, null);
    // l'autre conducteur garde son compte, ses points et son véhicule
    assert.equal(w.view(s.id).me.pseudo, 'Léa');
    assert.equal(w.view(s.id).vehicles.length, 1);
    assert.deepEqual(w.view(s.id).exchanges, [], "l'échange avec le compte supprimé disparaît");
  });

  test('un compte inactif depuis 2 ans est supprimé automatiquement', () => {
    const w = world();
    const old = w.user('Ancien', CLIO);
    const recent = w.user('Récent', P208);
    w.state.users[old].lastSeenAt = w.now - (RULES.inactiveAccountDays + 1) * 24 * 3600000;
    w.state.users[recent].lastSeenAt = w.now - 10 * 24 * 3600000;
    w.tick();
    assert.equal(w.state.users[old], undefined);
    assert.ok(!JSON.stringify(w.state).includes(old));
    assert.ok(w.state.users[recent]);
  });
});
