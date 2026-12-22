// Conditions d'utilisation : acceptées à la création du profil, redemandées aux profils plus anciens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createApi } from '../server/handler.js';
import { memoryStore } from '../server/stores.js';
import { RULES } from '../public/js/core/rules.js';
import { CENTER } from './helpers.js';

const TERMS = RULES.termsVersion;

function client(store = memoryStore()) {
  const api = createApi({ store });
  const call = async (path, body, token) => {
    const res = await api(
      new Request('https://app.test' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { call, store };
}

test('pas de profil sans accepter les conditions en vigueur', async () => {
  const { call } = client();
  const none = await call('/api/register', { pseudo: 'Paul' });
  assert.equal(none.status, 400);
  assert.equal(none.body.error.code, 'terms_required');
  assert.equal((await call('/api/register', { pseudo: 'Paul', terms: '2000-01-01' })).body.error.code, 'terms_required');
  const ok = await call('/api/register', { pseudo: 'Paul', terms: TERMS });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.view.me.terms, { version: TERMS, accepted: true });
});

test('profil plus ancien : rien de nouveau avant d’accepter, puis tout fonctionne', async () => {
  const c = client();
  const { body } = await c.call('/api/register', { pseudo: 'Léa', terms: TERMS });
  const token = body.token;
  // simulation : profil créé avant la publication des conditions
  const cur = await c.store.getState();
  for (const u of Object.values(cur.data.users)) delete u.termsVersion;
  assert.ok(await c.store.setState(cur.data, cur.etag));

  const sync = await c.call('/api/rpc', { action: 'sync' }, token);
  assert.equal(sync.body.view.me.terms.accepted, false);
  const blocked = await c.call('/api/rpc', { action: 'startSearch', payload: { destination: CENTER, maxDistM: 400 } }, token);
  assert.equal(blocked.body.error.code, 'terms_required');
  // changer de langue reste possible
  assert.equal((await c.call('/api/rpc', { action: 'updateProfile', payload: { settings: { lang: 'en' } } }, token)).body.error, null);
  assert.equal((await c.call('/api/rpc', { action: 'acceptTerms', payload: { version: 'ancienne' } }, token)).body.error.code, 'terms_outdated');
  const accepted = await c.call('/api/rpc', { action: 'acceptTerms', payload: { version: TERMS } }, token);
  assert.equal(accepted.body.error, null);
  assert.equal(accepted.body.view.me.terms.accepted, true);
});

test('pages des conditions en français et en anglais, reliées partout', () => {
  const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
  for (const p of ['conditions.html', 'terms.html']) assert.ok(existsSync(new URL(`../public/${p}`, import.meta.url)));
  assert.match(read('conditions.html'), /18 ans ou plus/);
  assert.match(read('terms.html'), /18 or older/);
  assert.match(read('conditions.html'), /href="terms\.html"/);
  assert.match(read('terms.html'), /href="conditions\.html"/);
  for (const p of ['a-propos.html', 'confidentialite.html', 'mentions-legales.html']) assert.match(read(p), /href="conditions\.html"/, p);
  for (const p of ['about.html', 'privacy.html', 'legal-notice.html']) assert.match(read(p), /href="terms\.html"/, p);
  // la date de version affichée correspond à celle que l'appli fait accepter
  const [y, m, d] = TERMS.split('-').map(Number);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  assert.match(read('conditions.html'), new RegExp(`Version du ${d} ${MOIS[m - 1]} ${y}`), 'date de la page = RULES.termsVersion');
});
