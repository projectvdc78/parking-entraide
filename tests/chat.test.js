// Messages entre celui qui arrive et celui qui part : envoi, filtre, limites, signalement, vérification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, giverAt, seekerNear, CENTER, MIN, SEC, CAPTUR, P208 } from './helpers.js';
import { EngineError, moderate } from '../public/js/core/engine.js';
import { blockedReason, BLOCKED_TEXT } from '../public/js/core/moderation.js';
import { translate, isTranslated } from '../public/js/core/i18n.js';
import { notificationPayload } from '../server/push.js';
import { RULES, QUICK_MESSAGES, FLAG_REASONS } from '../public/js/core/rules.js';

const DAY = 24 * 60 * MIN;
const assertCode = (fn, code) => assert.throws(fn, (e) => (assert.ok(e instanceof EngineError, String(e)), assert.equal(e.code, code), true));

/** Un échange en cours entre Paul (part) et Léa (arrive). */
function pair() {
  const w = world();
  const s = seekerNear(w, 'Léa', P208, CENTER, { etaMin: 6 });
  const g = giverAt(w, 'Paul', CAPTUR, CENTER, { delayMin: 'now' });
  w.act(s.id, 'respondOffer', { offerId: w.view(s.id).proposal.offerId, accept: true });
  w.act(g.id, 'giverRespond', { offerId: w.view(g.id).giving.request.offerId, accept: true });
  return { w, lea: s.id, paul: g.id, resId: w.view(s.id).reservation.id };
}
const chat = (w, id) => w.view(id).reservation.chat;

test('Léa prévient qu’elle est dans les bouchons, Paul répond, Léa voit « Vu »', () => {
  const { w, lea, paul } = pair();
  assert.deepEqual(chat(w, lea), { messages: [], seen: 0, otherSeen: 0, closed: false, textOff: false });
  assert.equal(w.act(lea, 'sendMessage', { quick: 'traffic' }).sent, true);
  const got = chat(w, paul).messages;
  assert.equal(got.length, 1);
  assert.equal(got[0].mine, false);
  assert.match(got[0].text, /bouchons/);
  assert.match(w.inbox(paul).at(-1), /^Message de Léa : Je suis dans les bouchons/);
  assert.equal(chat(w, lea).messages[0].mine, true);
  w.act(paul, 'readMessages', { id: got[0].id });
  assert.equal(chat(w, lea).otherSeen, got[0].id);
  w.advance(5 * SEC);
  assert.equal(w.act(paul, 'sendMessage', { text: '  Pas de souci,\n <b>prenez</b> votre temps  ' }).sent, true);
  assert.equal(chat(w, lea).messages[1].text, 'Pas de souci, b prenez /b votre temps', 'ni balise ni retour à la ligne');
});

test('« Je vous attends 5 minutes de plus » repousse vraiment l’heure limite, un nombre limité de fois', () => {
  const { w, lea, paul } = pair();
  const before = w.view(lea).reservation.toleranceUntil;
  w.act(paul, 'sendMessage', { quick: 'wait5' });
  assert.equal(w.view(lea).reservation.toleranceUntil, before + 5 * MIN);
  assertCode(() => w.act(paul, 'sendMessage', { quick: 'wait5' }), 'chat_repeat');
  for (let i = 0; i < 9; i++) {
    w.advance(MIN);
    w.pos(lea, w.state.positions[lea]);
    w.act(paul, 'sendMessage', { quick: 'wait5' });
  }
  assert.equal(w.view(lea).reservation.toleranceUntil, before + RULES.chat.waitMoreMax * 5 * MIN);
  // le message de l'un n'est pas proposé à l'autre
  assertCode(() => w.act(lea, 'sendMessage', { quick: 'wait5' }), 'chat_quick');
});

