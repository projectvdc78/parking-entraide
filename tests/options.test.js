// Les choix de taille restent simples, sans « Personnalisé » ; le véhicule n'a plus « Serré ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMFORT_OPTIONS, SPACE_OPTIONS, REPORT_OPTIONS, comfortChoice } from '../public/js/ui/options.js';

test('aucun choix « Personnalisé » pour les tailles, et pas de « Serré » pour le véhicule', () => {
  assert.deepEqual(COMFORT_OPTIONS.map((o) => o.value), ['normal', 'aise']);
  for (const list of [SPACE_OPTIONS, REPORT_OPTIONS]) {
    assert.deepEqual(list.map((o) => o.value), ['serre', 'normal', 'aise']);
  }
});

test('un ancien véhicule « personnalisé » est ramené à « normal »', () => {
  assert.equal(comfortChoice('perso'), 'normal');
  assert.equal(comfortChoice('serre'), 'normal');
  assert.equal(comfortChoice(undefined), 'normal');
  assert.equal(comfortChoice('aise'), 'aise');
});
