// Confiance entre conducteurs : notes en étoiles, signalements, blocages, chiffres publics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, giverAt, seekerNear, exchange, CENTER, MIN, SEC, CAPTUR, P208, CLIO } from './helpers.js';
import { EngineError, publicStats } from '../public/js/core/engine.js';
import { destinationPoint } from '../public/js/core/geo.js';
import { RULES } from '../public/js/core/rules.js';

const DAY = 24 * 60 * MIN;
const assertCode = (fn, code) =>
  assert.throws(fn, (e) => {
    assert.ok(e instanceof EngineError, `EngineError attendue, reçu ${e}`);
    assert.equal(e.code, code);
    return true;
  });
const spot = (i) => destinationPoint(CENTER, 3000 * i, 45);

test("après un échange réussi, chacun peut noter l'autre une seule fois, de 1 à 5 étoiles", () => {
  const w = world();
  const { giver, seeker } = exchange(w, 'Paul', 'Léa', spot(0));
  const g = w.view(giver);
  assert.equal(g.toRate.length, 1);
  assert.equal(g.toRate[0].pseudo, 'Léa');
  assert.equal(g.toRate[0].role, 'giver');
  const resId = g.toRate[0].resId;
  assertCode(() => w.act(giver, 'rateExchange', { resId, stars: 6 }), 'rating_invalid');
  assertCode(() => w.act(giver, 'rateExchange', { resId, stars: 2.5 }), 'rating_invalid');
  w.act(giver, 'rateExchange', { resId, stars: 5 });
  assertCode(() => w.act(giver, 'rateExchange', { resId, stars: 1 }), 'rating_done');
  assert.equal(w.view(giver).toRate.length, 0);
  assert.equal(w.view(giver).exchanges[0].stars, 5);
  assert.equal(w.state.users[seeker].ratingCount, 1);
  // le chercheur a lui aussi un échange à noter, qu'il peut passer
  const sv = w.view(seeker);
  assert.equal(sv.toRate[0].pseudo, 'Paul');
  w.act(seeker, 'skipRating', { resId: sv.toRate[0].resId });
  assert.equal(w.view(seeker).toRate.length, 0);
});

test("la moyenne n'est montrée qu'à partir de 3 avis, sans dire qui a noté quoi", () => {
  const w = world();
  const paul = w.user('Paul', CAPTUR);
  const stars = [5, 4, 4];
  stars.forEach((n, i) => {
    const { seeker } = exchange(w, null, `Chercheur${i}`, spot(i), { giverId: paul });
    w.act(seeker, 'rateExchange', { resId: w.view(seeker).toRate[0].resId, stars: n });
    w.advance(60 * MIN);
    if (i < 2) assert.deepEqual(w.view(paul).me.rating.avg, null, 'pas encore de moyenne');
  });
  assert.equal(w.view(paul).me.rating.avg, 4.3);
  assert.equal(w.view(paul).me.rating.count, 3);
  // les autres conducteurs la voient : proposition, demande, réservation
  const lea = seekerNear(w, 'Léa', P208, spot(5), { etaMin: 3 });
  w.act(paul, 'setParking', { lat: spot(5).lat, lng: spot(5).lng, quality: 'normal' });
  w.act(paul, 'announceDeparture', { delayMin: 'now' });
  assert.deepEqual(w.view(lea.id).proposal.giverRating, { avg: 4.3, count: 3 });
  w.act(lea.id, 'respondOffer', { offerId: w.view(lea.id).proposal.offerId, accept: true });
  assert.deepEqual(w.view(paul).giving.request.rating, { avg: null, count: 0 });
  w.act(paul, 'giverRespond', { offerId: w.view(paul).giving.request.offerId, accept: true });
  assert.deepEqual(w.view(lea.id).reservation.other.rating, { avg: 4.3, count: 3 });
  assert.ok(!JSON.stringify(w.view(paul)).includes('"stars":4'), 'Paul ne voit pas les notes une par une');
});

