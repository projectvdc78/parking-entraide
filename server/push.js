// Notifications « push » : prévenir un conducteur même quand l'appli est fermée
// (proposition de place, demande pour votre place, arrivée, annulation…).
//
// Standard Web Push (Chrome, Firefox, Edge, Safari ; sur iPhone : appli ajoutée à l'écran d'accueil).
// Les clés VAPID (qui signent nos envois) sont créées automatiquement au premier besoin et gardées
// dans le stockage du serveur : rien à configurer. On peut aussi les fixer avec les variables
// VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.
import { generateVapidKeys, buildPushRequest } from './webpush.js';
import { translate } from '../public/js/core/i18n.js';

const VAPID_KEY = 'vapid';
const SEND_TIMEOUT_MS = 6000;
const MAX_PER_USER = 3; // notifications envoyées au plus par requête et par personne

/** Clés VAPID : variables d'environnement, sinon stockage du serveur (créées une seule fois). */
export async function loadVapidKeys(store, env = {}) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  const saved = await store.getMeta(VAPID_KEY);
  if (saved?.publicKey && saved?.privateKey) return saved;
  const fresh = await generateVapidKeys();
  // deux démarrages simultanés : un seul jeu de clés est gardé, l'autre relit celui-ci
  if (await store.setMetaIfNew(VAPID_KEY, fresh)) return fresh;
  return store.getMeta(VAPID_KEY);
}

/**
 * Notifications à envoyer après une requête : les nouveaux messages des autres conducteurs
 * (et ceux de l'auteur de la requête si son appli est en arrière-plan).
 * @returns {{ uid: string, sub: object, payload: object }[]}
 */
export function collectPushes(state, seqBefore, actorId, actorHidden = false) {
  const out = [];
  if ((state.noteSeq || 0) <= seqBefore) return out; // aucun nouveau message
  for (const [uid, box] of Object.entries(state.inbox || {})) {
    if (uid === actorId && !actorHidden) continue; // l'appli est à l'écran : le message s'y affiche déjà
    const subs = state.users[uid]?.pushSubs;
    if (!subs?.length) continue;
    const fresh = box.filter((n) => n.id > seqBefore).slice(-MAX_PER_USER);
    const lang = state.users[uid]?.settings?.lang || 'fr';
    for (const n of fresh) {
      const payload = notificationPayload(n, lang);
      for (const sub of subs) out.push({ uid, sub, payload });
    }
  }
  return out;
}

const TITLES = {
  proposal: 'Une place va se libérer pour vous',
  request: 'Un conducteur veut votre place',
  arrived: 'Votre conducteur arrive',
  message: 'Nouveau message',
  warning: 'Avertissement',
  late_prompt: 'Votre conducteur est en retard',
  ready: 'La place va se libérer',
  confirm: 'Transmission de la place',
  cancelled: 'Échange annulé',
  reassigned: 'Place réattribuée',
  expired: 'Échange expiré',
  transmitted: 'Place transmise',
  thanks: 'Merci !',
  referral: 'Parrainage',
  watch: 'Alerte : une place se libère',
};

export function notificationPayload(n, lang = 'fr') {
  return {
    title: translate(TITLES[n.kind] || 'Parkavoo', lang),
    body: translate(n.text, lang),
    tag: `pe-${n.id}`,
    kind: n.kind,
    level: n.level,
    urgent: n.level === 'alert' || n.kind === 'message', // « je suis dans les bouchons » doit arriver tout de suite
  };
}

/**
 * Envoie les notifications. Ne lève jamais d'erreur (une notification ratée ne doit pas faire
 * échouer l'action du conducteur). Renvoie les abonnements expirés à supprimer.
 */
export async function deliverPushes(pushes, { vapid, subject, fetchImpl = fetch } = {}) {
  if (!pushes.length || !vapid) return { sent: 0, gone: [] };
  const gone = [];
  let sent = 0;
  await Promise.allSettled(
    pushes.map(async ({ uid, sub, payload }) => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), SEND_TIMEOUT_MS);
      try {
        const details = await buildPushRequest(sub, JSON.stringify(payload), {
          vapid,
          subject,
          ttl: payload.urgent ? 120 : 900,
          urgency: payload.urgent ? 'high' : 'normal',
        });
        const res = await fetchImpl(details.endpoint, { method: 'POST', headers: details.headers, body: details.body, signal: ctrl.signal });
        if (res.status === 404 || res.status === 410) gone.push({ uid, endpoint: sub.endpoint });
        else if (res.ok) sent++;
        else console.warn('[push]', res.status, new URL(sub.endpoint).host);
      } catch (e) {
        console.warn('[push] envoi impossible :', e.message);
      } finally {
        clearTimeout(t);
      }
    }),
  );
  return { sent, gone };
}
