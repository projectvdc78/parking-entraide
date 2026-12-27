// Test de bout en bout dans un vrai navigateur (Chromium via Playwright).
//
//   npm run test:e2e
//
// Prérequis (une seule fois) : npm i -D playwright && npx playwright install chromium
//
// Scénarios :
//   1. En ligne, deux téléphones : Paul annonce son départ, Léa cherche, proposition,
//      acceptation, guidage, « prêt », « Place transmise » / « Je suis garé », +10 points.
//   2. Plus aucun mode démo : ni lien, ni mention, ni route /api/demo.
//   3. Comptes Google : création, même compte retrouvé sur un 2e téléphone, rattachement d'un profil,
//      suppression du compte.
//   4. Sans publicité : aucune annonce ni aucun appel à une régie publicitaire.
//   5. Application iPhone simulée : API sur un autre domaine, sans Google web.
//   6. Notifications, rafraîchissement, carte : la proposition part en notification chiffrée vers
//      le téléphone (faux service de notification local) ; un rafraîchissement garde l'écran et le
//      formulaire en cours ; la carte s'agrandit en plein écran.
//   7. Guidage vers une place signalée : « Y aller », consigne, voix, arrêt du guidage.
//   8. Parrainage et installation : lien d'invitation partagé, ouvert sur un iPhone (simulé) avec
//      l'aide à l'installation, code enregistré à la création du profil, visible des deux côtés.
//   9. Localisation refusée puis retrouvée (aide pas à pas, « Réessayer »).
//  10. Celui qui roule passe dans Waze : prévenu avant, celui qui attend voit que la position n'est plus à jour.
//  11. Recherche sans résultat : alerte pré-remplie sans arrêter la recherche,
//      et le même bouton sur l'accueil quand la recherche s'est arrêtée toute seule.
//   (Le guidage jusqu'à la place réservée est vérifié dans le scénario 1.)
//
// E2E_EXTERNAL=1 E2E_ONLINE_PORT=8788 : utilise un serveur déjà lancé au lieu du serveur de
// développement, par exemple la version Cloudflare (npx wrangler pages dev public --d1 DB --port 8788).
//
// Les tuiles de carte sont remplacées par une image vide, Google par un faux Google de test
// (jetons au même format, signés par une clé de test), le calculateur d'itinéraire par un faux
// trajet en « L », et la voix par un enregistreur : aucun accès réseau externe nécessaire.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createECDH } from 'node:crypto';
import ece from 'http_ece';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fakeGoogle, TEST_CLIENT_ID } from '../google-fake.js';
import { fakeIgn, parseIgnUrl } from '../route-fake.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const ONLINE_PORT = Number(process.env.E2E_ONLINE_PORT || 8891);
const APP_PORT = Number(process.env.E2E_APP_PORT || 8893); // pages seules, comme dans l'application iPhone
const PUSH_PORT = Number(process.env.E2E_PUSH_PORT || 8894); // faux service de notification
const HEADED = process.argv.includes('--headed');
// --only=google : ne lance que les scénarios dont le nom contient ce texte.
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).toLowerCase();
const SHOTS = process.env.E2E_SHOTS || null; // dossier où enregistrer des captures (facultatif)
const I18N_SEEN = process.env.E2E_I18N_COLLECT ? new Set() : null;

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    try {
      return createRequire(import.meta.url)('playwright');
    } catch {
      console.error('Playwright est introuvable. Installez-le : npm i -D playwright && npx playwright install chromium');
      process.exit(2);
    }
  }
}

function startServer(port, flags, env = {}) {
  const child = spawn(process.execPath, ['server/dev-server.mjs', ...flags], { cwd: root, env: { ...process.env, ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stderr.on('data', (d) => process.stderr.write(`[serveur ${port}] ${d}`));
  return child;
}

async function waitHttp(url, timeoutMs = 10000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* pas encore prêt */
    }
    await sleep(150);
  }
  throw new Error(`Serveur injoignable : ${url}`);
}

// Faux script Google Identity Services : un bouton qui renvoie le jeton préparé par le test.
const FAKE_GIS = `window.google = { accounts: { id: {
  initialize(o) { window.__gis = o; },
  renderButton(el) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Google (test)';
    b.onclick = () => window.__gis.callback({ credential: window.__googleCredential });
    el.appendChild(b);
  },
  disableAutoSelect() {},
} } };`;


const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8+P9/PQAJYgO7Q1VxAQAAAABJRU5ErkJggg==', 'base64');
const IGNORED_ERRORS = [/Failed to load resource/]; // 403 attendu quand on teste un mauvais code démo

// Abonnement aux notifications simulé : clés de chiffrement réelles (comme un navigateur),
// adresse d'envoi = faux service de notification local. La clé privée reste lisible par le test.
const FAKE_PUSH = (endpoint) => `(() => {
  const enc = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  let current = null;
  // fenêtre d'autorisation du navigateur : « pas encore demandé », puis « autorisé » au clic
  Object.defineProperty(Notification, 'permission', { configurable: true, get: () => localStorage.getItem('e2e-notif') || 'default' });
  Notification.requestPermission = async () => (localStorage.setItem('e2e-notif', 'granted'), 'granted');
  // l'abonnement survit au rechargement de la page, comme dans un vrai navigateur
  const rebuild = (saved) => ({ endpoint: saved.json.endpoint, options: { applicationServerKey: Uint8Array.from(atob(saved.key), (c) => c.charCodeAt(0)).buffer }, toJSON: () => saved.json, unsubscribe: async () => ((current = null), localStorage.removeItem('e2e-sub'), true) });
  const saved = JSON.parse(localStorage.getItem('e2e-sub') || 'null');
  if (saved) {
    current = rebuild(saved);
    window.__push = { d: saved.d, auth: saved.auth };
  }
  PushManager.prototype.getSubscription = async function () { return current; };
  PushManager.prototype.subscribe = async function (opts) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const pub = await crypto.subtle.exportKey('raw', kp.publicKey);
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const auth = crypto.getRandomValues(new Uint8Array(16));
    window.__push = { d: jwk.d, auth: enc(auth) };
    const json = { endpoint: '${endpoint}', expirationTime: null, keys: { p256dh: enc(pub), auth: enc(auth) } };
    const key = btoa(String.fromCharCode(...new Uint8Array(opts.applicationServerKey.buffer || opts.applicationServerKey)));
    const rec = { json, key, d: jwk.d, auth: enc(auth) };
    localStorage.setItem('e2e-sub', JSON.stringify(rec));
    current = rebuild(rec);
    return current;
  };
})();`;

const adRequests = [];
async function phone(browser, base, name, { mode, pos, forceSim = true, nativeApi = null, pushEndpoint = null, userAgent, url, gps = false }) {
  // service worker seulement quand le scénario en a besoin (notifications)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: 'fr-FR', serviceWorkers: pushEndpoint ? 'allow' : 'block', ...(userAgent ? { userAgent } : {}) });
  if (pushEndpoint) await ctx.addInitScript({ content: FAKE_PUSH(pushEndpoint) });
  if (I18N_SEEN) {
    // relevé des textes affichés, pour vérifier que tout a une traduction (E2E_I18N_COLLECT=fichier)
    await ctx.addInitScript(() => localStorage.setItem('pe-i18n-collect', '1'));
    await ctx.exposeBinding('__i18nReport', (_src, s) => I18N_SEEN.add(s));
  }
  await ctx.route(/data\.geopf\.fr\/wmts|tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: TILE }));
  await ctx.route(/accounts\.google\.com\/gsi\/client/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_GIS }));
  // Faux calculateur d'itinéraire : trajet en « L » entre les deux points demandés
  const routeCalls = [];
  await ctx.route(/data\.geopf\.fr\/navigation/, (r) => {
    const q = parseIgnUrl(r.request().url());
    routeCalls.push(q);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(fakeIgn(q.from, q.to)) });
  });
  // Voix : on note les phrases prononcées au lieu de les lire
  await ctx.addInitScript(() => {
    window.__spoken = [];
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: (u) => u.text.trim() && window.__spoken.push(u.text), cancel() {}, getVoices: () => [] },
    });
  });
  // Les tests roulent en « position simulée », même si config.js la désactive pour les vrais utilisateurs.
  // Application iPhone simulée : Capacitor présent, API sur un autre domaine (comme capacitor://localhost)
  if (nativeApi) await ctx.addInitScript(() => (window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' }));
  if (forceSim || nativeApi) await ctx.route(/\/config\.js$/, async (r) => {
    const res = await r.fetch();
    let body = await res.text();
    if (nativeApi) body = body.replace(/appApiBase:\s*'[^']*'/, `appApiBase: '${nativeApi}'`);
    if (forceSim) body = body.replace(/allowSimulatedPosition:\s*false/, 'allowSimulatedPosition: true');
    await r.fulfill({ response: res, body });
  });
  // Aucune publicité : le moindre appel à une régie publicitaire fait échouer les tests
  await ctx.route(/googlesyndication\.com|doubleclick\.net|adservice\.google/, (r) => {
    adRequests.push(r.request().url());
    return r.abort();
  });
  await ctx.addInitScript(
    ([m, p, g]) => {
      if (localStorage.getItem('pe-e2e')) return;
      localStorage.setItem('pe-e2e', '1');
      localStorage.setItem('pe-mode', m);
      localStorage.setItem(`pe-pos-mode-${m}`, g ? 'gps' : 'sim');
      if (p) localStorage.setItem('pe-sim-pos', JSON.stringify(p));
    },
    [mode, pos, gps],
  );
  const page = await ctx.newPage();
  page.routeCalls = routeCalls;
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !IGNORED_ERRORS.some((re) => re.test(m.text()))) page.errors.push(`${name}: ${m.text()}`);
  });
  page.label = name;
  await page.goto(url || base);
  await page.waitForSelector('#app');
  return page;
}