test("un échange qui n'a pas abouti ne se note pas, mais peut être signalé ; on a 7 jours pour noter", () => {
  const w = world();
  const s = seekerNear(w, 'Léa', P208, spot(0), { etaMin: 3 });
  const g = giverAt(w, 'Paul', CAPTUR, spot(0), { delayMin: 'now' });
  w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
  w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
  const resId = w.view(s.id).reservation.id;
  w.act(s.id, 'cancelReservation');
  const ex = w.view(g.id).exchanges[0];
  assert.equal(ex.done, false);
  assert.equal(ex.canRate, false);
  assertCode(() => w.act(g.id, 'rateExchange', { resId, stars: 1 }), 'rating_unknown');
  w.act(g.id, 'flagUser', { resId, reason: 'no_show' });
  assert.equal(w.view(g.id).exchanges[0].flagged, true);

  const w2 = world();
  const { giver } = exchange(w2, 'Paul', 'Léa', spot(0));
  const late = w2.view(giver).toRate[0].resId;
  w2.advance(RULES.rating.windowDays * DAY + MIN);
  assert.equal(w2.view(giver).toRate.length, 0);
  assertCode(() => w2.act(giver, 'rateExchange', { resId: late, stars: 5 }), 'rating_expired');
});

test("on ne signale que quelqu'un avec qui on a eu une réservation ; motif obligatoire", () => {
  const w = world();
  const { giver, seeker } = exchange(w, 'Paul', 'Léa', spot(0));
  const inconnu = w.user('Inconnu', CLIO);
  const resId = w.view(giver).exchanges[0].resId;
  assertCode(() => w.act(inconnu, 'flagUser', { resId, reason: 'rude' }), 'partner_unknown');
  assertCode(() => w.act(giver, 'flagUser', { resId, reason: 'nimporte' }), 'flag_reason');
  assertCode(() => w.act(giver, 'flagUser', { resId, reason: 'other', details: '' }), 'flag_details');
  const out = w.act(giver, 'flagUser', { resId, reason: 'other', details: 'Klaxonne <b>sans arrêt</b>' });
  assert.equal(out.pseudo, 'Léa');
  const f = w.state.users[seeker].flags[0];
  assert.equal(f.details, 'Klaxonne bsans arrêt/b');
  // signaler deux fois la même personne ne compte qu'une fois
  w.act(giver, 'flagUser', { resId, reason: 'rude' });
  assert.equal(w.state.users[seeker].flags.length, 1);
  assert.equal(w.state.users[seeker].flags[0].reason, 'rude');
  // Léa ne sait pas qui l'a signalée
  assert.ok(!JSON.stringify(w.view(seeker)).includes('rude'));
});

test('signaler pendant la réservation en cours est possible', () => {
  const w = world();
  const s = seekerNear(w, 'Léa', P208, spot(0), { etaMin: 3 });
  const g = giverAt(w, 'Paul', CAPTUR, spot(0), { delayMin: 'now' });
  w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
  w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
  const resId = w.view(s.id).reservation.id;
  w.act(s.id, 'flagUser', { resId, reason: 'dangerous', block: false });
  assert.equal(w.state.users[g.id].flags.length, 1);
  assert.equal(w.view(s.id).me.blocked.length, 0);
});

test('une personne bloquée ne vous est plus jamais proposée (dans les deux sens), sauf si on la débloque', () => {
  const w = world();
  const { giver: paul, seeker: lea } = exchange(w, 'Paul', 'Léa', spot(0));
  w.act(lea, 'blockUser', { resId: w.view(lea).exchanges[0].resId });
  assert.equal(w.view(lea).me.blocked[0].pseudo, 'Paul');
  w.advance(60 * MIN);
  // Léa cherche, Paul annonce son départ juste à côté : ils ne sont pas mis en relation
  const p = spot(1);
  w.pos(lea, destinationPoint(p, 600, 90));
  w.act(lea, 'startSearch', { dest: { ...destinationPoint(p, 80, 0), label: 'D' }, maxDistM: 400, pos: destinationPoint(p, 600, 90) });
  w.act(paul, 'setParking', { lat: p.lat, lng: p.lng, quality: 'normal' });
  w.act(paul, 'announceDeparture', { delayMin: 'now' });
  assert.equal(w.view(lea).proposal, null);
  // un autre conducteur, lui, reçoit la proposition
  const marc = seekerNear(w, 'Marc', CLIO, p, { etaMin: 4 });
  w.advance(5 * SEC);
  w.tick();
  assert.ok(w.view(marc.id).proposal, 'Marc reçoit la place');
  // débloquer
  w.act(lea, 'unblockUser', { key: w.view(lea).me.blocked[0].key });
  assert.equal(w.view(lea).me.blocked.length, 0);
});

