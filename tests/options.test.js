// Les choix de taille restent simples : Normal / À l'aise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMFORT_OPTIONS, SPACE_OPTIONS, REPORT_OPTIONS, comfortChoice } from '../public/js/ui/options.js';

test('deux choix de taille partout : Normal / À l’aise (ni « Serré » ni « Personnalisé »)', () => {
  for (const list of [COMFORT_OPTIONS, SPACE_OPTIONS, REPORT_OPTIONS]) {
    assert.deepEqual(list.map((o) => o.value), ['normal', 'aise']);
  }
});

test('un ancien véhicule « personnalisé » est ramené à « normal »', () => {
  assert.equal(comfortChoice('perso'), 'normal');
  assert.equal(comfortChoice('serre'), 'normal');
  assert.equal(comfortChoice(undefined), 'normal');
  assert.equal(comfortChoice('aise'), 'aise');
});
