// Site de présentation (dossier site/) : fichiers présents, liens vers l'application, mentions.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../site/', import.meta.url));
const html = readFileSync(`${dir}index.html`, 'utf8');

test('chaque image, feuille de style et script du site existe', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]).filter((r) => !r.startsWith('mailto'));
  assert.ok(refs.length > 10);
  for (const r of refs) assert.ok(existsSync(dir + r.split('?')[0]), `fichier manquant : site/${r}`);
});

test("les boutons mènent à l'application (installation ou ouverture)", () => {
  const app = [...html.matchAll(/data-app="(\w+)" href="([^"]+)"/g)];
  assert.ok(app.length >= 6);
  for (const [, kind, href] of app) {
    assert.ok(['install', 'open'].includes(kind));
    assert.equal(href, kind === 'install' ? 'https://app.parkavoo.com/?installer=1' : 'https://app.parkavoo.com/');
  }
  assert.match(readFileSync(`${dir}site.js`, 'utf8'), /var APP_URL = 'https:\/\/app\.parkavoo\.com\/';/);
});

test('éditeur, contact et pages légales présents ; rien à compléter', () => {
  // nom de l'éditeur : dans les pages légales de l'appli, pas sur le site de présentation
  assert.doesNotMatch(html, /Vandecandelaere/);
  assert.match(html, /mailto:contact\.parkavoo@gmail\.com/);
  for (const p of ['mentions-legales', 'confidentialite', 'legal-notice', 'privacy']) {
    assert.match(readFileSync(new URL(`../public/${p}.html`, import.meta.url), 'utf8'), /Fabien Vandecandelaere/, p);
  }
  for (const p of ['mentions-legales.html', 'confidentialite.html']) assert.match(html, new RegExp(`data-app-page="${p}"`));
  assert.doesNotMatch(html, /COMPLÉTER|TODO|lorem/i);
});

test('configuration Netlify du site', () => {
  const toml = readFileSync(`${dir}netlify.toml`, 'utf8');
  assert.match(toml, /publish = "\."/);
});