const text = async (page) => page.locator('#app').innerText();
const button = (page, name) => page.getByRole('button', { name }).filter({ visible: true }).first();
async function click(page, name, wait = 400) {
  await button(page, name).click({ timeout: 10000 });
  await page.waitForTimeout(wait);
}
async function radio(page, name) {
  await page.getByRole('radio', { name, exact: true }).filter({ visible: true }).first().click({ timeout: 10000 });
  await page.waitForTimeout(250);
}
async function until(page, what, fn, timeoutS = 60) {
  for (let i = 0; i < timeoutS * 4; i++) {
    if (await fn()) return;
    await page.waitForTimeout(250);
  }
  throw new Error(`[${page.label}] délai dépassé : ${what}\n--- écran ---\n${(await text(page)).slice(0, 1500)}`);
}
async function shot(page, label) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${page.label}-${label}.png` });
}

/** Tout tient sur une page, même sur un petit téléphone : aucun bouton à aller chercher en défilant. */
async function fits(page, what) {
  const before = page.viewportSize();
  for (const size of [{ width: 360, height: 640 }, { width: 375, height: 560 }]) {
    await page.setViewportSize(size);
    // (« position simulée » et sa vitesse n'existent que dans les tests)
    const tag = await page.addStyleTag({ content: '.sim-controls{display:none!important}' });
    await page.waitForTimeout(150);
    const hidden = await page.evaluate(() => {
      const panel = document.querySelector('.panel').getBoundingClientRect();
      return [...document.querySelectorAll('.panel button, .panel a')]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.height && (r.bottom > innerHeight + 1 || r.top < panel.top - 1);
        })
        .map((e) => e.innerText.trim());
    });
    await tag.evaluate((t) => t.remove());
    assert.deepEqual(hidden, [], `${what} (${size.width}×${size.height}) : boutons cachés`);
  }
  await page.setViewportSize(before);
}

async function onboard(page, pseudo, vehicle, { viaGoogle = null, plate, keepFounder = false } = {}) {
  if (viaGoogle) {
    await googleClick(page, viaGoogle);
    await until(page, 'pseudo demandé après Google', async () => /Choisissez votre pseudonyme/.test(await text(page)), 10);
  } else {
    await button(page, 'Continuer sans compte').waitFor({ timeout: 10000 });
    await click(page, 'Continuer sans compte', 300);
  }
  await page.getByPlaceholder('ex. Paul', { exact: true }).fill(pseudo);
  await acceptTerms(page);
  await click(page, 'Créer mon profil', 600);
  await finishVehicle(page, vehicle, plate);
  if (!keepFounder) await closeFounder(page);
}

/** Fenêtre « Vous êtes membre fondateur » (une seule fois par téléphone). */
async function closeFounder(page) {
  if (await button(page, /^Continuer$/).isVisible()) await click(page, /^Continuer$/, 300);
}

/** Case « J'ai 18 ans ou plus et j'accepte les conditions d'utilisation » : obligatoire pour créer le profil. */
async function acceptTerms(page) {
  const btn = page.getByRole('button', { name: 'Créer mon profil' });
  assert.ok(await btn.isDisabled(), 'profil impossible à créer sans accepter les conditions');
  await page.locator('.terms-check input').check();
}

async function googleClick(page, credential) {
  await page.evaluate((c) => (window.__googleCredential = c), credential);
  await click(page, 'Google (test)', 600);
}

let plateNo = 100;
// Modèle (tapé avec sa couleur : elle est reprise à l'étape suivante), puis couleur, puis plaque.
async function finishVehicle(page, vehicle, plate = `EE-${plateNo++}-TS`) {
  await page.getByPlaceholder('ex. Renault Captur').fill(vehicle);
  await page.locator('.list-item').first().click();
  await page.waitForTimeout(250);
  assert.ok(await page.locator('.color.on').count(), 'couleur reprise de la saisie');
  await click(page, 'Continuer', 250);
  await page.getByPlaceholder('AB-123-CD').fill(plate);
  await click(page, 'Enregistrer ce véhicule', 600);
  await until(page, 'écran d’accueil', async () => /JE CHERCHE UNE PLACE/i.test(await text(page)));
}

async function announce(page, delayLabel) {
  await click(page, 'Ma voiture est garée à ma position', 500);
  await click(page, /^NORMAL\b/i, 500);
  await click(page, 'Je vais libérer ma place', 500);
  await radio(page, 'Payante');
  await page.getByRole('radio', { name: /^Zone bleue/ }).click();
  await shot(page, 'type-de-place');
  await radio(page, delayLabel);
  await click(page, 'Annoncer mon départ', 800);
  await until(page, 'annonce enregistrée', async () => /Votre place est proposée|proposition est en cours/i.test(await text(page)));
}

async function searchHere(page) {
  await click(page, 'Je cherche une place', 500);
  await click(page, /^Ma position$/);
  await click(page, 'Lancer la recherche', 800);
}

async function points(page) {
  return Number((await page.locator('.me-points').innerText()).replace(/\D/g, ''));
}

// ---------------------------------------------------------------------------

async function scenarioOnline(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const CAR = { lat: 48.8566, lng: 2.3522 };
  const paul = await phone(browser, base, 'paul', { mode: 'online', pos: CAR });
  const lea = await phone(browser, base, 'lea', { mode: 'online', pos: { lat: 48.859, lng: 2.354 } });
  assert.doesNotMatch(await text(paul), /démo/i);
  await onboard(paul, 'Paul', 'Renault Captur 2023 rouge', { plate: 'gh 482 kl' });
  await onboard(lea, 'Léa', 'Peugeot 208 2021 blanche', { plate: 'FT-317-BX' });

  await fits(paul, 'accueil');
  await announce(paul, '10 min');
  await fits(paul, 'départ annoncé');
  await searchHere(lea);
  await until(lea, 'proposition reçue', async () => /je veux cette place/i.test(await text(lea)), 20);
  await until(lea, 'itinéraire affiché avec la proposition', async () => /Itinéraire sur la carte : [\d,]+ k?m par la route/.test(await text(lea)), 10);
  assert.ok((await lea.locator('path.route-line').count()) >= 1, 'trajet dessiné sur la carte');
  assert.match(await text(lea), /Payante\s+Zone bleue\s+Disque obligatoire/, 'type de place montré avant d’accepter');
  await shot(lea, 'proposition');
  await fits(lea, 'proposition');
  await click(lea, 'Je veux cette place', 800);

  await until(paul, 'demande au donneur (§16)', async () => /Peugeot 208 blanche souhaite récupérer votre place/.test(await text(paul)), 20);
  assert.doesNotMatch(await text(paul), /317|BX/, 'pas de plaque avant la réservation');
  assert.match(await text(paul), /Arrivée estimée : \d+ min/);
  await shot(paul, 'demande');
  await click(paul, /^Accepter$/, 1500);

  await until(lea, 'réservation côté conducteur', async () => /Place trouvée/i.test(await text(lea)), 20);
  assert.match(await text(lea), /Renault Captur rouge/);
  assert.match(await text(lea), /••-•82-KL/, 'fin de la plaque de Paul (§17)');
  assert.doesNotMatch(await text(lea), /GH-482/);
  await until(lea, '« Paul rejoint son véhicule » (§18)', async () => /Paul rejoint son véhicule – environ \d+ min/.test(await text(lea)), 10);
  await until(paul, 'réservation côté donneur', async () => /Léa vient prendre votre place/i.test(await text(paul)), 20);

  // Guidage de Léa jusqu'à la place : prochaine consigne, voix, trajet, liens Waze / Google Maps
  // (le point de départ simulé est tiré au hasard : virage à droite ou à gauche)
  await until(lea, 'guidage affiché', async () => /Tournez à (droite|gauche), Rue de la Place/.test(await text(lea)), 10);
  assert.match(await lea.locator('.nav-banner .nav-left').innerText(), /^\d+ min\s+[\d,]+ k?m$/, 'temps et distance restants');
  assert.ok((await lea.locator('path.route-line').count()) >= 1, 'trajet sur la carte pendant la réservation');
  const spoken = await lea.evaluate(() => window.__spoken);
  assert.ok(spoken.some((t) => /^C'est parti : \d+ min jusqu'à la place\. Dans [\d,]+ (mètres|kilomètres?), tournez à (droite|gauche), Rue de la Place\.$/.test(t)), `voix : ${JSON.stringify(spoken)}`);
  // la carte suit Léa : flèche dans le sens de la marche ; tout le trajet sur demande, puis recentrage
  const onMap = () =>
    lea.evaluate(() => {
      const m = document.querySelector('.map').getBoundingClientRect();
      const a = document.querySelector('.me-mark').getBoundingClientRect();
      const top = document.querySelector('.nav-banner').getBoundingClientRect().bottom;
      return { x: a.left > m.left && a.right < m.right, y: a.top > top - 10 && a.bottom < m.bottom, zoom: Number(/\/(\d+)\/\d+\/\d+\.png/.exec([...document.querySelectorAll('.leaflet-tile')].at(-1)?.src || '')?.[1] || 0) };
    });
  await until(lea, 'flèche de direction', async () => (await lea.locator('.me-mark.turned').count()) === 1, 15);
  assert.deepEqual([(await onMap()).x, (await onMap()).y], [true, true], 'Léa visible sur la carte, sous la consigne');
  await click(lea, 'Voir tout le trajet', 500);
  await click(lea, 'Me recentrer', 500);
  assert.equal(await button(lea, 'Voir tout le trajet').isVisible(), true);
  await fits(lea, 'échange, celui qui arrive');
  await fits(paul, 'échange, celui qui part');

  // Messages : Léa est dans les bouchons, Paul l'attend 5 minutes de plus
  const limit = async () => /tolérance jusqu'à (\d+ h \d+)/.exec(await text(lea))[1];
  const before = await limit();
  await click(lea, /Message/, 400);
  await click(lea, /Je suis dans les bouchons/, 600);
  await until(lea, 'message affiché', async () => /Je suis dans les bouchons/.test(await lea.locator('.bubble.mine').innerText()), 5);
  await until(paul, 'message reçu', async () => /Je suis dans les bouchons, j’aurai un peu de retard/.test(await paul.locator('.msg-strip').innerText().catch(() => '')), 15);
  await fits(paul, 'message reçu');
  await shot(paul, 'message');
  await click(paul, /Répondre/, 400);
  await click(paul, /Je vous attends 5 minutes de plus/, 600);
  // un message insultant n'est pas envoyé
  await paul.waitForTimeout(2000); // 2 s au moins entre deux messages
  await paul.getByLabel('Votre message').fill('Dépêche-toi connard');
  await click(paul, /^Envoyer$/, 600);
  assert.match(await paul.locator('.chat-warn').innerText(), /Message non envoyé : pas d’insulte/);
  await paul.getByLabel('Votre message').fill('Je suis devant la <b>pharmacie</b>');
  await click(paul, /^Envoyer$/, 600);
  // Paul dicte un message : la voix devient du texte, relu avant l'envoi (faux moteur de reconnaissance)
  await paul.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        window.dictee = this;
        this.onstart();
      }
      stop() {
        setTimeout(() => this.onend(), 50);
      }
      abort() {}
    };
  });
  const hear = (words) => paul.evaluate((w) => window.dictee.onresult({ results: [[{ transcript: w }]] }), words);
  await click(paul, /Parler/, 200);
  assert.match(await paul.locator('.chat-listen').innerText(), /Parlez, je vous écoute/);
  await hear('je mets mes');
  await until(paul, 'texte dicté affiché', async () => /Je mets mes/.test(await paul.locator('.chat-listen').innerText()), 3);
  await hear('je mets mes warnings');
  await click(paul, 'J’ai fini', 400);
  assert.equal(await paul.getByLabel('Votre message').inputValue(), 'Je mets mes warnings', 'relu avant envoi');
  assert.doesNotMatch(await lea.locator('.chat-list').innerText(), /warnings/, 'rien ne part tout seul');
  await paul.waitForTimeout(2000);
  await click(paul, /^Envoyer$/, 600);
  // micro refusé : une explication, et le clavier reste utilisable
  await click(paul, /Parler/, 200);
  await paul.evaluate(() => (window.dictee.onerror({ error: 'not-allowed' }), window.dictee.onend()));
  await until(paul, 'aide micro', async () => /Le micro est bloqué[\s\S]*micro de votre clavier/.test(await paul.locator('.chat').innerText()), 3);
  assert.equal(await button(lea, /Parler/).count(), 0, 'pas de dictée en roulant');
  await until(lea, 'message dicté reçu', async () => /Je mets mes warnings/.test(await lea.locator('.chat-list').innerText()), 15);
  await until(lea, 'réponses de Paul', async () => /Je vous attends 5 minutes de plus[\s\S]*Je suis devant la/.test(await lea.locator('.chat-list').innerText()), 15);
  assert.doesNotMatch(await lea.locator('.chat-list').innerText(), /connard/);
  await until(paul, '« Vu »', async () => /Vu/.test(await paul.locator('.chat-list').innerText()), 15);
  await shot(lea, 'conversation');
  // « Fermer » reste visible et touchable, clavier ouvert (partie visible : 300 px, page poussée de 150 px)
  // et message d'information affiché en même temps
  await paul.getByLabel('Votre message').focus();
  await paul.evaluate(() => {
    for (const [k, v] of Object.entries({ height: 300, offsetTop: 150 })) Object.defineProperty(window.visualViewport, k, { get: () => v, configurable: true });
    window.visualViewport.dispatchEvent(new Event('resize'));
    document.querySelector('.toasts').insertAdjacentHTML('beforeend', '<div class="toast toast-alert essai">Léa a du retard : elle arrive dans 6 minutes environ, vous pouvez l’attendre.</div>');
  });
  await shot(paul, 'clavier');
  const reach = await paul.evaluate(() => {
    const area = (sel) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      return { seen: r.top >= 150 && r.bottom <= 450, touch: el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
    };
    return [area('.chat-close'), area('.chat-form textarea'), area('.chat-form .btn')];
  });
  assert.deepEqual(reach, Array(3).fill({ seen: true, touch: true }), 'clavier ouvert : fermer, écrire et envoyer');
  await paul.evaluate(() => {
    document.querySelector('.essai').remove();
    for (const k of ['height', 'offsetTop']) delete window.visualViewport[k];
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  for (const p of [paul, lea]) await click(p, /^Fermer$/, 300);
  for (const p of [paul, lea]) assert.equal(await p.locator('.chat').count(), 0, 'discussion fermée');
  assert.notEqual(await limit(), before, 'heure limite repoussée');

  await click(lea, /Waze, Maps/, 400);
  const waze = await lea.locator('a[data-nav="waze"]').getAttribute('href');
  assert.equal(waze, 'https://waze.com/ul?ll=48.856600,2.352200&navigate=yes');
  assert.match(await lea.locator('a[data-nav="gmaps"]').getAttribute('href'), /destination=48\.856600,2\.352200&travelmode=driving/);
  await click(lea, 'Rester dans Parkavoo', 300);
  assert.equal(lea.routeCalls.length, 1, 'un seul calcul : la proposition et la réservation partagent le trajet');
  assert.equal(await paul.locator('.nav-banner').count(), 0, 'pas de guidage pour celui qui part');
  await shot(lea, 'reservation');
  await shot(paul, 'reservation');

  // Trajets simulés accélérés des deux côtés
  await click(lea, /^Rapide$/);
  await click(paul, /^Rapide$/);
  const ready = button(paul, /dans ma voiture/i);
  await until(paul, 'Paul arrive à sa voiture', async () => ready.isEnabled(), 60);
  await click(paul, /dans ma voiture/i, 1000);
  await until(lea, '« Paul est prêt » (§18)', async () => /Paul est prêt/.test(await text(lea)), 20);

  const parked = button(lea, /je suis garé/i);
  await until(lea, 'Léa suit le trajet puis arrive sur place', async () => parked.isEnabled(), 120);
  // Le bouton s'active dès 50 m ; l'arrivée est annoncée entre 45 et 30 m : on laisse la voiture finir d'approcher.
  await until(lea, "consigne d'arrivée à voix haute", async () => (await lea.evaluate(() => window.__spoken)).some((t) => /arrivée à la place|Vous êtes arrivé : la place est ici/i.test(t)), 20);
  assert.equal(lea.routeCalls.length, 1, 'pas de recalcul : la position simulée suit le trajet');
  await until(paul, 'Paul voit Léa à proximité', async () => /Léa est à proximité/.test(await text(paul)), 20);
  await click(paul, /^Place transmise$/, 1000);
  await click(lea, /je suis garé/i, 1500);

  await until(paul, '+10 points (§29)', async () => (await points(paul)) === 10, 20);
  await until(lea, 'Léa garée', async () => /Vous êtes garé/.test(await text(lea)), 20);
  await shot(paul, 'fin');
  await shot(lea, 'fin');

  // Notes en étoiles : chacun note l'autre dans la fenêtre de fin d'échange
  await until(paul, 'Paul peut noter Léa', async () => /Comment s'est passé l'échange avec Léa/.test(await text(paul)), 10);
  // un seul bouton à la fois : « Plus tard » sans étoile, « Envoyer ma note » dès qu'il y en a
  const choices = async () => (await paul.locator('.modal .btn').allInnerTexts()).map((t) => t.trim().toLowerCase());
  assert.deepEqual(await choices(), ['plus tard']);
  await paul.locator('.modal button.star').nth(4).click();
  await paul.waitForTimeout(100);
  assert.deepEqual(await choices(), ['envoyer ma note']);
  await click(paul, 'Envoyer ma note', 600);
  assert.match(await text(paul), /Votre note reste anonyme/);
  assert.doesNotMatch(await text(paul), /Un problème avec Léa/, 'pas de proposition de signalement pour 5 étoiles');
  await shot(paul, 'noter');
  await click(paul, '👍 Oui', 500);
  assert.match(await text(paul), /Parlez-en autour de vous/);
  await click(paul, /^Fermer$/, 300);
  assert.equal(await paul.locator('.modal').count(), 0);
  assert.doesNotMatch(await text(paul), /Comment s'est passé l'échange/, 'déjà noté : pas de rappel sur l’accueil');

  // Léa met 2 étoiles et signale Paul (véhicule différent), ce qui le bloque pour elle
  await until(lea, 'Léa peut noter Paul', async () => /Comment s'est passé l'échange avec Paul/.test(await text(lea)), 10);
  await lea.locator('.modal button.star').nth(1).click();
  await click(lea, 'Envoyer ma note', 600);
  await click(lea, 'Signaler Paul', 400);
  await shot(lea, 'signaler');
  assert.match(await text(lea), /Votre signalement est anonyme/);
  assert.equal(await button(lea, 'Envoyer le signalement').isEnabled(), false, 'motif obligatoire');
  await radio(lea, 'Autre problème');
  assert.equal(await button(lea, 'Envoyer le signalement').isEnabled(), false, '« Autre » : précisions obligatoires');
  await radio(lea, 'Véhicule différent de celui annoncé');
  await lea.locator('.modal textarea').fill('Une Clio grise, pas un Captur');
  await click(lea, 'Envoyer le signalement', 800);
  await until(lea, 'signalement envoyé', async () => /Signalement envoyé\. Vous ne serez plus mis en relation avec Paul/.test(await text(lea)), 10);
  await lea.locator('button.me').click();
  await lea.waitForTimeout(300);
  const leaProfile = await text(lea);
  assert.match(leaProfile, /Notes et signalements/);
  assert.match(leaProfile, /Votre note s'affichera à partir de 3 avis \(1 avis reçu\)/);
  assert.match(leaProfile, /Paul · .* · vous avez récupéré sa place/);
  assert.match(leaProfile, /Votre note : ★★/);
  assert.match(leaProfile, /Signalé/);
  assert.match(leaProfile, /Personnes bloquées/);
  await shot(lea, 'notes-signalements');
  await click(lea, 'Débloquer', 600);
  assert.doesNotMatch(await text(lea), /Personnes bloquées/);
  await click(lea, /^Fermer$/);

  // Chiffres publics du site de présentation (totaux seulement)
  const stats = await (await fetch(`${base}api/stats`)).json();
  assert.ok(stats.members >= 2 && stats.exchanges >= 1 && stats.ratings >= 2 && stats.likes >= 1, JSON.stringify(stats));
  assert.doesNotMatch(JSON.stringify(stats), /Paul|Léa/);
  return [paul, lea];
}

/** Limite du jour de l'hébergeur : l'appli l'explique, garde l'écran connu, puis repart toute seule. */
async function scenarioDailyLimit(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const page = await phone(browser, base, 'limite', { mode: 'online', pos: { lat: 48.8566, lng: 2.3522 } });
  await onboard(page, 'Limite', 'Renault Captur 2023 rouge');
  const quota = (r) => r.fulfill({ status: 429, contentType: 'text/html', body: '<title>Error 1027</title>' });
  await page.route('**/api/**', quota);
  await page.reload();
  await until(page, 'bandeau « Trop de monde »', async () => /Trop de monde aujourd'hui\. Retour prévu à \d/.test(await text(page)));
  await shot(page, 'limite-du-jour');
  await page.unroute('**/api/**', quota);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await until(page, 'reprise du service', async () => !/Trop de monde/.test(await text(page)));

  // nouveau visiteur : le même message, pas « Vérifiez votre connexion »
  const ctx = await browser.newContext({ locale: 'fr-FR', serviceWorkers: 'block' });
  const visitor = await ctx.newPage();
  await visitor.route('**/api/**', quota);
  await visitor.goto(base);
  await visitor.getByText("Trop de monde aujourd'hui").waitFor({ timeout: 10000 });
  await ctx.close();
  page.errors = page.errors.filter((e) => !/429/.test(e)); // refus voulus par ce scénario
  return [page];
}

async function scenarioNoDemo(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const page = await phone(browser, base, 'sans-demo', { mode: 'online' });
  await button(page, 'Continuer sans compte').waitFor({ timeout: 10000 });
  assert.doesNotMatch(await text(page), /démo|virtuel/i, 'aucune mention de la démo');
  assert.equal(await page.getByRole('button', { name: /démo/i }).count(), 0);
  const res = await page.evaluate(async () => (await fetch('/api/demo', { method: 'POST', body: '{}' })).status);
  assert.equal(res, 404);
  const health = await page.evaluate(async () => (await fetch('/api/health')).json());
  assert.equal('demo' in health, false);
  return [page];
}

async function scenarioGoogle(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const g = google;
  // Téléphone A : nouveau compte Google -> pseudo proposé (prénom Google), modifiable
  const a = await phone(browser, base, 'google-a', { mode: 'online' });
  await button(a, 'Google (test)').waitFor({ timeout: 10000 });
  await shot(a, 'accueil');
  await googleClick(a, await g.token({ sub: 'G-100', given_name: 'Paul' }));
  await until(a, 'pseudo demandé', async () => /Choisissez votre pseudonyme/.test(await text(a)), 10);
  assert.equal(await a.getByPlaceholder('ex. Paul', { exact: true }).inputValue(), 'Paul');
  await a.getByPlaceholder('ex. Paul', { exact: true }).fill('PaulG');
  await acceptTerms(a);
  await click(a, 'Créer mon profil', 600);
  await finishVehicle(a, 'Renault Captur 2023 rouge');
  await closeFounder(a);
  await a.locator('button.me').click();
  await until(a, 'compte lié affiché', async () => /Lié à votre compte Google/.test(await text(a)), 5);
  await shot(a, 'profil-google');

  // Téléphone B : « Continuer avec Google » retrouve le même profil et son véhicule
  const b = await phone(browser, base, 'google-b', { mode: 'online' });
  await googleClick(b, await g.token({ sub: 'G-100', given_name: 'Paul' }));
  await until(b, 'profil retrouvé', async () => /JE CHERCHE UNE PLACE/i.test(await text(b)), 10);
  await closeFounder(b);
  await b.locator('button.me').click();
  await b.waitForTimeout(300);
  assert.equal(await b.locator('.overlay input.input').first().inputValue(), 'PaulG');
  assert.match(await text(b), /Renault Captur rouge/);

  // Téléphone C : profil sans Google, puis rattaché à Google depuis « Mon profil »
  const c = await phone(browser, base, 'google-c', { mode: 'online' });
  await onboard(c, 'Inès', 'Fiat 500 2020 blanche');
  await c.locator('button.me').click();
  await until(c, 'invitation à lier Google', async () => /n'existe que sur ce téléphone/.test(await text(c)), 5);
  await shot(c, 'profil-sans-google');
  await googleClick(c, await g.token({ sub: 'G-200', given_name: 'Inès' }));
  await until(c, 'compte lié', async () => /Lié à votre compte Google/.test(await text(c)), 10);

  // Téléphone C : suppression du compte -> retour à l'accueil, et Google repart de zéro
  await c.getByRole('button', { name: 'Supprimer mon compte' }).click();
  await c.locator('.delete-account').scrollIntoViewIfNeeded();
  await shot(c, 'suppression');
  await click(c, 'Supprimer définitivement');
  await c.getByRole('button', { name: 'Continuer sans compte' }).waitFor({ timeout: 10000 });
  await googleClick(c, await g.token({ sub: 'G-200', given_name: 'Inès' }));
  await until(c, 'nouveau compte après suppression', async () => /Choisissez votre pseudonyme/.test(await text(c)), 10);
  return [a, b, c];
}

async function scenarioEmailAccount(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const sent = [];
  const open = async (name) => {
    const p = await phone(browser, base, name, { mode: 'online' });
    p.on('request', (r) => r.url().endsWith('/api/account') && sent.push(r.postData()));
    return p;
  };
  const fill = async (p, email, password) => {
    await p.getByLabel('Adresse e-mail').fill(email);
    await p.locator('.password input').fill(password);
  };
  const home = (p) => until(p, 'accueil', async () => /JE CHERCHE UNE PLACE/i.test(await text(p)), 15);

  // Téléphone A : nouveau compte, avec les erreurs les plus courantes
  const a = await open('email-a');
  await click(a, 'Créer mon compte', 300);
  await shot(a, 'nouveau-compte');
  await a.getByPlaceholder('ex. Paul', { exact: true }).fill('Paul');
  await fill(a, 'paul@exemple', 'ma voiture rouge');
  await click(a, 'Créer mon compte', 200);
  assert.match(await a.locator('.form-error').innerText(), /Adresse e-mail incorrecte/);
  await fill(a, 'Paul@Exemple.fr', '12345678');
  await click(a, 'Créer mon compte', 200);
  assert.match(await a.locator('.form-error').innerText(), /trop facile à deviner/);
  await fill(a, 'Paul@Exemple.fr', 'ma voiture rouge');
  await click(a, 'Créer mon compte', 200);
  assert.match(await a.locator('.form-error').innerText(), /conditions d'utilisation/);
  await a.locator('.terms-check input').check();
  await click(a, 'Créer mon compte', 600);
  await until(a, 'véhicule demandé', async () => /votre véhicule/.test(await text(a)), 10);
  await finishVehicle(a, 'Renault Captur 2023 rouge');
  await closeFounder(a);
  await click(a, /voiture est garée/, 500);

  // Téléphone B : mauvais mot de passe, puis le bon ; véhicule et voiture garée sont là
  const b = await open('email-b');
  await click(b, "J'ai déjà un compte", 300);
  await fill(b, 'paul@exemple.fr', 'ma voiture bleue');
  await click(b, 'Me connecter', 200);
  await until(b, 'refus', async () => /E-mail ou mot de passe incorrect/.test(await text(b)), 10);
  await fill(b, 'paul@exemple.fr', 'ma voiture rouge');
  await click(b, 'Me connecter', 200);
  await home(b);
  await closeFounder(b);
  assert.match(await text(b), /Comment est l'espace autour de votre voiture/, 'voiture garée retrouvée');
  await b.locator('button.me').click();
  await until(b, 'adresse affichée', async () => /paul@exemple\.fr/.test(await text(b)), 5);
  assert.match(await text(b), /Renault Captur rouge/, 'véhicule retrouvé');
  await b.locator('.account-ok').scrollIntoViewIfNeeded();
  await shot(b, 'profil');

  // Téléphone C : profil gardé sur ce téléphone, transformé en compte depuis « Mon profil »
  const c = await open('email-c');
  await onboard(c, 'Inès', 'Fiat 500 2020 blanche');
  await c.locator('button.me').click();
  await until(c, 'invitation à créer un compte', async () => /n'existe que sur ce téléphone/.test(await text(c)), 5);
  await click(c, 'Créer un compte avec mon e-mail', 300);
  await fill(c, 'ines@exemple.fr', 'petite fiat blanche');
  await click(c, 'Enregistrer', 300);
  await until(c, 'compte créé', async () => /✓\s*ines@exemple\.fr/.test(await text(c)), 10);

  // Mot de passe oublié : l'équipe donne un code, le téléphone B choisit un nouveau mot de passe
  const team = await browser.newPage();
  team.errors = [];
  team.on('pageerror', (e) => team.errors.push(e.message));
  await team.goto(`${base}admin.html`);
  await team.fill('#code', ADMIN_CODE);
  await team.click('#login button');
  await team.locator('#reset-email').fill('ines@exemple.fr');
  await team.getByRole('button', { name: 'Préparer un code' }).click();
  const code = await team.locator('#reset-out .code').innerText();
  assert.match(await team.locator('#reset-out a').getAttribute('href'), /^mailto:ines@exemple\.fr\?/);
  const d = await open('email-d');
  await click(d, "J'ai déjà un compte", 200);
  await d.getByLabel('Adresse e-mail').fill('ines@exemple.fr');
  await click(d, 'Mot de passe oublié ?', 300);
  await shot(d, 'mot-de-passe-oublie');
  assert.match(await d.locator('.forgot a').getAttribute('href'), /^mailto:contact\.parkavoo@gmail\.com/);
  await click(d, "J'ai reçu un code", 300);
  assert.equal(await d.getByLabel('Adresse e-mail').inputValue(), 'ines@exemple.fr', 'adresse déjà tapée gardée');
  await d.getByLabel('Code reçu par e-mail').fill(code.toLowerCase());
  await d.locator('.password input').fill('nouvelle phrase secrète');
  await click(d, 'Changer mon mot de passe', 300);
  await home(d);
  await closeFounder(d);
  assert.match(await d.locator('button.me').innerText(), /I/);

  for (const secret of ['ma voiture', 'petite fiat', 'nouvelle phrase']) assert.ok(sent.length && !sent.join('\n').includes(secret), 'le mot de passe ne quitte jamais le téléphone');
  await team.close();
  return [a, b, c, d];
}

async function scenarioNoAds(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const p = await phone(browser, base, 'pub', { mode: 'online', pos: { lat: 48.8606, lng: 2.3376 } });
  await button(p, 'Continuer sans compte').waitFor({ timeout: 10000 });
  await onboard(p, 'Pub', 'Peugeot 208 2021 blanche');
  await shot(p, 'accueil');
  assert.equal(await p.locator('.ad, ins.adsbygoogle').count(), 0, 'pas de publicité sur l’accueil');
  for (const page of ['a-propos.html', 'about.html', 'confidentialite.html', 'conditions.html', 'terms.html']) {
    await p.goto(`${base}${page}`);
    assert.equal(await p.locator('.ad, ins.adsbygoogle').count(), 0, `pas de publicité sur ${page}`);
  }
  assert.equal((await fetch(`${base}ads.txt`)).status, 404, 'plus de fichier ads.txt');
  assert.deepEqual(adRequests, [], 'aucun appel à une régie publicitaire');
  return [p];
}

async function scenarioNativeApp(browser) {
  // Pages servies sans API (comme les fichiers embarqués dans l'application), API sur un autre domaine
  const p = await phone(browser, `http://localhost:${APP_PORT}/`, 'app-ios', {
    mode: 'online',
    pos: { lat: 48.8606, lng: 2.3376 },
    nativeApi: `http://localhost:${ONLINE_PORT}/api`,
  });
  await button(p, 'Continuer sans compte').waitFor({ timeout: 10000 });
  assert.equal(await p.getByRole('button', { name: 'Google (test)' }).count(), 0, 'pas de bouton Google web dans l’application');
  await onboard(p, 'Iphone', 'Toyota Yaris 2022 grise');
  assert.match(await text(p), /Je cherche une place/i);
  assert.equal(await p.evaluate(() => navigator.serviceWorker?.controller ?? null), null);
  return [p];
}

