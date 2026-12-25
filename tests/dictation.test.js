// Dictée d'un message : la voix devient du texte, sans jamais attendre sans fin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startDictation, tidySpeech, DICTATION, dictationSupported, dictationFailed } from '../public/js/services/dictation.js';
import { blockedReason, BLOCKED_TEXT } from '../public/js/core/moderation.js';
import { isTranslated } from '../public/js/core/i18n.js';

/** Faux moteur de reconnaissance : le test décide de ce qu'il entend. */
function engine({ mute = false, refuses = false } = {}) {
  class Fake {
    constructor() {
      Fake.last = this;
      this.calls = [];
    }
    start() {
      this.calls.push('start');
      if (refuses) throw new Error('InvalidStateError');
      if (!mute) this.onstart?.();
    }
    stop() {
      this.calls.push('stop');
    }
    abort() {
      this.calls.push('abort');
    }
    hear(...parts) {
      this.onresult({ results: parts.map((transcript) => [{ transcript }]) });
    }
  }
  return Fake;
}
function listen(t, Recognition, opts = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const seen = { live: [], end: [] };
  const job = startDictation({ Recognition, onText: (x) => seen.live.push(x), onEnd: (x) => seen.end.push(x), ...opts });
  return { job, seen, rec: Recognition.last, tick: (ms) => t.mock.timers.tick(ms) };
}

test('dictée : le texte s’affiche au fur et à mesure, puis arrive une seule fois', (t) => {
  const { seen, rec } = listen(t, engine());
  assert.deepEqual([rec.lang, rec.interimResults, rec.continuous], ['fr-FR', true, false]);
  rec.hear('je suis devant');
  rec.hear('je suis devant', ' la boulangerie');
  rec.onend();
  rec.onend();
  assert.deepEqual(seen.live, ['Je suis devant', 'Je suis devant la boulangerie']);
  assert.deepEqual(seen.end, [{ text: 'Je suis devant la boulangerie' }]);
});

test('dictée : l’appli en anglais écoute en anglais', (t) => {
  assert.equal(listen(t, engine(), { lang: 'en' }).rec.lang, 'en-GB');
});

test('dictée : après un silence elle s’arrête, même si le navigateur ne confirme jamais', (t) => {
  const { seen, rec, tick } = listen(t, engine());
  rec.hear('j’arrive');
  tick(DICTATION.pauseMs);
  assert.ok(rec.calls.includes('stop'));
  assert.equal(seen.end.length, 0);
  tick(DICTATION.closeMs);
  assert.deepEqual(seen.end, [{ text: 'J’arrive' }]);
});

test('dictée : micro muet, refusé ou absent : une explication, jamais d’attente sans fin', (t) => {
  const silent = listen(t, engine());
  silent.tick(DICTATION.firstWordMs);
  assert.deepEqual(silent.seen.end, [{ error: 'silent' }]);
  t.mock.timers.reset();

  const hang = listen(t, engine({ mute: true })); // iPhone, appli de l'écran d'accueil : ni résultat ni erreur
  hang.tick(DICTATION.startMs);
  assert.deepEqual(hang.seen.end, [{ error: 'unavailable' }]);
  t.mock.timers.reset();

  for (const [code, error] of [['not-allowed', 'denied'], ['service-not-allowed', 'unavailable'], ['network', 'unavailable'], ['no-speech', 'silent']]) {
    const x = listen(t, engine());
    x.rec.onerror({ error: code });
    x.rec.onend();
    assert.deepEqual(x.seen.end, [{ error }], code);
    t.mock.timers.reset();
  }
  assert.deepEqual(listen(t, engine({ refuses: true })).seen.end, [{ error: 'unavailable' }]);
});

test('dictée : annulée, elle ne rend rien ; terminée à la main, elle garde ce qui a été dit', (t) => {
  const a = listen(t, engine());
  a.rec.hear('bonjour');
  a.job.cancel();
  a.rec.onend();
  a.tick(60000);
  assert.deepEqual(a.seen.end, []);
  assert.ok(a.rec.calls.includes('abort'), 'le micro est coupé');
  t.mock.timers.reset();
  const b = listen(t, engine());
  b.rec.hear('bonjour');
  b.job.stop();
  b.rec.onend();
  assert.deepEqual(b.seen.end, [{ text: 'Bonjour' }]);
});

test('dictée : jamais plus long qu’un message écrit, coupé entre deux mots', (t) => {
  assert.equal(tidySpeech('  je   suis là '), 'Je suis là');
  assert.equal(tidySpeech('un deux trois quatre', 13), 'Un deux trois');
  assert.equal(tidySpeech('un deux trois quatre', 15), 'Un deux trois');
  const { seen, rec } = listen(t, engine(), { max: 20 });
  rec.hear('je suis juste devant la pharmacie');
  assert.ok(rec.calls.includes('stop'));
  rec.onend();
  assert.deepEqual(seen.end, [{ text: 'Je suis juste devant' }]);
});

test('dictée : un gros mot caché par le téléphone (« c****** ») ne passe pas le filtre', () => {
  assert.equal(blockedReason('Dépêche-toi c******'), 'masked');
  assert.equal(blockedReason('p***** de bouchons'), 'masked');
  assert.equal(blockedReason('Je suis au 12 * 14 rue de Rivoli'), null);
  assert.ok(isTranslated(BLOCKED_TEXT.masked, 'en'));
});

test('bouton « Parler » : seulement là où la dictée marche', () => {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const on = (userAgent, { platform = '', maxTouchPoints = 5, speech = true } = {}) => {
    globalThis.window = speech ? { webkitSpeechRecognition: class {} } : {};
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent, platform, maxTouchPoints }, configurable: true });
    return dictationSupported();
  };
  try {
    assert.equal(on('Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile'), true);
    assert.equal(on('Mozilla/5.0 (Android 15; Mobile) Firefox/140', { speech: false }), false);
    assert.equal(on('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari'), false);
    assert.equal(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', { platform: 'MacIntel' }), false, 'iPad');
    dictationFailed();
    assert.equal(on('Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile'), false, 'a échoué ici : plus proposée');
  } finally {
    delete globalThis.window;
    Object.defineProperty(globalThis, 'navigator', nav);
  }
});
