// Les autres pubs : questions de code de la route, écologie, « le geste », vrai ou faux, trois types de conducteurs.
// Chacune rappelle le principe : celui qui part prévient celui qui cherche.
// Les règles citées ont été vérifiées (articles R417-1, R417-10, R417-11, R417-12 et R412-6-1 du Code de la route).
const RED = '#dc2626', GREEN = '#15803d', BLUE = '#1d4ed8';
const parked = (list, y = 1326, w = 330) => list.forEach(([x, col, dir = 1]) => car(x, y, w, col, { dir }));
const NIGHT = () => { const g = c.createLinearGradient(0, 0, 0, 980); g.addColorStop(0, 'rgb(11 18 36 / 92%)'); g.addColorStop(0.7, 'rgb(11 18 36 / 70%)'); g.addColorStop(1, 'rgb(11 18 36 / 0%)'); c.fillStyle = g; c.fillRect(0, 0, W, 980); };
function pill(s, x, y, k, { bg = BLUE, color = '#fff', size = 46, w } = {}) {
  if (k <= 0) return; at(x, y, back(cl(k)), () => { c.font = `900 ${size}px ${F}`; const l = w || c.measureText(s).width + size * 1.5; c.fillStyle = bg; rr(-l / 2, -size * 0.95, l, size * 1.9, size * 0.6); c.fill(); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 3); });
}
/** L'échange : la voiture rouge part, la blanche prend la place (2,6 s). */
function swap(u, color = '#f8fafc') {
  street(5200); parked([[150, COLORS[1]], [930, COLORS[2]]]);
  const go = io(seg(u, 0, 1.4)), gx = 540 + go * 1000, gy = 1326 + 170 * io(seg(u, 0, 0.5)), come = io(seg(u, 0.7, 2.4)), x = lerp(-300, 540, come), y = lerp(1500, 1326, io(seg(u, 1.7, 2.4)));
  if (go < 1) car(gx, gy, 330, RED, { roll: gx / 22, beam: 1 }); if (u > 0.7) car(x, y, 330, color, { roll: x / 22, beam: come < 1 ? 1 : 0 });
}
/** Le principe de l'appli, en 7 s. */
function concept(t, a) {
  const u = t - a;
  if (u < 2.3) {
    street(5200); parked([[150, COLORS[1]], [930, COLORS[2]]]); car(540, 1326, 330, RED, { blink: Math.floor(u * 3) % 2 }); caption(['Avec Parkavoo,', 'celui qui part…'], 400, u, 0.05, 2.35, { size: 88 }); bubble('Je pars !', 540, 1176, seg(u, 0.5, 0.9));
  } else if (u < 4.7) {
    navy(); phone(IM.proposition, W / 2, lerp(2300, PY, out(seg(u, 2.3, 2.8))), PW); tapOn(0.5, 0.967, seg(u, 3.8, 4.5)); caption(['…prévient celui', 'qui cherche.'], 180, u, 2.4, 4.75, { size: 84 });
  } else { swap(u - 4.7); caption(['Et hop,', 'la place est prise.'], 400, u, 4.9, 7.4, { size: 88 }); bubble('Merci !', 540, 1176, seg(u, 6.4, 6.8)); }
}
/** Le principe en une image, 3,5 s. */
function rappel(t, a) {
  const u = t - a; swap(u - 0.5); caption(['Le principe ?', 'Quelqu\'un part,', 'quelqu\'un se gare.'], 330, u, 0.05, 3.7, { size: 84 });
}
function tick(x, y, s, col) { c.save(); c.strokeStyle = col; c.lineWidth = s * 0.26; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - s * 0.5, y); c.lineTo(x - s * 0.12, y + s * 0.38); c.lineTo(x + s * 0.55, y - s * 0.42); c.stroke(); c.restore(); }
/** L'amende, posée comme un papillon sur un pare-brise. */
function fine(x, y, s, k) {
  if (k <= 0) return; at(x, y, lerp(2.2, 1, out(k)), () => alpha(cl(k * 2), () => { c.shadowColor = 'rgb(0 0 0 / 45%)'; c.shadowBlur = 40; c.fillStyle = '#fef9c3'; rr(-150, -105, 300, 210, 16); c.fill(); c.shadowBlur = 0; c.fillStyle = RED; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 34px ${F}`; c.fillText('AMENDE', 0, -62); let z = 96; c.font = `900 ${z}px ${F}`; while (c.measureText(s).width > 262) c.font = `900 ${--z}px ${F}`; c.fillText(s, 0, 22); }), 0.09);
}
/** Question de code : question, 3 secondes pour répondre, réponse, puis l'appli. 22 s. */
const quiz = ({ tag = 'CODE DE LA ROUTE', q, ch, good, rep, why, pv, pont, scene, at: [fx, fy] = [845, 1010], end = 'Ta place, à celui qui cherche', debut = 0.1, clos = (t, a) => endcard(t, a, end) }) => ({ dur: 22, draw(t) {
  if (t < 11) {
    const rev = seg(t, 5.2, 5.6); scene(t, rev); NIGHT();
    if (t < 9.2) {
      const y = 330; pill(tag, W / 2, 190, seg(t, debut - 0.1, debut + 0.2), { size: 40 });
      caption(q, y, t, debut, 5.3, { size: 84 });
      if (t >= 5.2) { caption([rep], y + 10, t, 5.2, 9.3, { size: 150, color: '#4ade80' }); caption(why, y + 160, t, 5.6, 9.3, { size: 62 }); }
      const n = ch.length, w = (920 - (n - 1) * 24) / n;
      ch.forEach((s, i) => { const x = 80 + w / 2 + i * (w + 24), ok = i === good, k = seg(t, 1.5 + i * 0.15, 1.9 + i * 0.15); alpha(ok ? 1 : 1 - 0.72 * rev, () => { pill(s, x, 720, k, { bg: ok && rev ? '#16a34a' : '#fff', color: ok && rev ? '#fff' : INK, size: 58, w }); }); if (ok && rev) at(x + w / 2 - 14, 668, back(rev), () => { c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 36, 0, 7); c.fill(); tick(0, 0, 34, '#16a34a'); }); });
      if (t > 2.2 && t < 5.2) { const k = 1 - seg(t, 2.2, 5.2); c.fillStyle = 'rgb(255 255 255 / 22%)'; rr(80, 822, 920, 16, 8); c.fill(); c.fillStyle = GOLD; rr(80, 822, Math.max(16, 920 * k), 16, 8); c.fill(); at(W / 2, 905, lerp(1.25, 1, seg((t - 2.2) % 1, 0, 0.3)), () => { c.font = `900 84px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.fillText(String(Math.ceil(5.2 - t)), 0, 0); }); }
      if (pv) fine(fx, fy, pv, seg(t, 6.4, 6.7));
    } else { c.fillStyle = `rgb(11 18 36 / ${Math.round(62 * seg(t, 9.2, 9.5))}%)`; c.fillRect(0, 0, W, H); caption(pont, 800, t, 9.3, 11.05, { size: 92 }); }
  } else { concept(t, 11); clos(t, 18); }
} });

