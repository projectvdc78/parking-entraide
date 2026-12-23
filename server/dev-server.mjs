// Serveur de développement : sert public/ et l'API (/api/*) avec le même code que Netlify.
//
//   npm run dev                 -> http://localhost:8888
//   npm run dev -- --static     -> pages seules, sans API (comme dans l'application iPhone)
//   npm run dev -- --memory     -> état en mémoire (effacé à l'arrêt), avec le stockage de Cloudflare
//                                  (Durable Object : seules les parties modifiées sont écrites, vérifiées à chaque fois)
//   PORT=3000 npm run dev
//   ADMIN_CODE=monCodeDe12+ npm run dev  -> page de modération /admin.html active
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { createApi } from './handler.js';
import { fileStore } from './stores.js';
import { liveStore, memoryBacking } from './live-store.js';
import CONFIG from '../public/config.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pub = join(root, 'public');
const args = process.argv.slice(2);
const port = Number(process.env.PORT || 8888);
const staticOnly = args.includes('--static');
const store = args.includes('--memory') ? liveStore(memoryBacking(), { verify: true }) : fileStore(join(root, '.data', 'dev-state.json'));
// Connexion Google : même ID client que le site. GOOGLE_TEST_JWKS_FILE (tests E2E uniquement) remplace
// les clés publiques de Google par des clés de test.
async function googleOptions() {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? CONFIG.googleClientId ?? '';
  if (!clientId || !process.env.GOOGLE_TEST_JWKS_FILE) return { clientId };
  const { keys } = JSON.parse(await readFile(process.env.GOOGLE_TEST_JWKS_FILE, 'utf8'));
  const map = new Map();
  for (const k of keys) map.set(k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
  return { clientId, getKey: async (kid) => map.get(kid) || null };
}
const api = staticOnly
  ? null
  : createApi({
      store,
      adminCode: process.env.ADMIN_CODE || '',
      google: await googleOptions(),
      // notifications push (les tests remplacent les services d'Apple / Google par un faux serveur local)
      push: { subject: 'https://parklib.netlify.app', env: process.env },
    });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

async function toRequest(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  return new Request(`http://${req.headers.host || 'localhost'}${req.url}`, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
  });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (!api) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('Pas d’API en mode statique');
      }
      const response = await api(await toRequest(req));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    let file = normalize(join(pub, decodeURIComponent(url.pathname)));
    if (!file.startsWith(pub)) {
      res.writeHead(403);
      return res.end();
    }
    let s = await stat(file).catch(() => null);
    if (s && s.isDirectory()) {
      file = join(file, 'index.html');
      s = await stat(file).catch(() => null);
    }
    if (!s) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Introuvable');
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch (e) {
    console.error(e);
    res.writeHead(500);
    res.end('Erreur');
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Parkavoo — http://localhost:${port}  (${staticOnly ? 'statique, sans API' : `API active, modération ${process.env.ADMIN_CODE ? 'active' : 'désactivée'}`})`);
  for (const list of Object.values(networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) console.log(`  sur le réseau local : http://${ni.address}:${port}`);
    }
  }
  console.log('  (la géolocalisation des téléphones exige HTTPS : utilisez Netlify pour tester sur mobile)');
});
