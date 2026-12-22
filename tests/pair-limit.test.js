// Deux mêmes personnes ne peuvent pas gagner des points ensemble à l'infini : 3 fois par mois,
// remise à zéro le 1er (heure de Paris). Et l'heure des messages est celle de la personne, pas du serveur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, exchange, CENTER, MIN, CAPTUR, P208, CLIO } from './helpers.js';
import { monthKey } from '../public/js/core/engine.js';
import { destinationPoint } from '../public/js/core/geo.js';
import { clockText, whenText } from '../public/js/core/format.js';
import { RULES } from '../public/js/core/rules.js';

const DAY = 24 * 60 * MIN;
const spot = (i) => destinationPoint(CENTER, 3000 * (i % 5), 45);
const MAX = RULES.pairRewardMaxPerMonth;

/** Paul et Léa échangent `n` fois, une fois par jour. */
function friends(w, n) {
  const paul = w.user('Paul', CAPTUR);
  const lea = w.user('Léa', P208);
  for (let i = 0; i < n; i++) {
    exchange(w, null, null, spot(i), { giverId: paul, seekerId: lea });
    w.advance(DAY + MIN);
  }
  return { paul, lea };
}

test('3 échanges récompensés par mois entre les deux mêmes personnes, le 4e ne rapporte plus rien', () => {
  assert.equal(MAX, 3);
  const w = world();
  const { paul, lea } = friends(w, MAX);
  const u = w.state.users;
  assert.equal(u[paul].points, 30);
  u[paul].reliability = 80;
  u[lea].reliability = 80;
  const helps = u[paul].helps.length;

  exchange(w, null, null, spot(3), { giverId: paul, seekerId: lea });
  assert.equal(u[paul].points, 30, 'plus de points');
  assert.equal(u[paul].reliability, 80, 'plus de fiabilité');
  assert.equal(u[lea].reliability, 80);
  assert.equal(u[paul].helps.length, helps, 'rien au classement');
  assert.match(w.inbox(paul).at(-1), /Pas de points cette fois : vous avez déjà été récompensés 3 fois ensemble ce mois-ci/);
  assert.equal(w.view(lea).parking != null, true, "l'échange a bien eu lieu : Léa est garée");
});

test("la limite vaut dans les deux sens, et pas avec quelqu'un d'autre", () => {
  const w = world();
  const { paul, lea } = friends(w, MAX);
  exchange(w, null, null, spot(3), { giverId: lea, seekerId: paul });
  assert.equal(w.state.users[lea].points, 0, "échanger les rôles ne contourne pas la limite");
  w.advance(60 * MIN);
  const zoe = w.user('Zoé', CLIO);
  exchange(w, null, null, spot(4), { giverId: paul, seekerId: zoe });
  assert.equal(w.state.users[paul].points, 40, 'une autre personne : points normaux');
});

test('le compteur repart à zéro le 1er du mois, à minuit heure de Paris', () => {
  assert.equal(monthKey(Date.UTC(2026, 11, 31, 22, 59)), '2026-12');
  assert.equal(monthKey(Date.UTC(2026, 11, 31, 23, 0)), '2027-01', 'minuit à Paris = 23 h UTC en hiver');
  assert.equal(monthKey(Date.UTC(2026, 6, 31, 22, 0)), '2026-08', 'minuit à Paris = 22 h UTC en été');

  const w = world(Date.UTC(2026, 5, 26, 16)); // 26 juin : les 3 échanges se font en juin
  const { paul, lea } = friends(w, MAX);
  exchange(w, null, null, spot(3), { giverId: paul, seekerId: lea });
  assert.equal(w.state.users[paul].points, 30);
  w.advance(3 * DAY); // juillet
  exchange(w, null, null, spot(4), { giverId: paul, seekerId: lea });
  assert.equal(w.state.users[paul].points, 40);
  assert.deepEqual(w.state.users[paul].pairMonth, { key: '2026-07', n: { [lea]: 1 } }, "l'ancien mois est effacé");
});