// ---------- décors des questions ----------
function garage(t, rev) {
  street(300); c.fillStyle = '#94a3b8'; c.beginPath(); c.moveTo(150, 1000); c.lineTo(540, 850); c.lineTo(930, 1000); c.fill(); c.fillStyle = '#e2e8f0'; c.fillRect(190, 1000, 700, 316);
  c.fillStyle = '#475569'; c.fillRect(300, 1040, 480, 276); c.strokeStyle = '#334155'; c.lineWidth = 5; for (let y = 1086; y < 1316; y += 46) { c.beginPath(); c.moveTo(300, y); c.lineTo(780, y); c.stroke(); }
  car(540, 1440, 470, '#0ea5e9', { blink: rev && Math.floor(t * 4) % 2 });
}
function contresens(t, rev) {
  street(700); parked([[160, COLORS[0]], [920, COLORS[3]]]); car(540, 1326, 330, RED, { dir: -1 }); if (rev) alpha(rev, () => { c.strokeStyle = '#f87171'; c.lineWidth = 12; rr(352, 1172, 376, 190, 40); c.stroke(); });
  const m = (t * 260) % 360; c.fillStyle = 'rgb(255 255 255 / 70%)'; for (let x = -360 + m; x < W + 60; x += 360) { c.beginPath(); c.moveTo(x, 1480); c.lineTo(x + 90, 1480); c.lineTo(x + 90, 1456); c.lineTo(x + 150, 1492); c.lineTo(x + 90, 1528); c.lineTo(x + 90, 1504); c.lineTo(x, 1504); c.fill(); }
}
function feu(t, rev) {
  street(1500); c.fillStyle = '#334155'; c.fillRect(912, 1150, 18, 180); c.fillStyle = '#0b1220'; rr(866, 900, 110, 270, 30); c.fill();
  ['#ef4444', '#78350f', '#14532d'].forEach((k, i) => { c.save(); if (!i) { c.shadowColor = '#ef4444'; c.shadowBlur = 60; } c.fillStyle = k; c.beginPath(); c.arc(921, 950 + i * 82, 32, 0, 7); c.fill(); c.restore(); });
  car(430, 1545, 560, '#f8fafc'); const s = Math.sin(t * 26) * 0.07 * (t % 1.4 < 0.7 ? 1 : 0);
  at(430, 1190, 1, () => { c.fillStyle = '#020617'; rr(-62, -115, 124, 230, 24); c.fill(); c.fillStyle = '#60a5fa'; rr(-50, -100, 100, 200, 14); c.fill(); c.fillStyle = '#fff'; rr(-38, -76, 76, 34, 9); c.fill(); rr(-38, -30, 56, 26, 9); c.fill(); if (rev) alpha(rev, () => { c.strokeStyle = '#ef4444'; c.lineWidth = 20; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 150, 0, 7); c.moveTo(-106, -106); c.lineTo(106, 106); c.stroke(); }); }, s);
}
function trottoir(t) {
  street(1100); c.fillStyle = '#94a3b8'; c.fillRect(0, 1270, W, 74); c.fillStyle = '#64748b'; c.fillRect(0, 1340, W, 14); car(560, 1316, 470, '#7c3aed');
  const x = lerp(-120, 1220, (t % 7.5) / 7.5); person(x, 1600, 1.25, t * 7);
}
function passage(t, rev) {
  street(900); c.fillStyle = '#f8fafc'; for (let i = 0; i < 5; i++) c.fillRect(745, 1366 + i * 62, 300, 34); person(900, 1352, 1.05, 0.6 * Math.sin(t * 2), '#fb923c'); car(280, 1560, 450, '#0ea5e9');
  const k = seg(t, 0.6, 1.1); if (k > 0) alpha(k, () => { c.strokeStyle = GOLD; c.fillStyle = GOLD; c.lineWidth = 9; c.beginPath(); c.moveTo(522, 1484); c.lineTo(732, 1484); c.moveTo(522, 1458); c.lineTo(522, 1510); c.moveTo(732, 1458); c.lineTo(732, 1510); c.stroke(); c.font = `900 80px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(rev ? '5 m' : '?', 627, 1412); });
}
function semaine(t, rev) {
  street(400); parked([[60, COLORS[0]], [1020, COLORS[5]]]); car(540, 1326, 400, '#a8a29e'); c.fillStyle = '#b45309'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(400 + rnd(i) * 280, 1190 + rnd(i + 20) * 30 + (rnd(i) > 0.5 ? 60 : 0), 15, 8, rnd(i + 5) * 3, 0, 7); c.fill(); }
  const d = rev ? 7 : 1 + (Math.floor(t * 2.4) % 9); at(540, 1064, 1, () => { c.shadowColor = 'rgb(0 0 0 / 40%)'; c.shadowBlur = 40; c.fillStyle = '#fff'; rr(-105, -105, 210, 210, 26); c.fill(); c.shadowBlur = 0; c.fillStyle = RED; c.beginPath(); c.roundRect(-105, -105, 210, 58, [26, 26, 0, 0]); c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = `900 36px ${F}`; c.fillText('JOUR', 0, -74); c.fillStyle = INK; c.font = `900 124px ${F}`; c.fillText(String(d), 0, 32); });
}
function double(t) {
  street(2000); parked([[150, COLORS[4]], [540, COLORS[1]], [930, COLORS[6]]]); const b = Math.floor(t * 3) % 2; car(660, 1540, 440, RED, { blink: b }); if (b) for (const x of [452, 868]) { const g = c.createRadialGradient(x, 1450, 4, x, 1450, 110); g.addColorStop(0, 'rgb(251 191 36 / 80%)'); g.addColorStop(1, 'rgb(251 191 36 / 0%)'); c.fillStyle = g; c.beginPath(); c.arc(x, 1450, 110, 0, 7); c.fill(); }
  car(150, 1552, 440, '#f8fafc', { beam: 1 }); if (t % 2 < 1.1) bubble('TUT !', 250, 1400, seg(t % 2, 0, 0.25), GOLD);
}

// ---------- plan de quartier : la même rue, au hasard puis avec l'appli ----------
const LOST = [[30, 290], [30, 150], [150, 150], [150, 30], [270, 30], [270, 150], [30, 150], [30, 30], [150, 30], [150, 270], [270, 270], [270, 150]], DIRECT = [[30, 290], [30, 150], [150, 150], [150, 30], [205, 30]];
function plan(pts, k, col, { smoke = false, sign = false } = {}) {
  at(W / 2 - 420, 640, 2.8, () => {
    c.fillStyle = '#cbd5e1'; rr(0, 0, 300, 300, 18); c.fill(); c.fillStyle = '#fff'; for (const [x, y] of [[50, 50], [170, 50], [50, 170], [170, 170]]) c.fillRect(x, y, 80, 80);
    if (sign) { c.fillStyle = BLUE; rr(184, 62, 52, 52, 11); c.fill(); c.font = `900 40px ${F}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', 210, 90); }
    const L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])); let d = k * L.reduce((a, b) => a + b, 0), x = pts[0][0], y = pts[0][1], r = -Math.PI / 2; const puffs = []; let run = 0;
    c.beginPath(); c.moveTo(x, y); for (let i = 0; i < L.length && d > 0; i++) { const f = Math.min(1, d / L[i]); r = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); for (let s = 60 - (run % 60); s < L[i] * f; s += 60) puffs.push([pts[i][0] + Math.cos(r) * s, pts[i][1] + Math.sin(r) * s]); run += L[i]; x = lerp(pts[i][0], pts[i + 1][0], f); y = lerp(pts[i][1], pts[i + 1][1], f); c.lineTo(x, y); d -= L[i]; }
    c.strokeStyle = col; c.lineWidth = 9; c.lineCap = c.lineJoin = 'round'; c.stroke(); if (smoke) puffs.forEach(([a, b], i) => { c.fillStyle = 'rgb(71 85 105 / 42%)'; c.beginPath(); c.arc(a + rnd(i) * 12 - 6, b + rnd(i + 9) * 12 - 6, 9 + rnd(i + 3) * 8, 0, 7); c.fill(); });
    at(x, y, 1.15, () => { c.fillStyle = INK; rr(-15, -8, 31, 16, 6); c.fill(); c.fillStyle = '#93c5fd'; c.fillRect(2, -6, 5, 12); }, r);
  });
}

