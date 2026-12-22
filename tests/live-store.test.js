// Suivi des modifications du stockage « live » : chaque écriture du moteur doit marquer la bonne ligne,
// et une annulation doit tout remettre comme avant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTracker, liveStore, memoryBacking, rowsFromState, stateFromRows } from '../server/live-store.js';
import { createState, registerUser } from '../public/js/core/engine.js';

const base = () => ({
  ...createState(0),
  users: { u1: { id: 'u1', history: [{ a: 1 }], settings: { lang: 'fr' } }, u2: { id: 'u2', history: [] } },
  searches: { s1: { id: 's1', userId: 'u1' } },
  feedback: [{ id: 1 }, { id: 2 }, { id: 3 }],
  rewards: [],
  counters: { n: 1 },
});

test('chaque type d’écriture marque la bonne ligne', () => {
  const root = base();
  const t = createTracker(root);
  const s = t.proxy;
  s.users.u1.settings.lang = 'en'; // objet imbriqué
  s.users.u2.history.push({ b: 2 }); // tableau imbriqué
  delete s.searches.s1; // suppression d'une entrée
  s.vehicles.v9 = { id: 'v9' }; // nouvelle entrée
  s.counters.n += 1; // partie hors collection
  s.feedback = s.feedback.filter((f) => f.id !== 2); // liste remplacée
  s.noteSeq = 5; // valeur simple
  assert.deepEqual([...t.dirty].sort(), ['c/searches/s1', 'c/users/u1', 'c/users/u2', 'c/vehicles/v9', 't/counters', 't/feedback', 't/noteSeq']);
  assert.equal(root.users.u1.settings.lang, 'en');
  assert.deepEqual(root.feedback.map((f) => f.id), [1, 3]);
  // l'état réel ne contient jamais de Proxy : il se copie normalement
  assert.doesNotThrow(() => structuredClone(root));
});

test('lire ne marque rien', () => {
  const root = base();
  const t = createTracker(root);
  const s = t.proxy;
  JSON.stringify(s);
  Object.values(s.users).map((u) => u.history.length);
  s.feedback.find((f) => f.id === 3);
  [...s.feedback].sort((a, b) => b.id - a.id);
  assert.equal(t.changed, false);
});

test('annulation complète ou partielle (point de sauvegarde)', () => {
  const root = base();
  const before = JSON.stringify(root);
  const t = createTracker(root);
  const s = t.proxy;
  s.users.u1.history.push({ x: 1 });
  const sp = t.savepoint();
  s.users.u2.pseudo = 'Léa';
  s.feedback.splice(0, 2);
  delete s.users.u1.settings;
  s.feedback.sort((a, b) => b.id - a.id);
  t.rollback(sp);
  assert.equal(root.users.u1.history.length, 2, 'avant le point de sauvegarde : gardé');
  assert.equal(root.users.u2.pseudo, undefined);
  assert.deepEqual(root.feedback.map((f) => f.id), [1, 2, 3]);
  assert.equal(root.users.u1.settings.lang, 'fr');
  t.rollback(0);
  assert.equal(JSON.stringify(root), before);
});

test('un objet déplacé n’est plus partagé entre deux endroits après la transaction', () => {
  const root = base();
  const t = createTracker(root);
  t.proxy.vehicles.copie = t.proxy.searches.s1; // même objet à deux endroits pendant la requête
  t.proxy.searches.s1.userId = 'u2';
  assert.equal(root.vehicles.copie.userId, 'u2', 'pendant la requête : partagé, comme avant');
  t.close();
  assert.notEqual(root.vehicles.copie, root.searches.s1, 'après : deux objets distincts');
  assert.deepEqual(root.vehicles.copie, root.searches.s1);
});

test('lignes enregistrées <-> état : aller-retour exact', () => {
  const s = createState(1);
  registerUser(s, { pseudo: 'Paul' }, 1);
  s.feedback = [{ id: 1 }];
  const back = stateFromRows(rowsFromState(s));
  delete s.positions;
  assert.deepEqual(back, s);
});

test('stockage live : une écriture qui échoue annule aussi la mémoire', async () => {
  const backing = memoryBacking();
  const store = liveStore(backing);
  await store.transaction(async (s) => {
    registerUser(s, { pseudo: 'Paul' }, 1);
  });
  const ok = JSON.stringify((await store.getState()).data);
  backing.writeRows = async () => {
    throw new Error('disque plein');
  };
  await assert.rejects(store.transaction(async (s) => registerUser(s, { pseudo: 'Léa' }, 2)), /disque plein/);
  assert.equal(JSON.stringify((await store.getState()).data), ok, 'la mémoire reste identique au disque');
});

test('stockage live : une erreur dans la transaction annule tout, la suivante passe', async () => {
  const store = liveStore(memoryBacking(), { verify: true });
  await assert.rejects(
    store.transaction(async (s) => {
      registerUser(s, { pseudo: 'Paul' }, 1);
      throw new Error('stop');
    }),
    /stop/,
  );
  assert.equal(Object.keys((await store.getState()).data.users).length, 0);
  await store.transaction(async (s) => registerUser(s, { pseudo: 'Léa' }, 2));
  assert.equal(Object.keys((await store.getState()).data.users).length, 1);
});
