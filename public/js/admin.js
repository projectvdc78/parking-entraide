// Page de modération : liste des comptes signalés, suspension, levée de suspension.
// Le code est vérifié par le serveur (variable ADMIN_CODE) ; il reste dans cet onglet seulement.
import CONFIG from '../config.js';

const api = (CONFIG.apiBase || '/api').replace(/\/$/, '');
const $ = (id) => document.getElementById(id);
const KEY = 'pe-admin-code';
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

async function load() {
  const out = await call('list');
  const s = out.stats;
  $('stats').replaceChildren(
    el('span', {}, `${s.members} membres`),
    el('span', {}, `${s.installs} installations`),
    el('span', {}, `${s.exchanges} places transmises`),
    el('span', {}, s.rating != null ? `note moyenne ${String(s.rating).replace('.', ',')}/5 (${s.ratings} avis)` : 'aucune note'),
    el('span', {}, `${s.likes} « j'aime » sur ${s.votes} avis`),
  );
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
  } catch (err) {
    sessionStorage.removeItem(KEY);
    say(err.message);
  }
});

if (sessionStorage.getItem(KEY)) {
  load()
    .then(() => ($('login').hidden = true))
    .catch((err) => say(err.message));
}
