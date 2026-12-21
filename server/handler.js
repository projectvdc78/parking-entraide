// API en ligne de Parklib (mode « vrais utilisateurs »).
//
// Ce module ne dépend que des standards Web (Request / Response / crypto) : il tourne
// tel quel dans une fonction Netlify et dans le serveur de développement local.
//
// Principe :
//   - tout l'état partagé (utilisateurs, annonces, réservations…) est un seul document
//     JSON, modifié par le moteur (public/js/core/engine.js) ;
//   - l'écriture est « optimiste » : on relit / recalcule / réécrit si quelqu'un d'autre
//     a écrit entre-temps (ETag), ce qui évite toute incohérence ;
//   - les positions GPS en direct sont stockées à part (une clé par utilisateur), seulement
//     pendant une réservation, et effacées dès qu'elle se termine (§19).
//
// Routes :
//   GET  /ads.txt                            -> ligne AdSense (si un identifiant éditeur est configuré)
//   GET  /api/health                         -> { ok: true, demo }  (demo : un code démo est configuré)
//   POST /api/demo { code }                  -> { ok: true } si le code démo est bon, sinon 403
//   POST /api/register { pseudo }            -> { token, view }   (compte lié à ce téléphone)
//   POST /api/login { credential, pseudo?, link? } -> connexion Google :
//        { token, view } si le compte existe (ou vient d'être créé avec pseudo),
//        { needPseudo: true, suggestion } pour un nouveau compte sans pseudo,
//        link: true (+ jeton actuel) lie Google au compte de ce téléphone.
//   POST /api/rpc { action, payload, position, hidden } (Authorization: Bearer <token>) -> { view, result, error }
//        hidden : l'appli de l'auteur est en arrière-plan (il reçoit alors aussi les notifications push)
//   GET  /api/push                           -> { publicKey } : clé pour s'abonner aux notifications push
//   GET  /api/stats                          -> chiffres publics (membres, installations, échanges, notes, avis)
//        pour le site de présentation ; totaux seulement, lisibles depuis n'importe quel site
//   POST /api/admin { code, op, userId?, days? } -> modération (page admin.html), si ADMIN_CODE est défini

import { createState, dispatch, tick, buildView, updatePosition, registerUser, EngineError, dropPushEndpoints, publicStats, moderate } from '../public/js/core/engine.js';
import { verifyGoogleIdToken, googleKeys, GoogleAuthError } from './google.js';
import { loadVapidKeys, collectPushes, deliverPushes } from './push.js';

const MAX_BODY = 20000;
const MAX_USERS = 20000;
const MAX_DEVICES = 10; // nombre de téléphones connectés en même temps à un même compte

const enc = new TextEncoder();
async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomSecret() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * @param {object} o
 * @param {object} o.store  { getState, setState, getPositions, setPosition, deletePosition }
 * @param {() => number} [o.clock]
 * @param {string} [o.allowOrigin]  origine autorisée (CORS), « * » par défaut
 * @param {string} [o.demoCode]  code d'accès au mode démo (variable DEMO_CODE) ; vide = démo désactivée
 * @param {number} [o.demoFailDelayMs]  pause après un mauvais code (freine les essais en série)
 * @param {object} [o.google]  connexion Google : { clientId, getKey? } (getKey : clés publiques, pour les tests)
 * @param {object} [o.push]  notifications push : { subject, env?, fetchImpl? } (subject : adresse https du site)
 * @param {string} [o.adminCode]  code de la page de modération (variable ADMIN_CODE, 12 caractères au moins) ; vide = désactivée
 */
/** Ligne ads.txt d'AdSense à partir de l'identifiant éditeur (« ca-pub-123… » ou « pub-123… »). */
export function adsTxt(client) {
  const m = /^(?:ca-)?(pub-\d{10,20})$/.exec(String(client || '').trim());
  return m ? `google.com, ${m[1]}, DIRECT, f08c47fec0942fa0\n` : null;
}