async function scenarioPushRefreshMap(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  // faux service de notification : reçoit les messages chiffrés destinés au téléphone de Zoé
  const received = [];
  const push = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.writeHead(201).end();
    });
  });
  await new Promise((r) => push.listen(PUSH_PORT, r));
  try {
    const CAR = { lat: 48.8566, lng: 2.3522 };
    const zoe = await phone(browser, base, 'zoe', { mode: 'online', pos: { lat: 48.859, lng: 2.354 }, pushEndpoint: `http://localhost:${PUSH_PORT}/zoe` });
    const marc = await phone(browser, base, 'marc', { mode: 'online', pos: CAR });
    await onboard(zoe, 'Zoé', 'Peugeot 208 2021 blanche');
    await onboard(marc, 'Marc', 'Renault Captur 2023 rouge');

    // 1. Notifications : proposées sur l'accueil, activées en un appui
    await until(zoe, 'proposition d’activer les notifications', async () => /Être prévenu même appli fermée/.test(await text(zoe)), 10);
    await click(zoe, 'Activer les notifications', 1000);
    await until(zoe, 'notifications activées', async () => !/Être prévenu même appli fermée/.test(await text(zoe)), 10);
    const keys = await zoe.evaluate(() => window.__push);
    assert.ok(keys?.d, 'abonnement créé');

    // 2. Carte : plus grande, et en plein écran sur demande
    const h = await zoe.locator('.map').evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(h >= 0.3 * 800, `carte de l'accueil assez grande (${h}px)`);
    await click(zoe, 'Agrandir la carte', 400);
    assert.ok((await zoe.locator('.map').evaluate((el) => el.getBoundingClientRect().height)) > 700, 'carte en plein écran');
    assert.equal(await zoe.locator('.panel').isVisible(), false);
    await click(zoe, 'Réduire la carte', 400);
    assert.equal(await zoe.locator('.panel').isVisible(), true);

    // 3. Rafraîchissement sur un formulaire : on reste dessus, avec ce qui était choisi
    await click(zoe, 'Je cherche une place', 500);
    await click(zoe, /^Ma position$/);
    await radio(zoe, '800 m');
    await zoe.reload();
    await until(zoe, 'formulaire retrouvé après rafraîchissement', async () => /Lancer la recherche/i.test(await text(zoe)), 10);
    assert.equal(await zoe.locator('input.place-input').first().inputValue(), 'Ma position');
    assert.equal(await zoe.getByRole('radio', { name: '800 m', exact: true }).getAttribute('aria-checked'), 'true');
    // (abonnement gardé par le navigateur ; renvoyé au serveur à l'ouverture)
    await until(zoe, 'abonnement renvoyé au serveur', async () => !!(await zoe.evaluate(() => window.__push)), 10);
    const keys2 = await zoe.evaluate(() => window.__push);
    await click(zoe, 'Lancer la recherche', 800);

    // 4. Rafraîchissement pendant la recherche : jamais l'écran d'inscription, la recherche continue
    await zoe.reload();
    await zoe.waitForSelector('.panel');
    assert.doesNotMatch(await text(zoe), /Continuer sans compte|Créer mon compte|Créer mon profil/);
    await until(zoe, 'recherche retrouvée', async () => /Recherche en cours|places? compatibles?|Nous cherchons/i.test(await text(zoe)), 10);

    // 5. Marc annonce son départ : Zoé reçoit la proposition en notification, chiffrée pour elle seule
    await announce(marc, '10 min');
    await until(marc, 'proposition envoyée', async () => received.length > 0 || /proposition est en cours/i.test(await text(marc)), 20);
    await until(zoe, 'notification reçue', async () => received.length > 0, 20);
    const msg = received.at(-1);
    assert.equal(msg.url, '/zoe');
    assert.equal(msg.headers['content-encoding'], 'aes128gcm');
    assert.match(msg.headers.authorization, /^vapid /);
    const ecdh = createECDH('prime256v1');
    let payload = null;
    for (const k of [keys2, keys]) {
      try {
        ecdh.setPrivateKey(Buffer.from(k.d, 'base64url'));
        payload = JSON.parse(ece.decrypt(msg.body, { version: 'aes128gcm', privateKey: ecdh, authSecret: Buffer.from(k.auth, 'base64url') }).toString());
        break;
      } catch {
        /* clé de l'abonnement précédent */
      }
    }
    assert.ok(payload, 'message déchiffrable par le téléphone de Zoé');
    assert.equal(payload.title, 'Une place va se libérer pour vous');
    assert.equal(payload.kind, 'proposal');

    // 6. Profil : notifications indiquées comme activées
    await until(zoe, 'proposition à l’écran', async () => /je veux cette place/i.test(await text(zoe)), 20);
    await click(zoe, 'Non merci', 600);
    await zoe.locator('button.me').click();
    await zoe.waitForTimeout(300);
    assert.match(await text(zoe), /Activées sur ce téléphone/);

    // 7. Notifications bloquées dans les réglages, puis réautorisées : l'appli le voit et se réabonne
    const retour = () => zoe.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await zoe.evaluate(() => localStorage.setItem('e2e-notif', 'denied'));
    await retour();
    await until(zoe, 'notifications signalées bloquées', async () => /Notifications bloquées pour Parkavoo/.test(await text(zoe)), 5);
    assert.ok(await button(zoe, 'Réessayer').isVisible());
    const before = (await zoe.evaluate(() => window.__push)).d;
    await zoe.evaluate(async () => {
      localStorage.setItem('e2e-notif', 'granted'); // l'utilisateur a réautorisé dans les réglages…
      const reg = await navigator.serviceWorker.ready;
      await (await reg.pushManager.getSubscription())?.unsubscribe(); // … et le téléphone a supprimé l'abonnement
    });
    await retour();
    await until(zoe, 'notifications de nouveau actives', async () => /Activées sur ce téléphone/.test(await text(zoe)), 5);
    await until(zoe, 'réabonnement automatique', async () => (await zoe.evaluate(() => window.__push)).d !== before, 10);
    await click(zoe, /^Fermer$/);
    return [zoe, marc];
  } finally {
    push.close();
  }
}

