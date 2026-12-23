// Traduction anglaise : phrases composées, trous {a}, notifications push dans la langue choisie.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translate, isTranslated, LANGS } from '../public/js/core/i18n.js';
import EN from '../public/js/core/i18n-en.js';
import { notificationPayload } from '../server/push.js';

const en = (s) => translate(s, 'en');

describe('Traduction anglaise', () => {
  test('textes simples, espaces gardés, texte inconnu laissé tel quel', () => {
    assert.equal(en('Je cherche une place'), "I'm looking for a spot");
    assert.equal(en('  Annuler '), '  Cancel ');
    assert.equal(en('Rue de Rivoli'), 'Rue de Rivoli');
    assert.equal(translate('Annuler', 'fr'), 'Annuler');
    assert.deepEqual(LANGS.map((l) => l.code), ['fr', 'en']);
  });

  test('phrases avec des trous, traduites jusque dans les morceaux', () => {
    assert.equal(
      en("C'est parti : 4 min jusqu'à la place. Dans 950 mètres, tournez à gauche, Rue de la Place."),
      "Let's go: 4 min to the spot. In 950 metres, turn left onto Rue de la Place.",
    );
    assert.equal(en('Dans 1,2 kilomètre, au rond-point, prenez la 2e sortie, Avenue Foch.'), 'In 1.2 kilometre, at the roundabout, take the 2nd exit onto Avenue Foch.');
    assert.equal(en('Place trouvée ! Repérez la Renault Clio grise de Paul. Arrivée prévue 18 h 25.'), "Spot found! Look for Paul's grey Renault Clio. Expected arrival 18:25.");
    assert.equal(
      en('Une place va se libérer à 110 m de « Maison » (dans 10 min). Lancez une recherche pour qu’elle vous soit proposée.'),
      'A spot will become free 110 m from “Home” (in 10 min). Start a search so that it can be offered to you.',
    );
    assert.equal(en('3 alertes actives'), '3 active alerts');
    assert.equal(en('parmi les 10 000 premiers'), 'one of the first 10,000');
    assert.equal(en('∞ Fondateur n° 128'), '∞ Founder no. 128');
    assert.equal(en('Largeur invalide (entre 1,2 et 2,6 m).'), 'Invalid width (between 1.2 and 2.6 m).');
  });

  test('dictionnaire : chaque traduction garde les mêmes trous que le texte français', () => {
    for (const [fr, tr] of Object.entries(EN)) {
      assert.ok(typeof tr === 'string' && tr.length, `traduction vide : ${fr}`);
      const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
      assert.equal(holes(tr), holes(fr), `trous différents : « ${fr} » → « ${tr} »`);
      assert.ok(isTranslated(fr, 'en'), fr);
    }
  });

  test('notification push dans la langue de la personne', () => {
    const n = { id: 1, kind: 'watch', text: "Une place libre vient d'être signalée à 90 m de « Travail » (disponibilité non garantie).", level: 'alert' };
    assert.equal(notificationPayload(n, 'en').title, 'Alert: a spot is becoming free');
    assert.equal(notificationPayload(n, 'en').body, 'A free spot has just been reported 90 m from “Work” (availability not guaranteed).');
    assert.equal(notificationPayload(n).title, 'Alerte : une place se libère');
  });
});

describe('Langue enregistrée sur le profil (notifications)', () => {
  test('updateProfile garde fr ou en, ignore le reste', async () => {
    const { createState, dispatch, registerUser } = await import('../public/js/core/engine.js');
    const state = createState();
    const userId = registerUser(state, { pseudo: 'Alice' }, 0);
    dispatch(state, userId, 'updateProfile', { settings: { lang: 'en' } }, 0);
    assert.equal(state.users[userId].settings.lang, 'en');
    dispatch(state, userId, 'updateProfile', { settings: { lang: 'xx' } }, 0);
    assert.equal(state.users[userId].settings.lang, 'en');
    assert.equal(translate(' : the app', 'en'), ' : the app');
    assert.equal(translate(' ! Dernière étape : votre véhicule.', 'en'), '! Last step: your vehicle.');
  });
});

test('anglais : pas d’espace devant un « ? » isolé (« … avec <b>Léa</b> ? »)', () => {
  assert.equal(translate(' ?', 'en'), '?');
  assert.equal(translate(' ?', 'fr'), ' ?');
  assert.equal(translate('+10 points. Merci pour votre aide.', 'en'), '+10 points. Thank you for your help.');
});

test('le site de présentation et les pages en anglais ouvrent l’appli en anglais (?lang=en)', () => {
  const dom = readFileSync(new URL('../public/js/services/i18n-dom.js', import.meta.url), 'utf8');
  assert.match(dom, /searchParams|URLSearchParams/);
  assert.match(dom, /get\('lang'\)/);
  const invite = readFileSync(new URL('../public/js/services/invite.js', import.meta.url), 'utf8');
  assert.match(invite, /'lang'\]/, 'le paramètre est retiré de l’adresse ensuite');
});
