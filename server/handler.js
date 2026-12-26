// API en ligne de Parkavoo (mode « vrais utilisateurs »).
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
//   GET  /api/health                         -> { ok: true, google }
//   POST /api/register { pseudo }            -> { token, view }   (compte lié à ce téléphone)
//   POST /api/login { credential, pseudo?, link? } -> connexion Google :
//        { token, view } si le compte existe (ou vient d'être créé avec pseudo),
//        { needPseudo: true, suggestion } pour un nouveau compte sans pseudo,
//        link: true (+ jeton actuel) lie Google au compte de ce téléphone.
//   POST /api/account { op, email, key, ... } -> compte par e-mail (key : clé tirée du mot de passe, voir core/account.js)
//        create { pseudo, terms }  -> { token, view } nouveau compte
//        open                      -> { token, view } connexion sur ce téléphone
//        attach (+ jeton actuel)   -> { view } ajoute (ou change) l'e-mail et le mot de passe du profil de ce téléphone
//        recover { code }          -> { token, view } nouveau mot de passe, avec un code donné par l'équipe (admin : resetCode)
//   POST /api/rpc { action, payload, position, hidden } (Authorization: Bearer <token>) -> { view, result, error }
//        hidden : l'appli de l'auteur est en arrière-plan (il reçoit alors aussi les notifications push)
//   GET  /api/push                           -> { publicKey } : clé pour s'abonner aux notifications push
//   GET  /api/stats                          -> chiffres publics (membres, installations, échanges, notes, avis)
//        pour le site de présentation ; totaux seulement, lisibles depuis n'importe quel site
//   POST /api/admin { code, op, userId?, days? } -> modération (page admin.html), si ADMIN_CODE est défini

import { createState, dispatch, tick, buildView, prepareView, updatePosition, registerUser, EngineError, dropPushEndpoints, publicStats, moderate, termsAccepted } from '../public/js/core/engine.js';
import { RULES } from '../public/js/core/rules.js';
import { verifyGoogleIdToken, googleKeys, GoogleAuthError } from './google.js';
import { normalizeEmail, isPasswordKey, cleanResetCode } from '../public/js/core/account.js';
import { createThrottle } from './throttle.js';
import { loadVapidKeys, collectPushes, deliverPushes } from './push.js';

const MAX_BODY = 20000;
const MAX_USERS = 12000; // l'état tient en mémoire (128 Mo au plus sur Cloudflare, ~6 Ko par compte très actif)
const MAX_DEVICES = 10; // nombre de téléphones connectés en même temps à un même compte
// Mots de passe ou codes faux, par quart d'heure. Limite basse pour une même connexion, plus haute pour
// l'ensemble : un inconnu ne peut pas bloquer facilement le compte de quelqu'un d'autre.
const TRIES_PER_PAIR = 10;
const TRIES_PER_EMAIL = 60;
const TRIES_PER_IP = 40;
const RESET_CODE_MS = 48 * 3600000;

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
/** Code de secours : 10 caractères sans ambiguïté (ni 0/O, ni 1/I/L). */
function randomCode() {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  while (s.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && s.length < 10) s += letters[b % 31];
  return s;
}

/** Limite du jour de l'offre gratuite de Cloudflare atteinte (stockage) : l'appli l'explique au lieu d'une erreur. */
export const isQuotaError = (e) => /free tier|exceeded allowed/i.test(String(e?.message || e));
export const quotaReply = (allowOrigin = '*') =>
  new Response(JSON.stringify({ error: { code: 'quota', message: "Trop de monde aujourd'hui. Réessayez demain." } }), {
    status: 429,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': allowOrigin },
  });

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
 * @param {number} [o.failDelayMs]  pause après un mauvais code de modération (freine les essais en série)
 * @param {object} [o.google]  connexion Google : { clientId, getKey? } (getKey : clés publiques, pour les tests)
 * @param {object} [o.push]  notifications push : { subject, env?, fetchImpl? } (subject : adresse https du site)
 * @param {string} [o.adminCode]  code de la page de modération (variable ADMIN_CODE, 12 caractères au moins) ; vide = désactivée
 */
const TERMS_REQUIRED_ACTIONS = new Set(['startSearch', 'announceDeparture', 'reportSpot', 'saveWatch', 'useReferral', 'sendFeedback']);

