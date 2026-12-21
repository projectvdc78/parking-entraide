// Cloudflare Pages : l'API (/api/*) et /ads.txt, avec le même code que partout ailleurs
// (server/handler.js). Les données sont dans Cloudflare D1, reliée au projet sous le nom « DB ».
//
// Réglages du projet Cloudflare (Settings > Variables and Secrets), tous facultatifs :
//   ADMIN_CODE        code de la page de modération /admin.html (12 caractères au moins)
//   GOOGLE_CLIENT_ID  remplace l'ID client Google de public/config.js
//   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY  clés des notifications (sinon créées et gardées dans D1)
//   ALLOWED_ORIGIN    origine autorisée à appeler l'API (« * » par défaut, utile à l'appli iPhone)
import { createApi } from './handler.js';
import { d1Store } from './d1-store.js';
import CONFIG from '../public/config.js';

let api = null;

/** La base D1 reliée au projet : « DB » de préférence, sinon la première trouvée (nom mal tapé…). */
const findDatabase = (env) => env.DB || Object.values(env || {}).find((v) => v && typeof v.prepare === 'function' && typeof v.batch === 'function') || null;

export async function handleRequest(context) {
  const { request, env } = context;
  const db = findDatabase(env);
  if (!db) {
    return new Response(
      JSON.stringify({ error: { code: 'no_database', message: 'Base de données non reliée : dans Cloudflare, ajoutez la liaison D1 nommée « DB » (Settings > Bindings), puis redéployez.' } }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' } },
    );
  }
  api ||= createApi({
    store: d1Store(db),
    allowOrigin: env.ALLOWED_ORIGIN || '*',
    adminCode: env.ADMIN_CODE || '',
    google: { clientId: env.GOOGLE_CLIENT_ID || CONFIG.googleClientId || '' },
    adsense: CONFIG.adsense,
    // identité de l'expéditeur des notifications auprès d'Apple / Google : l'adresse du site
    push: { subject: env.PUBLIC_URL || new URL(request.url).origin, env },
  });
  // waitUntil : les notifications partent juste après la réponse, sans faire attendre le conducteur
  return api(request, { waitUntil: (p) => context.waitUntil(p) });
}
