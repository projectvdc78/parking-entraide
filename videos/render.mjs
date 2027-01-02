// Vidéos de publicité (1080 × 1920, 30 images/s, sans son : la voix off s'ajoute ensuite).
//   node videos/render.mjs <nom> <planche.jpg>     21 images de la vidéo, pour contrôler avant le rendu
//   node videos/render.mjs <nom> <fichier.mp4>     (noms : ceux de scenes.js, pubs.js et lots.js)
// Il faut Playwright (Chromium), ffmpeg et la police Inter. Textes, durées et adresse de fin : scenes.js et pubs.js.
import { createRequire } from 'node:module'; import { createServer } from 'node:http'; import { readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { spawn } from 'node:child_process'; import { once } from 'node:events';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const [v, out] = process.argv.slice(2); const FPS = 30;
const srv = createServer((q, a) => { try { const f = q.url.replace(/^\/+/, ''); if (!/^(page\.html|(scenes|pubs|perso|lots)\.js|shots\/\w+\.webp)$/.test(f)) throw 0; a.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'image/webp'); a.end(readFileSync(new URL(f, import.meta.url))); } catch { a.statusCode = 404; a.end(); } }).listen(0, '127.0.0.1');
await once(srv, 'listening');
const b = await chromium.launch(); const p = await b.newPage(); p.on('pageerror', (e) => { console.log('erreur', e.message); process.exitCode = 1; }); await p.goto(`http://127.0.0.1:${srv.address().port}/page.html`);
await p.evaluate((l) => load(l), Object.fromEntries(readdirSync(new URL('shots', import.meta.url)).map((f) => [f.replace('.webp', ''), `shots/${f}`])));
if (out.endsWith('.jpg')) { // planche de contrôle : 21 images réparties sur toute la vidéo
  const o = await p.evaluate((v) => { const d = document.createElement('canvas'), W = 270, H = 480; d.width = 7 * W; d.height = 3 * H; const x = d.getContext('2d'); for (let i = 0; i < 21; i++) { const t = (durs[v] * (i + 0.6)) / 21; frame(v, t); x.drawImage(document.getElementById('c'), (i % 7) * W, Math.floor(i / 7) * H, W - 4, H - 4); x.fillStyle = '#fff'; x.fillRect((i % 7) * W, Math.floor(i / 7) * H, 62, 26); x.fillStyle = '#000'; x.font = '700 20px Inter'; x.fillText(t.toFixed(1), (i % 7) * W + 6, Math.floor(i / 7) * H + 20); } return d.toDataURL('image/jpeg', 0.88).slice(23); }, v);
  writeFileSync(out, Buffer.from(o, 'base64')); await b.close(); srv.close(); process.exit();
}
const n = Math.round((await p.evaluate((v) => durs[v], v)) * FPS);
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-threads', '2', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
for (let i = 0; i < n; i += 5) { const l = await p.evaluate(([v, i, n, f]) => { const o = []; for (let k = i; k < Math.min(n, i + 5); k++) o.push(frame(v, k / f)); return o; }, [v, i, n, FPS]); for (const s of l) if (!ff.stdin.write(Buffer.from(s, 'base64'))) await once(ff.stdin, 'drain'); }
ff.stdin.end(); const [code] = await once(ff, 'close'); await b.close(); srv.close(); console.log(v, n, 'images, code', code);
