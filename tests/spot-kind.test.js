// Place gratuite, payante ou en zone spéciale : dite par celui qui part, montrée à celui qui cherche.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { world, seekerNear, CENTER, CAPTUR, P208, MIN } from './helpers.js';
import { translate, isTranslated } from '../public/js/core/i18n.js';
import { SPOT_PRICES, SPOT_ZONES } from '../public/js/core/rules.js';
import { PRICE_OPTIONS, ZONE_OPTIONS } from '../public/js/ui/options.js';

function giver(w, payload) {
  const id = w.user('Paul', CAPTUR);
  w.act(id, 'setParking', { lat: CENTER.lat, lng: CENTER.lng, quality: 'normal' });
  w.act(id, 'announceDeparture', { delayMin: 10, ...payload });
  return id;
}
const kind = ({ price, zone }) => ({ price, zone });

describe('Type de place', () => {
  test('visible dans la proposition, le message, puis pendant l’échange', () => {
    const w = world();
    const g = giver(w, { price: 'paid', zone: 'blue' });
    const s = seekerNear(w, 'Léa', P208, CENTER);
    const expected = { price: 'paid', zone: 'blue' };
    assert.deepEqual(kind(w.view(g).giving.spot), expected);
    assert.deepEqual(kind(w.view(s.id).proposal.spot), expected);
    assert.match(w.inbox(s.id).at(-1), /destination\. Place payante\. Zone bleue : disque obligatoire\.$/);
    w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
    w.act(g, 'giverRespond', { offerId: w.view(g).giving.request.offerId, accept: true });
    assert.deepEqual(kind(w.view(s.id).reservation.spot), expected);
  });

  test('gardé quand on part sans attendre, et repris si on annonce de nouveau', () => {
    const w = world();
    const g = giver(w, { price: 'free', zone: 'delivery' });
    w.act(g, 'giverCancel', { leave: false });
    assert.deepEqual(kind(w.view(g).parking), { price: 'free', zone: 'delivery' });
    w.act(g, 'announceDeparture', { delayMin: 'now', wait: false, price: 'free', zone: 'delivery' });
    const s = seekerNear(w, 'Léa', P208, CENTER);
    assert.deepEqual(kind(w.view(s.id).reports[0]), { price: 'free', zone: 'delivery' });
  });

  test('place signalée en passant', () => {
    const w = world();
    const a = w.user('Ana', CAPTUR);
    w.act(a, 'reportSpot', { ...CENTER, quality: 'normal', price: 'free', zone: 'pmr' });
    const s = seekerNear(w, 'Léa', P208, CENTER, { wants: { pmr: true } });
    assert.deepEqual(kind(w.view(s.id).reports[0]), { price: 'free', zone: 'pmr' });
  });

  test('« je ne sais pas », ancienne version de l’appli ou valeur inconnue : non précisé, sans erreur', () => {
    for (const payload of [{ price: 'unknown' }, {}, { price: 'constructor', zone: '<b>' }, { price: {}, zone: 3 }]) {
      const w = world();
      giver(w, payload);
      const s = seekerNear(w, 'Léa', P208, CENTER);
      assert.deepEqual(kind(w.view(s.id).proposal.spot), { price: null, zone: null });
      assert.match(w.inbox(s.id).at(-1), /de votre destination\.$/);
    }
  });

  test('seules les places qui conviennent sont proposées', () => {
    const cases = [
      // place, souhait, proposée ?
      [{ price: 'free' }, { freeOnly: true }, true],
      [{ price: 'paid' }, { freeOnly: true }, false],
      [{}, { freeOnly: true }, false], // prix inconnu : pas « gratuite »
      [{ price: 'paid' }, undefined, true],
      [{ zone: 'pmr' }, undefined, false], // ancienne version de l'appli : pas de carte connue
      [{ zone: 'pmr' }, { electric: true }, false],
      [{ zone: 'pmr' }, { pmr: true }, true],
      [{ zone: 'electric' }, {}, false],
      [{ zone: 'electric' }, { electric: true }, true],
      [{ price: 'paid', zone: 'pmr' }, { pmr: true, freeOnly: true }, false],
      [{ zone: 'blue' }, {}, true],
    ];
    for (const [spot, wants, ok] of cases) {
      const label = JSON.stringify([spot, wants]);
      let w = world();
      giver(w, spot);
      let s = seekerNear(w, 'Léa', P208, CENTER, { wants });
      assert.equal(!!w.view(s.id).proposal, ok, `départ ${label}`);
      assert.equal(w.view(s.id).search.departuresNearby, ok ? 1 : 0, `compteur ${label}`);
      w = world();
      w.act(w.user('Ana', CAPTUR), 'reportSpot', { ...CENTER, quality: 'normal', ...spot });
      s = seekerNear(w, 'Léa', P208, CENTER, { wants });
      assert.equal(w.view(s.id).reports.length, ok ? 1 : 0, `signalement ${label}`);
    }
  });

  test('les alertes programmées ne préviennent que pour les places qui conviennent', () => {
    const alert = { place: { ...CENTER, label: 'Maison' }, radiusM: 500, days: [0, 1, 2, 3, 4, 5, 6], fromMin: 0, toMin: 0, tz: 'Europe/Paris' };
    const w = world();
    const make = (name, wants) => {
      const id = w.user(name, P208);
      return { id, wid: w.act(id, 'saveWatch', { ...alert, wants }) };
    };
    const count = ({ id }) => (w.state.inbox[id] || []).filter((n) => n.kind === 'watch').length;
    const old = make('Ancienne', undefined);
    const free = make('Gratuit', { freeOnly: true });
    const card = make('Carte', { pmr: true });
    const all = () => [old, free, card].map(count);
    const report = (n, spot) => w.act(w.user(`Ana${n}`, CAPTUR), 'reportSpot', { ...CENTER, quality: 'normal', ...spot });
    report(1, { price: 'paid', zone: 'pmr' });
    assert.deepEqual(all(), [0, 0, 1]);
    report(2, { price: 'free' }); // tout de suite après : une place écartée n'a pas lancé le délai de 10 min
    assert.deepEqual(all(), [1, 1, 1]);
    w.advance(11 * MIN);
    report(3, { price: 'paid' });
    assert.deepEqual(all(), [2, 1, 2]);
    // modifiée par une ancienne version de l'appli : le choix reste ; décochée : il part
    w.act(card.id, 'saveWatch', { ...alert, id: card.wid });
    assert.equal(w.view(card.id).me.watches[0].wants.pmr, true);
    w.act(card.id, 'saveWatch', { ...alert, id: card.wid, wants: { pmr: false } });
    assert.equal(w.view(card.id).me.watches[0].wants.pmr, false);
  });

  test('la carte handicap n’est jamais montrée à l’autre conducteur', () => {
    const w = world();
    const g = giver(w, { zone: 'pmr' });
    const s = seekerNear(w, 'Léa', P208, CENTER, { wants: { pmr: true } });
    w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
    assert.doesNotMatch(JSON.stringify(w.view(g)), /wants/);
  });

  test('tout est traduit en anglais', () => {
    for (const o of [...PRICE_OPTIONS, ...ZONE_OPTIONS]) for (const t of [o.label, o.hint || '']) assert.ok(isTranslated(t, 'en'), t);
    for (const k of [...Object.values(SPOT_PRICES), ...Object.values(SPOT_ZONES)]) assert.ok(isTranslated(`X. ${k.sentence}`, 'en'), k.sentence);
    assert.equal(
      translate('Une place compatible va se libérer à 110 m de votre destination. Place payante. Zone bleue : disque obligatoire.', 'en'),
      'A suitable spot will become free 110 m from your destination. Paid parking. Blue zone: parking disc required.',
    );
  });
});
