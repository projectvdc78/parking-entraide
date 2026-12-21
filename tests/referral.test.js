// Parrainage : un code par utilisateur, récompense au premier échange réussi du filleul.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, giverAt, seekerNear, CENTER, MIN, SEC, CAPTUR, P208, CLIO } from './helpers.js';
import { EngineError, REF_CODE_RE } from '../public/js/core/engine.js';
import { destinationPoint } from '../public/js/core/geo.js';
import { RULES } from '../public/js/core/rules.js';

const P = RULES.referral;
const assertCode = (fn, code) =>
  assert.throws(fn, (e) => {
    assert.ok(e instanceof EngineError, `EngineError attendue, reçu ${e}`);
    assert.equal(e.code, code);
    return true;
  });

/** Échange complet entre un donneur (nouveau) et un chercheur, à `spot`. */
function exchange(w, giverName, seekerName, spot, { giverId, seekerId } = {}) {
  const s = seekerId ? { id: seekerId } : seekerNear(w, seekerName, P208, spot, { etaMin: 3 });
  if (seekerId) {
    w.pos(seekerId, destinationPoint(spot, 600, 90));
    w.act(seekerId, 'startSearch', { dest: { ...destinationPoint(spot, 80, 0), label: 'D' }, maxDistM: 400, pos: destinationPoint(spot, 600, 90) });
  }
  let g;
  if (giverId) {
    w.act(giverId, 'setParking', { lat: spot.lat, lng: spot.lng, quality: 'normal' });
    w.act(giverId, 'announceDeparture', { delayMin: 'now' });
    g = { id: giverId };
  } else g = giverAt(w, giverName, CAPTUR, spot, { delayMin: 'now' });
  w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
  w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
  w.pos(s.id, spot);
  w.pos(g.id, spot);
  w.advance(SEC);
  w.act(g.id, 'confirmTransmission');
  w.act(s.id, 'confirmTransmission');
  return { giver: g.id, seeker: s.id };
}

test('chaque utilisateur a un code unique de 6 caractères, sans caractères ambigus', () => {
  const w = world();
  const codes = new Set();
  for (let i = 0; i < 50; i++) {
    const id = w.user(`U${i}`, CLIO);
    const c = w.view(id).me.referral.code;
    assert.match(c, REF_CODE_RE);
    assert.doesNotMatch(c, /[01OIL]/);
    codes.add(c);
  }
  assert.equal(codes.size, 50);
});

test('code saisi : le parrain est prévenu, le filleul le voit', () => {
  const w = world();
  const paul = w.user('Paul', CAPTUR);
  const lea = w.user('Léa', P208);
  const code = w.view(paul).me.referral.code;
  assert.equal(w.view(lea).me.referral.canApply, true);
  const r = w.act(lea, 'useReferral', { code: ` ${code.toLowerCase().slice(0, 3)}-${code.slice(3)} ` });
  assert.equal(r.sponsor, 'Paul');
  assert.match(w.inbox(paul).at(-1), /Léa a rejoint Parklib avec votre code de parrainage/);
  const lv = w.view(lea).me.referral;
  assert.equal(lv.sponsor, 'Paul');
  assert.equal(lv.canApply, false);
  assert.deepEqual(w.view(paul).me.referral.invited, [{ pseudo: 'Léa', done: false }]);
  assertCode(() => w.act(lea, 'useReferral', { code }), 'referral_already');
});

test('codes refusés : inconnu, mal formé, le sien, en boucle, trop tard', () => {
  const w = world();
  const paul = w.user('Paul', CAPTUR);
  const lea = w.user('Léa', P208);
  assertCode(() => w.act(lea, 'useReferral', { code: 'ABC' }), 'referral_invalid');
  assertCode(() => w.act(lea, 'useReferral', { code: 'ZZZZZZ' === w.view(paul).me.referral.code ? 'YYYYYY' : 'ZZZZZZ' }), 'referral_unknown');
  assertCode(() => w.act(lea, 'useReferral', { code: w.view(lea).me.referral.code }), 'referral_self');
  w.act(lea, 'useReferral', { code: w.view(paul).me.referral.code });
  assertCode(() => w.act(paul, 'useReferral', { code: w.view(lea).me.referral.code }), 'referral_loop');
  // au-delà du délai
  w.advance((P.applyWithinDays * 24 * 60 + 1) * MIN);
  const marc = w.user('Marc', CLIO);
  w.advance(P.applyWithinDays * 24 * 60 * MIN + MIN);
  assert.equal(w.view(marc).me.referral.canApply, false);
  assertCode(() => w.act(marc, 'useReferral', { code: w.view(paul).me.referral.code }), 'referral_too_late');
});

