// Cloudflare Durable Object « ParklibState » : une seule instance pour toute l'appli, qui garde
// l'état en mémoire et traite les requêtes de l'API l'une après l'autre (voir live-store.js).
// Ses données sont dans son propre stockage (base SQLite incluse, offre gratuite comprise).
// Au tout premier démarrage, il reprend les données de l'ancienne base D1 « parklib ».
import { createApi } from './handler.js';
import { d1Store } from './d1-store.js';
import { liveStore, durableObjectBacking } from './live-store.js';
import CONFIG from '../public/config.js';

/** La base D1 reliée au projet : « DB » de préférence, sinon la première trouvée (nom mal tapé…). */
export const findDatabase = (env) => {
  // essai d'une branche (wrangler.jsonc > previews) : jamais les vrais comptes, même si Cloudflare relie la base
  if (env?.PREVIEW) return null;
  return env?.DB || Object.values(env || {}).find((v) => v && typeof v.prepare === 'function' && typeof v.batch === 'function') || null;
};

/** Réglages communs (Settings > Variables and Secrets du Worker). */
export function apiOptions(env, request, store) {
  return {
    store,
    allowOrigin: env.ALLOWED_ORIGIN || '*',
    adminCode: env.ADMIN_CODE || '',
    google: { clientId: env.GOOGLE_CLIENT_ID || CONFIG.googleClientId || '' },
    // identité de l'expéditeur des notifications auprès d'Apple / Google : l'adresse du site
    push: { subject: env.PUBLIC_URL || new URL(request.url).origin, env },
  };
}

export class ParklibState {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.api = null;
    const db = findDatabase(env);
    this.store = liveStore(durableObjectBacking(ctx.storage), {
      // reprise unique de l'ancienne base D1 (état + clés des notifications)
      importFrom: db
        ? async () => {
            const old = d1Store(db);
            const cur = await old.getState();
            const vapid = await old.getMeta('vapid');
            return { data: cur?.data || null, metas: vapid ? { vapid } : {} };
          }
        : null,
    });
  }

  async fetch(request) {
    this.api ||= createApi(apiOptions(this.env, request, this.store));
    return this.api(request, { waitUntil: (p) => this.ctx.waitUntil(p) });
  }
}
