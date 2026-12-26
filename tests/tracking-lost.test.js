// Suivi GPS arrêté (Waze ou Maps ouvert) : ce que le téléphone envoie, et ce que voit celui qui attend.
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { RULES } from '../public/js/core/rules.js';
import { translate } from '../public/js/core/i18n.js';
import { PositionService } from '../public/js/services/position.js';
import { world, giverAt, seekerNear, CENTER, CAPTUR, P208, MIN, SEC } from './helpers.js';

function reservation() {
  const w = world();
  const g = giverAt(w, 'Paul', CAPTUR, CENTER, { delayMin: 5 });
  const s = seekerNear(w, 'Léa', P208, CENTER, { etaMin: 5 });
  w.tick();
  w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
  w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
  return { w, g, s, seeker: () => w.view(g.id).reservation.seeker };
}

describe('Celui qui attend : position plus à jour', () => {
  test('signalée après le délai, avec son âge, puis retirée dès une nouvelle position', () => {
    const { w, s, seeker } = reservation();
    w.pos(s.id, s.pos);
    w.advance(RULES.positionLostAfterS * SEC);
    assert.equal(seeker().positionLost, false, 'un simple retard du réseau ne suffit pas');
    assert.match(seeker().text, /^Léa arrive – environ \d+ min$/);
    w.advance(SEC);
    assert.equal(seeker().positionLost, true);
    assert.equal(seeker().text, 'Dernière position de Léa reçue il y a 1 min');
    w.advance(3 * MIN);
    assert.equal(seeker().text, 'Dernière position de Léa reçue il y a 3 min', "pas d'heure d'arrivée inventée");
    w.pos(s.id, s.pos);
    assert.equal(seeker().positionLost, false);
    assert.match(seeker().text, /^Léa arrive/);
  });

  test('aucune position reçue, même au début : un délai, puis le message', () => {
    const { w, s, seeker } = reservation();
    delete w.state.positions[s.id];
    assert.equal(seeker().positionLost, false);
    w.advance((RULES.positionLostAfterS + 1) * SEC);
    assert.equal(seeker().text, 'Position de Léa non reçue');
  });

  test("plus de message quand l'autre est arrivé", () => {
    const { w, s, seeker } = reservation();
    w.pos(s.id, CENTER);
    w.advance(SEC);
    w.advance(MIN);
    assert.equal(seeker().positionLost, false);
    assert.equal(seeker().text, 'Léa est à proximité de la place');
  });

  test('textes traduits en anglais', () => {
    assert.equal(translate('Dernière position de Léa reçue il y a 2 min', 'en'), "Léa's last position received 2 min ago");
    assert.equal(
      translate("La position de Léa n'est plus à jour (Waze ou Maps ouvert ?). Ne partez pas avant 18 h 25.", 'en'),
      "Léa's position is out of date (Waze or Maps open?). Don't leave before 18:25.",
    );
  });
});

describe('Téléphone de celui qui roule', () => {
  const saved = {};
  let service;
  /** Faux navigateur : horloge, GPS et passage en arrière-plan commandés par le test. */
  function browser(t) {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 1_800_000_000_000 });
    const handlers = {};
    const gps = { watches: 0, emit: null };
    const fakes = {
      localStorage: { getItem: () => null, setItem() {} },
      document: { visibilityState: 'visible', addEventListener: (k, f) => (handlers[k] = f) },
      window: { addEventListener() {} },
      navigator: { geolocation: { watchPosition: (ok) => ((gps.emit = ok), ++gps.watches), clearWatch() {} } },
    };
    for (const [k, value] of Object.entries(fakes)) {
      saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
      Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
    }
    service = new PositionService({ defaultCenter: CENTER, allowSim: false });
    service.startGps();
    const fix = () => gps.emit({ coords: { latitude: CENTER.lat, longitude: CENTER.lng, accuracy: 5 } });
    const show = (state) => ((fakes.document.visibilityState = state), handlers.visibilitychange());
    fix();
    return { gps, fix, show, wait: (s) => t.mock.timers.tick(s * SEC) };
  }
  afterEach(() => {
    clearInterval(service.timer);
    for (const [k, d] of Object.entries(saved)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  test("appli en arrière-plan : la vieille position n'est plus envoyée, ni au retour avant une nouvelle", (t) => {
    const b = browser(t);
    b.show('hidden');
    b.wait(10);
    assert.ok(service.forServer(), 'position encore récente');
    b.wait(10);
    assert.equal(service.forServer(), null);
    b.show('visible');
    assert.equal(service.forServer(), null, 'toujours la position d’avant Waze');
    assert.equal(b.gps.watches, 2, 'GPS relancé');
    b.fix();
    assert.ok(service.forServer());
  });

  test("appli à l'écran, voiture arrêtée (aucun nouveau point GPS) : la position reste envoyée", (t) => {
    const b = browser(t);
    b.wait(60);
    assert.ok(service.forServer());
  });

  test("aller-retour rapide dans une autre appli : l'envoi ne s'interrompt pas", (t) => {
    const b = browser(t);
    b.show('hidden');
    b.wait(5);
    b.show('visible');
    b.wait(30);
    assert.ok(service.forServer());
  });
});