test('filtre : insultes, coordonnées et argent bloqués ; les phrases ordinaires passent', () => {
  for (const t of ['espèce de connard', 'C0NN@RD', 'connaaaard', 'c.o.n.n.a.r.d', 'c o n n a r d va', 'ta gueule', 'Je vais te casser la figure', 'sale arabe', 'fils de pute', 'you asshole', 'fuck you', "I'll kill you"]) {
    assert.equal(blockedReason(t), 'insult', t);
  }
  for (const t of ['appelez-moi au 06 12 34 56 78', '+33 6.12.34.56.78', 'paul@exemple.fr', 'allez sur www.arnaque.com', 'regarde bit.ly/abc', 'ajoute moi sur insta']) assert.equal(blockedReason(t), 'contact', t);
  for (const t of ['je vous la laisse pour 10 €', '20 euros et elle est à vous', 'un paypal ?', 'payez-moi et je reste']) assert.equal(blockedReason(t), 'money', t);
  for (const t of [
    'Je suis dans les bouchons, 5 min de retard', 'Merde, le feu est encore rouge', 'Je suis au 12 rue de Rivoli 75004', 'Je dois payer le parcmètre', 'La voiture grise à côté du concert', 'Je continue tout droit', 'J’arrive à 18 h 25',
    'Vous êtes devant la pharmacie ?', 'Je reste encore, prenez votre temps', 'Un second tour et je suis là', 'I am stuck in traffic', 'Je passe par la rue des Écoles', 'Plaque 482-KL ?', 'Excusez-moi du retard', 'Bon courage', 'Je conduis une Fiat 500',
    ...Object.values(QUICK_MESSAGES).flat().map((m) => m.text),
  ]) assert.equal(blockedReason(t), null, t);
});

test('message insultant : jamais transmis ; au bout de 3, plus de texte libre pour cet échange', () => {
  const { w, lea, paul } = pair();
  for (let i = 0; i < RULES.chat.strikesToMute; i++) {
    const r = w.act(lea, 'sendMessage', { text: 'connard' });
    assert.deepEqual([r.sent, r.reason, r.message], [false, 'insult', BLOCKED_TEXT.insult]);
    w.advance(5 * SEC);
  }
  assert.equal(chat(w, paul).messages.length, 0);
  assert.ok(!w.inbox(paul).some((t) => /Message de/.test(t)));
  assert.equal(chat(w, lea).textOff, true);
  assertCode(() => w.act(lea, 'sendMessage', { text: 'Bonjour' }), 'chat_muted');
  assert.equal(w.act(lea, 'sendMessage', { quick: 'soon' }).sent, true, 'les messages tout prêts restent possibles');
  // l'équipe le voit, même sans signalement
  const seen = moderate(w.state, 'list', {}, w.now).users;
  assert.deepEqual(seen.map((u) => [u.pseudo, u.blockedMessages, u.flags.length]), [['Léa', 3, 0]]);
  // un numéro de téléphone est bloqué, sans compter comme une insulte
  assert.equal(w.act(paul, 'sendMessage', { text: '06 12 34 56 78' }).reason, 'contact');
  assert.equal(chat(w, paul).textOff, false);
});

test('pas plus de 10 messages en 3 minutes, ni hors échange, ni après un blocage', () => {
  const { w, lea, paul, resId } = pair();
  for (let i = 0; i < RULES.chat.maxPerWindow; i++) {
    w.act(lea, 'sendMessage', { text: `message ${'abcdefghij'[i]}` });
    if (i === 0) assertCode(() => w.act(lea, 'sendMessage', { text: 'trop vite' }), 'chat_fast');
    w.advance(3 * SEC);
  }
  assertCode(() => w.act(lea, 'sendMessage', { text: 'encore' }), 'chat_limit');
  assertCode(() => w.act(paul, 'sendMessage', { text: '   ' }), 'chat_empty');
  w.act(paul, 'blockUser', { resId });
  assert.equal(chat(w, lea).closed, true);
  assertCode(() => w.act(lea, 'sendMessage', { quick: 'soon' }), 'chat_closed');
  const other = w.user('Marc', P208);
  assertCode(() => w.act(other, 'sendMessage', { quick: 'soon' }), 'no_reservation');
});

