// Faux « Google » pour les tests : une paire de clés RSA de test qui signe des jetons d'identité
// au même format que Google (JWT RS256). Le serveur les vérifie avec la clé publique de test.

const enc = new TextEncoder();
const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const b64urlJson = (o) => b64url(enc.encode(JSON.stringify(o)));

export const TEST_CLIENT_ID = 'test-client.apps.googleusercontent.com';

export async function fakeGoogle({ kid = 'test-key-1' } = {}) {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const publicJwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid, alg: 'RS256', use: 'sig' };
  return {
    kid,
    jwks: { keys: [publicJwk] },
    getKey: async (k) => (k === kid ? pair.publicKey : null),
    /** Jeton d'identité signé ; `claims` remplace les valeurs par défaut. */
    async token(claims = {}, { header = {} } = {}) {
      const now = Math.floor(Date.now() / 1000);
      const payload = {
        iss: 'https://accounts.google.com',
        aud: TEST_CLIENT_ID,
        sub: '1000000000001',
        email: 'paul@example.com',
        email_verified: true,
        given_name: 'Paul',
        iat: now,
        exp: now + 3600,
        ...claims,
      };
      const head = b64urlJson({ alg: 'RS256', kid, typ: 'JWT', ...header });
      const body = b64urlJson(payload);
      const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, enc.encode(`${head}.${body}`));
      return `${head}.${body}.${b64url(sig)}`;
    },
  };
}
