// Vérification d'une connexion « Continuer avec Google » (jeton d'identité Google, JWT RS256).
//
// Le navigateur obtient le jeton auprès de Google (Google Identity Services) et l'envoie au
// serveur. Ici on vérifie, sans dépendance externe (WebCrypto) :
//   - la signature, avec les clés publiques de Google (mises en cache) ;
//   - l'émetteur (accounts.google.com), le destinataire (notre ID client), l'expiration.
// On n'en garde que l'identifiant Google stable (« sub ») : ni nom, ni e-mail, ni photo.

const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const CLOCK_SKEW_S = 120;

export class GoogleAuthError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function b64urlBytes(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlJson(s) {
  return JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
}

/**
 * Fournisseur de clés publiques Google, avec cache (durée indiquée par Google, 1 h au minimum).
 * @param {object} [o]
 * @param {Function} [o.fetchImpl]
 * @param {string} [o.url]
 */
export function googleKeys({ fetchImpl = fetch, url = CERTS_URL } = {}) {
  let cache = null; // { keys: Map(kid -> CryptoKey), until }
  let pending = null;
  async function load() {
    const res = await fetchImpl(url);
    if (!res.ok) throw new GoogleAuthError('google_unavailable', 'Google est momentanément injoignable. Réessayez.');
    const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
    const { keys = [] } = await res.json();
    const map = new Map();
    for (const k of keys) {
      if (k.kty !== 'RSA' || !k.kid) continue;
      map.set(k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    }
    cache = { keys: map, until: Date.now() + Math.max(maxAge, 3600) * 1000 };
    return map;
  }
  return async function getKey(kid) {
    if (!cache || Date.now() > cache.until || !cache.keys.has(kid)) {
      // clé inconnue : Google a peut-être fait tourner ses clés -> on recharge (une seule requête à la fois)
      pending ||= load().finally(() => (pending = null));
      await pending;
    }
    return cache.keys.get(kid) || null;
  };
}

/**
 * Vérifie un jeton d'identité Google et renvoie { sub, emailVerified, givenName }.
 * @param {string} token
 * @param {object} o
 * @param {string} o.clientId  ID client OAuth de l'application
 * @param {(kid: string) => Promise<CryptoKey|null>} o.getKey
 * @param {number} [o.now]  ms
 */
export async function verifyGoogleIdToken(token, { clientId, getKey, now = Date.now() }) {
  if (!clientId) throw new GoogleAuthError('google_off', 'La connexion Google n’est pas configurée sur ce serveur.');
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || token.length > 4096) throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  let header;
  let payload;
  try {
    header = b64urlJson(parts[0]);
    payload = b64urlJson(parts[1]);
  } catch {
    throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  }
  if (header.alg !== 'RS256' || !header.kid) throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  const key = await getKey(header.kid);
  if (!key) throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64urlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  const t = Math.floor(now / 1000);
  if (!ISSUERS.has(payload.iss)) throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  if (payload.aud !== clientId) throw new GoogleAuthError('google_token', 'Connexion Google destinée à une autre application.');
  if (!(Number(payload.exp) > t - CLOCK_SKEW_S)) throw new GoogleAuthError('google_expired', 'Connexion Google expirée : recommencez.');
  if (payload.iat && Number(payload.iat) > t + CLOCK_SKEW_S) throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new GoogleAuthError('google_token', 'Connexion Google invalide.');
  return { sub: payload.sub, emailVerified: payload.email_verified === true, givenName: typeof payload.given_name === 'string' ? payload.given_name : null };
}
