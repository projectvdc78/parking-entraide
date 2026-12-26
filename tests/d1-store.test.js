// Stockage Cloudflare D1 : même comportement que les autres stockages, écritures concurrentes sûres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { d1Store } from '../server/d1-store.js';
import { findDatabase } from '../server/durable.js';
import { createApi } from '../server/handler.js';
import { fakeD1 } from './d1-fake.js';
import { P208 } from './helpers.js';
import { RULES } from '../public/js/core/rules.js';
const TERMS = RULES.termsVersion;

test('D1 : lecture, écriture conditionnelle, gros état découpé en morceaux', async () => {
  const store = d1Store(fakeD1(), { chunkSize: 10 });
  assert.equal(await store.getState(), null);
  assert.equal(await store.setState({ a: 1 }, 'version-inconnue'), false, 'pas d’écriture sur une version qui n’existe pas');
  assert.equal(await store.setState({ a: 1, texte: 'x'.repeat(95) }, null), true);
  assert.equal(await store.setState({ a: 2 }, null), false, 'création une seule fois');
  const s1 = await store.getState();
  assert.deepEqual(s1.data, { a: 1, texte: 'x'.repeat(95) });
  assert.equal(await store.setState({ a: 3 }, s1.etag), true);
  assert.equal(await store.setState({ a: 4 }, s1.etag), false, 'version périmée refusée');
  const s2 = await store.getState();
  assert.deepEqual(s2.data, { a: 3 }, 'plus court : les anciens morceaux ne réapparaissent pas');
  assert.notEqual(s2.etag, s1.etag);
});

test('D1 : positions et réglages', async () => {
  const store = d1Store(fakeD1());
  await store.setPosition('u1', { lat: 1, lng: 2 });
  await store.setPosition('u1', { lat: 3, lng: 4 });
  await store.setPosition('u2', { lat: 5, lng: 6 });
  assert.deepEqual(await store.getPositions(['u1', 'u2', 'u3']), { u1: { lat: 3, lng: 4 }, u2: { lat: 5, lng: 6 } });
  await store.deletePosition('u1');
  assert.deepEqual(await store.getPositions(['u1']), {});
  assert.deepEqual(await store.getPositions([]), {});
  assert.equal(await store.getMeta('vapid'), null);
  assert.equal(await store.setMetaIfNew('vapid', { k: 1 }), true);
  assert.equal(await store.setMetaIfNew('vapid', { k: 2 }), false);
  assert.deepEqual(await store.getMeta('vapid'), { k: 1 });
});

test('D1 : l’API complète tourne dessus, sans écriture perdue', async () => {
  const store = d1Store(fakeD1(), { chunkSize: 500 });
  const api = createApi({ store });
  const call = async (path, body, token) => {
    const res = await api(new Request(`https://app.test${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }));
    return res.json();
  };
  const users = await Promise.all(Array.from({ length: 8 }, (_, i) => call('/api/register', { pseudo: `Conducteur ${i}`, terms: TERMS })));
  await Promise.all(users.map((u) => call('/api/rpc', { action: 'addVehicle', payload: P208 }, u.token)));
  const { data } = await store.getState();
  assert.equal(Object.keys(data.users).length, 8);
  assert.equal(Object.keys(data.vehicles).length, 8);
});

test('essai d’une branche (Cloudflare Previews) : jamais relié à la base des vrais comptes', () => {
  const DB = fakeD1();
  assert.equal(findDatabase({ DB }), DB);
  assert.equal(findDatabase({ DB, PREVIEW: '1' }), null);
  assert.equal(findDatabase({ AUTRE_NOM: DB, PREVIEW: '1' }), null);
  const conf = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  const previews = conf.slice(conf.indexOf('"previews": {'), conf.indexOf('"keep_vars"'));
  assert.match(previews, /"PREVIEW": "1"/);
  assert.doesNotMatch(previews, /d1_databases/);
  assert.equal(conf.match(/"PREVIEW"/g).length, 1, 'pas en ligne : seulement dans les essais');
});
