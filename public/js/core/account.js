// Compte par e-mail et mot de passe : règles communes au téléphone et au serveur.
//
// Le mot de passe ne quitte jamais le téléphone. Celui-ci en calcule une clé (PBKDF2, 600 000 tours, donc
// très lente à deviner), et c'est cette clé qui est envoyée ; le serveur n'en garde qu'une empreinte salée.

export const KDF_ROUNDS = 600000;
const SALT_PREFIX = 'parkavoo.com:'; // ne jamais changer : tous les mots de passe deviendraient faux

export const PASSWORD_MIN = 8;
const TOO_COMMON = new Set([
  '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', 'password', 'password1', 'motdepasse', 'motdepasse1',
  'azertyui', 'azertyuiop', 'azerty123', 'qwertyui', 'qwertyuiop', 'qwerty123', 'iloveyou', 'jetaime1', 'doudou123', 'marseille', 'parkavoo',
]);

/** « Paul@Exemple.FR » → « paul@exemple.fr » ; null si ce n'est pas une adresse e-mail. */
export function normalizeEmail(email) {
  const e = String(email ?? '').trim().toLowerCase().normalize('NFC');
  return e.length <= 254 && /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[a-z0-9-]{2,}$/.test(e) && !e.includes('..') ? e : null;
}

/** Ce qui ne va pas dans un nouveau mot de passe, ou null. */
export function passwordProblem(password, email) {
  const p = String(password ?? '');
  if (p.length < PASSWORD_MIN) return `Mot de passe trop court : ${PASSWORD_MIN} caractères au moins.`;
  const low = p.toLowerCase();
  const mail = normalizeEmail(email);
  if (TOO_COMMON.has(low) || /^(.)\1+$/.test(low) || (mail && (low === mail || low === mail.split('@')[0]))) {
    return 'Mot de passe trop facile à deviner : choisissez-en un autre.';
  }
  return null;
}

const base64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Clé envoyée au serveur à la place du mot de passe (43 caractères). */
export async function passwordKey(email, password, rounds = KDF_ROUNDS) {
  if (!globalThis.crypto?.subtle) throw new Error('Ce navigateur est trop ancien : mettez-le à jour pour vous connecter.');
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(String(password).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return base64url(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SALT_PREFIX + normalizeEmail(email)), iterations: rounds }, base, 256));
}
export const isPasswordKey = (k) => typeof k === 'string' && /^[A-Za-z0-9_-]{43}$/.test(k);

/** Code de secours tel que tapé : « abcd-efgh » → « ABCDEFGH ». */
export const cleanResetCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
