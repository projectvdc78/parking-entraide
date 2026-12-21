// Web Push (RFC 8291 : chiffrement « aes128gcm », RFC 8292 : signature VAPID), avec la seule
// cryptographie standard du web (WebCrypto). Le même code tourne donc partout : Node 20+,
// Cloudflare, Netlify… sans module propre à un hébergeur.

const enc = new TextEncoder();
const subtle = globalThis.crypto.subtle;

const b64u = {
  encode(bytes) {
    let s = '';
    for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(str) {
    const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(str).length + 3) % 4));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  },
};

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
};

/** Paire de clés VAPID, au même format que la bibliothèque web-push (base64url : point public de 65 octets, secret de 32). */
export async function generateVapidKeys() {
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const jwk = await subtle.exportKey('jwk', kp.privateKey);
  return { publicKey: b64u.encode(pub), privateKey: jwk.d };
}

async function vapidSigningKey({ publicKey, privateKey }) {
  const pub = b64u.decode(publicKey);
  const jwk = { kty: 'EC', crv: 'P-256', d: privateKey, x: b64u.encode(pub.slice(1, 33)), y: b64u.encode(pub.slice(33, 65)), ext: true };
  return subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

/** En-tête Authorization VAPID pour un service de notification (jeton ES256 valable 12 h). */
export async function vapidAuthorization(endpoint, { subject, publicKey, privateKey }, now = Date.now()) {
  const header = b64u.encode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u.encode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const key = await vapidSigningKey({ publicKey, privateKey });
  // WebCrypto donne directement la signature au format JWS (r || s, 64 octets)
  const sig = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64u.encode(sig)}, k=${publicKey}`;
}

async function hkdf(salt, ikm, info, length) {
  const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** Chiffre le message pour un téléphone abonné (clés p256dh et auth données par son navigateur). */
export async function encryptPayload(text, { p256dh, auth }) {
  const uaPublic = b64u.decode(p256dh);
  const authSecret = b64u.decode(auth);
  const local = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await subtle.exportKey('raw', local.publicKey));
  const uaKey = await subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));

  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const aes = await subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // un seul bloc : le message suivi du délimiteur de dernier bloc (0x02), sans remplissage
  const cipher = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(enc.encode(text), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // taille de bloc 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/**
 * Requête à envoyer au service de notification du téléphone.
 * @returns {Promise<{ endpoint: string, headers: Record<string,string>, body: Uint8Array }>}
 */
export async function buildPushRequest(sub, text, { vapid, subject, ttl = 900, urgency = 'normal', now } = {}) {
  return {
    endpoint: sub.endpoint,
    headers: {
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttl),
      Urgency: urgency,
      Authorization: await vapidAuthorization(sub.endpoint, { subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey }, now),
    },
    body: await encryptPayload(text, { p256dh: sub.p256dh, auth: sub.auth }),
  };
}
