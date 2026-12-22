// Cloudflare Workers (avec fichiers statiques) : les pages de public/ sont servies directement
// par Cloudflare, sans passer par ce code ; seule l'API (/api/...) arrive ici.
// Même API que partout ailleurs (server/cloudflare.js → server/handler.js).
import { handleRequest } from './cloudflare.js';
// le Durable Object qui garde les données (déclaré dans wrangler.jsonc)
export { ParklibState } from './durable.js';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return handleRequest({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
    }
    // adresses exactes (comme sur les autres hébergeurs) : un dossier sert son index.html
    if (pathname.endsWith('/')) {
      const url = new URL(request.url);
      url.pathname = `${pathname}index.html`;
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
