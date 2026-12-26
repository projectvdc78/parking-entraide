// Adresses favorites, alertes programmées et classement du quartier.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { world, giverAt, seekerNear, exchange, CENTER, MIN, CAPTUR, P208, CLIO } from './helpers.js';
import { EngineError, localClock, watchActive, LEADERBOARD } from '../public/js/core/engine.js';
import { destinationPoint } from '../public/js/core/geo.js';
import { alertDraftFromSearch, watchNear } from '../public/js/core/alert-draft.js';
import { RULES } from '../public/js/core/rules.js';

const assertCode = (fn, code) =>
  assert.throws(fn, (e) => {
    assert.ok(e instanceof EngineError, `EngineError attendue, reçu ${e}`);
    assert.equal(e.code, code);
    return true;
  });

// Le monde de test démarre le lundi 1er juin 2026 à 16 h UTC, soit 18 h à Paris.
const WEEKDAYS = [0, 1, 2, 3, 4];
const evening = (place, extra = {}) => ({ place, radiusM: 500, days: WEEKDAYS, fromMin: 17 * 60 + 30, toMin: 19 * 60, tz: 'Europe/Paris', ...extra });

describe('Adresses favorites', () => {
  test('enregistrer Maison, la remplacer, ajouter un favori et le supprimer', () => {
    const w = world();
    const u = w.user('Alice', CAPTUR);
    const id = w.act(u, 'saveFavorite', { icon: 'home', lat: CENTER.lat, lng: CENTER.lng, title: '12 Rue de Rivoli', sub: '75004 Paris' });
    let favs = w.view(u).me.favorites;
    assert.equal(favs.length, 1);
    assert.equal(favs[0].name, 'Maison');
    assert.equal(favs[0].title, '12 Rue de Rivoli');
    // une seule « Maison » : la nouvelle remplace l'ancienne
    const id2 = w.act(u, 'saveFavorite', { icon: 'home', lat: CENTER.lat + 0.01, lng: CENTER.lng, title: '3 Rue du Bac' });
    assert.equal(id2, id);
    favs = w.view(u).me.favorites;
    assert.equal(favs.length, 1);
    assert.equal(favs[0].title, '3 Rue du Bac');
    const gym = w.act(u, 'saveFavorite', { icon: 'star', name: '  <b>Salle de sport</b>  ', lat: CENTER.lat, lng: CENTER.lng + 0.01 });
    favs = w.view(u).me.favorites;
    assert.equal(favs.length, 2);
    assert.equal(favs[1].name, 'bSalle de sport/b', 'les chevrons sont retirés');
    w.act(u, 'deleteFavorite', { id: gym });
    assert.equal(w.view(u).me.favorites.length, 1);
  });

  test('un endroit valide est obligatoire, et 10 adresses au maximum', () => {
    const w = world();
    const u = w.user('Bob', CAPTUR);
    assertCode(() => w.act(u, 'saveFavorite', { icon: 'work', lat: 'x', lng: 2 }), 'place_required');
    for (let i = 0; i < 10; i++) w.act(u, 'saveFavorite', { icon: 'star', name: `Lieu ${i}`, lat: CENTER.lat + i / 1000, lng: CENTER.lng });
    assertCode(() => w.act(u, 'saveFavorite', { icon: 'star', name: 'Un de trop', lat: CENTER.lat, lng: CENTER.lng }), 'favorites_full');
  });
});

