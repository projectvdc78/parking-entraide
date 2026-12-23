// Pubs verticales dessinées image par image (les autres sont dans pubs.js) : draw(video, t) est entièrement déterminée par le temps t (s).
const W = 1080, H = 1920;
const cv = document.getElementById('c'); const c = cv.getContext('2d');
const F = 'Inter, system-ui, sans-serif';
const INK = '#0f172a', GOLD = '#fde68a';
const cl = (x) => Math.max(0, Math.min(1, x));
const seg = (t, a, b) => cl((t - a) / (b - a));
const io = (x) => x * x * (3 - 2 * x);
const out = (x) => 1 - Math.pow(1 - x, 3);
const back = (x) => { const k = 1.7; return 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2); };
const lerp = (a, b, x) => a + (b - a) * x;
const INF = new Path2D('M50 25C40 10 32 5 23 5a20 20 0 0 0 0 40c9 0 17-5 27-20S68 5 77 5a20 20 0 0 1 0 40c-9 0-17-5-27-20z');
const BODY = new Path2D('M8 46C5 33 9 24 18 20L36 8C44 4 62 3 84 3c19 0 27 6 41 19l21 5c10 3 12 11 10 19l-6 4H12z');
const LOW = new Path2D('M8 46c-1-4-1-8 0-11h147c1 4 1 8 0 11l-6 4H12z');
const GLASS = new Path2D('M31 21 42 11c5-2 16-3 30-3v14zM77 8h9c14 0 21 4 31 14l-40 1z');
const LAMP = new Path2D('M147 29c4 1 7 4 8 8l-9-1z'); const TAIL = new Path2D('M10 28l8-2v7l-9 1z');

