// Site de présentation (dossier site/) : fichiers présents, liens vers l'application, mentions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../site/', import.meta.url));
const html = readFileSync(`${dir}index.html`, 'utf8');

test('chaque image, feuille de style et script du site existe', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]).filter((r) => !r.startsWith('mailto'));
  assert.ok(refs.length > 10);
  for (const r of refs) assert.ok(existsSync(dir + r), `fichier manquant : site/${r}`);
});

test("les boutons mènent à l'application (installation ou ouverture)", () => {
  const app = [...html.matchAll(/data-app="(\w+)" href="([^"]+)"/g)];
  assert.ok(app.length >= 6);
  for (const [, kind, href] of app) {
    assert.ok(['install', 'open'].includes(kind));
    assert.equal(href, kind === 'install' ? 'https://parklib.netlify.app/?installer=1' : 'https://parklib.netlify.app/');
  }
  assert.match(readFileSync(`${dir}site.js`, 'utf8'), /var APP_URL = 'https:\/\/parklib\.netlify\.app\/';/);
});

test('éditeur, contact et pages légales présents ; rien à compléter', () => {
  assert.match(html, /Fabien Vandecandelaere/);
  assert.match(html, /mailto:projectvdc78@gmail\.com/);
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
  assert.match(js, /var MIN = \{ members: 20, installs: 10, exchanges: 10, ratings: 5, votes: 5 \};/);
  // les cases de chiffres sont vides tant que l'application n'a pas répondu
  for (const m of html.matchAll(/<b data-value>([^<]*)<\/b>/g)) assert.equal(m[1], '');
  assert.match(html, /<section id="chiffres" class="stats-band" hidden>/);
});

test('aperçu des liens partagés : adresse complète du site', () => {
  assert.match(html, /<meta property="og:image" content="https:\/\/parklib-app\.netlify\.app\/img\/partage\.jpg" \/>/);
  assert.match(html, /<meta property="og:url" content="https:\/\/parklib-app\.netlify\.app\/" \/>/);
});
