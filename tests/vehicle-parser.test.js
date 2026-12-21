import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { identifyVehicle } from '../public/js/core/vehicle-parser.js';
import { VEHICLES } from '../public/js/core/vehicles-db.js';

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
