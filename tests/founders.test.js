// Membres fondateurs : un numéro par personne, dans l'ordre d'inscription, 10 000 au plus, jamais réutilisé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, seekerNear, giverAt, CENTER, CAPTUR, P208 } from './helpers.js';
import { createState, registerUser, publicStats, dispatch, prepareView, buildView } from '../public/js/core/engine.js';
import { RULES } from '../public/js/core/rules.js';

test('10 000 numéros, dans l’ordre d’inscription, sans point ni priorité', () => {
  assert.equal(RULES.founders.max, 10000);
  const s = createState(0);
  const a = registerUser(s, { pseudo: 'Alice' }, 1);
  registerUser(s, { pseudo: 'Robot', bot: true }, 2);
  const b = registerUser(s, { pseudo: 'Bruno' }, 3);
  assert.equal(s.users[a].founder, 1);
  assert.equal(s.users[b].founder, 2, 'aucun numéro perdu pour un robot');
  assert.equal(s.users[a].points, 0);
  assert.equal(buildView(s, b, 4).me.founder, 2);
});

test('le 10 001e inscrit n’a pas de numéro, et le site le sait', () => {
  const s = createState(0);
  s.founders = RULES.founders.max - 1;
  const last = registerUser(s, { pseudo: 'Dernier' }, 1);
  const late = registerUser(s, { pseudo: 'Suivant' }, 2);
  assert.equal(s.users[last].founder, 10000);
  assert.equal(s.users[late].founder, undefined);
  assert.equal(buildView(s, late, 3).me.founder, null);
  const st = publicStats(s, 3);
  assert.deepEqual([st.founders, st.foundersMax], [10000, 10000]);
});

test('compte supprimé : son numéro n’est donné à personne d’autre', () => {
  const s = createState(0);
  const a = registerUser(s, { pseudo: 'Alice' }, 1);
  dispatch(s, a, 'deleteAccount', { confirm: 'SUPPRIMER' }, 2);
  assert.equal(s.users[a], undefined);
  assert.equal(s.users[registerUser(s, { pseudo: 'Bruno' }, 3)].founder, 2);
  assert.equal(publicStats(s, 4).founders, 2);
});

test('comptes d’avant les numéros : servis en premier, du plus ancien au plus récent, une seule fois', () => {
  const s = createState(0);
  const ids = [5, 1, 3].map((t) => registerUser(s, { pseudo: `Membre ${t}` }, t));
  // état enregistré avant cette nouveauté
  delete s.founders;
  for (const u of Object.values(s.users)) delete u.founder;
  assert.equal(publicStats(s, 6).founders, 3, 'le site annonce déjà le bon prochain numéro');
  prepareView(s, ids[0]);
  assert.deepEqual(ids.map((id) => s.users[id].founder), [3, 1, 2]);
  prepareView(s, ids[1]);
  assert.equal(s.founders, 3);
  assert.equal(s.users[registerUser(s, { pseudo: 'Nouveau' }, 7)].founder, 4);
});

test('l’autre conducteur voit le numéro pendant l’échange, pas avant', () => {
  const w = world();
  const s = seekerNear(w, 'Léa', P208, CENTER, { etaMin: 3 });
  const g = giverAt(w, 'Paul', CAPTUR, CENTER, { delayMin: 'now' });
  const offer = w.view(s.id).proposal;
  assert.ok(!JSON.stringify(offer).includes('founder'), 'proposition anonyme');
  w.act(s.id, 'respondOffer', { offerId: offer.offerId, accept: true });
  const { request } = w.view(g.id).giving;
  assert.ok(!JSON.stringify(request).includes('founder'), 'demande anonyme');
  w.act(g.id, 'giverRespond', { offerId: request.offerId, accept: true });
  assert.equal(w.view(g.id).reservation.other.founder, 1);
  assert.equal(w.view(s.id).reservation.other.founder, 2);
});
