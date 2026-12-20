// Les choix de taille restent simples : Serré / Normal / À l'aise, sans « Personnalisé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMFORT_OPTIONS, SPACE_OPTIONS, REPORT_OPTIONS, comfortChoice } from '../public/js/ui/options.js';

test('aucun choix « Personnalisé » pour les tailles', () => {
  for (const list of [COMFORT_OPTIONS, SPACE_OPTIONS, REPORT_OPTIONS]) {
    assert.deepEqual(list.map((o) => o.value), ['serre', 'normal', 'aise']);
  }
});

test('un ancien véhicule « personnalisé » est ramené à « normal »', () => {
  assert.equal(comfortChoice('perso'), 'normal');
  assert.equal(comfortChoice(undefined), 'normal');
  assert.equal(comfortChoice('aise'), 'aise');
});