async function scenarioReportGuidance(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const SPOT = { lat: 48.8606, lng: 2.3376 };
  const ana = await phone(browser, base, 'ana', { mode: 'online', pos: SPOT });
  const bob = await phone(browser, base, 'bob', { mode: 'online', pos: { lat: 48.8625, lng: 2.3395 } });
  await onboard(ana, 'Ana', 'Renault Clio 2020 bleue');
  await onboard(bob, 'Bob', 'Peugeot 208 2021 blanche');

  await click(ana, 'Je signale une place libre', 500);
  await ana.getByRole('radio', { name: /^Normale\b/i }).click();
  await ana.getByRole('radio', { name: 'Gratuite', exact: true }).click();
  await shot(ana, 'signalement');
  await click(ana, 'Signaler cette place', 800);

  await click(bob, 'Je cherche une place', 500);
  await click(bob, /^Ma position$/);
  await radio(bob, 'Gratuites seulement');
  await bob.getByLabel('Ma voiture est électrique').check();
  await bob.getByText('Quelles places ?').scrollIntoViewIfNeeded();
  await shot(bob, 'places-souhaitees');
  await click(bob, 'Lancer la recherche', 800);
  await until(bob, 'place signalée listée', async () => /PLACE SIGNALÉE/.test(await text(bob)), 15);
  assert.match(await text(bob), /Gratuite/);
  await shot(bob, 'place-signalee');
  await click(bob, /^Y aller$/, 500);
  await until(bob, 'guidage vers la place signalée', async () => /Tournez à (droite|gauche), Rue de la Place/.test(await text(bob)), 10);
  assert.match(await text(bob), /Votre recherche continue/);
  assert.match(await text(bob), /Guidage en cours/);
  assert.ok((await bob.locator('path.route-line').count()) >= 1, 'trajet sur la carte');
  await until(bob, 'consigne vocale', async () => (await bob.evaluate(() => window.__spoken)).some((t) => /tournez à (droite|gauche)/.test(t)), 5);

  // la voix se coupe d'un appui
  await click(bob, 'Couper la voix');
  assert.ok(await button(bob, 'Activer la voix').isVisible());
  await click(bob, 'Arrêter le guidage', 400);
  assert.equal(await bob.locator('.nav-banner').count(), 0);
  assert.equal(await bob.locator('path.route-line').count(), 0, 'trajet effacé');
  assert.match(await text(bob), /Gratuites seulement/);
  await click(bob, 'Arrêter la recherche', 600);
  await click(bob, 'Je cherche une place', 500);
  assert.ok(await bob.getByLabel('Ma voiture est électrique').isChecked(), 'choix retenu sur le téléphone');
  assert.ok(!(await bob.getByLabel(/carte de stationnement handicap/).isChecked()));
  return [ana, bob];
}