export function createApi({ store, clock = () => Date.now(), allowOrigin = '*', maxRetries = 10, failDelayMs = 800, google = null, push = null, adminCode = '' } = {}) {
  const adminCodeHash = String(adminCode || '').trim().length >= 12 ? sha256(String(adminCode).trim()) : null;
  // Notifications push : seulement si le stockage sait garder les clés (toujours vrai en production)
  const pushOn = !!(push && store.getMeta && store.setMetaIfNew);
  const pushSubject = push?.subject || 'https://app.parkavoo.com';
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
  const throttle = createThrottle();
  const googleClientId = google?.clientId || null;
  const googleGetKey = googleClientId ? google.getKey || googleKeys() : null;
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

  /**
   * Une transaction : work(state, tx) modifie l'état ; tx.savepoint() / tx.rollback(sp) annulent une
   * partie du travail (action refusée par le moteur).
   * - stockage « live » (Cloudflare Durable Object) : état en mémoire, seules les parties modifiées sont écrites ;
   * - autres stockages : lecture -> calcul -> écriture conditionnelle de tout l'état, recommencée en cas de conflit.
   */
  async function transact(work) {
    if (store.transaction) {
      return store.transaction(async (state, tx) => {
        const raw = tx.raw;
        const sharingBefore = { ...(raw.sharing || {}) };
        raw.positions = await store.getPositions(Object.keys(raw.sharing || {}));
        let out;
        let positions = {};
        try {
          out = await work(state, tx);
        } finally {
          positions = raw.positions || {};
          delete raw.positions;
        }
        await savePositions(out, sharingBefore, raw.sharing || {}, positions);
        return out;
      });
    }
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const cur = await store.getState();
      const state = cur ? cur.data : createState(clock());
      const etag = cur ? cur.etag : null;
      delete state.positions;
      const before = cur ? JSON.stringify(state) : null;
      const sharingBefore = { ...(state.sharing || {}) };
      state.positions = await store.getPositions(Object.keys(state.sharing || {}));

      const tx = {
        raw: state,
        savepoint: () => JSON.stringify(state),
        rollback(snapshot) {
          const restored = JSON.parse(snapshot);
          for (const k of Object.keys(state)) delete state[k];
          Object.assign(state, restored);
        },
      };
      const out = await work(state, tx);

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
      await savePositions(out, sharingBefore, sharingAfter, positions);
      return out;
    }
    throw new HttpError(503, 'busy', 'Serveur très sollicité, réessayez.');
  }

  /** Positions en direct : uniquement pendant une réservation (§18, §19), gardées à part de l'état. */
  async function savePositions(out, sharingBefore, sharingAfter, positions) {
    const tasks = [];
    if (out?.uid && out.position && sharingAfter[out.uid] && positions[out.uid]) {
      tasks.push(store.setPosition(out.uid, positions[out.uid]));
    }
    for (const id of Object.keys(sharingBefore)) if (!sharingAfter[id]) tasks.push(store.deletePosition(id));
    await Promise.all(tasks);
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

  /** Ce que voit un utilisateur : lecture seule, faite sur l'état réel (sans suivi des modifications). */
  function viewOf(state, tx, uid, now) {
    prepareView(state, uid);
    return buildView(tx.raw, uid, now);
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
    return transact(async (state, tx) => {
      const now = clock();
      const seqBefore = state.noteSeq || 0;
      const current = await authenticate(state, request, { optional: true });
      // recherche sur l'état réel (lecture seule, rapide), puis accès suivi pour les modifications
      const found = Object.values(tx.raw.users).find((u) => u.googleSub === g.sub && !u.bot);
      const owner = found && state.users[found.id];
      if (owner) {
        if (body.link && current && current !== owner.id) {
          throw new HttpError(409, 'google_used', 'Ce compte Google est déjà lié à un autre profil. Déconnectez-vous puis reconnectez-vous avec Google pour le retrouver.');
        }
        addDevice(owner, hash);
        owner.lastSeenAt = now;
        tick(state, now);
        return { uid: owner.id, token: `${owner.id}.${secret}`, view: viewOf(state, tx, owner.id, now), pushes: collectPushes(tx.raw, seqBefore, owner.id) };
      }
      if (body.link && current) {
        // le profil de ce téléphone (points, véhicules…) est rattaché au compte Google
        const u = state.users[current];
        u.googleSub = g.sub;
        addDevice(u, hash);
        tick(state, now);
        return { uid: current, token: `${current}.${secret}`, view: viewOf(state, tx, current, now), linked: true };
      }
      if (typeof body.pseudo !== 'string' || !body.pseudo.trim()) {
        return { needPseudo: true, suggestion: (g.givenName || '').slice(0, 24) };
      }
      requireTerms(body);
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
      u.termsVersion = RULES.termsVersion;
      u.termsAt = now;
      addDevice(u, hash);
      tick(state, now);
      return { uid, token: `${uid}.${secret}`, view: viewOf(state, tx, uid, now) };
    });
  }

  const findByEmail = (users, email) => Object.values(users).find((u) => u.email === email && !u.bot);

  async function setPassword(u, email, key) {
    const salt = randomSecret();
    u.email = email;
    u.pass = { salt, hash: await sha256(`${salt}:${key}`) };
    delete u.reset;
  }

  /** Compte par e-mail et mot de passe : création, connexion, ajout à un profil existant, récupération. */
  async function account(request) {
    const body = await readBody(request);
    const { op } = body;
    if (!['create', 'open', 'attach', 'recover'].includes(op)) throw new HttpError(400, 'bad_op', 'Demande inconnue.');
    const email = normalizeEmail(body.email);
    if (!email) throw new HttpError(400, 'email_invalid', 'Adresse e-mail incorrecte.');
    if (!isPasswordKey(body.key)) throw new HttpError(400, 'password_invalid', 'Mot de passe incorrect.');
    if (op === 'create') requireTerms(body);
    const ip = `ip:${request.headers.get('cf-connecting-ip') || '-'}`;
    const mail = `mail:${email}`;
    const pair = `${ip} ${mail}`;
    if (throttle.blocked(pair, TRIES_PER_PAIR, clock()) || throttle.blocked(mail, TRIES_PER_EMAIL, clock()) || throttle.blocked(ip, TRIES_PER_IP, clock())) {
      throw new HttpError(429, 'too_many_tries', "Trop d'essais. Réessayez dans un quart d'heure.");
    }
    const secret = randomSecret();
    const hash = await sha256(secret);
    try {
      const out = await transact(async (state, tx) => {
        const now = clock();
        const found = findByEmail(tx.raw.users, email);

        if (op === 'attach') {
          const uid = await authenticate(state, request);
          if (found && found.id !== uid) {
            throw new HttpError(409, 'email_used', 'Un autre profil utilise déjà cet e-mail. Déconnectez-vous, puis touchez « J’ai déjà un compte » pour le retrouver.');
          }
          const u = state.users[uid];
          const changed = !!u.pass;
          await setPassword(u, email, body.key);
          if (changed) {
            // mot de passe changé : seul ce téléphone reste connecté
            u.secretHash = null;
            u.tokenHashes = [await sha256(/\.([A-Za-z0-9_-]+)$/.exec(request.headers.get('authorization'))[1])];
          }
          return { uid, view: viewOf(state, tx, uid, now), changed };
        }

        if (op === 'create') {
          if (found) throw new HttpError(409, 'email_used', 'Un compte existe déjà avec cet e-mail : touchez « J’ai déjà un compte ».');
          if (Object.keys(state.users).length >= MAX_USERS) throw new HttpError(503, 'full', 'Nombre maximal de comptes atteint.');
          let uid;
          try {
            uid = registerUser(state, { pseudo: body.pseudo }, now);
          } catch (e) {
            if (e instanceof EngineError) throw new HttpError(400, e.code, e.message);
            throw e;
          }
          const u = state.users[uid];
          u.lastSeenAt = now;
          u.termsVersion = RULES.termsVersion;
          u.termsAt = now;
          await setPassword(u, email, body.key);
          addDevice(u, hash);
          tick(state, now);
          return { uid, token: `${uid}.${secret}`, view: viewOf(state, tx, uid, now) };
        }

        // open, recover : la réponse ne dit pas si l'e-mail existe
        const seqBefore = state.noteSeq || 0;
        const code = cleanResetCode(body.code);
        const good =
          op === 'open'
            ? safeEqual(await sha256(`${found?.pass?.salt || 'x'}:${body.key}`), found?.pass?.hash || '')
            : !!code && found?.reset?.until > now && safeEqual(await sha256(code), found.reset.hash);
        if (!good) {
          throw op === 'open'
            ? new HttpError(401, 'bad_login', 'E-mail ou mot de passe incorrect.')
            : new HttpError(401, 'bad_reset', 'Code incorrect ou dépassé. Demandez-en un nouveau.');
        }
        const u = state.users[found.id];
        if (op === 'recover') {
          await setPassword(u, email, body.key);
          u.secretHash = null;
          u.tokenHashes = [];
        }
        addDevice(u, hash);
        u.lastSeenAt = now;
        tick(state, now);
        return { uid: u.id, token: `${u.id}.${secret}`, view: viewOf(state, tx, u.id, now), pushes: collectPushes(tx.raw, seqBefore, u.id) };
      });
      if (op !== 'create') throttle.clear(pair);
      return out;
    } catch (e) {
      if (e instanceof HttpError && ['bad_login', 'bad_reset', 'email_used'].includes(e.code)) {
        throttle.hit(ip, clock());
        if (e.code !== 'email_used') for (const k of [pair, mail]) throttle.hit(k, clock());
        await sleep(failDelayMs / 2);
      }
      throw e;
    }
  }

  /** Mot de passe oublié : un code à usage unique, que l'équipe envoie à l'adresse du compte. */
  async function resetCode(rawEmail) {
    const email = normalizeEmail(rawEmail);
    const code = randomCode();
    const hash = await sha256(code);
    return transact(async (state, tx) => {
      const found = email && findByEmail(tx.raw.users, email);
      if (!found) throw new HttpError(404, 'email_unknown', 'Aucun compte avec cet e-mail.');
      const until = clock() + RESET_CODE_MS;
      state.users[found.id].reset = { hash, until };
      return { email, pseudo: found.pseudo, code: `${code.slice(0, 5)}-${code.slice(5)}`, until };
    });
  }

  /** Création de profil : les conditions d'utilisation en vigueur doivent avoir été acceptées. */
  function requireTerms(body) {
    if (body.terms !== RULES.termsVersion) {
      throw new HttpError(400, 'terms_required', "Cochez la case pour accepter les conditions d'utilisation.");
    }
  }

  async function register(request) {
    const body = await readBody(request);
    const secret = randomSecret();
    const hash = await sha256(secret);
    requireTerms(body);
    return transact(async (state, tx) => {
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
      state.users[uid].termsVersion = RULES.termsVersion;
      state.users[uid].termsAt = now;
      tick(state, now);
      return { uid, token: `${uid}.${secret}`, view: viewOf(state, tx, uid, now) };
    });
  }

  async function rpc(request) {
    const body = await readBody(request);
    const action = typeof body.action === 'string' ? body.action : 'sync';
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
    const position = body.position && typeof body.position === 'object' ? body.position : null;
    return transact(async (state, tx) => {
      const uid = await authenticate(state, request);
      const now = clock();
      const seqBefore = state.noteSeq || 0;
      const u = state.users[uid];
      if (!u.lastSeenAt || now - u.lastSeenAt > 3600000) u.lastSeenAt = now;
      if (position) updatePosition(state, uid, position, now);
      tick(state, now);
      const snapshot = tx.savepoint();
      let result = null;
      let error = null;
      try {
        // profil créé avant les conditions (ou version changée) : on ne lance rien de nouveau avant de les
        // accepter ; un échange déjà en cours se termine normalement (jamais bloquer quelqu'un au volant)
        if (!termsAccepted(u) && TERMS_REQUIRED_ACTIONS.has(action)) {
          throw new EngineError('terms_required', "Acceptez d'abord les conditions d'utilisation.");
        }
        result = dispatch(state, uid, action, payload, now) ?? null;
      } catch (e) {
        if (!(e instanceof EngineError)) throw e;
        error = { code: e.code, message: e.message };
        tx.rollback(snapshot);
      }
      // notifications push pour les autres conducteurs concernés (proposition, demande, arrivée…)
      const pushes = collectPushes(tx.raw, seqBefore, uid, body.hidden === true);
      return { uid, position, view: viewOf(state, tx, uid, now), result, error, pushes };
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
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (route === 'health' && request.method === 'GET') {
        // google : l'ID client OAuth (public) pour afficher le bouton « Continuer avec Google »
        return json(200, { ok: true, mode: 'online', google: googleClientId, time: clock() });
      }
      if (route === 'login' && request.method === 'POST') {
        const out = await login(request);
        if (out.needPseudo) return json(200, { needPseudo: true, suggestion: out.suggestion });
        await afterResponse(out.pushes, waitUntil);
        return json(200, { token: out.token, view: out.view, linked: !!out.linked });
      }
      if (route === 'account' && request.method === 'POST') {
        const out = await account(request);
        await afterResponse(out.pushes, waitUntil);
        return json(200, { token: out.token, view: out.view, changed: !!out.changed });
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
          await sleep(failDelayMs);
          throw new HttpError(403, 'bad_code', 'Code incorrect.');
        }
        const op = typeof body.op === 'string' ? body.op : 'list';
        if (op === 'resetCode') return json(200, await resetCode(body.email));
        const out = await transact(async (state) => {
          try {
            return { result: moderate(state, op, { userId: body.userId, days: body.days, id: body.id, verdict: body.verdict }, clock()) };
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
      if (isQuotaError(e)) return quotaReply(allowOrigin);
      console.error('[parkavoo] erreur interne', e);
      return json(500, { error: { code: 'internal', message: 'Erreur interne du serveur.' } });
    }
  };
}
