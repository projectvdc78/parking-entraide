// Page de modération : comptes signalés (suspension, levée), et liste de tous les membres (suppression).
// Le code est vérifié par le serveur (variable ADMIN_CODE) ; il reste dans cet onglet seulement.
import CONFIG from '../config.js';

const api = (CONFIG.apiBase || '/api').replace(/\/$/, '');
const $ = (id) => document.getElementById(id);
const KEY = 'pe-admin-code';
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const day = (ts) => new Date(ts).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

async function call(op, extra = {}) {
  const res = await fetch(`${api}/admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: sessionStorage.getItem(KEY) || '', op, ...extra }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error?.message || `Erreur ${res.status}`);
  return body;
}

function say(text) {
  $('msg').textContent = text;
}

async function act(op, userId, label, extra = {}) {
  try {
    await call(op, { userId, ...extra });
    say(label);
    await load();
  } catch (e) {
    say(e.message);
  }
}

function userCard(u) {
  const rating = u.rating.avg != null ? `note ${String(u.rating.avg).replace('.', ',')}/5 (${u.rating.count} avis)` : `${u.rating.count} avis`;
  return el(
    'section',
    { class: 'user' },
    el('h3', {}, u.pseudo),
    el('div', { class: 'meta' }, `Inscrit le ${day(u.createdAt)} · ${u.points} points · fiabilité ${u.reliability} % · ${rating}${u.lastSeenAt ? ` · vu le ${day(u.lastSeenAt)}` : ''}`),
    u.suspendedUntil ? el('div', { class: 'susp' }, `Suspendu jusqu'au ${day(u.suspendedUntil)} (suspensions : ${u.suspensions})`) : null,
    el(
      'ul',
      {},
      u.flags.map((f) => el('li', {}, el('b', {}, f.reason), ` — par ${f.by}, le ${day(f.at)}`, f.details ? el('span', { class: 'details' }, `« ${f.details} »`) : null)),
    ),
    el(
      'div',
      { class: 'actions' },
      u.suspendedUntil
        ? el('button', { onclick: () => act('unsuspend', u.id, `Suspension de ${u.pseudo} levée.`) }, 'Lever la suspension')
        : el('button', { class: 'danger', onclick: () => act('suspend', u.id, `${u.pseudo} suspendu 14 jours.`, { days: 14 }) }, 'Suspendre 14 jours'),
      el('button', { class: 'danger', onclick: () => confirm(`Suspendre ${u.pseudo} pendant 1 an ?`) && act('suspend', u.id, `${u.pseudo} suspendu 1 an.`, { days: 365 }) }, 'Suspendre 1 an'),
      el('button', { onclick: () => confirm(`Effacer les signalements de ${u.pseudo} ?`) && act('clearFlags', u.id, `Signalements de ${u.pseudo} effacés.`) }, 'Effacer les signalements'),
    ),
  );
}

function memberRow(m) {
  const info = [
    `inscrit le ${day(m.createdAt)}`,
    m.lastSeenAt ? `vu le ${day(m.lastSeenAt)}` : null,
    `${m.points} points`,
    `${m.vehicles} véhicule${m.vehicles > 1 ? 's' : ''}`,
    `${m.exchanges} échange${m.exchanges > 1 ? 's' : ''}`,
    m.google ? 'compte Google' : 'sans Google',
  ].filter(Boolean);
  return el(
    'li',
    { class: 'member' },
    el('div', {}, el('b', {}, m.pseudo), el('span', { class: 'meta' }, ` · ${info.join(' · ')}`)),
    m.busy
      ? el('span', { class: 'meta' }, 'échange en cours')
      : el(
          'button',
          {
            class: 'danger',
            onclick: () =>
              confirm(`Supprimer définitivement le compte « ${m.pseudo} » ? Véhicules, points et historique seront effacés.`) &&
              act('delete', m.id, `Compte « ${m.pseudo} » supprimé.`).then(loadMembers),
          },
          'Supprimer',
        ),
  );
}