export function createApi({ store, clock = () => Date.now(), allowOrigin = '*', maxRetries = 10, demoCode = '', demoFailDelayMs = 800, google = null, adsense = null, push = null, adminCode = '' } = {}) {
  const adminCodeHash = String(adminCode || '').trim().length >= 12 ? sha256(String(adminCode).trim()) : null;
  // Notifications push : seulement si le stockage sait garder les clés (toujours vrai en production)
  const pushOn = !!(push && store.getMeta && store.setMetaIfNew);
  const pushSubject = push?.subject || 'https://parklib.netlify.app';
  let vapidPromise = null;
  const vapidKeys = () => {
    vapidPromise ||= loadVapidKeys(store, push?.env || {}).catch((e) => {
      vapidPromise = null;
      throw e;
    });
    return vapidPromise;
  };
  /** Envoi des notifications après la requête, puis oubli des téléphones désabonnés. */
  async function sendPushes(pushes) {
    if (!pushOn || !pushes?.length) return;
    try {
      const { gone } = await deliverPushes(pushes, { vapid: await vapidKeys(), subject: pushSubject, fetchImpl: push.fetchImpl });
      if (gone.length) {
        await transact(async (state) => {
          dropPushEndpoints(state, gone);
          return {};
        });
      }
    } catch (e) {
      console.warn('[push]', e.message);
    }
  }
  const adsTxtBody = adsTxt(adsense?.client);
  const googleClientId = google?.clientId || null;
  const googleGetKey = googleClientId ? google.getKey || googleKeys() : null;
  const demoCodeHash = demoCode ? sha256(String(demoCode).trim()) : null;
  const cors = {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
  const json = (status, body) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
    });

  /** Boucle lecture -> calcul -> écriture conditionnelle. */
  async function transact(work) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const cur = await store.getState();
      const state = cur ? cur.data : createState(clock());
      const etag = cur ? cur.etag : null;
      delete state.positions;
      const before = cur ? JSON.stringify(state) : null;
      const sharingBefore = { ...(state.sharing || {}) };
      state.positions = await store.getPositions(Object.keys(state.sharing || {}));

      const out = await work(state);

      const sharingAfter = state.sharing || {};
      const positions = state.positions;
      delete state.positions;
      const after = JSON.stringify(state);
      if (after !== before) {
        const ok = await store.setState(state, etag);
        if (!ok) {
          await sleep(15 + Math.random() * 40 * (attempt + 1));
          continue;
        }
      }
      // Positions en direct : uniquement pendant une réservation (§18, §19)
      const tasks = [];
      if (out.uid && out.position && sharingAfter[out.uid] && positions[out.uid]) {
        tasks.push(store.setPosition(out.uid, positions[out.uid]));
      }
      for (const id of Object.keys(sharingBefore)) if (!sharingAfter[id]) tasks.push(store.deletePosition(id));
      await Promise.all(tasks);
      return out;
    }
    throw new HttpError(503, 'busy', 'Serveur très sollicité, réessayez.');
  }

  async function readBody(request) {
    const text = await request.text();
    if (text.length > MAX_BODY) throw new HttpError(413, 'too_large', 'Requête trop volumineuse.');
    try {
      return text ? JSON.parse(text) : {};
    } catch {
      throw new HttpError(400, 'bad_json', 'JSON invalide.');
    }
  }

  async function authenticate(state, request, { optional = false } = {}) {
    const h = request.headers.get('authorization') || '';
    const m = /^Bearer\s+([A-Za-z0-9]+)\.([A-Za-z0-9_-]{16,})$/.exec(h);
    if (!m) {
      if (optional) return null;
      throw new HttpError(401, 'auth', 'Session absente ou invalide.');
    }
    const [, uid, secret] = m;
    const u = state.users[uid];
    const hash = await sha256(secret);
    // un jeton par téléphone : celui de l'inscription (secretHash) et ceux des connexions Google
    const known = u && !u.bot && [u.secretHash, ...(u.tokenHashes || [])].some((x) => safeEqual(x || '', hash));
    if (!known) {
      if (optional) return null;
      throw new HttpError(401, 'auth', 'Compte introuvable sur ce serveur. Créez un nouveau profil.');
    }
    return uid;
  }

  function addDevice(u, hash) {
    u.tokenHashes = [...(u.tokenHashes || []), hash].slice(-MAX_DEVICES);
  }

  /** Connexion avec Google (le jeton d'identité est vérifié avant toute écriture). */
  async function login(request) {
    const body = await readBody(request);
    let g;
    try {
      g = await verifyGoogleIdToken(body.credential, { clientId: googleClientId, getKey: googleGetKey, now: clock() });
    } catch (e) {
      if (e instanceof GoogleAuthError) throw new HttpError(e.code === 'google_unavailable' ? 503 : 401, e.code, e.message);
      throw e;
    }
    const secret = randomSecret();
    const hash = await sha256(secret);
    return transact(async (state) => {
      const now = clock();
      const seqBefore = state.noteSeq || 0;
      const current = await authenticate(state, request, { optional: true });
      const owner = Object.values(state.users).find((u) => u.googleSub === g.sub && !u.bot);
      if (owner) {
        if (body.link && current && current !== owner.id) {
          throw new HttpError(409, 'google_used', 'Ce compte Google est déjà lié à un autre profil. Déconnectez-vous puis reconnectez-vous avec Google pour le retrouver.');
        }
        addDevice(owner, hash);
        owner.lastSeenAt = now;
        tick(state, now);
        return { uid: owner.id, token: `${owner.id}.${secret}`, view: buildView(state, owner.id, now), pushes: collectPushes(state, seqBefore, owner.id) };
      }
      if (body.link && current) {
        // le profil de ce téléphone (points, véhicules…) est rattaché au compte Google
        const u = state.users[current];
        u.googleSub = g.sub;
        addDevice(u, hash);
        tick(state, now);
        return { uid: current, token: `${current}.${secret}`, view: buildView(state, current, now), linked: true };
      }
      if (typeof body.pseudo !== 'string' || !body.pseudo.trim()) {
        return { needPseudo: true, suggestion: (g.givenName || '').slice(0, 24) };
      }
      if (Object.keys(state.users).length >= MAX_USERS) throw new HttpError(503, 'full', 'Nombre maximal de comptes atteint.');
      let uid;
      try {
        uid = registerUser(state, { pseudo: body.pseudo }, now);
      } catch (e) {
        if (e instanceof EngineError) throw new HttpError(400, e.code, e.message);
        throw e;
      }
      const u = state.users[uid];
      u.googleSub = g.sub;
      u.lastSeenAt = now;
      addDevice(u, hash);
      tick(state, now);
      return { uid, token: `${uid}.${secret}`, view: buildView(state, uid, now) };
    });
  }

  async function register(request) {
    const body = await readBody(request);
    const secret = randomSecret();
    const hash = await sha256(secret);
    return transact(async (state) => {
      if (Object.keys(state.users).length >= MAX_USERS) throw new HttpError(503, 'full', 'Nombre maximal de comptes atteint.');
      const now = clock();
      let uid;
      try {
        uid = registerUser(state, { pseudo: body.pseudo }, now);
      } catch (e) {
        if (e instanceof EngineError) throw new HttpError(400, e.code, e.message);
        throw e;
      }
      state.users[uid].secretHash = hash;
      state.users[uid].lastSeenAt = now;
      tick(state, now);
      return { uid, token: `${uid}.${secret}`, view: buildView(state, uid, now) };
    });
  }

  async function rpc(request) {
    const body = await readBody(request);
    const action = typeof body.action === 'string' ? body.action : 'sync';
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
    const position = body.position && typeof body.position === 'object' ? body.position : null;
    return transact(async (state) => {
      const uid = await authenticate(state, request);
      const now = clock();
      const seqBefore = state.noteSeq || 0;
      const u = state.users[uid];
      if (!u.lastSeenAt || now - u.lastSeenAt > 3600000) u.lastSeenAt = now;
      if (position) updatePosition(state, uid, position, now);
      tick(state, now);
      const snapshot = JSON.stringify(state);
      let result = null;
      let error = null;
      try {
        result = dispatch(state, uid, action, payload, now) ?? null;
      } catch (e) {
        if (!(e instanceof EngineError)) throw e;
        error = { code: e.code, message: e.message };
        const restored = JSON.parse(snapshot);
        for (const k of Object.keys(state)) delete state[k];
        Object.assign(state, restored);
      }
      // notifications push pour les autres conducteurs concernés (proposition, demande, arrivée…)
      const pushes = collectPushes(state, seqBefore, uid, body.hidden === true);
      return { uid, position, view: buildView(state, uid, now), result, error, pushes };
    });
  }

  /** Les notifications partent après la réponse quand la plateforme le permet (Netlify : waitUntil). */
  async function afterResponse(pushes, waitUntil) {
    if (!pushes?.length || !pushOn) return;
    const p = sendPushes(pushes);
    if (waitUntil) waitUntil(p);
    else await p;
  }

  return async function handle(request, { waitUntil = null } = {}) {
    const url = new URL(request.url);
    const route = (/\/api\/([a-z]+)\/?$/.exec(url.pathname) || [])[1];
    if (url.pathname === '/ads.txt') {
      return new Response(adsTxtBody || '# Aucun identifiant AdSense configuré (public/config.js > adsense.client)\n', {
        status: adsTxtBody ? 200 : 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (route === 'health' && request.method === 'GET') {
        // google : l'ID client OAuth (public) pour afficher le bouton « Continuer avec Google »
        return json(200, { ok: true, mode: 'online', demo: !!demoCodeHash, google: googleClientId, time: clock() });
      }
      if (route === 'login' && request.method === 'POST') {
        const out = await login(request);
        if (out.needPseudo) return json(200, { needPseudo: true, suggestion: out.suggestion });
        await afterResponse(out.pushes, waitUntil);
        return json(200, { token: out.token, view: out.view, linked: !!out.linked });
      }
      if (route === 'demo' && request.method === 'POST') {
        // Le mode démo tourne entièrement dans le navigateur (aucune donnée du serveur) :
        // le code sert seulement à le réserver aux testeurs, pas à protéger des données.
        if (!demoCodeHash) throw new HttpError(404, 'demo_off', 'Le mode démo est désactivé.');
        const body = await readBody(request);
        const code = typeof body.code === 'string' ? body.code.trim().slice(0, 200) : '';
        if (!code || !safeEqual(await sha256(code), await demoCodeHash)) {
          await sleep(demoFailDelayMs);
          throw new HttpError(403, 'bad_code', 'Code incorrect.');
        }
        return json(200, { ok: true });
      }
      if (route === 'register' && request.method === 'POST') {
        const out = await register(request);
        return json(200, { token: out.token, view: out.view });
      }
      if (route === 'rpc' && request.method === 'POST') {
        const out = await rpc(request);
        await afterResponse(out.pushes, waitUntil);
        return json(200, { view: out.view, result: out.result, error: out.error });
      }
      if (route === 'stats' && request.method === 'GET') {
        const cur = await store.getState();
        const stats = cur ? publicStats(cur.data, clock()) : publicStats(createState(clock()), clock());
        return new Response(JSON.stringify(stats), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' },
        });
      }
      if (route === 'admin' && request.method === 'POST') {
        if (!adminCodeHash) throw new HttpError(404, 'admin_off', 'Modération désactivée : définissez ADMIN_CODE (12 caractères au moins) sur le serveur.');
        const body = await readBody(request);
        const code = typeof body.code === 'string' ? body.code.trim().slice(0, 200) : '';
        if (!code || !safeEqual(await sha256(code), await adminCodeHash)) {
          await sleep(demoFailDelayMs);
          throw new HttpError(403, 'bad_code', 'Code incorrect.');
        }
        const op = typeof body.op === 'string' ? body.op : 'list';
        const out = await transact(async (state) => {
          try {
            return { result: moderate(state, op, { userId: body.userId, days: body.days }, clock()) };
          } catch (e) {
            if (e instanceof EngineError) throw new HttpError(400, e.code, e.message);
            throw e;
          }
        });
        return json(200, out.result);
      }
      if (route === 'push' && request.method === 'GET') {
        if (!pushOn) throw new HttpError(404, 'push_off', 'Notifications indisponibles sur ce serveur.');
        const { publicKey } = await vapidKeys();
        return json(200, { publicKey });
      }
      return json(404, { error: { code: 'not_found', message: 'Route inconnue.' } });
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: { code: e.code, message: e.message } });
      console.error('[parklib] erreur interne', e);
      return json(500, { error: { code: 'internal', message: 'Erreur interne du serveur.' } });
    }
  };
}
