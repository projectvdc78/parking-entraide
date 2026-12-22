// Nom et logo : le même partout, et plus aucune trace visible de l'ancien nom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const walk = (dir) =>
  readdirSync(join(root, dir)).flatMap((f) => {
    const p = join(dir, f);
    if (f === 'vendor' || f === 'node_modules') return [];
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
const read = (p) => readFileSync(join(root, p), 'utf8');

test("l'ancien nom n'apparaît plus dans l'appli ni sur le site (hors adresses et clés techniques)", () => {
  for (const p of [...walk('public'), ...walk('site')].filter((f) => /\.(html|js|css|webmanifest|xml|txt|svg)$/.test(f))) {
    const left = read(p).replaceAll('parklib.workers.dev', '').replaceAll('parklib-site-lang-hint', '');
    assert.doesNotMatch(left, /parklib/i, p);
  }
});

test('le nom et le logo koala sont en place partout', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.name, 'Parkoala');
  assert.equal(manifest.short_name, 'Parkoala');
  assert.equal(read('site/img/koala.svg'), read('public/icons/icon.svg'));
  for (const css of ['public/css/app.css', 'public/css/pages.css', 'site/style.css']) {
    assert.match(read(css), /\n\.logo \{[^}]*background: url\('[^']+\.svg'\)/, css);
  }
  // plus de « P » écrit à la place du logo
  for (const p of [...walk('public'), ...walk('site')].filter((f) => /\.(html|js)$/.test(f))) {
    assert.doesNotMatch(read(p), /class="(hero-)?logo"[^>]*>P</, p);
  }
});

test("le stockage garde ses identifiants d'origine : les renommer perdrait les comptes", () => {
  const conf = read('wrangler.jsonc');
  assert.match(conf, /"name": "PARKLIB", "class_name": "ParklibState"/);
  assert.match(conf, /"database_name": "parklib"/);
});
