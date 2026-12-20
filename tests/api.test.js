import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../server/handler.js';
import { memoryStore, netlifyBlobsStore } from '../server/stores.js';
import { CENTER, CAPTUR, P208, metersForEta } from './helpers.js';
import { destinationPoint } from '../public/js/core/geo.js';

function client(api, base = 'https://app.test') {
  const call = async (path, body, token) => {
    const res = await api(
      new Request(base + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return {
    call,
    async register(pseudo) {
      const r = await call('/api/register', { pseudo });
      assert.equal(r.status, 200, `register: ${JSON.stringify(r.body)}`);
      const token = r.body.token;
      const rpc = async (action, payload, position) => {
        const x = await call('/api/rpc', { action, payload, position }, token);
        assert.equal(x.status, 200, `${action}: ${JSON.stringify(x.body)}`);
        return x.body;
      };
      return { token, rpc };
    },
  };
}

async function fullFlow(api, clock) {
  const c = client(api);
  const paul = await c.register('Paul');
  const lea = await c.register('Léa');
  await paul.rpc('addVehicle', CAPTUR);
  await lea.rpc('addVehicle', P208);
  const spot = CENTER;
  const leaPos = { ...destinationPoint(spot, metersForEta(4), 90), acc: 8 };
  let v = (await lea.rpc('startSearch', { dest: { ...spot, label: 'Dest' }, maxDistM: 400, pos: leaPos }, leaPos)).view;
  assert.equal(v.search.status, 'active');
  await paul.rpc('setParking', { lat: spot.lat, lng: spot.lng, quality: 'normal' });
  v = (await paul.rpc('announceDeparture', { delayMin: 'now' })).view;
  assert.equal(v.giving.status, 'offered');
  v = (await lea.rpc('sync', {}, leaPos)).view;
  assert.ok(v.proposal);
  await lea.rpc('respondOffer', { offerId: v.proposal.offerId, accept: true }, leaPos);
  v = (await paul.rpc('sync')).view;
  assert.equal(v.giving.request.vehicle.label, 'Peugeot 208 blanche');
  v = (await paul.rpc('giverRespond', { offerId: v.giving.request.offerId, accept: true }, { ...spot, acc: 5 })).view;
  assert.equal(v.reservation.role, 'giver');
  // Léa arrive
  clock.t += 60000;
  const here = { ...destinationPoint(spot, 10, 0), acc: 6 };
  v = (await lea.rpc('sync', {}, here)).view;
  assert.equal(v.reservation.seeker.arrived, true);
  v = (await paul.rpc('confirmTransmission', {}, { ...spot, acc: 5 })).view;
  assert.equal(v.reservation.myConfirmed, true);
  const done = await lea.rpc('confirmTransmission', {}, here);
  assert.equal(done.view.reservation, null);
  v = (await paul.rpc('sync')).view;
  assert.equal(v.me.points, 10);
  return { c, paul, lea };
}

describe('API — stockage mémoire', () => {
  test('accès démo : désactivé sans code, sinon réservé à qui a le bon code', async () => {
    const off = client(createApi({ store: memoryStore() }));
    assert.equal((await off.call('/api/health')).body.demo, false);
    assert.equal((await off.call('/api/demo', { code: 'x' })).status, 404);

    const on = client(createApi({ store: memoryStore(), demoCode: ' Parking-2027 ', demoFailDelayMs: 0 }));
    assert.equal((await on.call('/api/health')).body.demo, true);
    const bad = await on.call('/api/demo', { code: 'parking-2027' });
    assert.equal(bad.status, 403);
    assert.equal(bad.body.error.message, 'Code incorrect.');
    assert.equal((await on.call('/api/demo', {})).status, 403);
    const good = await on.call('/api/demo', { code: 'Parking-2027' });
    assert.equal(good.status, 200);
    assert.equal(good.body.ok, true);
  });

  test('santé, inscription, authentification', async () => {
    const api = createApi({ store: memoryStore() });
    const c = client(api);
    assert.equal((await c.call('/api/health')).body.ok, true);
    assert.equal((await c.call('/api/register', { pseudo: 'x' })).status, 400);
    assert.equal((await c.call('/api/rpc', { action: 'sync' })).status, 401);
    assert.equal((await c.call('/api/rpc', { action: 'sync' }, 'u1abcd.' + 'a'.repeat(32))).status, 401);
    const me = await c.register('Paul');
    const r = await me.rpc('sync');
    assert.equal(r.view.me.pseudo, 'Paul');
    assert.ok(!JSON.stringify(r).includes('secretHash'));
    const bad = await me.rpc('startSearch', {});
    assert.equal(bad.error.code, 'vehicle_required');
  });

  test('parcours complet entre deux téléphones', async () => {
    const clock = { t: Date.UTC(2026, 5, 1, 16) };
    const store = memoryStore();
    const api = createApi({ store, clock: () => clock.t });
    await fullFlow(api, clock);
    assert.equal(store._positions.size, 0, 'positions effacées après la transmission (§19)');
  });

  test('requêtes concurrentes : aucune écriture perdue', async () => {
    const store = memoryStore();
    const api = createApi({ store });
    const c = client(api);
    const users = await Promise.all(Array.from({ length: 12 }, (_, i) => c.register(`Conducteur ${i}`)));
    await Promise.all(users.map((u) => u.rpc('addVehicle', P208)));
    const { data } = await store.getState();
    assert.equal(Object.keys(data.users).length, 12);
    assert.equal(Object.keys(data.vehicles).length, 12);
  });
});

describe('API — Netlify Blobs (serveur local officiel)', () => {
  let server;
  let dir;
  let blobs;
  before(async () => {
    const { BlobsServer } = await import('@netlify/blobs/server');
    const { getStore } = await import('@netlify/blobs');
    dir = mkdtempSync(join(tmpdir(), 'pe-blobs-'));
    server = new BlobsServer({ directory: dir, token: 'test-token', port: 0 });
    const { port } = await server.start();
    blobs = getStore({ name: 'parking-entraide', siteID: 'site-test', token: 'test-token', apiURL: `http://localhost:${port}`, consistency: 'strong' });
  });
  after(async () => {
    await server?.stop();
    rmSync(dir, { recursive: true, force: true });
  });

  test('écriture conditionnelle (ETag) respectée', async () => {
    const s = netlifyBlobsStore(blobs);
    assert.equal(await s.getState(), null);
    assert.equal(await s.setState({ a: 1 }, null), true);
    assert.equal(await s.setState({ a: 2 }, null), false, 'onlyIfNew refusé');
    const cur = await s.getState();
    assert.equal(await s.setState({ a: 3 }, cur.etag), true);
    assert.equal(await s.setState({ a: 4 }, cur.etag), false, 'ETag périmé refusé');
    assert.equal((await s.getState()).data.a, 3);
    await blobs.delete('state');
  });

  // NB : le serveur Blobs LOCAL ne rend pas les écritures conditionnelles atomiques entre
  // requêtes simultanées (contrairement à la plateforme Netlify) : on teste donc ici en séquence ;
  // la concurrence est testée plus haut avec le stockage mémoire.
  test('parcours complet via le client Netlify Blobs', async () => {
    const clock = { t: Date.UTC(2026, 5, 1, 16) };
    const api = createApi({ store: netlifyBlobsStore(blobs), clock: () => clock.t });
    const { c } = await fullFlow(api, clock);
    for (let i = 0; i < 8; i++) {
      const u = await c.register(`Testeur ${i}`);
      await u.rpc('addVehicle', CAPTUR);
    }
    const { data } = await netlifyBlobsStore(blobs).getState();
    assert.equal(Object.keys(data.users).length, 10);
    assert.equal(Object.values(data.vehicles).length, 10);
    const { blobs: list } = await blobs.list({ prefix: 'pos/' });
    assert.equal(list.length, 0, 'aucune position conservée hors réservation');
  });
});