describe('Alertes programmées', () => {
  test("heure locale de l'alerte (fuseau de Paris, heure d'été)", () => {
    const w = world();
    assert.deepEqual(localClock(w.now, 'Europe/Paris'), { day: 0, min: 18 * 60 });
    assert.deepEqual(localClock(w.now, 'UTC'), { day: 0, min: 16 * 60 });
  });

  test('plage horaire, jours et plage qui passe minuit', () => {
    const w = world(); // lundi 18 h à Paris
    const base = { on: true, tz: 'Europe/Paris', days: [0] };
    assert.equal(watchActive({ ...base, fromMin: 17 * 60, toMin: 19 * 60 }, w.now), true);
    assert.equal(watchActive({ ...base, fromMin: 18 * 60 + 1, toMin: 19 * 60 }, w.now), false);
    assert.equal(watchActive({ ...base, days: [1], fromMin: 17 * 60, toMin: 19 * 60 }, w.now), false, 'pas le mardi');
    assert.equal(watchActive({ ...base, on: false, fromMin: 17 * 60, toMin: 19 * 60 }, w.now), false, 'alerte en pause');
    // 22 h -> 2 h : active le mardi à 1 h si elle est prévue le lundi
    const tue1am = w.now + 7 * 60 * MIN;
    assert.equal(watchActive({ ...base, fromMin: 22 * 60, toMin: 2 * 60 }, tue1am), true);
    assert.equal(watchActive({ ...base, days: [1], fromMin: 22 * 60, toMin: 2 * 60 }, tue1am), false);
  });

  test('un départ près de « Maison » pendant la plage prévient la personne, une seule fois', () => {
    const w = world();
    const home = destinationPoint(CENTER, 200, 0);
    const u = w.user('Alice', CLIO);
    const wid = w.act(u, 'saveWatch', evening({ ...home, label: 'Maison' }));
    assert.equal(w.view(u).me.watches.length, 1);
    assert.equal(w.view(u).me.watches[0].lastAt, undefined, "l'heure du dernier envoi reste sur le serveur");
    giverAt(w, 'Donneur', CAPTUR, CENTER, { delayMin: 10 });
    const notes = w.state.inbox[u].filter((n) => n.kind === 'watch');
    assert.equal(notes.length, 1);
    assert.match(notes[0].text, /Une place va se libérer à 200 m de « Maison » \(dans 10 min\)/);
    assert.equal(notes[0].level, 'alert');
    assert.equal(notes[0].data.dest.label, 'Maison');
    assert.ok(Math.abs(notes[0].data.dest.lat - home.lat) < 1e-6 && Math.abs(notes[0].data.dest.lng - home.lng) < 1e-6);
    assert.equal(notes[0].data.watchId, wid);
    // une deuxième place juste après : pas de nouvelle alerte (10 min minimum entre deux)
    giverAt(w, 'Donneur 2', CAPTUR, destinationPoint(CENTER, 50, 90), { delayMin: 5 });
    assert.equal(w.state.inbox[u].filter((n) => n.kind === 'watch').length, 1);
    w.advance(11 * MIN);
    const r = w.user('Repéreur', P208);
    w.act(r, 'reportSpot', { lat: home.lat, lng: home.lng, quality: 'normal' });
    const last = w.state.inbox[u].filter((n) => n.kind === 'watch').pop();
    assert.match(last.text, /Une place libre vient d'être signalée à \d+ m de « Maison »/);
  });

  test('pas d’alerte hors plage, trop loin, en pause, ou si la personne cherche déjà', () => {
    const w = world();
    const far = w.user('Loin', CLIO);
    w.act(far, 'saveWatch', evening({ ...destinationPoint(CENTER, 2000, 0), label: 'Loin' }));
    const late = w.user('Tard', CLIO);
    w.act(late, 'saveWatch', evening({ ...CENTER, label: 'Tard' }, { fromMin: 20 * 60, toMin: 22 * 60 }));
    const paused = w.user('Pause', CLIO);
    const pid = w.act(paused, 'saveWatch', evening({ ...CENTER, label: 'Pause' }));
    w.act(paused, 'saveWatch', { id: pid, on: false });
    assert.equal(w.view(paused).me.watches[0].on, false);
    const busy = seekerNear(w, 'Occupé', P208, destinationPoint(CENTER, 5000, 90), { etaMin: 30 });
    w.act(busy.id, 'saveWatch', evening({ ...CENTER, label: 'Occupé' }));
    giverAt(w, 'Donneur', CAPTUR, CENTER, { delayMin: 10 });
    for (const id of [far, late, paused, busy.id]) {
      assert.equal((w.state.inbox[id] || []).filter((n) => n.kind === 'watch').length, 0, w.state.users[id].pseudo);
    }
  });

  test('une place proposée tout de suite à un conducteur qui cherche ne déclenche pas d’alerte', () => {
    const w = world();
    const u = w.user('Alice', CLIO);
    w.act(u, 'saveWatch', evening({ ...CENTER, label: 'Maison' }));
    seekerNear(w, 'Chercheur', P208, CENTER, { etaMin: 3 });
    giverAt(w, 'Donneur', CAPTUR, CENTER, { delayMin: 'now' });
    assert.equal((w.state.inbox[u] || []).filter((n) => n.kind === 'watch').length, 0);
  });

  test('validation : au moins un jour, heures valides, 5 alertes au maximum, rayon connu', () => {
    const w = world();
    const u = w.user('Alice', CLIO);
    assertCode(() => w.act(u, 'saveWatch', evening({ ...CENTER, label: 'X' }, { days: [] })), 'days_required');
    assertCode(() => w.act(u, 'saveWatch', evening({ ...CENTER, label: 'X' }, { fromMin: 1500 })), 'time_invalid');
    assertCode(() => w.act(u, 'saveWatch', evening({ lat: 999, lng: 0 })), 'place_required');
    const id = w.act(u, 'saveWatch', evening({ ...CENTER, label: 'X' }, { radiusM: 12345, tz: 'Pas/Un_Fuseau' }));
    const saved = w.view(u).me.watches[0];
    assert.equal(saved.radiusM, 500);
    assert.equal(saved.tz, 'Europe/Paris');
    for (let i = 0; i < 4; i++) w.act(u, 'saveWatch', evening({ ...CENTER, label: `A${i}` }));
    assertCode(() => w.act(u, 'saveWatch', evening({ ...CENTER, label: 'Trop' })), 'watches_full');
    w.act(u, 'deleteWatch', { id });
    assert.equal(w.view(u).me.watches.length, 4);
  });
});

describe('Classement du quartier', () => {
  test('les places données (avec points) et les signalements remerciés comptent', () => {
    const w = world();
    const a = exchange(w, 'Alice', 'Bob', CENTER);
    w.advance(40 * MIN);
    const r = w.user('Repéreur', P208);
    const spotId = w.act(r, 'reportSpot', { lat: CENTER.lat + 0.001, lng: CENTER.lng, quality: 'normal' });
    w.act(a.seeker, 'thankReport', { spotId });
    const merci2 = w.user('Merci', CLIO);
    w.act(merci2, 'thankReport', { spotId }); // un seul « signalement utile » par place
    const board = w.act(a.seeker, 'leaderboard', { lat: CENTER.lat, lng: CENTER.lng });
    assert.equal(board.radiusM, LEADERBOARD.radiusM);
    assert.deepEqual(
      board.top.map((x) => [x.rank, x.pseudo, x.gives, x.reports]),
      [
        [1, 'Alice', 1, 0],
        [2, 'Repéreur', 0, 1],
      ],
    );
    assert.equal(board.me.rank, null, 'Bob n’a encore rien donné');
    assert.equal(board.top[0].id, undefined, 'aucun identifiant de compte publié');
    // loin d'ici : personne
    const far = w.act(a.seeker, 'leaderboard', destinationPoint(CENTER, 10000, 0));
    assert.equal(far.top.length, 0);
  });

  test('on peut ne pas apparaître ; les vieilles places ne comptent plus', () => {
    const w = world();
    const a = exchange(w, 'Alice', 'Bob', CENTER);
    w.act(a.giver, 'updateProfile', { settings: { leaderboard: false } });
    let board = w.act(a.seeker, 'leaderboard', CENTER);
    assert.equal(board.top.length, 0);
    const mine = w.act(a.giver, 'leaderboard', CENTER);
    assert.equal(mine.me.hidden, true);
    assert.equal(mine.me.gives, 1);
    w.act(a.giver, 'updateProfile', { settings: { leaderboard: true } });
    board = w.act(a.seeker, 'leaderboard', CENTER);
    assert.equal(board.top.length, 1);
    w.advance(31 * 24 * 60 * MIN);
    board = w.act(a.seeker, 'leaderboard', CENTER);
    assert.equal(board.top.length, 0, 'plus de 30 jours');
  });

  test('sans position : la voiture garée ou « Maison » servent de centre', () => {
    const w = world();
    const u = w.user('Alice', CLIO);
    assertCode(() => w.act(u, 'leaderboard', {}), 'position_required');
    w.act(u, 'saveFavorite', { icon: 'home', lat: CENTER.lat, lng: CENTER.lng });
    assert.equal(w.act(u, 'leaderboard', {}).top.length, 0);
  });

  test('supprimer son compte efface favoris, alertes et classement', () => {
    const w = world();
    const a = exchange(w, 'Alice', 'Bob', CENTER);
    w.act(a.giver, 'saveFavorite', { icon: 'home', lat: CENTER.lat, lng: CENTER.lng });
    w.act(a.giver, 'saveWatch', evening({ ...CENTER, label: 'Maison' }));
    w.act(a.giver, 'deleteAccount', { confirm: 'SUPPRIMER' });
    assert.equal(w.state.users[a.giver], undefined);
    assert.equal(w.act(a.seeker, 'leaderboard', CENTER).top.length, 0);
  });
});

describe('Rayon de recherche : 800 m au maximum', () => {
  test('un rayon plus grand est ramené à 800 m, et l’élargissement automatique ne dépasse jamais 800 m', async () => {
    const { extendedLimitM } = await import('../public/js/core/engine.js');
    const w = world();
    const u = w.user('Alice', CLIO);
    w.pos(u, CENTER);
    w.act(u, 'startSearch', { dest: { ...CENTER, label: 'D' }, maxDistM: 3000, pos: CENTER });
    const s = w.view(u).search;
    assert.equal(s.maxDistM, 800);
    assert.equal(s.extendedLimitM, 800);
    w.advance(10 * MIN);
    assert.equal(w.view(u).search.extendedLimitM, 800);
    assert.equal(extendedLimitM({ maxDistM: 400, createdAt: w.now }, w.now), 600, '400 m : élargi jusqu’à 600 m');
    assert.equal(extendedLimitM({ maxDistM: 600, createdAt: 0 }, w.now), 800, '600 m : élargi, mais pas au-delà de 800 m');
  });
});


describe('Commentaires pour améliorer l’appli', () => {
  test('envoyer une idée, la lire et la traiter en modération ; limites et e-mail facultatif', async () => {
    const { moderate } = await import('../public/js/core/engine.js');
    const w = world();
    const u = w.user('Alice', CLIO);
    assertCode(() => w.act(u, 'sendFeedback', { kind: 'idea', message: 'ok' }), 'feedback_short');
    assertCode(() => w.act(u, 'sendFeedback', { kind: 'idea', message: 'Une super idée', contact: 'pas-un-mail' }), 'feedback_email');
    const { id } = w.act(u, 'sendFeedback', { kind: 'idea', message: '  Un mode sombre <svp>  ', contact: 'alice@example.com', context: 'accueil' });
    assertCode(() => w.act(u, 'sendFeedback', { kind: 'bug', message: 'Encore un message' }), 'feedback_too_soon');
    let list = moderate(w.state, 'feedback', {}, w.now).feedback;
    assert.equal(list.length, 1);
    assert.deepEqual(
      { kind: list[0].kind, message: list[0].message, contact: list[0].contact, pseudo: list[0].pseudo, done: list[0].done },
      { kind: 'Idée', message: 'Un mode sombre svp', contact: 'alice@example.com', pseudo: 'Alice', done: false },
    );
    assert.equal(moderate(w.state, 'list', {}, w.now).feedbackNew, 1);
    moderate(w.state, 'feedbackDone', { id }, w.now);
    assert.equal(moderate(w.state, 'feedback', {}, w.now).feedback[0].done, true);
    assert.equal(moderate(w.state, 'list', {}, w.now).feedbackNew, 0);
    for (let i = 0; i < 4; i++) {
      w.advance(MIN);
      w.act(u, 'sendFeedback', { kind: 'bug', message: `Problème numéro ${i}` });
    }
    w.advance(MIN);
    assertCode(() => w.act(u, 'sendFeedback', { kind: 'bug', message: 'Un de trop' }), 'feedback_limit');
    // compte supprimé : le message reste, sans pseudonyme ni e-mail
    w.act(u, 'deleteAccount', { confirm: 'SUPPRIMER' });
    list = moderate(w.state, 'feedback', {}, w.now).feedback;
    assert.ok(list.every((f) => f.pseudo === 'compte supprimé' && f.contact === null));
    moderate(w.state, 'feedbackDelete', { id }, w.now);
    assert.equal(moderate(w.state, 'feedback', {}, w.now).feedback.length, 4);
  });
});

describe('Recherche sans résultat', () => {
  test('arrêt automatique : le message garde de quoi créer une alerte au même endroit', () => {
    const w = world();
    const u = w.user('Alice', CAPTUR);
    const start = w.now;
    w.act(u, 'startSearch', { dest: { ...CENTER, label: 'Gare' }, maxDistM: 400, pos: CENTER });
    w.advance((RULES.searchMaxMin - 1) * MIN);
    assert.ok(w.view(u).search);
    w.advance(MIN);
    const v = w.view(u);
    assert.equal(v.search, null);
    const n = v.inbox.at(-1);
    assert.equal(n.kind, 'search_ended');
    assert.deepEqual(n.data, { dest: { ...CENTER, label: 'Gare' }, radiusM: 400, since: start });
  });

  test('alerte pré-remplie : endroit, distance, jours et heures de la recherche', () => {
    const dest = { ...CENTER, label: 'Gare' };
    const at = (...d) => new Date(...d).getTime(); // heure du téléphone
    const d = alertDraftFromSearch({ dest, radiusM: 400, since: at(2026, 5, 1, 18, 42) }); // lundi
    assert.deepEqual([d.radiusM, d.days, d.from, d.to], [500, [0, 1, 2, 3, 4], '18:30', '20:30']);
    assert.equal(d.place.label, 'Gare');
    const n = alertDraftFromSearch({ dest, radiusM: 800, since: at(2026, 5, 6, 23, 10) }); // samedi soir
    assert.deepEqual([n.radiusM, n.days, n.from, n.to], [800, [5, 6], '23:00', '01:00']);
    assert.equal(alertDraftFromSearch({ dest: { ...CENTER, label: 'Ma position' }, radiusM: 200, since: 0 }).place.kind, 'me');
  });

  test('alerte déjà active au même endroit : reconnue ; en pause ou ailleurs : non', () => {
    const near = { on: true, place: destinationPoint(CENTER, 50, 90) };
    assert.equal(watchNear([near], CENTER), near);
    assert.equal(watchNear([{ ...near, on: false }], CENTER), null);
    assert.equal(watchNear([{ on: true, place: destinationPoint(CENTER, 300, 90) }], CENTER), null);
    assert.equal(watchNear(undefined, CENTER), null);
  });
});
