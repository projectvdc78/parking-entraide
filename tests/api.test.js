import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../server/handler.js';
import { memoryStore, netlifyBlobsStore } from '../server/stores.js';
import { liveStore, memoryBacking } from '../server/live-store.js';
import { CENTER, CAPTUR, P208, metersForEta } from './helpers.js';
import { destinationPoint } from '../public/js/core/geo.js';
import { fakeGoogle, TEST_CLIENT_ID } from './google-fake.js';
import { RULES } from '../public/js/core/rules.js';
const TERMS = RULES.termsVersion;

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
      const r = await call('/api/register', { pseudo, terms: TERMS });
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
  test('sans publicité : plus de fichier ads.txt', async () => {
    const res = await createApi({ store: memoryStore() })(new Request('https://app.test/ads.txt'));
    assert.equal(res.status, 404);
  });

  test('plus de mode démo : la route n’existe plus', async () => {
    const api = client(createApi({ store: memoryStore() }));
    const health = (await api.call('/api/health')).body;
    assert.equal(health.ok, true);
    assert.equal('demo' in health, false);
    assert.equal((await api.call('/api/demo', { code: 'x' })).status, 404);
  });

  test('santé, inscription, authentification', async () => {
    const api = createApi({ store: memoryStore() });
    const c = client(api);
    assert.equal((await c.call('/api/health')).body.ok, true);
    assert.equal((await c.call('/api/register', { pseudo: 'x', terms: TERMS })).status, 400);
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

  test('chiffres publics : lisibles depuis le site de présentation, en cache 5 min, sans donnée personnelle', async () => {
    const clock = { t: Date.UTC(2026, 5, 1, 16) };
    const api = createApi({ store: memoryStore(), clock: () => clock.t, allowOrigin: 'https://parklib.netlify.app' });
    const empty = await api(new Request('https://app.test/api/stats'));
    assert.equal((await empty.json()).members, 0);
    const { paul, lea } = await fullFlow(api, clock);
    const lv = (await lea.rpc('sync')).view;
    await lea.rpc('rateExchange', { resId: lv.toRate[0].resId, stars: 5 });
    await paul.rpc('setAppLike', { like: true });
    await paul.rpc('markInstalled');
    const res = await api(new Request('https://app.test/api/stats'));
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('cache-control'), 'public, max-age=300');
    const st = await res.json();
    assert.deepEqual(
      { members: st.members, installs: st.installs, exchanges: st.exchanges, rating: st.rating, ratings: st.ratings, likes: st.likes, votes: st.votes },
      { members: 2, installs: 1, exchanges: 1, rating: 5, ratings: 1, likes: 1, votes: 1 },
    );
    assert.deepEqual([st.founders, st.foundersMax], [2, 10000]);
    assert.doesNotMatch(JSON.stringify(st), /Paul|Léa/);
  });

  test('modération : désactivée sans code long, réservée au bon code, suspendre et lever', async () => {
    const clock = { t: Date.UTC(2026, 5, 1, 16) };
    const off = client(createApi({ store: memoryStore(), adminCode: 'court' }));
    assert.equal((await off.call('/api/admin', { code: 'court', op: 'list' })).status, 404);

    const store = memoryStore();
    const api = createApi({ store, clock: () => clock.t, adminCode: ' Moderation-2027-xyz ', failDelayMs: 0 });
    const c = client(api);
    const { paul, lea } = await fullFlow(api, clock);
    assert.equal((await c.call('/api/admin', { code: 'mauvais-code-12345', op: 'list' })).status, 403);
    // Léa signale Paul
    const ex = (await lea.rpc('sync')).view.exchanges[0];
    await lea.rpc('flagUser', { resId: ex.resId, reason: 'rude', details: 'Insultes' });
    let r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'list' });
    assert.equal(r.status, 200);
    assert.equal(r.body.users.length, 1);
    const u = r.body.users[0];
    assert.equal(u.pseudo, 'Paul');
    assert.deepEqual(u.flags.map((f) => [f.reason, f.details, f.by]), [['Comportement agressif ou insultant', 'Insultes', 'Léa']]);
    assert.equal(r.body.stats.members, 2);
    // L'éditeur vérifie : problème confirmé -> Paul est averti, sans savoir qui l'a signalé
    assert.equal(r.body.toReview, 1);
    const review = (verdict) => c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'review', userId: u.id, id: u.flags[0].id, verdict });
    assert.equal((await review('nimporte')).status, 400);
    assert.equal((await review('abuse')).status, 200);
    const warning = (await paul.rpc('sync')).view.me.warning;
    assert.equal(warning.reason, 'Comportement agressif ou insultant');
    assert.doesNotMatch(JSON.stringify(warning), /Léa/);
    r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'list' });
    assert.deepEqual([r.body.toReview, r.body.users[0].warnings, r.body.users[0].flags[0].verdict], [0, 1, 'abuse']);
    r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'suspend', userId: u.id, days: 14 });
    assert.equal(r.status, 200);
    r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'list' });
    assert.ok(r.body.users[0].suspendedUntil > clock.t);
    assert.equal((await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'suspend', userId: u.id, days: 0 })).status, 400);
    await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'unsuspend', userId: u.id });
    await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'clearFlags', userId: u.id });
    r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'list' });
    assert.equal(r.body.users.length, 0);

    // Tous les membres, puis suppression d'un profil de test (rien de personnel dans la liste)
    clock.t += 60000;
    const test = await c.register('TestVide');
    r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'members' });
    assert.equal(r.body.members[0].pseudo, 'TestVide', 'le plus récent d’abord');
    assert.deepEqual(r.body.members.map((m) => m.pseudo).sort(), ['Léa', 'Paul', 'TestVide']);
    assert.equal(r.body.members.find((m) => m.pseudo === 'Paul').exchanges, 1);
    assert.doesNotMatch(JSON.stringify(r.body), /plate|AB-|lat|googleSub|secret|token/i);
    const victim = r.body.members.find((m) => m.pseudo === 'TestVide');
    assert.equal((await c.call('/api/admin', { code: 'mauvais-code-12345', op: 'delete', userId: victim.id })).status, 403);
    r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'delete', userId: victim.id });
    assert.equal(r.status, 200);
    r = await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'members' });
    assert.deepEqual(r.body.members.map((m) => m.pseudo).sort(), ['Léa', 'Paul']);
    assert.equal((await c.call('/api/rpc', { action: 'sync' }, test.token)).status, 401, 'le téléphone du compte supprimé est déconnecté');
    assert.equal((await c.call('/api/admin', { code: 'Moderation-2027-xyz', op: 'delete', userId: victim.id })).status, 400);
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