test('premier échange réussi du filleul : +10 au parrain, +5 au filleul, une seule fois', () => {
  const w = world();
  const paul = w.user('Paul', CAPTUR);
  const lea = w.user('Léa', P208);
  w.act(lea, 'useReferral', { code: w.view(paul).me.referral.code });
  // Léa récupère la place de Sam (quelqu'un d'autre que son parrain)
  const spot = destinationPoint(CENTER, 2000, 45);
  const { giver: sam } = exchange(w, 'Sam', null, spot, { seekerId: lea });
  assert.equal(w.view(lea).me.points, P.welcomePoints);
  assert.equal(w.view(paul).me.points, P.sponsorPoints);
  assert.equal(w.view(sam).me.points, RULES.pointsPerTransmission);
  assert.ok(w.inbox(paul).some((t) => /Parrainage : Léa a fait son premier échange/.test(t)));
  assert.ok(w.inbox(lea).some((t) => /points de bienvenue/.test(t)));
  const pv = w.view(paul).me.referral;
  assert.deepEqual(pv.invited, [{ pseudo: 'Léa', done: true }]);
  assert.equal(pv.pointsEarned, P.sponsorPoints);
  assert.equal(w.view(lea).me.referral.rewarded, true);
  assert.ok(w.view(paul).history.some((h) => /Parrainage : Léa/.test(h.label) && h.points === P.sponsorPoints));

  // deuxième échange : plus de bonus
  w.advance(25 * 60 * MIN);
  exchange(w, 'Zoé', null, destinationPoint(CENTER, 4000, 45), { seekerId: lea });
  assert.equal(w.view(paul).me.points, P.sponsorPoints);
  assert.equal(w.view(lea).me.points, P.welcomePoints);
});

test('un échange avec son propre parrain ne déclenche pas la récompense', () => {
  const w = world();
  const paul = w.user('Paul', CAPTUR);
  const lea = w.user('Léa', P208);
  w.act(lea, 'useReferral', { code: w.view(paul).me.referral.code });
  exchange(w, null, null, destinationPoint(CENTER, 2000, 45), { giverId: paul, seekerId: lea });
  assert.equal(w.view(lea).me.points, 0);
  assert.equal(w.view(paul).me.points, RULES.pointsPerTransmission, 'seulement les points normaux du donneur');
  assert.equal(w.view(lea).me.referral.rewarded, false);
  // et après ce premier échange, il est trop tard pour changer de parrain
  assert.equal(w.view(lea).me.referral.canApply, false);
});

test('récompense plafonnée par parrain', () => {
  const w = world();
  const paul = w.user('Paul', CAPTUR);
  const code = w.view(paul).me.referral.code;
  for (let i = 0; i < P.maxRewarded + 2; i++) {
    const f = w.user(`Ami${i}`, P208);
    w.act(f, 'useReferral', { code });
    exchange(w, `Donneur${i}`, null, destinationPoint(CENTER, 3000 + i * 500, 45 + i * 20), { seekerId: f });
    w.advance(MIN);
  }
  const pv = w.view(paul).me.referral;
  assert.equal(pv.invitedCount, P.maxRewarded + 2);
  assert.equal(pv.rewardedCount, P.maxRewarded);
  assert.equal(w.view(paul).me.points, P.maxRewarded * P.sponsorPoints);
});

test('parrain supprimé : le filleul garde son bonus de bienvenue', () => {
  const w = world();
  const paul = w.user('Paul', CAPTUR);
  const lea = w.user('Léa', P208);
  w.act(lea, 'useReferral', { code: w.view(paul).me.referral.code });
  w.act(paul, 'deleteAccount', { confirm: 'SUPPRIMER' });
  assert.equal(w.view(lea).me.referral.sponsor, 'un ancien membre');
  exchange(w, 'Sam', null, destinationPoint(CENTER, 2000, 45), { seekerId: lea });
  assert.equal(w.view(lea).me.points, P.welcomePoints);
});