function feedbackItem(f) {
  return el(
    'li',
    { class: `fb${f.done ? ' done' : ''}` },
    el('div', { class: 'meta' }, `${f.kind} · ${f.pseudo} · ${day(f.at)}${f.context ? ` · ${f.context}` : ''}${f.done ? ' · traité' : ''}`),
    el('p', { class: 'fb-text' }, f.message),
    f.contact ? el('div', { class: 'meta' }, 'Répondre : ', el('a', { href: `mailto:${f.contact}?subject=${encodeURIComponent('Votre message à Parkoala')}` }, f.contact)) : null,
    el(
      'div',
      { class: 'actions' },
      el('button', { onclick: () => act('feedbackDone', null, f.done ? 'Message remis en « à lire ».' : 'Message marqué comme traité.', { id: f.id }).then(loadFeedback) }, f.done ? 'Remettre à lire' : 'Traité'),
      el('button', { class: 'danger', onclick: () => confirm('Supprimer ce message ?') && act('feedbackDelete', null, 'Message supprimé.', { id: f.id }).then(loadFeedback) }, 'Supprimer'),
    ),
  );
}

async function loadFeedback() {
  try {
    const out = await call('feedback');
    const fresh = out.feedback.filter((f) => !f.done).length;
    $('feedback').replaceChildren(
      el('p', { class: 'meta' }, out.feedback.length ? `${plural(out.feedback.length, 'message', 'messages')}, dont ${plural(fresh, 'à lire', 'à lire')}.` : 'Aucun message pour le moment.'),
      el('ul', { class: 'members' }, out.feedback.map(feedbackItem)),
    );
  } catch (e) {
    say(e.message);
  }
}

async function loadMembers() {
  if ($('members').hidden) return;
  try {
    const out = await call('members');
    $('members').replaceChildren(
      el('p', { class: 'meta' }, `${out.members.length} compte${out.members.length > 1 ? 's' : ''}, du plus récent au plus ancien.`),
      el('ul', { class: 'members' }, out.members.map(memberRow)),
    );
  } catch (e) {
    say(e.message);
  }
}

$('show-members').addEventListener('click', () => {
  $('members').hidden = !$('members').hidden;
  $('show-members').textContent = $('members').hidden ? 'Afficher tous les membres' : 'Masquer la liste des membres';
  loadMembers();
});

async function load() {
  const out = await call('list');
  const s = out.stats;
  $('stats').replaceChildren(
    el('span', {}, plural(s.members, 'membre', 'membres')),
    el('span', {}, plural(s.installs, 'installation', 'installations')),
    el('span', {}, plural(s.exchanges, 'place transmise', 'places transmises')),
    el('span', {}, s.rating != null ? `note moyenne ${String(s.rating).replace('.', ',')}/5 (${s.ratings} avis)` : 'aucune note'),
    el('span', {}, `${s.likes} « j'aime » sur ${s.votes} avis`),
    el('span', {}, plural(out.feedbackNew || 0, 'commentaire à lire', 'commentaires à lire')),
  );
  if (!$('feedback-block').hidden) loadFeedback();
  $('list').replaceChildren(...(out.users.length ? out.users.map(userCard) : [el('p', {}, 'Aucun compte signalé pour le moment.')]));
}

$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  sessionStorage.setItem(KEY, $('code').value.trim());
  say('Chargement…');
  try {
    await load();
    say('');
    $('login').hidden = true;
    $('members-block').hidden = false;
    $('feedback-block').hidden = false;
    loadFeedback();
  } catch (err) {
    sessionStorage.removeItem(KEY);
    say(err.message);
  }
});

if (sessionStorage.getItem(KEY)) {
  load()
    .then(() => {
      $('login').hidden = true;
      $('members-block').hidden = false;
      $('feedback-block').hidden = false;
      loadFeedback();
    })
    .catch((err) => say(err.message));
}
