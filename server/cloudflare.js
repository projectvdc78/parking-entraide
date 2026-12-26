// Cloudflare : l'API (/api/*), avec le même code que partout ailleurs (server/handler.js).
//
// Où sont les données :
//   - normalement dans le Durable Object « ParklibState » (liaison PARKLIB, voir wrangler.jsonc) :
//     état en mémoire, seules les parties modifiées sont écrites (server/durable.js) ;
//   - sinon (liaison absente), dans la base D1 reliée sous le nom « DB », comme avant.
//
// Réglages du Worker (Settings > Variables and Secrets), tous facultatifs :
//   ADMIN_CODE        code de la page de modération /admin.html (12 caractères au moins)
//   GOOGLE_CLIENT_ID  remplace l'ID client Google de public/config.js
//   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY  clés des notifications (sinon créées et gardées sur le serveur)
//   ALLOWED_ORIGIN    origine autorisée à appeler l'API (« * » par défaut, utile à l'appli iPhone)
import { createApi, isQuotaError, quotaReply } from './handler.js';
import { d1Store } from './d1-store.js';
import { apiOptions, findDatabase } from './durable.js';

let api = null;

export async function handleRequest(context) {
  const { request, env } = context;
  // une seule instance (« main ») pour toute l'appli : toutes les requêtes vont au même endroit
  // (créée en Europe de l'Ouest si possible : réponses plus rapides pour les conducteurs)
  if (env?.PARKLIB) {
    try {
      return await env.PARKLIB.get(env.PARKLIB.idFromName('main'), { locationHint: 'weur' }).fetch(request);
    } catch (e) {
      if (isQuotaError(e)) return quotaReply(env.ALLOWED_ORIGIN || '*');
      throw e;
    }
  }
  const db = findDatabase(env);
  if (!db) {
    return new Response(
      JSON.stringify({ error: { code: 'no_database', message: 'Base de données non reliée : dans Cloudflare, ajoutez la liaison D1 nommée « DB » (Settings > Bindings), puis redéployez.' } }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' } },
    );
  }
  api ||= createApi(apiOptions(env, request, d1Store(db)));
  // waitUntil : les notifications partent juste après la réponse, sans faire attendre le conducteur
  return api(request, { waitUntil: (p) => context.waitUntil(p) });
}