test('chiffres : lus en direct dans l’application, jamais écrits en dur dans la page', () => {
  const js = readFileSync(`${dir}site.js`, 'utf8');
  assert.match(js, /fetch\(APP_URL \+ 'api\/stats'/);
  assert.match(js, /var MIN_COUNT = 100;/, 'les petits chiffres restent cachés');
  assert.match(js, /var MIN_REVIEWS = 10;/);
  // les cases de chiffres sont vides tant que l'application n'a pas répondu
  for (const m of html.matchAll(/<b data-value>([^<]*)<\/b>/g)) assert.equal(m[1], '');
  assert.match(html, /<section id="chiffres" class="stats-band" hidden>/);
});

test('aperçu des liens partagés : adresse complète du site', () => {
  assert.match(html, /<meta property="og:image" content="https:\/\/parkavoo\.com\/img\/partage\.jpg\?v=9" \/>/);
  assert.match(html, /<meta property="og:url" content="https:\/\/parkavoo\.com\/" \/>/);
});

test('slogan : en grand en haut, en bas de page et dans l’aperçu des liens partagés', () => {
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  for (const [page, un, deux] of [[html, 'Parkavoo,', 'une place à vous.'], [en, 'Parkavoo,', 'a spot for you.']]) {
    assert.ok(page.includes(`<h1 class="slogan">${un}<br />${deux}</h1>`));
    assert.ok(page.includes(`<p class="tagline">${un} ${deux}</p>`));
    assert.ok(page.includes(`<meta property="og:title" content="${un} ${deux.slice(0, -1)}" />`));
  }
});

test('dons : partie « Soutenir Parkavoo » cachée tant que le lien est vide', () => {
  assert.match(html, /<section id="soutenir" class="section alt" data-donate-box hidden>/);
  assert.match(readFileSync(`${dir}site.js`, 'utf8'), /var DONATION_URL = '(https:\/\/\S+)?';/);
});

test('sans publicité : ni code AdSense ni ads.txt sur le site', () => {
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  for (const page of [html, en]) assert.doesNotMatch(page, /adsbygoogle|google-adsense-account|googlesyndication/);
  assert.ok(!existsSync(`${dir}ads.txt`));
});

describe('Version anglaise du site (site/en/)', () => {
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  const enDir = `${dir}en/`;

  test('chaque image, feuille de style et script existe', () => {
    const refs = [...en.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]);
    assert.ok(refs.length > 10);
    for (const r of refs) assert.ok(existsSync(new URL(r, `file://${enDir}`)), `fichier manquant depuis site/en/ : ${r}`);
  });

  test("les boutons ouvrent l'application en anglais", () => {
    const app = [...en.matchAll(/data-app="(\w+)" href="([^"]+)"/g)];
    assert.ok(app.length >= 6);
    for (const [, kind, href] of app) {
      assert.equal(href, kind === 'install' ? 'https://app.parkavoo.com/?installer=1&lang=en' : 'https://app.parkavoo.com/?lang=en');
    }
  });

  test('pages légales en anglais, existantes dans l’application', () => {
    for (const p of ['about.html', 'legal-notice.html', 'privacy.html']) {
      assert.match(en, new RegExp(`data-app-page="${p}"`));
      assert.ok(existsSync(fileURLToPath(new URL(`../public/${p}`, import.meta.url))), `public/${p} manquant`);
    }
    assert.doesNotMatch(en, /Vandecandelaere/);
    assert.match(en, /mailto:contact\.parkavoo@gmail\.com/);
  });

  test('liens de langue dans les deux sens, et mêmes blocs dynamiques', () => {
    assert.match(en, /<html lang="en">/);
    assert.match(en, /hreflang="fr" href="https:\/\/parkavoo\.com\/"/);
    assert.match(html, /hreflang="en" href="https:\/\/parkavoo\.com\/en\/"/);
    assert.match(en, /<link rel="canonical" href="https:\/\/parkavoo\.com\/en\/" \/>/);
    for (const hook of ['data-stat="members"', 'data-stat="likes"', 'data-stats-line', 'data-stat-installs', 'data-stat-join', 'data-donate-box', 'id="invite"', 'data-device="ios"']) {
      assert.ok(html.includes(hook) && en.includes(hook), `bloc ${hook} présent dans les deux versions`);
    }
    assert.doesNotMatch(en, /Ouvrir l'appli|Comment ça marche|Questions fréquentes/, 'pas de français oublié');
  });

  test('aperçu des liens partagés : image en anglais', () => {
    assert.match(en, /<meta property="og:image" content="https:\/\/parkavoo\.com\/img\/en\/share\.jpg\?v=9" \/>/);
    assert.ok(existsSync(`${dir}img/en/share.jpg`));
  });
});

test('Google Search Console : balise de vérification sur la page d’accueil', () => {
  assert.match(html, /<meta name="google-site-verification" content="[\w-]{20,}" \/>/);
  // parkavoo.com : sans cette ligne, Google retire l'accès à la Search Console
  assert.match(html, /google-site-verification" content="uNB6cF6N3IKvcG87NT362X4tbeyyp8L9hD4kQRory_E"/);
});

test('animations : jamais nécessaires pour lire la page, coupées si le visiteur les réduit', () => {
  const css = readFileSync(`${dir}style.css`, 'utf8');
  const js = readFileSync(`${dir}site.js`, 'utf8');
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  for (const page of [html, en]) {
    assert.match(page, /prefers-reduced-motion: reduce\)'\)\.matches\) document\.documentElement\.classList\.add\('anim'\)/);
    // si le script ne se charge pas, les blocs cachés réapparaissent
    assert.match(page, /site\.js" onerror="document\.documentElement\.classList\.remove\('anim'\)"/);
  }
  // un bloc n'est caché que sous « .anim »
  assert.match(css, /\n\.anim \[data-reveal\] \{\s+opacity: 0;/);
  assert.doesNotMatch(css, /\n\[data-reveal\] \{/);
  assert.match(js, /if \(!root\.classList\.contains\('anim'\)\) return;/);
});

test('français et anglais : mêmes parties, dans le même ordre, et une page courte', () => {
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  const shape = (page) => [...page.matchAll(/<(section|article|details|li|img|svg)\b(?: class="([^"]*)")?/g)].map((m) => `${m[1]}.${m[2] || ''}`);
  assert.deepEqual(shape(en), shape(html));
  for (const page of [html, en]) {
    // (le bloc des dons, caché tant qu'il n'y a pas de lien, ne compte pas)
    const main = page.slice(page.indexOf('<main>'), page.indexOf('</main>')).replace(/<section id="[^"]*"[^>]*data-donate-box[\s\S]*?<\/section>/, '');
    const words = main.replace(/<\/?i\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).length;
    assert.ok(words < 780, `${words} mots : la page doit rester courte`);
  }
});

test("bienfaits : l'écologie est mise en avant, sans chiffre inventé", () => {
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  for (const [page, id, title, kicker] of [[html, 'bienfaits', "Chercher moins, c'est polluer moins", 'Moins de tours, moins de pollution'], [en, 'benefits', 'Less searching means less pollution', 'Fewer laps, less pollution']]) {
    const part = new RegExp(`<section id="${id}"[\\s\\S]*?</section>`).exec(page)[0];
    assert.ok(part.includes(title));
    assert.ok(page.includes(`<p class="kicker">🌱 ${kicker}</p>`));
    assert.ok(page.includes(`<a href="#${id}">`));
    assert.equal((part.match(/<li /g) || []).length, 4);
    assert.doesNotMatch(part.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ''), /\d/, 'pas de chiffre sans source vérifiée');
  }
  assert.match(readFileSync(`${dir}style.css`, 'utf8'), /\.anim \.planet\.off \*/); // le dessin s'arrête quand on ne le voit plus
});

test('retrouver sa voiture garée : dit en haut de la page et dans une carte, dans les deux langues', () => {
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  assert.match(html, /class="lead">[^\n]*retrouver votre voiture garée/);
  assert.match(html, /<h3>[^<]*jusqu'à votre voiture<\/h3>/);
  assert.match(en, /class="lead">[^\n]*find your parked car/);
  assert.match(en, /<h3>[^<]*back to your car<\/h3>/);
});

test('membres fondateurs : même offre dans les deux langues, vrai numéro lu en direct, rien quand tout est donné', () => {
  const en = readFileSync(`${dir}en/index.html`, 'utf8');
  const js = readFileSync(`${dir}site.js`, 'utf8');
  for (const page of [html, en]) {
    assert.equal((page.match(/data-founders(?=[ >])/g) || []).length, 2, 'le lien du haut et la partie');
    assert.match(page, /data-founder-next>\?</, 'aucun numéro écrit en dur');
    assert.match(page, /data-founders-left hidden/);
  }
  assert.match(html, /10&nbsp;000 premiers inscrits deviennent <b>membres fondateurs/);
  assert.match(en, /first 10,000 people to sign up become <b>founding members/);
  assert.match(js, /if \(left <= 0\)/);
});
