import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../server/cloudflare.js';
import { pollDelayMs, isQuotaReply, quotaResetAt } from '../public/js/backend/poll.js';

test('actualisation : fréquente seulement quand une réponse rapide compte', () => {
  const res = { reservation: {} };
  assert.equal(pollDelayMs(res), 3000);
  assert.equal(pollDelayMs({ proposal: {} }), 3000);
  assert.equal(pollDelayMs({ giving: { request: {} } }), 3000);
  assert.equal(pollDelayMs({ search: {} }), 10000);
  assert.equal(pollDelayMs({ giving: {} }), 5000);
  assert.equal(pollDelayMs({ me: {} }), 30000, 'accueil : toutes les 30 s');
  assert.equal(pollDelayMs({ me: {} }, { hidden: true }), null, 'en arrière-plan sans rien en cours : plus aucun appel');
  assert.equal(pollDelayMs(res, { hidden: true }), 5000, 'une réservation continue en arrière-plan');
  assert.deepEqual([0, 1, 2, 3, 9].map((failures) => pollDelayMs(res, { online: false, failures })), [5000, 10000, 20000, 30000, 30000]);
});

test('appels par heure pour un téléphone : bien moins qu’avant', () => {
  const perHour = (ms) => 3600000 / ms;
  assert.equal(perHour(pollDelayMs({ me: {} })), 120); // avant : 450 (toutes les 8 s)
  assert.equal(perHour(pollDelayMs({ search: {} })), 360); // avant : 1800 (toutes les 2 s)
  assert.equal(perHour(pollDelayMs({ reservation: {} })), 1200); // avant : 1800
});

test('limite du jour atteinte : reconnue, expliquée, et presque plus d’appels', () => {
  assert.equal(isQuotaReply(429, '<html>Error 1027</html>'), true, 'page de Cloudflare');
  assert.equal(isQuotaReply(503, '<title>error code: 1027</title>'), true);
  assert.equal(isQuotaReply(429, '{"error":{"code":"quota"}}'), true, 'réponse de notre API');
  assert.equal(isQuotaReply(429, '{"error":{"code":"too_many_tries"}}'), false, 'trop de mots de passe faux : autre message');
  assert.equal(isQuotaReply(500, '{"error":{"code":"internal"}}'), false);
  assert.equal(isQuotaReply(200, '1027'), false);
  assert.equal(pollDelayMs({ reservation: {} }, { busy: true }), 120000);
  assert.equal(quotaResetAt(Date.UTC(2026, 11, 26, 13, 42)), Date.UTC(2026, 11, 27));
});

test('serveur : le stockage qui dépasse sa limite du jour donne « quota », pas une panne', async () => {
  const env = (message) => ({ PARKLIB: { idFromName: () => 'x', get: () => ({ fetch: async () => { throw new Error(message); } }) } });
  const request = new Request('https://app.test/api/health');
  const res = await handleRequest({ request, env: env('Exceeded allowed rows written in Durable Objects free tier.') });
  assert.equal(isQuotaReply(res.status, await res.text()), true);
  await assert.rejects(handleRequest({ request, env: env('autre panne') }), /autre panne/);
});
