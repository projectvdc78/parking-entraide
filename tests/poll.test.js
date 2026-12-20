import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pollDelayMs } from '../public/js/backend/poll.js';

test('actualisation : fréquente seulement quand une réponse rapide compte', () => {
  const res = { reservation: {} };
  assert.equal(pollDelayMs(res), 3000);
  assert.equal(pollDelayMs({ proposal: {} }), 3000);
  assert.equal(pollDelayMs({ giving: { request: {} } }), 3000);
  assert.equal(pollDelayMs({ search: {} }), 5000);
  assert.equal(pollDelayMs({ giving: {} }), 5000);
  assert.equal(pollDelayMs({ me: {} }), 30000, 'accueil : toutes les 30 s');
  assert.equal(pollDelayMs({ me: {} }, { hidden: true }), null, 'en arrière-plan sans rien en cours : plus aucun appel');
  assert.equal(pollDelayMs(res, { hidden: true }), 5000, 'une réservation continue en arrière-plan');
  assert.deepEqual([0, 1, 2, 3, 9].map((failures) => pollDelayMs(res, { online: false, failures })), [5000, 10000, 20000, 30000, 30000]);
});

test('appels par heure pour un téléphone : bien moins qu’avant', () => {
  const perHour = (ms) => 3600000 / ms;
  assert.equal(perHour(pollDelayMs({ me: {} })), 120); // avant : 450 (toutes les 8 s)
  assert.equal(perHour(pollDelayMs({ search: {} })), 720); // avant : 1800 (toutes les 2 s)
  assert.equal(perHour(pollDelayMs({ reservation: {} })), 1200); // avant : 1800
});
