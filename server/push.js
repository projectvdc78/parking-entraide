// Notifications « push » : prévenir un conducteur même quand l'appli est fermée
// (proposition de place, demande pour votre place, arrivée, annulation…).
//
// Standard Web Push (Chrome, Firefox, Edge, Safari ; sur iPhone : appli ajoutée à l'écran d'accueil).
// Les clés VAPID (qui signent nos envois) sont créées automatiquement au premier besoin et gardées
// dans le stockage du serveur : rien à configurer. On peut aussi les fixer avec les variables
// VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.
import { generateVAPIDKeys, generateRequestDetails } from 'web-push';

const VAPID_KEY = 'vapid';
const SEND_TIMEOUT_MS = 6000;
const MAX_PER_USER = 3; // notifications envoyées au plus par requête et par personne

/** Clés VAPID : variables d'environnement, sinon stockage du serveur (créées une seule fois). */
export async function loadVapidKeys(store, env = {}) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  const saved = await store.getMeta(VAPID_KEY);
  if (saved?.publicKey && saved?.privateKey) return saved;
  const fresh = generateVAPIDKeys();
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
  for (const [uid, box] of Object.entries(state.inbox || {})) {
    if (uid === actorId && !actorHidden) continue; // l'appli est à l'écran : le message s'y affiche déjà
    const subs = state.users[uid]?.pushSubs;
    if (!subs?.length) continue;
    const fresh = box.filter((n) => n.id > seqBefore).slice(-MAX_PER_USER);
    for (const n of fresh) {
      const payload = notificationPayload(n);
      for (const sub of subs) out.push({ uid, sub, payload });
    }
  }
  return out;
}

const TITLES = {
  proposal: 'Une place va se libérer pour vous',
  request: 'Un conducteur veut votre place',
  arrived: 'Votre conducteur arrive',
  late_prompt: 'Votre conducteur est en retard',
  ready: 'La place va se libérer',
  confirm: 'Transmission de la place',
  cancelled: 'Réservation annulée',
  reassigned: 'Place réattribuée',
  expired: 'Réservation expirée',
  transmitted: 'Place transmise',
  thanks: 'Merci !',
  referral: 'Parrainage',
};

export function notificationPayload(n) {
  return {
    title: TITLES[n.kind] || 'Parklib',
    body: n.text,
    tag: `pe-${n.id}`,
    kind: n.kind,
    level: n.level,
    urgent: n.level === 'alert',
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
      const details = generateRequestDetails({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), {
        vapidDetails: { subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
        TTL: payload.urgent ? 120 : 900,
        urgency: payload.urgent ? 'high' : 'normal',
      });
      const headers = { ...details.headers };
      delete headers['Content-Length'];
      for (const k of Object.keys(headers)) headers[k] = String(headers[k]);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), SEND_TIMEOUT_MS);
      try {
        const res = await fetchImpl(details.endpoint, { method: 'POST', headers, body: details.body, signal: ctrl.signal });
        if (res.status === 404 || res.status === 410) gone.push({ uid, endpoint: sub.endpoint });
        else if (res.ok) sent++;
        else console.warn('[push]', res.status, new URL(details.endpoint).host);
      } catch (e) {
        console.warn('[push] envoi impossible :', e.message);
      } finally {
        clearTimeout(t);
      }
    }),
  );
  return { sent, gone };
}
