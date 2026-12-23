// Notifications push : abonnement, envoi chiffré au bon téléphone, nettoyage des abonnements morts.
// Les services de notification (Google, Apple, Mozilla) sont remplacés par un faux serveur :
// on déchiffre le message comme le ferait le téléphone.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import ece from 'http_ece';
import { createApi } from '../server/handler.js';
import { memoryStore } from '../server/stores.js';
import { CENTER, CAPTUR, P208, metersForEta } from './helpers.js';
import { destinationPoint } from '../public/js/core/geo.js';
import { createState, registerUser, dispatch } from '../public/js/core/engine.js';
import { RULES } from '../public/js/core/rules.js';
const TERMS = RULES.termsVersion;

const b64url = (buf) => Buffer.from(buf).toString('base64url');

/** Un « téléphone » abonné : clés de chiffrement comme celles d'un navigateur. */
function fakeDevice(endpoint) {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return {
    subscription: { endpoint, keys: { p256dh: b64url(ecdh.getPublicKey()), auth: b64url(auth) } },
    decrypt: (body) => JSON.parse(ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ecdh, authSecret: auth }).toString('utf8')),
  };
}

function setup({ status = 201 } = {}) {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push({ url, headers: init.headers, body: init.body });
    return new Response(null, { status: typeof status === 'function' ? status(url) : status });
  };
  const store = memoryStore();
  const api = createApi({ store, push: { subject: 'https://parkavoo.example', fetchImpl } });
  const call = async (path, body, token) => {
    const res = await api(
      new Request(`https://app.test${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  const register = async (pseudo) => {
    const { body } = await call('/api/register', { pseudo, terms: TERMS });
    const rpc = async (action, payload, position, extra = {}) => (await call('/api/rpc', { action, payload, position, ...extra }, body.token)).body;
    return { token: body.token, rpc };
  };
  return { api, store, sent, call, register };
}

describe('Notifications push', () => {
  test('clé publique : créée une seule fois puis toujours la même', async () => {
    const t = setup();
    const a = await t.call('/api/push');
    const b = await t.call('/api/push');
    assert.equal(a.status, 200);
    assert.match(a.body.publicKey, /^[A-Za-z0-9_-]{80,90}$/);
    assert.equal(a.body.publicKey, b.body.publicKey);
    assert.equal((await t.store.getMeta('vapid')).publicKey, a.body.publicKey);
  });

  test('sans stockage des réglages : pas de notifications, le reste fonctionne', async () => {
    const store = memoryStore();
    delete store.getMeta;
    const res = await createApi({ store, push: { subject: 'https://x.example' } })(new Request('https://app.test/api/push'));
    assert.equal(res.status, 404);
  });

  test('une proposition de place est envoyée, chiffrée, au téléphone de celui qui cherche', async () => {
    const t = setup();
    const phone = fakeDevice('https://push.example/lea-phone');
    const paul = await t.register('Paul');
    const lea = await t.register('Léa');
    const r = await lea.rpc('pushSubscribe', { subscription: phone.subscription });
    assert.equal(r.error, null);
    assert.equal(r.view.me.pushDevices, 1);
    assert.equal(JSON.stringify(r.view).includes('lea-phone'), false, "l'adresse d'abonnement n'est jamais renvoyée");

    await paul.rpc('addVehicle', CAPTUR);
    await lea.rpc('addVehicle', P208);
    const leaPos = { ...destinationPoint(CENTER, metersForEta(4), 90), acc: 8 };
    await lea.rpc('startSearch', { dest: { ...CENTER, label: 'Dest' }, maxDistM: 400, pos: leaPos }, leaPos);
    assert.equal(t.sent.length, 0, 'rien tant que personne ne propose de place');

    await paul.rpc('setParking', { lat: CENTER.lat, lng: CENTER.lng, quality: 'normal' });
    await paul.rpc('announceDeparture', { delayMin: 'now' });
    assert.equal(t.sent.length, 1);
    const msg = t.sent[0];
    assert.equal(msg.url, 'https://push.example/lea-phone');
    assert.equal(msg.headers['Content-Encoding'], 'aes128gcm');
    assert.match(msg.headers.Authorization, /^vapid t=.+, k=.+/);
    assert.equal(msg.headers.Urgency, 'high');
    const payload = phone.decrypt(msg.body);
    assert.equal(payload.title, 'Une place va se libérer pour vous');
    assert.equal(payload.kind, 'proposal');
    assert.equal(payload.urgent, true);
    assert.match(payload.tag, /^pe-\d+$/);

    // Léa accepte : la demande part chez Paul s'il est abonné
    const paulPhone = fakeDevice('https://push.example/paul-phone');
    await paul.rpc('pushSubscribe', { subscription: paulPhone.subscription });
    const v = (await lea.rpc('sync', {}, leaPos)).view;
    await lea.rpc('respondOffer', { offerId: v.proposal.offerId, accept: true }, leaPos);
    const toPaul = t.sent.filter((s) => s.url.endsWith('paul-phone'));
    assert.equal(toPaul.length, 1);
    const req = paulPhone.decrypt(toPaul[0].body);
    assert.equal(req.kind, 'request');
    assert.match(req.body, /Peugeot 208 blanche souhaite récupérer votre place/);
  });

  test("l'auteur d'une action n'est notifié que si son appli est en arrière-plan", async () => {
    // Léa lance la recherche puis la proposition est créée pendant SA requête de synchronisation
    for (const hidden of [false, true]) {
      const t = setup();
      const phone = fakeDevice('https://push.example/lea');
      const paul = await t.register('Paul');
      const lea = await t.register('Léa');
      await lea.rpc('pushSubscribe', { subscription: phone.subscription });
      await paul.rpc('addVehicle', CAPTUR);
      await lea.rpc('addVehicle', P208);
      await paul.rpc('setParking', { lat: CENTER.lat, lng: CENTER.lng, quality: 'normal' });
      await paul.rpc('announceDeparture', { delayMin: 10 });
      const leaPos = { ...destinationPoint(CENTER, metersForEta(4), 90), acc: 8 };
      await lea.rpc('startSearch', { dest: { ...CENTER, label: 'Dest' }, maxDistM: 400, pos: leaPos }, leaPos, { hidden });
      assert.equal(t.sent.length, hidden ? 1 : 0, `hidden=${hidden}`);
    }
  });

  test('téléphone désabonné (410) : abonnement oublié', async () => {
    const t = setup({ status: 410 });
    const phone = fakeDevice('https://push.example/old-phone');
    const lea = await t.register('Léa');
    await lea.rpc('pushSubscribe', { subscription: phone.subscription });
    const paul = await t.register('Paul');
    await paul.rpc('addVehicle', CAPTUR);
    await lea.rpc('addVehicle', P208);
    const leaPos = { ...destinationPoint(CENTER, metersForEta(4), 90), acc: 8 };
    await lea.rpc('startSearch', { dest: { ...CENTER, label: 'Dest' }, maxDistM: 400, pos: leaPos }, leaPos);
    await paul.rpc('setParking', { lat: CENTER.lat, lng: CENTER.lng, quality: 'normal' });
    await paul.rpc('announceDeparture', { delayMin: 'now' });
    assert.equal(t.sent.length, 1);
    assert.equal((await lea.rpc('sync')).view.me.pushDevices, 0);
  });

  test('un service de notification injoignable ne fait pas échouer l’action', async () => {
    const store = memoryStore();
    const api = createApi({ store, push: { subject: 'https://x.example', fetchImpl: async () => Promise.reject(new Error('réseau coupé')) } });
    const t = { register: null };
    const call = async (path, body, token) => (await api(new Request(`https://app.test${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }))).json();
    t.register = async (pseudo) => {
      const { token } = await call('/api/register', { pseudo, terms: TERMS });
      return { rpc: async (action, payload, position) => call('/api/rpc', { action, payload, position }, token) };
    };
    const { paul } = await proposalFlowWith(t);
    const v = (await paul.rpc('sync')).view;
    assert.equal(v.giving.status, 'offered');
  });

  test('waitUntil : la réponse part sans attendre les notifications', async () => {
    let release;
    const gate = new Promise((r) => (release = r));
    const store = memoryStore();
    const api = createApi({ store, push: { subject: 'https://x.example', fetchImpl: async () => (await gate, new Response(null, { status: 201 })) } });
    const pending = [];
    const call = async (path, body, token) =>
      (await api(new Request(`https://app.test${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }), { waitUntil: (p) => pending.push(p) })).json();
    const t = {
      register: async (pseudo) => {
        const { token } = await call('/api/register', { pseudo, terms: TERMS });
        return { rpc: async (action, payload, position) => call('/api/rpc', { action, payload, position }, token) };
      },
    };
    await proposalFlowWith(t);
    assert.equal(pending.length, 1, 'envoi confié à waitUntil');
    release();
    await Promise.all(pending);
  });
});

/** Même scénario que proposalFlow, Léa abonnée, pour des API construites à la main. */
async function proposalFlowWith(t) {
  const phone = fakeDevice('https://push.example/lea');
  const paul = await t.register('Paul');
  const lea = await t.register('Léa');
  await lea.rpc('pushSubscribe', { subscription: phone.subscription });
  await paul.rpc('addVehicle', CAPTUR);
  await lea.rpc('addVehicle', P208);
  const leaPos = { ...destinationPoint(CENTER, metersForEta(4), 90), acc: 8 };
  await lea.rpc('startSearch', { dest: { ...CENTER, label: 'Dest' }, maxDistM: 400, pos: leaPos }, leaPos);
  await paul.rpc('setParking', { lat: CENTER.lat, lng: CENTER.lng, quality: 'normal' });
  await paul.rpc('announceDeparture', { delayMin: 'now' });
  return { paul, lea };
}

describe('Abonnements (moteur)', () => {
  test('validation, un téléphone = un compte, 5 téléphones au plus', () => {
    const s = createState(0);
    const a = registerUser(s, { pseudo: 'Anna' }, 0);
    const b = registerUser(s, { pseudo: 'Bob' }, 0);
    const dev = fakeDevice('https://push.example/1');
    assert.throws(() => dispatch(s, a, 'pushSubscribe', { subscription: { ...dev.subscription, endpoint: 'http://evil.example/x' } }, 1), /invalide/);
    assert.throws(() => dispatch(s, a, 'pushSubscribe', { subscription: { endpoint: dev.subscription.endpoint, keys: { p256dh: 'abc', auth: 'x' } } }, 1), /invalide/);
    dispatch(s, a, 'pushSubscribe', { subscription: dev.subscription }, 1);
    // le même téléphone se connecte à un autre compte : il ne prévient plus le premier
    dispatch(s, b, 'pushSubscribe', { subscription: dev.subscription }, 2);
    assert.equal(s.users[a].pushSubs, undefined);
    assert.equal(s.users[b].pushSubs.length, 1);
    for (let i = 2; i <= 7; i++) dispatch(s, b, 'pushSubscribe', { subscription: fakeDevice(`https://push.example/${i}`).subscription }, i);
    assert.equal(s.users[b].pushSubs.length, 5);
    dispatch(s, b, 'pushUnsubscribe', { endpoint: 'https://push.example/7' }, 9);
    assert.equal(s.users[b].pushSubs.length, 4);
  });
});


test('signature VAPID valide (ES256), vérifiée avec la cryptographie de Node', async () => {
  const { generateVapidKeys, vapidAuthorization } = await import('../server/webpush.js');
  const { createPublicKey, verify } = await import('node:crypto');
  const keys = await generateVapidKeys();
  assert.match(keys.publicKey, /^[A-Za-z0-9_-]{87}$/);
  assert.match(keys.privateKey, /^[A-Za-z0-9_-]{43}$/);
  const auth = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', { subject: 'https://parkavoo.example', ...keys }, Date.UTC(2026, 0, 1));
  const [, jwt, k] = auth.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, keys.publicKey);
  const [h, c, sig] = jwt.split('.');
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
  assert.deepEqual(claims, { aud: 'https://fcm.googleapis.com', exp: Date.UTC(2026, 0, 1) / 1000 + 12 * 3600, sub: 'https://parkavoo.example' });
  const pub = Buffer.from(keys.publicKey, 'base64url');
  const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
});