describe('API — connexion Google', () => {
  async function setup() {
    const g = await fakeGoogle();
    const api = createApi({ store: memoryStore(), google: { clientId: TEST_CLIENT_ID, getKey: g.getKey } });
    return { g, c: client(api) };
  }

  test('nouveau compte : pseudo demandé, puis compte créé ; second téléphone : même compte', async () => {
    const { g, c } = await setup();
    assert.equal((await c.call('/api/health')).body.google, TEST_CLIENT_ID);
    const first = await c.call('/api/login', { credential: await g.token() });
    assert.equal(first.status, 200);
    assert.deepEqual(first.body, { needPseudo: true, suggestion: 'Paul' });
    const created = await c.call('/api/login', { credential: await g.token(), pseudo: 'Paulo', terms: TERMS });
    assert.equal(created.status, 200);
    assert.equal(created.body.view.me.pseudo, 'Paulo');
    assert.equal(created.body.view.me.account, 'google');
    const s1 = JSON.stringify(created.body);
    assert.ok(!s1.includes('1000000000001') && !s1.includes('paul@example.com'), 'ni identifiant Google ni e-mail renvoyés');
    // le compte garde ses données d'un téléphone à l'autre
    const tokenA = created.body.token;
    assert.equal((await c.call('/api/rpc', { action: 'addVehicle', payload: CAPTUR }, tokenA)).status, 200);
    const phoneB = await c.call('/api/login', { credential: await g.token() });
    assert.equal(phoneB.status, 200);
    assert.equal(phoneB.body.view.me.id, created.body.view.me.id);
    assert.equal(phoneB.body.view.vehicles.length, 1);
    assert.notEqual(phoneB.body.token, tokenA);
    // les deux téléphones restent connectés
    assert.equal((await c.call('/api/rpc', { action: 'sync' }, tokenA)).status, 200);
    assert.equal((await c.call('/api/rpc', { action: 'sync' }, phoneB.body.token)).status, 200);
  });

  test('supprimer son compte : tous ses téléphones sont déconnectés, Google repart de zéro', async () => {
    const { g, c } = await setup();
    const a = await c.call('/api/login', { credential: await g.token(), pseudo: 'Paulo', terms: TERMS });
    await c.call('/api/rpc', { action: 'addVehicle', payload: CAPTUR }, a.body.token);
    const b = await c.call('/api/login', { credential: await g.token() });
    const del = await c.call('/api/rpc', { action: 'deleteAccount', payload: { confirm: 'SUPPRIMER' } }, a.body.token);
    assert.equal(del.status, 200);
    assert.equal(del.body.error, null);
    assert.equal(del.body.view.me, null);
    assert.equal((await c.call('/api/rpc', { action: 'sync' }, a.body.token)).status, 401);
    assert.equal((await c.call('/api/rpc', { action: 'sync' }, b.body.token)).status, 401);
    const again = await c.call('/api/login', { credential: await g.token() });
    assert.deepEqual(again.body, { needPseudo: true, suggestion: 'Paul' }, 'nouveau compte : rien n’a été gardé');
  });

  test('lier Google à un profil existant garde ses points et véhicules', async () => {
    const { g, c } = await setup();
    const reg = await c.call('/api/register', { pseudo: 'Léa', terms: TERMS });
    const token = reg.body.token;
    await c.call('/api/rpc', { action: 'addVehicle', payload: P208 }, token);
    assert.equal(reg.body.view.me.account, 'device');
    const linked = await c.call('/api/login', { credential: await g.token({ sub: '2002' }), link: true }, token);
    assert.equal(linked.status, 200);
    assert.equal(linked.body.linked, true);
    assert.equal(linked.body.view.me.id, reg.body.view.me.id);
    assert.equal(linked.body.view.me.account, 'google');
    // sur un autre téléphone, Google retrouve ce profil
    const other = await c.call('/api/login', { credential: await g.token({ sub: '2002' }) });
    assert.equal(other.body.view.me.pseudo, 'Léa');
    assert.equal(other.body.view.vehicles.length, 1);
    // un compte Google déjà utilisé ne peut pas être lié à un autre profil
    const reg2 = await c.call('/api/register', { pseudo: 'Karim', terms: TERMS });
    const clash = await c.call('/api/login', { credential: await g.token({ sub: '2002' }), link: true }, reg2.body.token);
    assert.equal(clash.status, 409);
  });

  test('jetons refusés : falsifié, expiré, autre application, autre émetteur, Google non configuré', async () => {
    const { g, c } = await setup();
    const good = await g.token();
    const [h, p] = good.split('.');
    const forged = `${h}.${p}.${good.split('.')[2].slice(0, -4)}AAAA`;
    assert.equal((await c.call('/api/login', { credential: forged, pseudo: 'X1' })).status, 401);
    const other = await fakeGoogle({ kid: 'test-key-1' }); // même kid, autre clé
    assert.equal((await c.call('/api/login', { credential: await other.token(), pseudo: 'X2' })).status, 401);
    assert.equal((await c.call('/api/login', { credential: await g.token({ exp: Math.floor(Date.now() / 1000) - 600 }), pseudo: 'X3' })).body.error.code, 'google_expired');
    assert.equal((await c.call('/api/login', { credential: await g.token({ aud: 'autre-appli' }), pseudo: 'X4' })).status, 401);
    assert.equal((await c.call('/api/login', { credential: await g.token({ iss: 'https://evil.example' }), pseudo: 'X5' })).status, 401);
    assert.equal((await c.call('/api/login', { credential: await g.token({}, { header: { alg: 'none' } }), pseudo: 'X6' })).status, 401);
    assert.equal((await c.call('/api/login', { credential: 'pas-un-jwt', pseudo: 'X7' })).status, 401);
    const off = client(createApi({ store: memoryStore() }));
    assert.equal((await off.call('/api/health')).body.google, null);
    assert.equal((await off.call('/api/login', { credential: good, pseudo: 'X8' })).status, 401);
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

describe('API — stockage « live » (Cloudflare Durable Object : mémoire + lignes modifiées)', () => {
  // verify : après chaque écriture, tout est relu et comparé à l'état en mémoire
  const live = () => {
    const backing = memoryBacking();
    return { backing, store: liveStore(backing, { verify: true }) };
  };

  test('parcours complet entre deux téléphones, puis redémarrage : rien de perdu', async () => {
    const clock = { t: Date.UTC(2026, 5, 1, 16) };
    const { store, backing } = live();
    const api = createApi({ store, clock: () => clock.t });
    const { paul } = await fullFlow(api, clock);
    const before = JSON.stringify((await store.getState()).data);
    store._forget(); // le serveur redémarre : l'état est relu depuis les lignes enregistrées
    assert.equal(JSON.stringify((await store.getState()).data), before);
    assert.equal((await paul.rpc('sync')).view.me.points, 10, 'session toujours valide après redémarrage');
    assert.deepEqual(await backing.getPositions(Object.keys((await store.getState()).data.users)), {}, 'positions effacées (§19)');
  });

  test('une requête n’écrit que ce qu’elle a changé', async () => {
    const { store, backing } = live();
    const api = createApi({ store });
    const c = client(api);
    const users = await Promise.all(Array.from({ length: 30 }, (_, i) => c.register(`Conducteur ${i}`)));
    await Promise.all(users.map((u) => u.rpc('addVehicle', P208)));
    const writes = [];
    const orig = backing.writeRows;
    backing.writeRows = async (puts, deletes) => {
      writes.push([...puts.keys(), ...deletes]);
      return orig.call(backing, puts, deletes);
    };
    await users[3].rpc('sync');
    await users[3].rpc('updateProfile', { pseudo: 'Nouveau nom' });
    const rows = writes.flat();
    assert.ok(rows.length <= 3, `quelques lignes seulement : ${rows.join(', ')}`);
    assert.ok(rows.some((k) => k.startsWith('c/users/')));
    assert.ok(!rows.some((k) => k.startsWith('c/vehicles/')), 'les véhicules ne sont pas réécrits');
  });

  test('action refusée par le moteur : rien n’est modifié ni écrit', async () => {
    const { store } = live();
    const api = createApi({ store });
    const me = await client(api).register('Zoé');
    const before = JSON.stringify((await store.getState()).data);
    const bad = await me.rpc('startSearch', {});
    assert.equal(bad.error.code, 'vehicle_required');
    const after = JSON.parse(JSON.stringify((await store.getState()).data));
    const prev = JSON.parse(before);
    // seule la date de dernière visite peut avoir bougé
    for (const u of Object.values(after.users)) delete u.lastSeenAt;
    for (const u of Object.values(prev.users)) delete u.lastSeenAt;
    assert.deepEqual(after, prev);
  });

  test('requêtes concurrentes : traitées l’une après l’autre, aucune écriture perdue', async () => {
    const { store } = live();
    const api = createApi({ store });
    const c = client(api);
    const users = await Promise.all(Array.from({ length: 20 }, (_, i) => c.register(`Conducteur ${i}`)));
    await Promise.all(users.map((u) => u.rpc('addVehicle', P208)));
    const { data } = await store.getState();
    assert.equal(Object.keys(data.users).length, 20);
    assert.equal(Object.keys(data.vehicles).length, 20);
  });

  test('premier démarrage : reprise de l’ancien stockage (D1), clés des notifications comprises', async () => {
    const old = memoryStore();
    const oldApi = createApi({ store: old });
    const paul = await client(oldApi).register('Paul');
    await paul.rpc('addVehicle', CAPTUR);
    const { data } = await old.getState();
    const backing = memoryBacking();
    const store = liveStore(backing, { verify: true, importFrom: async () => ({ data: structuredClone(data), metas: { vapid: { publicKey: 'P', privateKey: 'K' } } }) });
    const api = createApi({ store });
    // même jeton, même profil, même véhicule
    const res = await api(new Request('https://app.test/api/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${paul.token}` }, body: JSON.stringify({ action: 'sync' }) }));
    const v = (await res.json()).view;
    assert.equal(v.me.pseudo, 'Paul');
    assert.equal(v.vehicles.length, 1);
    assert.deepEqual(await backing.getMeta('vapid'), { publicKey: 'P', privateKey: 'K' });
    // l'import n'a lieu qu'une fois
    store._forget();
    const again = liveStore(backing, { importFrom: async () => assert.fail('pas de second import') });
    assert.equal(Object.keys((await again.getState()).data.users).length, 1);
  });
});
