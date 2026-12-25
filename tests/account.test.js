// Compte par e-mail et mot de passe : mêmes données sur tous les téléphones, sans Google.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../server/handler.js';
import { memoryStore } from '../server/stores.js';
import { createThrottle } from '../server/throttle.js';
import { normalizeEmail, passwordProblem, passwordKey, isPasswordKey, cleanResetCode } from '../public/js/core/account.js';
import { isTranslated } from '../public/js/core/i18n.js';
import { RULES } from '../public/js/core/rules.js';
import { CAPTUR, CENTER } from './helpers.js';

const ADMIN = 'Moderation-2027-xyz';
const KEY = (n) => String(n).padEnd(43, 'k'); // clé de test (la vraie vient de passwordKey)

function setup() {
  const clock = { t: Date.UTC(2027, 0, 5, 9) };
  const store = memoryStore();
  const api = createApi({ store, clock: () => clock.t, adminCode: ADMIN, failDelayMs: 0 });
  const call = async (path, body, token, ip = '1.1.1.1') => {
    const headers = { 'Content-Type': 'application/json', 'cf-connecting-ip': ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    const r = await api(new Request(`https://x.test/api/${path}`, { method: 'POST', headers, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json() };
  };
  const create = (email, key, pseudo = 'Paul') => call('account', { op: 'create', email, key, pseudo, terms: RULES.termsVersion });
  const open = (email, key, ip) => call('account', { op: 'open', email, key }, null, ip);
  const rpc = (token, action = 'sync', payload = {}) => call('rpc', { action, payload }, token);
  return { clock, store, call, create, open, rpc };
}

test('adresses et mots de passe : ce qui est accepté, ce qui est refusé', () => {
  assert.equal(normalizeEmail('  Paul.Dupont@Exemple.FR '), 'paul.dupont@exemple.fr');
  for (const bad of ['', 'paul', 'paul@', 'paul@exemple', 'a b@c.fr', 'a@b..fr', '<x>@y.fr', null]) assert.equal(normalizeEmail(bad), null, String(bad));
  assert.match(passwordProblem('court', 'a@b.fr'), /trop court/);
  for (const weak of ['12345678', 'MotDePasse', 'aaaaaaaaaa', 'paul.dupont', 'paul.dupont@exemple.fr']) assert.match(passwordProblem(weak, 'paul.dupont@exemple.fr'), /facile à deviner/, weak);
  assert.equal(passwordProblem('ma voiture rouge', 'a@b.fr'), null);
  assert.equal(cleanResetCode(' abcde-fghjk '), 'ABCDEFGHJK');
  for (const t of [passwordProblem('x'), passwordProblem('12345678')]) assert.ok(isTranslated(t, 'en'), t);
});

test('le mot de passe devient une clé : la même partout, différente pour chaque adresse', async () => {
  const k = await passwordKey('Paul@Exemple.fr', 'ma voiture rouge', 1000);
  assert.ok(isPasswordKey(k) && !k.includes('voiture'));
  assert.equal(k, await passwordKey(' paul@exemple.fr', 'ma voiture rouge', 1000));
  assert.notEqual(k, await passwordKey('lea@exemple.fr', 'ma voiture rouge', 1000));
  assert.notEqual(k, await passwordKey('paul@exemple.fr', 'ma voiture bleue', 1000));
});

describe('compte par e-mail', () => {
  test('créé sur un téléphone, retrouvé sur un autre : véhicule, points, place garée', async () => {
    const s = setup();
    const a = (await s.create('Paul@Exemple.fr', KEY(1))).body;
    assert.deepEqual([a.view.me.pseudo, a.view.me.account, a.view.me.email], ['Paul', 'email', 'paul@exemple.fr']);
    await s.rpc(a.token, 'addVehicle', CAPTUR);
    await s.rpc(a.token, 'setParking', { ...CENTER, quality: 'normal' });
    const b = (await s.open('paul@exemple.fr', KEY(1))).body;
    assert.notEqual(b.token, a.token);
    assert.match(b.view.vehicles[0].label, /Captur/);
    assert.ok(b.view.parking);
    // les deux téléphones restent connectés et voient les mêmes données
    await s.rpc(b.token, 'updateProfile', { pseudo: 'Paulo' });
    assert.equal((await s.rpc(a.token)).body.view.me.pseudo, 'Paulo');
  });

  test('mauvais mot de passe et adresse inconnue : même réponse ; adresse déjà prise ; conditions obligatoires', async () => {
    const s = setup();
    await s.create('paul@exemple.fr', KEY(1));
    const wrong = await s.open('paul@exemple.fr', KEY(2));
    const unknown = await s.open('personne@exemple.fr', KEY(2));
    assert.deepEqual([wrong.status, wrong.body], [401, { error: { code: 'bad_login', message: 'E-mail ou mot de passe incorrect.' } }]);
    assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);
    const again = await s.create('PAUL@exemple.fr', KEY(3), 'Pirate');
    assert.deepEqual([again.status, again.body.error.code], [409, 'email_used']);
    assert.equal((await s.call('account', { op: 'create', email: 'lea@exemple.fr', key: KEY(1), pseudo: 'Léa' })).body.error.code, 'terms_required');
    assert.equal((await s.create('pas-une-adresse', KEY(1))).body.error.code, 'email_invalid');
    assert.equal((await s.create('lea@exemple.fr', 'mot de passe en clair')).body.error.code, 'password_invalid');
    assert.equal((await s.call('account', { op: 'autre', email: 'a@b.fr', key: KEY(1) })).status, 400);
    for (const m of [wrong.body.error.message, again.body.error.message]) assert.ok(isTranslated(m, 'en'), m);
  });

  test('ajouté à un profil existant : points et véhicules gardés ; adresse d’un autre refusée', async () => {
    const s = setup();
    const guest = (await s.call('register', { pseudo: 'Léa', terms: RULES.termsVersion })).body;
    assert.equal(guest.view.me.account, 'device');
    await s.rpc(guest.token, 'addVehicle', CAPTUR);
    const r = await s.call('account', { op: 'attach', email: 'lea@exemple.fr', key: KEY(5) }, guest.token);
    assert.deepEqual([r.status, r.body.changed, r.body.view.me.account], [200, false, 'email']);
    assert.equal((await s.open('lea@exemple.fr', KEY(5))).body.view.vehicles.length, 1);
    assert.equal((await s.rpc(guest.token)).status, 200, 'ce téléphone reste connecté');
    await s.create('paul@exemple.fr', KEY(1));
    const taken = await s.call('account', { op: 'attach', email: 'paul@exemple.fr', key: KEY(6) }, guest.token);
    assert.equal(taken.body.error.code, 'email_used');
    assert.ok(isTranslated(taken.body.error.message, 'en'));
    assert.equal((await s.call('account', { op: 'attach', email: 'x@exemple.fr', key: KEY(6) })).status, 401, 'il faut être connecté');
  });

  test('mot de passe changé : les autres téléphones sont déconnectés, celui-ci non', async () => {
    const s = setup();
    const a = (await s.create('paul@exemple.fr', KEY(1))).body;
    const b = (await s.open('paul@exemple.fr', KEY(1))).body;
    assert.equal((await s.call('account', { op: 'attach', email: 'paul@exemple.fr', key: KEY(2) }, b.token)).body.changed, true);
    assert.equal((await s.rpc(b.token)).status, 200);
    assert.equal((await s.rpc(a.token)).status, 401);
    assert.equal((await s.open('paul@exemple.fr', KEY(1))).status, 401);
    assert.equal((await s.open('paul@exemple.fr', KEY(2))).status, 200);
  });

  test('mot de passe oublié : code donné par l’équipe, valable une fois et 48 heures', async () => {
    const s = setup();
    const a = (await s.create('paul@exemple.fr', KEY(1))).body;
    const ask = (email, code = ADMIN) => s.call('admin', { code, op: 'resetCode', email });
    const recover = (code, key = KEY(9)) => s.call('account', { op: 'recover', email: 'paul@exemple.fr', code, key });
    assert.equal((await ask('paul@exemple.fr', 'mauvais-code-12345')).status, 403);
    assert.equal((await ask('inconnu@exemple.fr')).status, 404);
    assert.equal((await recover('')).status, 401, 'sans code demandé, rien');
    const r = (await ask(' Paul@exemple.fr')).body;
    assert.match(r.code, /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
    assert.deepEqual([r.email, r.pseudo], ['paul@exemple.fr', 'Paul']);
    assert.doesNotMatch(JSON.stringify((await s.store.getState()).data), new RegExp(r.code.replace('-', '')), 'code jamais écrit en clair');
    assert.equal((await recover('AAAAA-AAAAA')).body.error.code, 'bad_reset');
    const ok = await recover(r.code.toLowerCase());
    assert.equal(ok.body.view.me.pseudo, 'Paul');
    assert.equal((await s.rpc(a.token)).status, 401, 'les anciens téléphones sont déconnectés');
    assert.equal((await s.open('paul@exemple.fr', KEY(9))).status, 200);
    assert.equal((await recover(r.code, KEY(8))).status, 401, 'une seule fois');
    const late = (await ask('paul@exemple.fr')).body;
    s.clock.t += 49 * 3600000;
    assert.equal((await recover(late.code)).status, 401, 'dépassé');
  });

  test('essais en série freinés, sans bloquer les autres ni pour toujours', async () => {
    const s = setup();
    await s.create('paul@exemple.fr', KEY(1));
    await s.create('lea@exemple.fr', KEY(2), 'Léa');
    for (let i = 0; i < 10; i++) assert.equal((await s.open('paul@exemple.fr', KEY(50 + i), '9.9.9.9')).status, 401);
    const stop = await s.open('paul@exemple.fr', KEY(1), '9.9.9.9');
    assert.equal(stop.status, 429);
    assert.equal((await s.open('paul@exemple.fr', KEY(1))).status, 200, 'le vrai Paul, ailleurs, peut toujours entrer');
    for (let i = 0; i < 50; i++) await s.open('paul@exemple.fr', KEY(100 + i), `8.8.8.${i}`);
    assert.equal((await s.open('paul@exemple.fr', KEY(1), '5.5.5.5')).status, 429, 'attaque depuis plusieurs connexions');
    assert.ok(isTranslated(stop.body.error.message, 'en'));
    assert.equal((await s.open('lea@exemple.fr', KEY(2))).status, 200);
    s.clock.t += 16 * 60000;
    assert.equal((await s.open('paul@exemple.fr', KEY(1))).status, 200);
    // une même adresse IP qui essaie beaucoup de comptes
    for (let i = 0; i < 40; i++) await s.open(`x${i}@exemple.fr`, KEY(3), '6.6.6.6');
    assert.equal((await s.open('lea@exemple.fr', KEY(2), '6.6.6.6')).status, 429);
    assert.equal((await s.open('lea@exemple.fr', KEY(2), '7.7.7.7')).status, 200);
    const t = createThrottle({ maxKeys: 3 });
    for (let i = 0; i < 50; i++) t.hit(`k${i}`, 0);
    assert.ok(t.blocked('k49', 1, 1), 'mémoire bornée, le plus récent est gardé');
  });

  test('l’adresse n’est montrée qu’à soi ; ni la clé ni l’empreinte ne sortent ; tout part avec le compte', async () => {
    const s = setup();
    const a = (await s.create('paul@exemple.fr', KEY(1))).body;
    const lea = (await s.create('lea@exemple.fr', KEY(2), 'Léa')).body;
    assert.doesNotMatch(JSON.stringify((await s.rpc(lea.token)).body), /paul@exemple/);
    const state = JSON.stringify((await s.store.getState()).data);
    assert.doesNotMatch(state, new RegExp(KEY(1)));
    const { salt, hash } = Object.values((await s.store.getState()).data.users).find((u) => u.pseudo === 'Paul').pass;
    const mine = JSON.stringify((await s.rpc(a.token)).body);
    assert.ok(!mine.includes(salt) && !mine.includes(hash));
    const members = (await s.call('admin', { code: ADMIN, op: 'members' })).body.members;
    assert.deepEqual(members.map((m) => m.account), [['e-mail'], ['e-mail']]);
    assert.doesNotMatch(JSON.stringify(members), /@/, 'la liste des membres ne montre pas les adresses');
    assert.equal((await s.rpc(a.token, 'deleteAccount', { confirm: 'SUPPRIMER' })).status, 200);
    assert.doesNotMatch(JSON.stringify((await s.store.getState()).data), /paul@exemple/);
    assert.equal((await s.open('paul@exemple.fr', KEY(1))).status, 401);
    assert.equal((await s.create('paul@exemple.fr', KEY(4))).status, 200, 'l’adresse est de nouveau libre');
  });
});