test('signalement : la conversation est jointe, l’équipe vérifie, puis avertit ou classe', () => {
  const { w, lea, paul, resId } = pair();
  w.act(lea, 'sendMessage', { text: 'Dépêchez-vous un peu' });
  w.advance(5 * SEC);
  w.act(paul, 'sendMessage', { quick: 'ok' });
  assert.ok(FLAG_REASONS.message);
  w.act(paul, 'flagUser', { resId, reason: 'message', details: 'Ton désagréable', block: false });
  let out = moderate(w.state, 'list', {}, w.now);
  assert.equal(out.toReview, 1);
  const f = out.users[0].flags[0];
  assert.equal(out.users[0].pseudo, 'Léa');
  assert.deepEqual(f.chat.map((m) => [m.mine, m.text]), [[false, 'Dépêchez-vous un peu'], [true, 'D’accord, je vous attends.']]);
  assertCode(() => moderate(w.state, 'review', { userId: lea, id: 'x', verdict: 'abuse' }, w.now), 'flag_unknown');
  assertCode(() => moderate(w.state, 'review', { userId: lea, id: f.id, verdict: '?' }, w.now), 'verdict_invalid');
  // problème confirmé : Léa reçoit un avertissement, à lire même des jours plus tard
  moderate(w.state, 'review', { userId: lea, id: f.id, verdict: 'abuse' }, w.now);
  assert.equal(w.view(lea).me.warning.reason, FLAG_REASONS.message);
  assert.match(w.inbox(lea).at(-1), /^Avertissement : /);
  assert.ok(!JSON.stringify(w.view(lea).me.warning).includes('Paul'), 'sans dire qui a signalé');
  assert.match(w.inbox(paul).at(-1), /Votre signalement au sujet de Léa a été vérifié/);
  out = moderate(w.state, 'list', {}, w.now);
  assert.equal(out.toReview, 0);
  assert.equal(out.users[0].warnings, 1);
  assert.deepEqual(out.users[0].flags[0].chat, [], 'conversation effacée une fois vérifiée');
  w.act(lea, 'ackWarning');
  assert.equal(w.view(lea).me.warning, null);
  // l'équipe change d'avis
  moderate(w.state, 'review', { userId: lea, id: f.id, verdict: 'nothing' }, w.now);
  assert.equal(moderate(w.state, 'list', {}, w.now).users[0].warnings, 0);
});

test('un signalement classé « rien de grave » ne compte plus pour la suspension automatique', () => {
  const { w, lea, paul, resId } = pair();
  w.act(paul, 'flagUser', { resId, reason: 'other', details: 'Trop lent', block: false });
  const f = moderate(w.state, 'list', {}, w.now).users[0].flags[0];
  moderate(w.state, 'review', { userId: lea, id: f.id, verdict: 'nothing' }, w.now);
  // deux autres personnes signalent Léa : 2 signalements valables, pas de suspension
  for (const [i, by] of ['x1', 'x2'].entries()) w.state.users[lea].flags.push({ by, byPseudo: by, reason: 'rude', details: '', at: w.now + i, resId: by });
  w.advance(MIN);
  w.act(paul, 'flagUser', { resId, reason: 'rude', block: false });
  assert.ok(w.view(lea).me.suspendedUntil, 'le nouveau signalement de Paul compte');
  assert.equal(w.state.users[lea].flags.filter((x) => x.by === paul).length, 2, 'l’ancien reste au dossier');
});

test('messages effacés un jour après l’échange ; copie d’un signalement au plus 90 jours ; tout part avec le compte', () => {
  const { w, lea, paul, resId } = pair();
  w.act(lea, 'sendMessage', { quick: 'traffic' });
  w.act(lea, 'cancelReservation');
  assert.ok(w.state.chats[resId].endedAt);
  w.advance(3 * 60 * MIN);
  w.act(paul, 'flagUser', { resId, reason: 'message' });
  assert.equal(w.state.users[lea].flags[0].chat.length, 1, 'signalable encore quelques heures après');
  w.advance(22 * 60 * MIN);
  assert.equal(w.state.chats[resId], undefined);
  w.advance(91 * DAY);
  assert.equal(w.state.users[lea].flags[0].chat, undefined);

  const p2 = pair();
  p2.w.act(p2.lea, 'sendMessage', { quick: 'traffic' });
  p2.w.act(p2.lea, 'cancelReservation');
  p2.w.act(p2.lea, 'deleteAccount', { confirm: 'SUPPRIMER' });
  assert.deepEqual(p2.w.state.chats, {});
});

test('messages tout prêts, refus et notifications traduits en anglais', () => {
  for (const t of [...Object.values(QUICK_MESSAGES).flat().map((m) => m.text), ...Object.values(BLOCKED_TEXT), FLAG_REASONS.message]) assert.ok(isTranslated(t, 'en'), t);
  const n = { id: 1, kind: 'message', level: 'info', text: 'Message de Léa : Je suis dans les bouchons, j’aurai un peu de retard.' };
  const p = notificationPayload(n, 'en');
  assert.equal(p.title, 'New message');
  assert.match(p.body, /^Message from Léa: I'm stuck in traffic/);
  assert.equal(p.urgent, true);
  assert.match(translate(`Avertissement : un conducteur a signalé un problème et notre équipe l'a confirmé (motif : ${FLAG_REASONS.message}).`, 'en'), /^Warning: /);
});