Object.assign(VIDEOS, {
  garage: quiz({ q: ['As-tu le droit de', 'te garer devant', 'TON garage ?'], ch: ['OUI', 'NON'], good: 1, rep: 'NON !', why: ['Même si c\'est le tien,', 'dans la rue c\'est interdit.'], pv: '35 €', pont: ['Et si une place', 'se libérait', 'juste à côté ?'], scene: garage }),
  telephone: quiz({ q: ['Au feu rouge,', 'ton téléphone', 'à la main ?'], ch: ['AUTORISÉ', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Même à l\'arrêt au feu.', 'Et 3 points en moins.'], pv: '135 €', pont: ['Une fois en route,', 'Parkavoo te guide', 'à la voix.'], scene: feu, at: [850, 1290] }),
  semaine: quiz({ q: ['Ta voiture peut rester', 'combien de jours', 'à la même place ?'], ch: ['7', '15', '30'], good: 0, rep: '7 JOURS', why: ['Après, c\'est abusif.', 'Et parfois c\'est moins !'], pv: '35 €', pont: ['Tu bouges ta voiture ?', 'Ta place peut servir', 'à quelqu\'un.'], scene: semaine }),
  double: quiz({ q: ['Double file', 'avec les warnings,', 'juste 2 minutes ?'], ch: ['ÇA PASSE', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Les warnings', 'n\'y changent rien.'], pont: ['Et si tu trouvais', 'une vraie place ?'], scene: double }),
  trottoir: quiz({ q: ['Une voiture', 'sur le trottoir,', 'c\'est combien ?'], ch: ['35 €', '75 €', '135 €'], good: 2, rep: '135 €', why: ['Les piétons doivent', 'passer sur la route.'], pont: ['Il y a mieux', 'qu\'un trottoir.'], scene: trottoir }),
  passage: quiz({ q: ['Avant un passage', 'piéton, tu laisses', 'combien de mètres ?'], ch: ['2 M', '5 M', '10 M'], good: 1, rep: '5 MÈTRES', why: ['Sinon tu caches', 'ceux qui traversent.'], pv: '135 €', pont: ['Une vraie place,', 'c\'est mieux', 'pour tout le monde.'], scene: passage, at: [520, 1070] }),
  contresens: quiz({ q: ['Se garer à l\'envers,', 'face aux voitures', 'qui arrivent ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['En ville, tu te gares dans', 'le sens de la circulation.'], pv: '35 €', pont: ['La bonne place,', 'du bon côté ?'], scene: contresens }),
  // la même rue, deux trajets
  ecologie: { dur: 22, draw(t) {
    if (t < 10.8) {
      navy(); const b = t >= 6.2; plan(b ? DIRECT : LOST, b ? seg(t, 6.6, 8.2) : seg(t, 0.5, 5.8), b ? '#22c55e' : '#ef4444', { smoke: !b, sign: b });
      caption(['Cette voiture', 'cherche une place.'], 300, t, 0.1, 3.2, { size: 88 }); caption(['Elle roule', 'et pollue pour rien.'], 300, t, 3.3, 6.2, { size: 88 }); caption(['La même,', 'avec Parkavoo.'], 300, t, 6.3, 8.5, { size: 88, color: '#86efac' }); caption(['Moins de tours,', 'moins de pollution.'], 300, t, 8.6, 10.8, { size: 88, color: '#86efac' });
    } else { concept(t, 10.8); endcard(t, 18, 'Chercher moins, polluer moins'); }
  } },
  // du côté de celui qui part
  geste: { dur: 20.5, draw(t) {
    if (t < 3.6) { street(5200); parked([[150, COLORS[1]], [930, COLORS[2]]]); car(540, 1326, 330, RED, { blink: Math.floor(t * 3) % 2 }); caption(['Tu t\'en vas ?'], 400, t, 0.1, 1.8, { size: 110 }); caption(['Prends', '2 secondes.'], 400, t, 1.9, 3.6, { size: 110 }); }
    else if (t < 9.6) { navy(); const a = out(seg(t, 3.6, 4.1)), z = io(seg(t, 6.6, 6.95)); if (z < 1) phone(IM.annonce, W / 2 - z * 1100, lerp(2300, PY, a), PW); if (z > 0) phone(IM.demande, W / 2 + (1 - z) * 1100, PY, PW); tapOn(0.5, 0.894, seg(t, 5.7, 6.4)); tapOn(0.5, 0.788, seg(t, 8.6, 9.3)); caption(['Dis-le', 'sur Parkavoo'], 180, t, 3.8, 6.6, { size: 84 }); caption(['Quelqu\'un', 'cherche. Il arrive !'], 180, t, 6.8, 9.6, { size: 84 }); }
    else if (t < 13) { swap(t - 9.9); caption(['Tu lui laisses', 'ta place.'], 400, t, 9.7, 13); bubble('Merci !', 540, 1176, seg(t, 12, 12.3)); }
    else { navy(); phone(IM.points, W / 2, lerp(2300, PY, out(seg(t, 13, 13.5))), PW); caption(['Et la prochaine fois,', 'tu es prioritaire.'], 180, t, 13.3, 16.6, { size: 84 }); endcard(t, 16.5, 'Ta place, à celui qui cherche'); }
  } },
  // trois idées reçues sur l'appli
  vraifaux: { dur: 22.3, draw(t) {
    if (t < 14.8) {
      navy(); caption(['Vrai ou faux ?'], 900, t, 0.05, 1.5, { size: 130 });
      [['Parkavoo vend', 'des places', 0, 'C\'est de l\'entraide :', 'on se prévient, c\'est tout.'], ['L\'appli', 'est payante', 0, 'Gratuite,', 'sans carte bancaire.'], ['Elle retrouve aussi', 'ta voiture garée', 1, 'Elle t\'y ramène,', 'à pied.']].forEach(([a, b, ok, r1, r2], i) => {
        const s = 1.6 + i * 4.4, u = t - s; if (u < 0 || u >= 4.4) return; const k = back(seg(u, 0, 0.35));
        at(W / 2, 760, k, () => { c.shadowColor = 'rgb(0 0 0 / 45%)'; c.shadowBlur = 60; c.fillStyle = '#fff'; rr(-460, -230, 920, 460, 56); c.fill(); c.shadowBlur = 0; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = BLUE; c.font = `900 44px ${F}`; c.fillText(`${i + 1} / 3`, 0, -160); c.fillStyle = INK; let z = 92; c.font = `900 ${z}px ${F}`; while (Math.max(c.measureText(a).width, c.measureText(b).width) > 830) c.font = `900 ${--z}px ${F}`; c.fillText(a, 0, -40); c.fillText(b, 0, 72); });
        const st = seg(u, 1.7, 1.95); if (st > 0) at(W / 2 + 190, 985, lerp(2.4, 1, out(st)), () => alpha(cl(st * 2), () => { c.fillStyle = ok ? '#16a34a' : RED; rr(-230, -92, 460, 184, 34); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 9; rr(-212, -74, 424, 148, 24); c.stroke(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 116px ${F}`; c.fillText(ok ? 'VRAI' : 'FAUX', 0, 5); }), -0.09);
        caption([r1, r2], 1230, u, 2.1, 4.45, { size: 72 });
      });
    } else { rappel(t, 14.8); endcard(t, 18.3, 'Gratuit, entre conducteurs'); }
  } },
  // trois façons de chercher
  types: { dur: 20.5, draw(t) {
    if (t < 1.7) { street(420 * t); car(540, 1545, 460, '#f8fafc', { roll: t * 16, beam: 1 }); caption(['3 types', 'de conducteurs'], 420, t, 0.05, 1.7, { size: 112 }); }
    else if (t < 5.2) { const u = t - 1.7, cam = 130 * u + 900; street(cam); const f = Math.floor(cam / 330) - 1; for (let i = f; i < f + 6; i++) car(i * 330 - cam + 160, 1326, 300, COLORS[((i % 7) + 7) % 7]); car(300 + Math.sin(u * 3) * 14, 1580, 430, RED, { roll: cam / 26, beam: 1 }); person(800, 1575, 1.2, u * 6, '#fb923c'); pill('N° 1', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); caption(['Celui qui suit', 'les piétons'], 400, t, 1.8, 5.2); if (u > 1.4) bubble('Tu pars ?', 330, 1390, seg(u, 1.4, 1.8)); }
    else if (t < 8.7) { const u = t - 5.2, cam = 900 * u; street(cam); const f = Math.floor(cam / 330) - 1; for (let i = f; i < f + 6; i++) car(i * 330 - cam + 160, 1326, 300, COLORS[((i % 7) + 7) % 7]); car(480 + Math.sin(u * 5) * 30, 1550, 430, '#0ea5e9', { roll: cam / 26, beam: 1 }); pill('N° 2', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); caption(['Celui qui fait', 'dix fois le tour'], 400, t, 5.3, 8.7); const n = Math.min(10, 7 + Math.floor(u / 0.75)); pill(`${n}e tour`, W / 2, 680, seg(u - (n - 7) * 0.75, 0, 0.25), { size: 60, bg: RED }); }
    else if (t < 12.9) { const u = t - 8.7; swap(u - 0.5); pill('N° 3', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); caption(['Celui qui a', 'Parkavoo'], 400, t, 8.8, 12.9); bubble('Tranquille.', 540, 1176, seg(u, 3, 3.3)); }
    else { rappel(t, 12.9); endcard(t, 16.5, 'Et toi, t\'es lequel ?'); }
  } },
});
window.durs = Object.fromEntries(Object.entries(VIDEOS).map(([k, v]) => [k, v.dur]));