/** Retrouver sa voiture à pied, adresse « Maison », alerte programmée, classement du quartier. */
async function scenarioExtras(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const CAR = { lat: 48.853, lng: 2.369 };
  const HOME = { lat: 48.8566, lng: 2.369 }; // ~400 m au nord de la voiture
  const zoe = await phone(browser, base, 'zoe', { mode: 'online', pos: CAR });
  const max = await phone(browser, base, 'max', { mode: 'online', pos: { lat: 48.8575, lng: 2.3705 } });
  await onboard(zoe, 'Zoé', 'Renault Clio 2020 bleue');
  await onboard(max, 'Max', 'Peugeot 208 2021 blanche');

  // 1. Retrouver ma voiture : guidage à pied
  await click(zoe, 'Ma voiture est garée à ma position', 600);
  await click(zoe, /^NORMAL\b/i, 500);
  await zoe.evaluate((p) => localStorage.setItem('pe-sim-pos', JSON.stringify(p)), HOME);
  await zoe.reload();
  await zoe.waitForSelector('#app');
  await until(zoe, 'bouton « Retrouver ma voiture »', async () => /Retrouver ma voiture · \d+ m/.test(await text(zoe)), 15);
  await click(zoe, /Retrouver ma voiture/, 600);
  await until(zoe, 'guidage à pied', async () => /Tournez à (droite|gauche)/.test(await text(zoe)), 10);
  assert.ok(zoe.routeCalls.some((q) => q.foot), 'itinéraire calculé à pied');
  assert.match(await text(zoe), /À pied : \d+ m/);
  const links = await zoe.locator('.walk-card [data-nav]').evaluateAll((a) => a.map((x) => x.href));
  assert.ok(links.some((h) => /travelmode=walking/.test(h)), 'Google Maps à pied');
  assert.ok(!links.some((h) => /waze/.test(h)), 'pas de Waze à pied');
  assert.equal(await zoe.locator('.actions').count(), 0, "l'accueil laisse la place au guidage");
  await click(zoe, 'Arrêter le guidage', 400);
  assert.equal(await zoe.locator('.walk-card').count(), 0);

  // 2. Adresse « Maison » enregistrée, proposée ensuite en un appui
  await click(zoe, 'Je cherche une place', 500);
  await click(zoe, /^Ma position$/, 400);
  await click(zoe, 'Enregistrer cette adresse', 300);
  await zoe.locator('.fav-form').getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await until(zoe, 'adresse enregistrée', async () => /Adresse enregistrée : « Maison »/.test(await text(zoe)), 10);
  await zoe.locator('.place-clear').click();
  await click(zoe, /Maison/, 300);
  assert.equal(await zoe.locator('.place-input').inputValue(), 'Maison');
  await click(zoe, 'Annuler', 400);

  // 3. Alerte « Maison », toute la journée : prévenue quand Max annonce son départ tout près
  await zoe.locator('.home-link', { hasText: 'Alertes' }).click();
  await until(zoe, 'formulaire d’alerte', async () => /Me prévenir quand une place se libère/i.test(await text(zoe)), 5);
  assert.equal(await zoe.locator('.place-input').inputValue(), 'Maison', 'Maison proposée par défaut');
  await click(zoe, 'Tous les jours', 200);
  await zoe.locator('.time-range input').nth(0).fill('00:00');
  await zoe.locator('.time-range input').nth(1).fill('00:00');
  await zoe.getByLabel('Ma voiture est électrique').check();
  await zoe.getByText('Quelles places ?').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(zoe, 'alerte-places');
  await click(zoe, 'Créer l’alerte', 800);
  await until(zoe, 'alerte créée', async () => (await button(zoe, 'Alertes : 1 alerte active').count()) === 1, 10);
  await announce(max, '10 min');
  await until(zoe, 'alerte reçue', async () => /Une place va se libérer à \d+ m de « Maison » \(dans 10 min\)/.test(await text(zoe)), 40);
  await click(zoe, 'Chercher une place là-bas', 600);
  assert.equal(await zoe.locator('.place-input').inputValue(), 'Maison', 'recherche pré-remplie');
  assert.ok(await zoe.getByLabel('Ma voiture est électrique').isChecked(), 'mêmes places que l’alerte');
  await click(zoe, 'Lancer la recherche', 800);
  await until(zoe, 'place de Max proposée', async () => /proposée|Une place va se libérer pour vous/i.test(await text(zoe)), 20);

  // 4. Classement du quartier (vide, ou avec les échanges des autres scénarios ; jamais Ana, qui n'a rien donné)
  const ana = await phone(browser, base, 'ana-classement', { mode: 'online', pos: HOME });
  await onboard(ana, 'Ana', 'Renault Captur 2023 rouge');
  await ana.locator('.home-link', { hasText: 'Classement' }).click();
  await until(ana, 'classement', async () => /Personne n'a encore donné de place ici|\d+ places? données?/.test(await text(ana)), 10);
  assert.equal(await ana.locator('.board-row', { hasText: 'Ana' }).count(), 0);
  await ana.getByLabel(/Apparaître dans le classement/).uncheck();
  await until(ana, 'retrait du classement', async () => /Vous n’apparaissez plus dans le classement/.test(await text(ana)), 5);

  // Mon profil : adresses et alertes
  await zoe.getByRole('button', { name: 'Mon profil' }).click();
  await until(zoe, 'profil', async () => /Mes adresses/.test(await text(zoe)), 5);
  const prof = await text(zoe);
  assert.match(prof, /Mes alertes[\s\S]*Maison[\s\S]*tous les jours, toute la journée · à moins de 500 m/);
  return [zoe, max, ana];
}

/** Personne ne part : créer une alerte, pendant la recherche puis après son arrêt. */
async function scenarioNoResult(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const HERE = { lat: 48.83, lng: 2.29 }; // loin des places des autres scénarios
  const nina = await phone(browser, base, 'nina', { mode: 'online', pos: HERE });
  const tom = await phone(browser, base, 'tom', { mode: 'online', pos: { lat: 48.8302, lng: 2.2902 } });
  await onboard(nina, 'Nina', 'Renault Clio 2020 bleue');
  await onboard(tom, 'Tom', 'Peugeot 208 2021 blanche');
  await searchHere(nina);
  await until(nina, 'aucun départ', async () => /Aucun départ annoncé/.test(await text(nina)), 10);
  await fits(nina, 'recherche sans résultat');
  await shot(nina, 'sans-resultat');

  // le formulaire est pré-rempli et la recherche continue derrière
  await click(nina, 'Créer une alerte ici', 500);
  assert.equal(await nina.locator('.place-input').inputValue(), 'Ma position');
  await shot(nina, 'alerte');
  await click(nina, 'Annuler', 400);
  assert.match(await text(nina), /Recherche en cours/);
  await click(nina, 'Créer une alerte ici', 500);
  await click(nina, 'Créer l’alerte', 800);
  await until(nina, 'retour à la recherche', async () => /Recherche en cours/.test(await text(nina)), 10);
  assert.ok(await button(nina, 'Voir mon alerte ici').isVisible());

  // une place se libère pendant qu'on choisit un endroit sur la carte : la proposition passe devant
  await click(nina, 'Voir mon alerte ici', 500);
  await click(nina, 'Choisir sur la carte', 500);
  await announce(tom, '10 min');
  await until(nina, 'proposition devant le formulaire', async () => button(nina, 'Je veux cette place').isVisible(), 40);
  assert.equal(await nina.locator('.pick-sheet').count(), 0, 'choix sur la carte refermé');
  await click(nina, 'Non merci', 600);
  await click(nina, 'Annuler', 400);
  await until(nina, 'recherche toujours là', async () => /Recherche en cours/.test(await text(nina)), 10);
  await click(nina, 'Arrêter la recherche', 600);
  assert.equal(await nina.locator('.ended-head').count(), 0, "arrêtée à la main : rien à proposer");

  // arrêt automatique (45 min) : message du serveur ajouté à sa réponse, sans attendre
  const zac = await phone(browser, base, 'zac', { mode: 'online', pos: HERE });
  await onboard(zac, 'Zac', 'Renault Clio 2020 bleue');
  await zac.context().route(/\/api\//, async (r) => {
    const res = await r.fetch();
    const body = await res.json().catch(() => null);
    if (body?.view?.me) {
      body.view.inbox = [
        ...(body.view.inbox || []),
        { id: 999999, at: body.view.now, kind: 'search_ended', level: 'info', text: 'Recherche arrêtée automatiquement après 45 min. Relancez-la si besoin.', data: { dest: { ...HERE, label: 'Rue Test' }, radiusM: 400, since: body.view.now - 45 * 60000 } },
      ];
    }
    await r.fulfill({ response: res, json: body });
  });
  await zac.reload();
  await until(zac, 'proposition après l’arrêt', async () => /Aucune place trouvée cette fois/.test(await text(zac)), 15);
  await shot(zac, 'arret-automatique');
  await fits(zac, 'accueil après une recherche arrêtée');
  await click(zac, 'Créer une alerte ici', 500);
  assert.equal(await zac.locator('.place-input').inputValue(), 'Rue Test');
  await click(zac, 'Annuler', 400);
  await zac.locator('.ended-head').getByRole('button', { name: 'Fermer' }).click();
  await until(zac, 'message refermé', async () => (await zac.locator('.ended-head').count()) === 0, 5);
  return [nina, tom, zac];
}

