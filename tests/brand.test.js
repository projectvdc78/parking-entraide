// Nom et logo : le même partout, et plus aucune trace visible des anciens noms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url).pathname;
const walk = (dir) =>
  readdirSync(join(root, dir)).flatMap((f) => {
    const p = join(dir, f);
    if (f === 'vendor' || f === 'node_modules') return [];
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
const read = (p) => readFileSync(join(root, p), 'utf8');

test("les anciens noms n'apparaissent plus dans l'appli ni sur le site (hors clé technique)", () => {
  for (const p of [...walk('public'), ...walk('site')].filter((f) => /\.(html|js|css|webmanifest|xml|txt|svg)$/.test(f))) {
    const left = read(p).replaceAll('parklib-site-lang-hint', '');
    assert.doesNotMatch(left, /parklib|parkoala|parkoom/i, p);
  }
});

test('le nom et le logo sont en place partout', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.name, 'Parkavoo');
  assert.equal(manifest.short_name, 'Parkavoo');
  assert.equal(read('site/img/logo.svg'), read('public/icons/favicon.svg'));
  // le logo est le nom écrit « Parkav∞ » : l'infini remplace les deux « o », qui restent lisibles comme texte
  for (const p of ['public/js/ui/app.js', 'public/js/ui/screens/onboarding.js', 'public/index.html', 'public/conditions.html', 'site/index.html', 'site/en/index.html']) {
    assert.match(read(p), /<i class="pk">P<\/i>arkav<i class="oo">oo<\/i>/, p);
  }
  // tout le mot est sur un panneau bleu : « P » blanc, le reste en noir, partout pareil (aucune variante selon le fond)
  for (const p of ['public/css/app.css', 'public/css/pages.css', 'site/style.css']) {
    assert.match(read(p), /\n\.wordmark \{[^}]*\n  background: #3b82f6;\n  color: #0b1220;/, p);
    assert.match(read(p), /\n\.pk \{\n  color: #fff;/, p);
    assert.equal(read(p).match(/\.(oo|pk) \{/g).length, 2, p);
  }
  for (const p of ['icon', 'icon-maskable', 'favicon']) assert.match(read(`public/icons/${p}.svg`), /<rect [^>]*fill="#3b82f6"\/>/, p);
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

test("seul le Worker « app » peut publier l'appli : un autre lui prendrait son adresse", () => {
  assert.match(read('wrangler.jsonc'), /"build": \{ "command": "node server\/check-worker\.mjs" \}/);
  const run = (name) => spawnSync(process.execPath, [join(root, 'server/check-worker.mjs')], { env: { ...process.env, WRANGLER_CI_OVERRIDE_NAME: name } }).status;
  assert.equal(run('app'), 0);
  assert.equal(run(''), 0); // mise en ligne à la main
  assert.equal(run('parkavoo'), 1);
});