test('3 conducteurs différents signalent le même compte : suspendu 14 jours, puis il revient', () => {
  const w = world();
  const bad = w.user('Fraudeur', CAPTUR);
  for (let i = 0; i < RULES.moderation.suspendAfter; i++) {
    const { seeker } = exchange(w, null, `Victime${i}`, spot(i), { giverId: bad });
    w.act(seeker, 'flagUser', { resId: w.view(seeker).exchanges[0].resId, reason: 'place', block: false });
    w.advance(60 * MIN);
    if (i < RULES.moderation.suspendAfter - 1) assert.equal(w.view(bad).me.suspendedUntil, null);
  }
  const v = w.view(bad);
  assert.ok(v.me.suspendedUntil > w.now);
  assert.ok(v.inbox.some((n) => n.kind === 'suspended'));
  w.act(bad, 'setParking', { lat: spot(9).lat, lng: spot(9).lng, quality: 'normal' });
  assertCode(() => w.act(bad, 'announceDeparture', { delayMin: 'now' }), 'suspended');
  w.pos(bad, spot(9));
  assertCode(() => w.act(bad, 'startSearch', { dest: { ...spot(9), label: 'D' }, maxDistM: 400, pos: spot(9) }), 'suspended');
  assertCode(() => w.act(bad, 'reportSpot', { lat: spot(9).lat, lng: spot(9).lng, quality: 'normal' }), 'suspended');
  // la suspension finie, les anciens signalements ne la relancent pas
  w.advance(RULES.moderation.suspendDays * DAY + MIN);
  assert.equal(w.view(bad).me.suspendedUntil, null);
  w.act(bad, 'announceDeparture', { delayMin: 'now' });
});

test("chiffres publics : totaux seulement, sans donnée personnelle ni conducteur fictif de la démo", () => {
  const w = world();
  const { giver, seeker } = exchange(w, 'Paul', 'Léa', spot(0));
  w.act(seeker, 'rateExchange', { resId: w.view(seeker).toRate[0].resId, stars: 5 });
  w.act(giver, 'rateExchange', { resId: w.view(giver).toRate[0].resId, stars: 4 });
  w.act(giver, 'setAppLike', { like: true });
  w.act(seeker, 'setAppLike', { like: false });
  w.act(seeker, 'setAppLike', { like: true });
  w.act(giver, 'markInstalled');
  w.act(giver, 'markInstalled');
  w.user('Robot', CLIO, { bot: true });
  const st = publicStats(w.state, w.now);
  assert.deepEqual(
    { members: st.members, installs: st.installs, exchanges: st.exchanges, rating: st.rating, ratings: st.ratings, likes: st.likes, votes: st.votes },
    { members: 2, installs: 1, exchanges: 1, rating: 4.5, ratings: 2, likes: 2, votes: 2 },
  );
  const json = JSON.stringify(st);
  for (const secret of ['Paul', 'Léa', giver, seeker, CAPTUR.plate]) assert.ok(!json.includes(secret), secret);
  assert.equal(w.view(giver).me.installed, true);
  assert.equal(w.view(giver).me.appLike, true);
});

test('les échanges déjà faits avant le compteur sont comptés d’après les historiques', () => {
  const w = world();
  exchange(w, 'Paul', 'Léa', spot(0));
  delete w.state.counters;
  assert.equal(publicStats(w.state, w.now).exchanges, 1);
  assert.equal(w.state.counters, undefined, 'la lecture des chiffres ne modifie rien');
});