async function scenarioEnglish(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const eva = await phone(browser, base, 'eva-english', { mode: 'online', pos: { lat: 48.8566, lng: 2.3522 } });
  await until(eva, 'premier écran', async () => /Transmettez votre place/.test(await text(eva)), 10);
  await eva.getByRole('radio', { name: /English/ }).click();
  await until(eva, 'premier écran en anglais', async () => /Hand over your parking spot/.test(await text(eva)), 10);
  const t = await text(eva);
  assert.doesNotMatch(t, /Transmettez votre place|Je cherche une place/);
  assert.match(t, /I'm looking for a spot/);
  assert.equal(await eva.evaluate(() => document.documentElement.lang), 'en');
  // le choix reste après un rafraîchissement, et on peut revenir au français
  await eva.reload();
  await until(eva, 'anglais gardé', async () => /Hand over your parking spot/.test(await text(eva)), 10);
  await eva.getByRole('radio', { name: /Français/ }).click();
  await until(eva, 'retour au français', async () => /Transmettez votre place/.test(await text(eva)), 10);
  return [eva];
}

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

async function scenarioReferralInstall(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const paul = await phone(browser, base, 'paul-parrain', { mode: 'online', pos: { lat: 48.85, lng: 2.34 } });
  // membres fondateurs : annoncé avant l'inscription, avec le vrai prochain numéro
  await until(paul, 'prochain numéro de fondateur', async () => /Prochain numéro : n° \d+/.test(await text(paul)), 10);
  await onboard(paul, 'Paul', 'Renault Captur 2023 rouge', { keepFounder: true });
  assert.match(await text(paul), /Vous êtes membre fondateur/);
  const label = await paul.locator('canvas.founder-ticket').getAttribute('aria-label');
  const founder = Number(/^Carte de membre fondateur n° (\d+)$/.exec(label)[1]);
  assert.ok(founder >= 1);
  await paul.evaluate(() => {
    navigator.canShare = (d) => d.files.length === 1;
    navigator.share = async (d) => (window.__card = { text: d.text, type: d.files[0].type, size: d.files[0].size });
  });
  await click(paul, 'Envoyer ma carte à un ami', 300);
  const card = await paul.evaluate(() => window.__card);
  assert.match(card.text, new RegExp(`membre fondateur n° ${founder} de Parkavoo[\\s\\S]*https://parkavoo\\.com/\\?parrain=[A-Z2-9]{6}$`));
  assert.ok(card.type === 'image/png' && card.size > 20000, `image de la carte : ${card.size} octets`);
  await shot(paul, 'fondateur');
  await click(paul, /^Continuer$/, 300);
  assert.doesNotMatch(await text(paul), /Vous êtes membre fondateur/);
  assert.ok(await button(paul, 'Inviter').isVisible());
  await paul.locator('button.me').click();
  await paul.waitForTimeout(300);
  assert.equal(await paul.locator('canvas.founder-ticket').getAttribute('aria-label'), label, 'même numéro dans le profil');
  const code = (await paul.locator('[data-ref-code]').innerText()).trim();
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.match(await text(paul), /Aucun ami inscrit avec votre code/);
  assert.match(await text(paul), /vous gagnez \+10 points et lui \+5\./);
  // partage : le lien contient le code
  await paul.evaluate(() => (navigator.share = async (d) => (window.__shared = d)));
  await click(paul, "Partager mon lien d'invitation", 300);
  const shared = await paul.evaluate(() => window.__shared);
  // le lien mène au site de présentation, qui transmet le code à l'application
  assert.equal(shared.url, `https://parkavoo.com/?parrain=${code}`);
  assert.match(shared.text, new RegExp(`Mon code de parrainage : ${code}`));

  // Nina ouvre le lien sur son iPhone, depuis le bouton « Installer » du site de présentation
  const nina = await phone(browser, base, 'nina', { mode: 'online', pos: { lat: 48.851, lng: 2.341 }, userAgent: IPHONE_UA, url: `${base}?parrain=${code.toLowerCase()}&installer=1` });
  await until(nina, 'invitation affichée', async () => new RegExp(`Un ami vous invite \\(code ${code}\\)`).test(await text(nina)), 10);
  assert.doesNotMatch(await text(nina), /Installer Parkavoo/, "l'inscription passe avant l'installation");
  assert.doesNotMatch(nina.url(), /parrain|installer/, 'adresse nettoyée');
  await onboard(nina, 'Nina', 'Peugeot 208 2021 blanche');
  await until(nina, 'invitation enregistrée', async () => /Invitation de Paul enregistrée/.test(await text(nina)), 10);
  // accueil sur iPhone : l'aide à l'installation s'ouvre une fois inscrit
  await until(nina, 'aide à l’installation', async () => /Sur l'écran d'accueil/.test(await text(nina)), 10);
  assert.doesNotMatch(await text(nina), /Être prévenu même appli fermée/);
  await nina.locator('[role=dialog]').getByRole('button', { name: 'Plus tard' }).click();
  await nina.waitForTimeout(300);
  assert.doesNotMatch(await text(nina), /Installer Parkavoo sur votre téléphone/);
  await nina.locator('button.me').click();
  await nina.waitForTimeout(300);
  assert.match(await text(nina), /Parrainé par Paul\. Faites votre premier échange pour recevoir \+5 points/);
  assert.match(await text(nina), /Installer Parkavoo sur ce téléphone/);

  // Paul voit son filleul
  await click(paul, /^Fermer$/);
  await paul.reload();
  await paul.waitForSelector('.panel');
  assert.doesNotMatch(await text(paul), /Vous êtes membre fondateur/, 'affiché une seule fois');
  await until(paul, 'notification de parrainage', async () => /Nina a rejoint Parkavoo avec votre code/.test(await text(paul)), 15);
  await paul.locator('button.me').click();
  await until(paul, 'filleul visible dans le profil', async () => /1 ami inscrit · 0 premier échange · \+0 points gagnés/.test(await text(paul)), 10);
  assert.match(await text(paul), /Nina en attente du premier échange/);
  return [paul, nina];
}

async function scenarioLocationBack(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  const HERE = { latitude: 48.853, longitude: 2.349 };
  const eve = await phone(browser, base, 'eve', { mode: 'online', gps: true });
  const ctx = eve.context();
  const retour = () => eve.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await onboard(eve, 'Ève', 'Renault Clio 2020 bleue');
  // 1. Localisation refusée : message, sans bloquer l'appli
  await until(eve, 'localisation bloquée', async () => /Localisation bloquée/.test(await text(eve)), 10);
  assert.equal(await button(eve, 'Ma voiture est garée à ma position').isEnabled(), false);
  // 2. Autorisée dans les réglages, puis retour dans l'appli : la position revient toute seule
  await ctx.grantPermissions(['geolocation']);
  await ctx.setGeolocation(HERE);
  await eve.waitForTimeout(3100);
  await retour();
  await until(eve, 'position retrouvée au retour', async () => !/Localisation bloquée/.test(await text(eve)) && (await button(eve, 'Ma voiture est garée à ma position').isEnabled()), 10);
  // 3. Coupée par le téléphone pendant que l'appli était en arrière-plan : détecté au retour ;
  //    rendue ensuite : relance automatique (changement de réglage) ou bouton « Réessayer »
  await ctx.clearPermissions();
  await until(eve, 'nouveau refus détecté au retour', async () => {
    await eve.waitForTimeout(3100); // GPS relancé au plus toutes les 3 s
    await retour();
    await eve.waitForTimeout(300);
    return /Localisation bloquée/.test(await text(eve));
  }, 40);
  await ctx.grantPermissions(['geolocation']);
  await eve.waitForTimeout(500);
  if (await button(eve, 'Réessayer').isVisible().catch(() => false)) await click(eve, 'Réessayer', 800);
  await until(eve, 'position retrouvée', async () => !/Localisation bloquée/.test(await text(eve)), 10);
  return [eve];
}

async function scenarioTrackingLost(browser) {
  const base = `http://localhost:${ONLINE_PORT}/`;
  // loin des autres scénarios, pour ne pas être proposé à leurs conducteurs
  const max = await phone(browser, base, 'max', { mode: 'online', pos: { lat: 45.76, lng: 4.835 } });
  const zoe = await phone(browser, base, 'zoe', { mode: 'online', gps: true });
  await zoe.context().grantPermissions(['geolocation']);
  await zoe.context().setGeolocation({ latitude: 45.7635, longitude: 4.835 });
  await onboard(max, 'Max', 'Renault Captur 2023 rouge');
  await onboard(zoe, 'Zoé', 'Peugeot 208 2021 blanche', { plate: 'FT-317-BX' });
  await announce(max, '10 min');
  await searchHere(zoe);
  await until(zoe, 'proposition reçue', async () => /je veux cette place/i.test(await text(zoe)), 20);
  await click(zoe, 'Je veux cette place', 800);
  await until(max, 'demande au donneur', async () => /souhaite récupérer votre place/.test(await text(max)), 20);
  await click(max, /^Accepter$/, 1000);
  await until(max, 'Zoé en route', async () => /Zoé arrive – environ \d+ min/.test(await text(max)), 20);
  assert.doesNotMatch(await text(max), /plus à jour/);

  // 1. Celle qui roule est prévenue avant d'ouvrir l'autre appli
  await click(zoe, /Waze, Maps/, 400);
  assert.match(await zoe.locator('.modal').innerText(), /Max ne vous voit plus avancer : votre position n'est plus envoyée/);
  await shot(zoe, 'avant-waze');

  // 2. Parkavoo passe en arrière-plan : plus de GPS, mais les appels au serveur continuent
  const away = (hidden) =>
    zoe.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await away(true);
  await until(max, 'position plus à jour', async () => /La position de Zoé n'est plus à jour[\s\S]*Ne partez pas avant \d+ h \d+/.test(await text(max)), 75);
  assert.match(await text(max), /Dernière position de Zoé reçue il y a 1 min/);
  assert.doesNotMatch(await text(max), /Zoé arrive – environ/);
  await shot(max, 'position-perdue');
  await fits(max, 'position plus à jour');

  // 3. Retour dans Parkavoo : la position repart, le message disparaît
  await away(false);
  await until(max, 'position de nouveau à jour', async () => /Zoé arrive – environ \d+ min/.test(await text(max)) && !/plus à jour/.test(await text(max)), 20);
  return [max, zoe];
}

// ---------------------------------------------------------------------------

const { chromium } = await loadPlaywright();
const google = await fakeGoogle();
const tmp = mkdtempSync(join(tmpdir(), 'pe-e2e-'));
const jwksFile = join(tmp, 'jwks.json');
writeFileSync(jwksFile, JSON.stringify(google.jwks));
const ADMIN_CODE = 'code-de-test-e2e';
const googleEnv = { ADMIN_CODE, GOOGLE_CLIENT_ID: TEST_CLIENT_ID, GOOGLE_TEST_JWKS_FILE: jwksFile };
const EXTERNAL = !!process.env.E2E_EXTERNAL;
const servers = [
  ...(EXTERNAL ? [] : [startServer(ONLINE_PORT, ['--memory'], googleEnv)]),
  startServer(APP_PORT, ['--static']),
];
let failed = 0;
try {
  await waitHttp(`http://localhost:${ONLINE_PORT}/api/health`);
  await waitHttp(`http://localhost:${APP_PORT}/index.html`);
  const browser = await chromium.launch({ headless: !HEADED });
  for (const [name, fn] of [
    ['En ligne : transmission entre deux téléphones', scenarioOnline],
    ['Plus de mode démo', scenarioNoDemo],
    ['Limite du jour atteinte', scenarioDailyLimit],
    ['Comptes Google', scenarioGoogle],
    ['Compte par e-mail', scenarioEmailAccount],
    ['Sans publicité', scenarioNoAds],
    ["Application iPhone (simulée dans le navigateur)", scenarioNativeApp],
    ['Notifications, rafraîchissement et grande carte', scenarioPushRefreshMap],
    ['Guidage vers une place signalée', scenarioReportGuidance],
    ['Parrainage et installation', scenarioReferralInstall],
    ['Localisation coupée puis retrouvée', scenarioLocationBack],
    ["Suivi GPS arrêté par une autre appli", scenarioTrackingLost],
    ['Voiture, adresses, alertes et classement', scenarioExtras],
    ['Recherche sans résultat', scenarioNoResult],
    ['Langue anglaise', scenarioEnglish],
  ].filter(([name]) => !ONLY || name.toLowerCase().includes(ONLY))) {
    const t0 = Date.now();
    try {
      const pages = await fn(browser);
      const errors = pages.flatMap((p) => p.errors);
      assert.deepEqual(errors, [], `erreurs dans la page :\n${errors.join('\n')}`);
      console.log(`ok - ${name} (${Math.round((Date.now() - t0) / 1000)} s)`);
      await Promise.all(pages.map((p) => p.context().close()));
    } catch (e) {
      failed++;
      console.log(`ÉCHEC - ${name}\n${e.stack || e}`);
    }
  }
  await browser.close();
} finally {
  if (I18N_SEEN) writeFileSync(process.env.E2E_I18N_COLLECT, JSON.stringify([...I18N_SEEN], null, 1));
  for (const s of servers) s.kill();
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} scénario(s) en échec` : '\nTous les scénarios E2E sont passés.');
process.exit(failed ? 1 : 0);
