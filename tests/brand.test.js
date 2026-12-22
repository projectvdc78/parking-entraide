// Nom et logo : le même partout, et plus aucune trace visible des anciens noms.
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

test("les anciens noms n'apparaissent plus dans l'appli ni sur le site (hors adresses et clés techniques)", () => {
  for (const p of [...walk('public'), ...walk('site')].filter((f) => /\.(html|js|css|webmanifest|xml|txt|svg)$/.test(f))) {
    const left = read(p).replaceAll('parklib.workers.dev', '').replaceAll('parklib-site-lang-hint', '');
    assert.doesNotMatch(left, /parklib|parkoala/i, p);
  }
});

test('le nom et le logo sont en place partout', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.name, 'Parkoom');
  assert.equal(manifest.short_name, 'Parkoom');
  assert.equal(read('site/img/logo.svg'), read('public/icons/favicon.svg'));
  // le logo est le nom écrit « Park∞m » : l'infini remplace les deux « o », qui restent lisibles comme texte
  for (const p of ['public/js/ui/app.js', 'public/js/ui/screens/onboarding.js', 'public/index.html', 'public/conditions.html', 'site/index.html', 'site/en/index.html']) {
    assert.match(read(p), /Park<i class="oo">oo<\/i>m/, p);
  }
  // plus de carré à côté du nom
  for (const p of [...walk('public'), ...walk('site')].filter((f) => /\.(html|js|css)$/.test(f))) {
    assert.doesNotMatch(read(p), /class="(hero-)?logo"|\n\.(hero-)?logo \{/, p);
  }
});

test("le stockage garde ses identifiants d'origine : les renommer perdrait les comptes", () => {
  const conf = read('wrangler.jsonc');
  assert.match(conf, /"name": "PARKLIB", "class_name": "ParklibState"/);
  assert.match(conf, /"database_name": "parklib"/);
});
