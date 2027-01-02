// Nos personnages, créés pour Parkavoo et pour personne d'autre (voix : PERSONNAGES dans voix.py). x = centre, y = au sol.
//   Bibi, la petite voiture jaune : naïve, pressée, ses essuie-glaces sont ses sourcils.
//   Madame Prune, la contravention en personne : une prune avec une casquette. « Et hop, une prune ! »
//   Pavé, le vieux pavé de la rue : lent, il a tout vu, il sort de la route quand on l'attend le moins.
// mood : 1 content, 0 sérieux, -1 fâché ou triste ; talk : parle ; look : -1 à gauche, 1 à droite.
const QUI = { bibi: ['BIBI', '#facc15', INK], prune: ['MADAME PRUNE', '#7e22ce', '#fff'], pave: ['PAVÉ', '#e2e8f0', INK] };
const rond = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const ovale = (x, y, a, b, col, rot = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, rot, 0, 7); c.fill(); };
const trait = (pts, l, col) => { c.strokeStyle = col; c.lineWidth = l; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
function oeil(x, y, r, t, { look = 0, bas = 0, paupiere = 0, col = '#fff', choc = 0 } = {}) {
  rond(x, y, r, '#fff'); rond(x + look * r * 0.42, y + bas * r * 0.3, r * (choc ? 0.26 : 0.5), INK); rond(x + look * r * 0.42 + r * 0.16, y + bas * r * 0.3 - r * 0.18, r * 0.14, '#fff');
  const p = (t + 1) % 3.1 < 0.12 ? 1 : paupiere; if (p) { c.save(); c.beginPath(); c.arc(x, y, r + 2, 0, 7); c.clip(); c.fillStyle = col; c.fillRect(x - r - 2, y - r - 2, 2 * r + 4, (2 * r + 2) * p); c.restore(); }
}
function bouche(x, y, l, t, talk, mood, langue = '#f43f5e') {
  if (talk) { const h = l * (0.18 + 0.38 * Math.abs(Math.sin(t * 13) * Math.cos(t * 5.3))); ovale(x, y, l * 0.72, h, '#3b0a1a'); c.save(); c.beginPath(); c.ellipse(x, y, l * 0.72, h, 0, 0, 7); c.clip(); ovale(x, y + h * 0.9, l * 0.5, h * 0.7, langue); c.restore(); return; }
  c.strokeStyle = '#3b0a1a'; c.lineWidth = l * 0.17; c.lineCap = 'round'; c.beginPath(); if (mood > 0) c.arc(x, y - l * 0.35, l * 0.62, 0.45, Math.PI - 0.45); else if (mood < 0) c.arc(x, y + l * 0.6, l * 0.6, Math.PI + 0.5, -0.5); else { c.moveTo(x - l * 0.5, y); c.lineTo(x + l * 0.5, y); } c.stroke();
}
function bibi(x, y, s, { t = 0, talk = 0, mood = 1, look = 0, choc = 0, warn = 0, tel = 0, rot = 0 } = {}) {
  const b = talk ? Math.abs(Math.sin(t * 10)) * 10 : Math.sin(t * 3) * 3;
  at(x, y, s, () => {
    ovale(0, 0, 215, 20, 'rgb(0 0 0 / 35%)'); for (const d of [-1, 1]) { c.fillStyle = '#0b1220'; rr(d * 138 - 36, -92, 72, 92, 22); c.fill(); }
    c.translate(0, -b); for (const d of [-1, 1]) { trait([[d * 150, -262], [d * 196, -276]], 16, '#ca8a04'); ovale(d * 212, -284, 32, 24, '#facc15'); }
    c.fillStyle = '#facc15'; c.beginPath(); c.moveTo(-178, -190); c.quadraticCurveTo(-158, -412, -70, -420); c.lineTo(70, -420); c.quadraticCurveTo(158, -412, 178, -190); c.fill();
    c.fillStyle = '#0c4a6e'; c.beginPath(); c.moveTo(-142, -212); c.quadraticCurveTo(-130, -372, -66, -380); c.lineTo(66, -380); c.quadraticCurveTo(130, -372, 142, -212); c.fill();
    c.fillStyle = '#fde047'; rr(-196, -228, 392, 184, 74); c.fill(); c.fillStyle = '#eab308'; rr(-196, -92, 392, 50, 25); c.fill();
    const r = choc ? 62 : 55; for (const d of [-1, 1]) { oeil(d * 62, -272, r, t, { look, choc, paupiere: mood < 0 && !choc ? 0.18 : 0, col: '#facc15' }); const h = choc ? -28 : 0; trait(mood < 0 && !choc ? [[d * 24, -322], [d * 112, -352]] : [[d * 24, -350 + h], [d * 108, -340 + h]], 13, INK); }
    for (const d of [-1, 1]) { rond(d * 140, -160, 36, '#fff'); rond(d * 140, -160, 28, warn ? '#f97316' : '#fef3c7'); if (warn) alpha(0.35, () => rond(d * 140, -160, 62, '#fb923c')); }
    bouche(0, -152, 62, t, talk, mood); c.fillStyle = '#fff'; rr(-62, -88, 124, 42, 10); c.fill(); c.font = `900 32px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText('BIBI', 0, -65);
    if (tel) at(226, -262, 1, () => { c.fillStyle = '#020617'; rr(-34, -66, 68, 132, 16); c.fill(); c.fillStyle = '#38bdf8'; rr(-26, -54, 52, 104, 8); c.fill(); }, 0.22);
  }, rot);
}
/** pv = carnet tendu (le montant écrit dessus), bras = 0 (baissé) à 1 (levé). */
function prune(x, y, s, { t = 0, talk = 0, mood = 0, look = 0, pv = '', bras = 0, rot = 0 } = {}) {
  const b = talk ? Math.abs(Math.sin(t * 9)) * 9 : Math.sin(t * 2.4) * 3;
  at(x, y, s, () => {
    ovale(0, 0, 170, 18, 'rgb(0 0 0 / 35%)'); for (const d of [-1, 1]) { trait([[d * 52, -90], [d * 56, -22]], 24, '#3b0764'); c.fillStyle = '#0f172a'; rr(d * 62 - 46, -32, 92, 34, 16); c.fill(); }
    c.translate(0, -b); trait([[-150, -210], [-205, -150], [-168, -110]], 26, '#6b21a8'); rond(-168, -108, 24, '#fff');
    const g = c.createRadialGradient(-60, -310, 20, 0, -240, 210); g.addColorStop(0, '#c084fc'); g.addColorStop(0.45, '#8b2fc9'); g.addColorStop(1, '#581c87'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -238, 178, 186, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgb(59 7 100 / 45%)'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(118, -368); c.quadraticCurveTo(168, -230, 96, -98); c.stroke();
    for (const d of [-1, 1]) { oeil(d * 60, -268, 47, t, { look, paupiere: talk ? 0.2 : 0.34, col: '#7e22ce' }); c.strokeStyle = GOLD; c.lineWidth = 9; c.beginPath(); c.arc(d * 60, -268, 53, 0, 7); c.stroke(); trait(mood < 0 ? [[d * 26, -328], [d * 104, -344]] : [[d * 26, -342], [d * 104, -338]], 12, '#3b0764'); } trait([[-8, -268], [8, -268]], 9, GOLD);
    bouche(0, -166, 54, t, talk, mood); for (const d of [-1, 1]) alpha(0.35, () => rond(d * 112, -196, 24, '#fb7185'));
    c.fillStyle = '#172554'; c.beginPath(); c.moveTo(-142, -378); c.quadraticCurveTo(-166, -492, -40, -498); c.lineTo(60, -498); c.quadraticCurveTo(168, -486, 142, -378); c.fill(); c.fillStyle = '#1e3a8a'; rr(-146, -412, 292, 44, 14); c.fill(); ovale(0, -366, 168, 20, '#0b1220');
    trait([[0, -496], [8, -532]], 12, '#854d0e'); ovale(46, -540, 44, 19, '#4ade80', -0.35); c.fillStyle = '#fff'; c.font = `900 30px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PRUNE', 0, -389);
    const hx = lerp(210, 232, bras), hy = lerp(-110, -400, bras); trait([[150, -220], [lerp(222, 226, bras), lerp(-170, -270, bras)], [hx, hy]], 26, '#6b21a8'); if (pv) at(hx + 20, hy - 40, 1, () => { c.fillStyle = '#fef9c3'; rr(-82, -62, 164, 124, 12); c.fill(); c.fillStyle = RED; c.font = `900 ${pv.length > 4 ? 46 : 58}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(pv, 0, 4); }, 0.12); rond(hx, hy, 24, '#fff');
  }, rot);
}
/** sort = 0 (encore dans la route) à 1 (sorti). */
function pave(x, y, s, { t = 0, talk = 0, mood = 0, look = 0, sort = 1 } = {}) {
  if (sort <= 0) return; const b = talk ? Math.abs(Math.sin(t * 7)) * 6 : 0;
  c.save(); c.beginPath(); c.rect(0, 0, W, y + 6); c.clip(); at(x, y + (1 - back(cl(sort))) * 330 * s, s, () => {
    c.translate(0, -b); c.fillStyle = '#cbd5e1'; c.beginPath(); c.moveTo(-150, -250); c.lineTo(-112, -308); c.lineTo(176, -308); c.lineTo(152, -250); c.fill(); c.fillStyle = '#64748b'; c.beginPath(); c.moveTo(150, -252); c.lineTo(178, -306); c.lineTo(178, -44); c.lineTo(150, 0); c.fill();
    c.fillStyle = '#94a3b8'; rr(-160, -262, 320, 264, 34); c.fill(); for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? 'rgb(51 65 85 / 30%)' : 'rgb(241 245 249 / 35%)'; c.beginPath(); c.arc(-142 + rnd(i) * 284, -246 + rnd(i + 40) * 230, 3 + rnd(i + 9) * 6, 0, 7); c.fill(); }
    trait([[108, -250], [88, -212], [104, -186]], 6, '#475569'); for (const [dx, r] of [[-96, 26], [-58, 34], [-18, 24]]) rond(dx, -292, r, '#4d7c0f'); rond(-66, -304, 20, '#84cc16');
    for (const d of [-1, 1]) { oeil(d * 62, -158, 42, t, { look, paupiere: 0.46, col: '#7c8ba1' }); trait([[d * 22, -204 + (mood < 0 ? 12 : 0)], [d * 112, -212]], 24, '#334155'); } bouche(0, -72, 58, t, talk, mood);
  }); c.restore();
  const k = Math.min(1, sort * 1.4); if (sort < 1) { c.fillStyle = '#94a3b8'; for (let i = 0; i < 12; i++) { const a = -0.3 - rnd(i) * 2.5; rond(x + Math.cos(a) * 330 * s * k, y + Math.sin(a) * 260 * s * k + 220 * k * k, 10 + rnd(i + 3) * 13, i % 2 ? '#64748b' : '#94a3b8'); } }
}
/** Ce qui se dit, écrit en grand, aux couleurs de celui qui parle. D = [qui, début, fin, lignes, fin du texte si plus tard] ; le nom s'affiche la première fois. */
const parle = (D, t, qui) => (D.some(([q, a, b]) => q === qui && t >= a && t < b) ? 1 : 0);
function dialogue(D, t, y = 300) {
  const vus = new Set(); D.forEach(([q, a, b, l, reste], i) => { const neuf = !vus.has(q); vus.add(q); const debut = i ? a : a - 1, f = reste || (i + 1 < D.length ? Math.min(b + 0.5, D[i + 1][1] + 0.1) : b + 0.1); if (t < debut || t > f) return; const [nom, bg, col] = QUI[q]; if (neuf) pill(nom, W / 2, y - 130, seg(t, debut, debut + 0.25), { bg: INK, color: q === 'prune' ? '#d8b4fe' : bg, size: 42 }); caption(l, y, t, debut, f, { size: 96, color: col, bg, gap: 1.38 }); });
}
/** Deux réponses et un compte à rebours ; la bonne devient verte à rev. */
function choix(ch, good, t, a, go, rev, y = 760) {
  const w = (920 - (ch.length - 1) * 24) / ch.length, r = seg(t, rev, rev + 0.3);
  ch.forEach((s, i) => { const ok = i === good; alpha(ok ? 1 : 1 - 0.72 * r, () => pill(s, 80 + w / 2 + i * (w + 24), y, seg(t, a + i * 0.12, a + 0.3 + i * 0.12), { bg: ok && r ? '#16a34a' : '#fff', color: ok && r ? '#fff' : INK, size: 62, w })); });
  if (t > go && t < rev) { const k = (t - go) / (rev - go); at(W / 2, y + 178, lerp(1.35, 1, seg((k * 3) % 1, 0, 0.4)), () => { rond(0, 0, 84, INK); c.font = `900 112px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.fillText(String(3 - Math.floor(k * 3)), 0, 6); }); }
}
/** Un coup de zoom qui secoue l'image, pour les moments forts. */
function secoue(t, a, fn, force = 1) { const k = t >= a ? 1 - seg(t, a, a + 0.45) : 0, z = 1 + 0.14 * k * force; c.save(); c.translate(W / 2 + Math.sin(t * 90) * 22 * k * force, 1200 + Math.cos(t * 77) * 16 * k * force); c.scale(z, z); c.translate(-W / 2, -1200); fn(); c.restore(); }