test("celui qui part sait à l'avance que l'échange ne rapportera pas de points", () => {
  const w = world();
  const { paul, lea } = friends(w, MAX);
  const near = destinationPoint(spot(3), 600, 90);
  w.pos(lea, near);
  w.act(lea, 'startSearch', { dest: { ...spot(3), label: 'D' }, maxDistM: 400, pos: near });
  w.act(paul, 'setParking', { lat: spot(3).lat, lng: spot(3).lng, quality: 'normal' });
  w.act(paul, 'announceDeparture', { delayMin: 'now' });
  w.act(lea, 'respondOffer', { offerId: w.view(lea).proposal.offerId, accept: true });
  w.act(paul, 'giverRespond', { offerId: w.view(paul).giving.request.offerId, accept: true });
  assert.match(w.view(paul).reservation.noPoints, /3 fois ensemble ce mois-ci/);
  assert.equal(w.view(lea).reservation.noPoints, null, 'inutile pour celui qui arrive');
  assert.ok(!JSON.stringify(w.view(lea)).includes('pairMonth'), 'le compteur ne sort pas du serveur');
});

test('compte supprimé : son compteur disparaît chez les autres', () => {
  const w = world();
  const { paul, lea } = friends(w, 1);
  assert.equal(w.state.users[paul].pairMonth.n[lea], 1);
  w.act(lea, 'deleteAccount', { confirm: 'SUPPRIMER' });
  assert.equal(w.state.users[lea], undefined);
  assert.ok(!JSON.stringify(w.state.users[paul].pairMonth).includes(lea));
});

test("une même personne ne compte qu'une fois dans la note moyenne (la dernière remplace)", () => {
  const w = world();
  const { paul, lea } = friends(w, 0);
  const rate = (stars, i) => {
    exchange(w, null, null, spot(i), { giverId: paul, seekerId: lea });
    w.act(lea, 'rateExchange', { resId: w.view(lea).toRate[0].resId, stars });
    w.advance(DAY + MIN);
  };
  rate(5, 0);
  rate(5, 1);
  rate(2, 2);
  assert.equal(w.state.users[paul].ratingCount, 1);
  assert.equal(w.state.users[paul].ratingSum, 2);
});

test("l'heure des messages est celle de la personne, même si le serveur tourne en temps universel", () => {
  const at = Date.UTC(2026, 11, 22, 17, 25);
  assert.equal(clockText(at, 'Europe/Paris'), '18 h 25');
  assert.equal(clockText(Date.UTC(2026, 6, 14, 22, 5), 'Europe/Paris'), '0 h 05');
  const w = world(); // 1er juin 2026, 16 h UTC = 18 h à Paris
  const { paul, lea } = friends(w, 0);
  w.act(lea, 'updateProfile', { settings: { tz: 'Indian/Reunion' } });
  w.act(lea, 'updateProfile', { settings: { tz: 'Nulle/Part' } });
  assert.equal(w.state.users[lea].settings.tz, 'Indian/Reunion', 'fuseau inconnu ignoré');
  exchange(w, null, null, spot(0), { giverId: paul, seekerId: lea });
  assert.match(w.inbox(paul).join('\n'), /Arrivée prévue 18 h 0\d/);
  assert.match(w.inbox(lea).join('\n'), /Arrivée prévue 20 h 0\d/);
});

test("« aujourd'hui, hier, le 20 déc. » dans l'historique", () => {
  const now = new Date(2026, 11, 22, 9, 30).getTime();
  assert.equal(whenText(new Date(2026, 11, 22, 8, 5).getTime(), now, 'fr'), '8 h 05');
  assert.equal(whenText(new Date(2026, 11, 21, 23, 50).getTime(), now, 'fr'), 'hier à 23 h 50');
  assert.equal(whenText(new Date(2026, 11, 20, 14, 0).getTime(), now, 'fr'), 'le 20 déc. à 14 h 00');
  assert.equal(whenText(new Date(2026, 11, 20, 14, 0).getTime(), now, 'en'), '20 Dec at 14 h 00');
});