function rr(x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function at(x, y, s, fn, rot = 0) { c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(s, s); fn(); c.restore(); }
function alpha(a, fn) { if (a <= 0) return; c.save(); c.globalAlpha *= a; fn(); c.restore(); }

/** Voiture vue de côté ; x = centre, y = bas des roues ; dir 1 = vers la droite. */
function car(x, y, w, color, { dir = 1, roll = 0, beam = 0, blink = 0, glow = null } = {}) {
  c.save(); c.translate(x, y); c.scale((w / 160) * dir, w / 160); c.translate(-80, -61);
  if (glow) { c.shadowColor = glow; c.shadowBlur = 60; }
  c.fillStyle = 'rgb(0 0 0 / 35%)'; c.beginPath(); c.ellipse(80, 61, 74, 4, 0, 0, 7); c.fill();
  c.fillStyle = color; c.fill(BODY); c.shadowBlur = 0;
  c.fillStyle = 'rgb(15 23 42 / 16%)'; c.fill(LOW); c.fillStyle = 'rgb(15 23 42 / 72%)'; c.fill(GLASS);
  c.fillStyle = blink ? '#fbbf24' : '#fef9c3'; c.fill(LAMP); c.fillStyle = blink ? '#fbbf24' : '#ef4444'; c.fill(TAIL);
  if (beam) { const g = c.createLinearGradient(152, 0, 262, 0); g.addColorStop(0, `rgb(254 249 195 / ${45 * beam}%)`); g.addColorStop(1, 'rgb(254 249 195 / 0%)'); c.fillStyle = g; c.beginPath(); c.moveTo(152, 31); c.lineTo(265, 16); c.lineTo(265, 62); c.lineTo(152, 37); c.fill(); }
  for (const wx of [38, 122]) {
    c.fillStyle = '#0b1220'; c.beginPath(); c.arc(wx, 49, 12, 0, 7); c.fill();
    c.fillStyle = '#94a3b8'; c.beginPath(); c.arc(wx, 49, 6, 0, 7); c.fill();
    c.strokeStyle = '#0b1220'; c.lineWidth = 1.6; for (let k = 0; k < 3; k++) { const a = roll + (k * Math.PI) / 3; c.beginPath(); c.moveTo(wx - 6 * Math.cos(a), 49 - 6 * Math.sin(a)); c.lineTo(wx + 6 * Math.cos(a), 49 + 6 * Math.sin(a)); c.stroke(); }
  }
  c.restore();
}

const rnd = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
// Ambiances : ciel haut, ciel bas, immeubles loin, immeubles près, fenêtres, trottoir, route.
const SKIES = {
  nuit: ['#0b1224', '#1e3a8a', '#16244a', '#1b2c55', 'rgb(252 211 77 / 60%)', '#64748b', '#0a1122'],
  soir: ['#1e1b4b', '#ea580c', '#4c2f6b', '#33224f', 'rgb(253 224 71 / 75%)', '#a78b9c', '#17132b'],
  jour: ['#1d4ed8', '#7dd3fc', '#6d8fd0', '#48699f', 'rgb(224 242 254 / 70%)', '#cbd5e1', '#334155'],
};
let sky = 'nuit';
/** Rue : immeubles qui défilent (cam en px), trottoir et route, dans l'ambiance choisie (sky). */
function street(cam, ground = 1330) {
  const g = c.createLinearGradient(0, 0, 0, ground); const S = SKIES[sky]; g.addColorStop(0, S[0]); g.addColorStop(1, S[1]); c.fillStyle = g; c.fillRect(0, 0, W, ground);
  if (sky === 'jour') { c.fillStyle = 'rgb(255 255 255 / 26%)'; for (let i = 0; i < 4; i++) { const x = ((i * 420 - cam * 0.08) % 1700 + 1700) % 1700 - 300, y = 130 + rnd(i + 3) * 460; c.beginPath(); for (const [dx, dy, r] of [[0, 0, 62], [74, -26, 80], [160, 2, 58], [80, 20, 66]]) { c.moveTo(x + dx + r, y + dy); c.arc(x + dx, y + dy, r, 0, Math.PI * 2); } c.fill(); } }
  else { c.fillStyle = `rgb(255 255 255 / ${sky === 'nuit' ? 60 : 30}%)`; for (let i = 0; i < 40; i++) c.fillRect(rnd(i) * W, rnd(i + 90) * 620, 3, 3); }
  for (const [par, col, hmin, hvar, bw, lit] of [[0.25, S[2], 420, 330, 250, 0], [0.55, S[3], 250, 300, 300, 1]]) {
    const off = cam * par; const first = Math.floor(off / bw) - 1;
    for (let i = first; i < first + W / bw + 3; i++) {
      const x = i * bw - off, h = hmin + rnd(i + par * 100) * hvar; c.fillStyle = col; c.fillRect(x, ground - h, bw + 1, h);
      if (!lit) continue;
      for (let r = 0; r < Math.floor((h - 60) / 78); r++) for (let k = 0; k < 4; k++) if (rnd(i * 31 + r * 7 + k) > 0.55) { c.fillStyle = S[4]; c.fillRect(x + 34 + k * 64, ground - h + 40 + r * 78, 30, 42); }
    }
  }
  c.fillStyle = S[5]; c.fillRect(0, ground - 14, W, 20); c.fillStyle = S[6]; c.fillRect(0, ground + 6, W, H - ground);
  c.fillStyle = 'rgb(248 250 252 / 55%)'; const d = 190; for (let x = -((cam % d) + d) % d; x < W + d; x += d) c.fillRect(x, ground + 250, 110, 10);
}
const COLORS = ['#64748b', '#0ea5e9', '#475569', '#7c3aed', '#94a3b8', '#b45309', '#334155'];

/** Texte avec apparition « pop », une ligne par élément ; tient toujours dans la largeur. */
function caption(lines, y, t, a, b, { size = 92, color = '#fff', bg = null, gap = 1.16 } = {}) {
  if (t < a || t > b) return;
  const fade = 1 - seg(t, b - 0.25, b);
  lines.forEach((s, i) => {
    const k = seg(t, a + i * 0.14, a + 0.35 + i * 0.14); if (k <= 0) return;
    alpha(fade * cl(k * 2), () => {
      let z = size; c.font = `900 ${z}px ${F}`; while (c.measureText(s).width > 940) c.font = `900 ${--z}px ${F}`;
      const w = c.measureText(s).width; at(W / 2, y + i * size * gap, lerp(0.8, 1, back(k)), () => {
        c.textAlign = 'center'; c.textBaseline = 'middle';
        if (bg) { c.fillStyle = bg; rr(-w / 2 - 34, -z * 0.68, w + 68, z * 1.34, 26); c.fill(); }
        else { c.shadowColor = 'rgb(0 0 0 / 55%)'; c.shadowBlur = 24; }
        c.fillStyle = color; c.fillText(s, 0, 3);
      });
    });
  });
}
function bubble(text, x, y, k, color = '#fff', ink = INK) {
  if (k <= 0) return;
  at(x, y, back(cl(k)), () => { c.font = `800 60px ${F}`; const w = c.measureText(text).width + 76; c.fillStyle = color; rr(-w / 2, -150, w, 108, 34); c.fill(); c.beginPath(); c.moveTo(-24, -44); c.lineTo(24, -44); c.lineTo(0, -6); c.fill(); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, -94); });
}
const ROAD = new Path2D('M77 5a20 20 0 0 1 0 40c-9 0-17-5-27-20S32 5 23 5a20 20 0 0 0 0 40c9 0 17-5 27-20S68 5 77 5z');
/** Le logo : tout le mot sur un panneau bleu, « P » blanc et le reste en noir ; les deux « o » sont un infini avec un fin pointillé de route. */
function wordmark(cx, y, size) {
  c.save(); c.font = `800 ${size}px ${F}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  const p = c.measureText('P').width, a = c.measureText('arkav').width, u = size * 0.01027, w = size * 1.6 + p + a, x = cx - w / 2, l = x + size * 0.25;
  c.fillStyle = '#3b82f6'; rr(x, y - size * 1.02, w, size * 1.37, size * 0.24); c.fill(); c.fillStyle = '#fff'; c.fillText('P', l, y);
  c.fillStyle = '#0b1220'; c.fillText('arkav', l + p, y); c.translate(l + p + a + size * 0.06, y - size * 0.527); c.scale(u, u);
  c.strokeStyle = '#0b1220'; c.lineWidth = 14.5; c.stroke(ROAD); c.strokeStyle = '#3b82f6'; c.lineWidth = 1.9; c.setLineDash([5.52, 4.33]); c.lineDashOffset = -2.17; c.stroke(ROAD); c.restore();
}
/** Téléphone avec une vraie capture de l'appli. */
function phone(img, cx, cy, w, { rot = 0, scroll = 0 } = {}) {
  const h = w * (1688 / 780); at(cx, cy, 1, () => {
    c.shadowColor = 'rgb(0 0 0 / 55%)'; c.shadowBlur = 70; c.shadowOffsetY = 26; c.fillStyle = '#020617'; rr(-w / 2 - 18, -h / 2 - 18, w + 36, h + 36, 78); c.fill(); c.shadowColor = 'transparent';
    rr(-w / 2, -h / 2, w, h, 60); c.clip(); c.drawImage(img, -w / 2, -h / 2 - scroll, w, h);
  }, rot);
}
function tap(x, y, k) { if (k <= 0 || k >= 1) return; alpha(1 - k * k, () => { const ring = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, 30 + 80 * out(k), 0, 7); c.stroke(); }; ring(20, 'rgb(15 23 42 / 45%)'); ring(12, '#f59e0b'); c.fillStyle = 'rgb(245 158 11 / 70%)'; c.beginPath(); c.arc(x, y, 34, 0, 7); c.fill(); }); }
function navy() { const g = c.createRadialGradient(W * 0.75, 520, 60, W / 2, 900, 1300); g.addColorStop(0, '#1e3a8a'); g.addColorStop(1, INK); c.fillStyle = g; c.fillRect(0, 0, W, H); }
function endcard(t, a, line) {
  const k = seg(t, a, a + 0.35); if (k <= 0) return;
  alpha(k, () => {
    navy(); const p = back(seg(t, a + 0.1, a + 0.6)); at(W / 2, 760, lerp(0.7, 1, p), () => wordmark(0, 0, 180));
    caption([line], 930, t, a + 0.35, 999, { size: 62, color: '#e2e8f0' });
    alpha(seg(t, a + 0.7, a + 1), () => { c.font = `800 76px ${F}`; const s = 'parkavoo.com', w = c.measureText(s).width + 90; c.fillStyle = '#15803d'; rr(W / 2 - w / 2, 1035, w, 128, 40); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, W / 2, 1102); c.font = `600 42px ${F}`; c.fillStyle = '#cbd5e1'; c.fillText('Gratuit · iPhone et Android', W / 2, 1230); });
    const x = lerp(-260, W + 300, io(seg(t, a + 0.6, a + 4.2))); c.fillStyle = 'rgb(255 255 255 / 14%)'; c.fillRect(0, 1512, W, 5); car(x, 1514, 260, '#fff', { roll: x / 18, beam: 1 });
  });
}
function ticket(cx, cy, s, num, rot = 0, flip = 1) {
  c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(s * Math.max(0.02, Math.abs(flip)), s); const w = 860, h = 540;
  c.shadowColor = 'rgb(245 158 11 / 55%)'; c.shadowBlur = 80; const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, '#fef3c7'); g.addColorStop(0.45, '#fcd34d'); g.addColorStop(1, '#f59e0b'); c.fillStyle = g; rr(-w / 2, -h / 2, w, h, 44); c.fill(); c.shadowBlur = 0;
  c.save(); rr(-w / 2, -h / 2, w, h, 44); c.clip(); c.translate(-40, -140); c.scale(5.8, 5.8); c.lineWidth = 12; c.strokeStyle = 'rgb(255 255 255 / 30%)'; c.stroke(INF); c.restore();
  c.save(); c.translate(-w / 2 + 52 + 175, 0); wordmark(0, -165, 68); c.restore();
  c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.font = `800 38px ${F}`; c.fillText('MEMBRE FONDATEUR', -w / 2 + 52, -32); c.font = `900 168px ${F}`; c.fillText(num, -w / 2 + 46, 124);
  c.font = `600 32px ${F}`; c.textAlign = 'right'; c.fillText('parmi les 10 000 premiers', w / 2 - 48, 222); c.restore();
}
function person(x, y, s, walk, color = '#38bdf8') {
  at(x, y, s, () => { const a = Math.sin(walk) * 0.55; c.lineCap = 'round'; c.lineWidth = 20;
    c.strokeStyle = '#1e293b'; for (const d of [a, -a]) { c.beginPath(); c.moveTo(0, -96); c.lineTo(Math.sin(d) * 92, -8); c.stroke(); }
    c.strokeStyle = '#0284c7'; c.beginPath(); c.moveTo(0, -178); c.lineTo(Math.sin(-a) * 66, -104); c.stroke();
    c.fillStyle = color; rr(-27, -196, 54, 112, 26); c.fill(); c.strokeStyle = '#0ea5e9'; c.beginPath(); c.moveTo(0, -178); c.lineTo(Math.sin(a) * 66, -104); c.stroke();
    c.fillStyle = '#fcd9b8'; c.beginPath(); c.arc(0, -230, 31, 0, 7); c.fill(); c.fillStyle = '#3f2a1d'; c.beginPath(); c.arc(0, -238, 32, Math.PI * 0.95, Math.PI * 2.02); c.fill(); });
}
const IM = {};
const PW = 580, PY = 1015; // téléphone : au-dessus de la zone où TikTok et Instagram affichent leurs textes
const tapOn = (fx, fy, k) => tap(W / 2 + (fx - 0.5) * PW, PY + (fy - 0.5) * PW * (1688 / 780), k);
const VIDEOS = {
  // 1. « Encore un tour » : le principe, en 23 s
  place: { dur: 23, draw(t) {
    if (t < 4) {
      const cam = 760 * t; street(cam); const gap = 330; const off = cam * 1; const first = Math.floor(off / gap) - 1;
      for (let i = first; i < first + 6; i++) car(i * gap - off + 160, 1326, 300, COLORS[((i % 7) + 7) % 7]);
      car(430 + Math.sin(t * 2) * 40, 1545, 390, '#f8fafc', { roll: cam / 26, beam: 1 });
      caption(['Tu tournes…'], 420, t, 0.1, 4); const n = Math.min(3, 1 + Math.floor(t / 1.25)); const k = (t / 1.25) % 1; caption([['1er tour', '2e tour', '3e tour'][n - 1]], 580, n === 3 ? Math.max(t, 2.5) : t, (n - 1) * 1.25 + 0.05, n === 3 ? 4 : n * 1.25 + 0.2, { size: 78, color: INK, bg: GOLD });
    } else if (t < 8) {
      street(5200); [150, 930].forEach((x, i) => car(x, 1326, 330, COLORS[i + 1])); const b = Math.floor(t * 3) % 2; car(540, 1326, 330, '#dc2626', { blink: t > 6 && b });
      caption(['À deux rues de là…'], 440, t, 4.2, 8, { size: 84 }); bubble('Je pars !', 540, 1176, seg(t, 5.2, 5.6));
    } else if (t < 13.6) {
      navy(); const a = out(seg(t, 8, 8.6)), z = io(seg(t, 10.9, 11.3));
      phone(IM.proposition, W / 2 - z * 1100, lerp(2300, PY, a), PW); if (z > 0) phone(IM.guidage, W / 2 + (1 - z) * 1100, PY, PW);
      tapOn(0.5, 0.967, seg(t, 10.2, 10.9));
      caption(['Parkavoo te prévient'], 250, t, 8.2, 10.9, { size: 84 }); caption(['et te guide'], 250, t, 11.1, 13.6, { size: 84 });
    } else {
      street(5200); [150, 930].forEach((x, i) => car(x, 1326, 330, COLORS[i + 1]));
      const go = io(seg(t, 14, 15.4)); const gx = 540 + go * 1000, gy = 1326 + 170 * io(seg(t, 14, 14.5)); const come = io(seg(t, 14.7, 16.4)); const cx = lerp(-300, 540, come), cy = lerp(1500, 1326, io(seg(t, 15.7, 16.4)));
      if (go < 1) car(gx, gy, 330, '#dc2626', { roll: gx / 22, beam: 1 }); if (t > 14.7) car(cx, cy, 330, '#f8fafc', { roll: cx / 22, beam: come < 1 ? 1 : 0 });
      caption(['Il part.'], 420, t, 14, 15.7); caption(['Tu te gares.'], 420, t, 15.8, 18.8); bubble('Merci !', 540, 1176, seg(t, 16.6, 17)); endcard(t, 18.7, 'Ta place, à celui qui cherche');
    }
  } },
  // 2. « Je me suis garé où ? » : utile même tout seul, en 24 s
  voiture: { dur: 24, draw(t) {
    if (t < 4.6) {
      const cam = 300 * t; street(cam); const gap = 330, first = Math.floor(cam / gap) - 1; for (let i = first; i < first + 6; i++) car(i * gap - cam + 160, 1326, 300, '#64748b'); person(480, 1560, 1.35, t * 8);
      for (let i = 0; i < 3; i++) { const k = seg(t, 1.4 + i * 0.35, 1.7 + i * 0.35); if (k > 0) at(400 + i * 95, 1160 - (i === 1 ? 50 : 0) + Math.sin(t * 3 + i) * 10, back(k), () => { c.font = `900 110px ${F}`; c.textAlign = 'center'; c.fillStyle = GOLD; c.fillText('?', 0, 0); }); }
      caption(['Je me suis garé', 'où, déjà ?'], 420, t, 0.2, 4.6);
    } else if (t < 12) {
      navy(); const a = out(seg(t, 4.6, 5.2)), z = io(seg(t, 7, 7.35)), y = io(seg(t, 9.3, 9.65));
      if (z < 1) phone(IM.avant, W / 2 - z * 1100, lerp(2300, PY, a), PW); if (z > 0 && y < 1) phone(IM.garee, W / 2 + (1 - z - y) * 1100, PY, PW); if (y > 0) phone(IM.marche, W / 2 + (1 - y) * 1100, PY, PW);
      tapOn(0.45, 0.775, seg(t, 6.2, 6.9)); tapOn(0.43, 0.772, seg(t, 8.5, 9.2));
      caption(['En te garant,', 'note l\'endroit'], 190, t, 4.8, 7, { size: 84 }); caption(['Au retour,', 'touche ici'], 190, t, 7.2, 9.3, { size: 84 }); caption(['Et tu suis', 'le chemin'], 190, t, 9.5, 12, { size: 84 });
    } else {
      street(900); [-40, 300].forEach((x) => car(x, 1326, 300, '#64748b')); const lit = seg(t, 13.8, 14.1), bl = lit && Math.floor(t * 4) % 2; car(800, 1326, 330, '#fbbf24', { glow: lit ? 'rgb(251 191 36 / 90%)' : null, blink: bl }); const w = io(seg(t, 12.1, 13.9)); const px = lerp(-80, 520, w);
      c.fillStyle = '#60a5fa'; for (let x = 60; x < 640; x += 56) if (x > px + 40) { c.beginPath(); c.arc(x, 1572, 9, 0, 7); c.fill(); } person(px, 1560, 1.35, w < 1 ? t * 9 : Math.PI);
      caption(['Retrouvée !'], 440, t, 13.9, 16.2, { size: 110 }); if (t >= 16.2) rappel(t, 16.2); endcard(t, 19.8, 'Et retrouve ta voiture garée');
    }
  } },
  // 3. « 10 000 numéros » : les membres fondateurs, en 20 s
  fondateur: { dur: 20.6, draw(t) {
    if (t < 9.2) {
      navy(); const n = Math.round(10000 * out(seg(t, 0.2, 1.8))); alpha(1 - seg(t, 3.6, 4), () => at(W / 2, 860, lerp(1, 1.08, seg(t, 1.8, 3.6)), () => { c.font = `900 270px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.fillText(String(n).replace(/\B(?=(\d{3})+$)/g, ' '), 0, 0); }));
      caption(['numéros.', 'Pas un de plus.'], 1080, t, 1.9, 3.9, { size: 80 });
      const k = seg(t, 3.9, 4.9); if (k > 0) { const spin = Math.cos((1 - out(k)) * Math.PI * 3); const roll = t < 7 ? 1 + Math.floor(rnd(Math.floor(t * 14)) * 9998) : null; ticket(W / 2, 920 + Math.sin(t * 2) * 8, lerp(0.4, 1.06, out(k)), roll ? `N° ${roll}` : 'N° ?', -0.05, spin); }
      caption(['Un numéro', 'rien qu\'à toi'], 380, t, 4.7, 9.2, { size: 96 });
    } else {
      const cam = 420 * (t - 9.2); street(cam); const first = Math.floor(cam / 330) - 1; for (let i = first; i < first + 6; i++) car(i * 330 - cam + 160, 1326, 300, '#475569'); car(lerp(-320, 520, out(seg(t, 9.2, 10.4))), 1545, 430, '#fbbf24', { roll: cam / 26 + t * 6, beam: 1, glow: 'rgb(251 191 36 / 70%)' });
      caption(['Ta voiture en doré', 'sur la carte'], 420, t, 9.4, 12.7, { size: 88 }); if (t >= 12.7) rappel(t, 12.7); endcard(t, 16.3, 'Et toi, quel numéro ?');
    }
  } },
};
window.load = async (list) => { for (const [k, u] of Object.entries(list)) { const i = new Image(); i.src = u; await i.decode(); IM[k] = i; } await document.fonts.load(`900 90px Inter`); };
window.frame = (v, t, q = 0.93) => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; sky = VIDEOS[v].sky || 'nuit'; VIDEOS[v].draw(t); return cv.toDataURL('image/jpeg', q).slice(23); };
window.durs = Object.fromEntries(Object.entries(VIDEOS).map(([k, v]) => [k, v.dur])); window.IM = IM;
