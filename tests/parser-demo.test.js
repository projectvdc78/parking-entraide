import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { identifyVehicle } from '../public/js/core/vehicle-parser.js';
import { VEHICLES } from '../public/js/core/vehicles-db.js';
import { initDemo, demoTick } from '../public/js/core/demo.js';
import { CAPTUR, P208, CENTER, SEC } from './helpers.js';
import { tick, buildView, createState, registerUser, dispatch, updatePosition } from '../public/js/core/engine.js';
import { destinationPoint, distanceM, moveTowards } from '../public/js/core/geo.js';

const top = (q) => identifyVehicle(q).candidates[0]?.vehicle;

describe('§4 — identification du véhicule', () => {
  test('« Renault Captur 2023 rouge »', () => {
    const r = identifyVehicle('Renault Captur 2023 rouge');
    assert.equal(r.year, 2023);
    assert.equal(r.color, 'rouge');
    const v = r.candidates[0].vehicle;
    assert.equal(v.brand, 'Renault');
    assert.equal(v.model, 'Captur');
    assert.equal(v.generation, 'II');
    assert.equal(r.candidates[0].confidence, 'haute');
    assert.equal(v.lengthCm, 423);
  });

  test('fautes de frappe, alias, génération et couleurs accordées', () => {
    assert.equal(top('peugot 208 blanche 2021').generation, 'II');
    assert.equal(top('208 de 2015').generation, 'I');
    assert.equal(top('clio 4 grise').generation, 'IV');
    assert.equal(top('Clio V').generation, 'V');
    assert.equal(top('vw golf 7').generation, 'VII');
    assert.equal(top('tesla model 3 2024').generation, 'Highland');
    assert.equal(top('C3 Aircross 2019').model, 'C3 Aircross');
    assert.equal(top('e-208').model, '208');
    assert.equal(top('ma zoé bleue').model, 'Zoe');
    assert.equal(top('mercedes classe a').model, 'Classe A');
    assert.equal(top('Capture 2021').model, 'Captur');
    assert.equal(identifyVehicle('twingo jaune').color, 'jaune');
    assert.equal(identifyVehicle('golf gris foncé').color, 'gris');
  });

  test("n'invente jamais : rien de reconnu = aucune proposition", () => {
    assert.equal(identifyVehicle('soucoupe volante 3000').candidates.length, 0);
  });

  test('base : dimensions plausibles et identifiants uniques', () => {
    const ids = new Set();
    for (const v of VEHICLES) {
      assert.ok(!ids.has(v.id), `doublon ${v.id}`);
      ids.add(v.id);
      assert.ok(v.lengthCm >= 240 && v.lengthCm <= 500, `${v.id} longueur`);
      assert.ok(v.widthCm >= 130 && v.widthCm <= 200, `${v.id} largeur`);
    }
  });
});

describe('Mode démo — conducteurs virtuels', () => {
  function demoWorld() {
    let now = Date.UTC(2026, 5, 1, 16, 0, 0);
    const state = createState(now);
    initDemo(state, { enabled: true, behavior: 'ponctuel' });
    const w = {
      state,
      get now() {
        return now;
      },
      act: (uid, a, p) => dispatch(state, uid, a, p, now),
      pos: (uid, p) => updatePosition(state, uid, { lat: p.lat, lng: p.lng, acc: 5 }, now),
      view: (uid) => buildView(state, uid, now),
      user(pseudo, vehicle) {
        const id = registerUser(state, { pseudo }, now);
        dispatch(state, id, 'addVehicle', vehicle, now);
        return id;
      },
      /** Fait avancer le temps par pas de `stepS` secondes ; s'arrête quand `hook` renvoie true. */
      run(seconds, stepS, hook) {
        for (let t = 0; t < seconds; t += stepS) {
          now += stepS * SEC;
          tick(state, now);
          demoTick(state, now);
          if (hook()) return true;
        }
        return false;
      },
    };
    return w;
  }

  test('je libère ma place : un conducteur virtuel la réserve, arrive et confirme', () => {
    const w = demoWorld();
    const me = w.user('Moi', CAPTUR);
    w.act(me, 'setParking', { lat: CENTER.lat, lng: CENTER.lng, quality: 'aise' });
    w.act(me, 'announceDeparture', { delayMin: 'now' });
    const gotRequest = w.run(120, 1, () => {
      const v = w.view(me);
      if (!v.giving?.request) return false;
      w.act(me, 'giverRespond', { offerId: v.giving.request.offerId, accept: true });
      return true;
    });
    assert.ok(gotRequest, 'un conducteur virtuel demande la place');
    w.pos(me, CENTER);
    w.act(me, 'giverReady');
    const done = w.run(15 * 60, 2, () => {
      w.pos(me, CENTER);
      const v = w.view(me);
      if (v.reservation?.seeker.arrived && !v.reservation.myConfirmed) w.act(me, 'confirmTransmission');
      return !v.reservation && w.state.users[me].points > 0;
    });
    assert.ok(done, 'transmission validée');
    assert.equal(w.state.users[me].points, 10);
  });

  test('je cherche une place : des départs virtuels apparaissent, je réserve, j’arrive, je suis garé', () => {
    const w = demoWorld();
    const me = w.user('Moi', P208);
    const dest = CENTER;
    let pos = destinationPoint(dest, 900, 45);
    w.pos(me, pos);
    w.act(me, 'startSearch', { dest: { ...dest, label: 'Ici' }, maxDistM: 400, pos });
    let accepted = false;
    const ok = w.run(20 * 60, 2, () => {
      const v = w.view(me);
      if (v.proposal?.status === 'pending' && !accepted) {
        w.act(me, 'respondOffer', { offerId: v.proposal.offerId, accept: true });
        accepted = true;
      }
      if (v.reservation) {
        pos = moveTowards(pos, v.reservation.spot, 300 * (2 / 60));
        w.pos(me, pos);
        if (v.reservation.seeker.arrived && v.reservation.giverReady && !v.reservation.myConfirmed) w.act(me, 'confirmTransmission');
        return false;
      }
      return accepted && !!w.state.parkings[me];
    });
    assert.ok(ok, 'garé grâce à un conducteur virtuel');
    assert.ok(distanceM(w.state.parkings[me], dest) < 800);
  });

  test('comportement « voiture trop grande » : la place est reproposée sans malus', () => {
    const w = demoWorld();
    w.state.demo.behavior = 'trop_grand';
    const me = w.user('Moi', CAPTUR);
    w.act(me, 'setParking', { lat: CENTER.lat, lng: CENTER.lng, quality: 'aise' });
    w.act(me, 'announceDeparture', { delayMin: 'now' });
    w.pos(me, CENTER);
    const ok = w.run(15 * 60, 1, () => {
      w.pos(me, CENTER);
      const v = w.view(me);
      if (v.giving?.request) w.act(me, 'giverRespond', { offerId: v.giving.request.offerId, accept: true });
      return (w.state.inbox[me] || []).some((n) => n.kind === 'cant_park');
    });
    assert.ok(ok, 'le donneur est prévenu que le véhicule ne rentre pas');
    const spot = Object.values(w.state.spots).find((s) => s.userId === me);
    assert.ok(spot.maxNeedCm != null && spot.urgent);
  });
});
