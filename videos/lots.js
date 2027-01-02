// Les lots quotidiens : chaque vidéo a sa voix, ses bruitages et sa légende dans textes.json.
// Chacune rappelle le principe : celui qui part prévient celui qui cherche.

// ---------- outils communs ----------
/** Passage rapide d'une scène à l'autre : une bande bleue traverse l'écran autour de l'instant a. */
function wipe(t, a) {
  const k = seg(t, a - 0.2, a + 0.25); if (k <= 0 || k >= 1) return;
  const x = lerp(-1500, 1500, io(k)); c.save(); c.transform(1, 0, -0.18, 1, 170, 0); c.fillStyle = '#3b82f6'; c.fillRect(x, 0, 1150, H); c.fillStyle = '#fff'; c.fillRect(x - 60, 0, 34, H); c.fillRect(x + 1176, 0, 34, H); c.restore();
}
/** File de voitures garées qui défile. */
function row(cam, y = 1326, w = 300) { const f = Math.floor(cam / 330) - 1; for (let i = f; i < f + 6; i++) car(i * 330 - cam + 160, y, w, COLORS[((i % 7) + 7) % 7]); }
/** L'heure, comme sur un tableau de bord. */
const clock = (s, k, y = 250) => pill(s, W / 2, y, k, { bg: '#020617', color: '#7dd3fc', size: 76 });
/** Un panneau de parking vivant : yeux, bouche et « P » blanc. mood : 1 content, -1 triste ; talk : il parle. */
function panneau(x, y, s, { mood = 1, talk = 0, t = 0, look = 0 } = {}) {
  at(x, y, s, () => {
    c.fillStyle = '#94a3b8'; rr(-13, -330, 26, 330, 10); c.fill(); const b = Math.sin(t * 5) * 5 * (talk ? 1 : 0.4); c.translate(0, b);
    c.shadowColor = 'rgb(0 0 0 / 45%)'; c.shadowBlur = 40; c.fillStyle = '#1d4ed8'; rr(-150, -660, 300, 380, 50); c.fill(); c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = 10; rr(-134, -644, 268, 348, 38); c.stroke();
    c.fillStyle = '#fff'; c.font = `900 210px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', 6, -478);
    const shut = t % 2.7 < 0.12; for (const d of [-62, 62]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(d, -672, 50, 0, 7); c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); if (shut) { c.beginPath(); c.moveTo(d - 32, -672); c.lineTo(d + 32, -672); c.stroke(); } else { c.fillStyle = INK; c.beginPath(); c.arc(d + look * 20, -666 + (mood < 0 ? 12 : 0), 22, 0, 7); c.fill(); } }
    if (mood < 0) { c.strokeStyle = INK; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(-108, -716); c.lineTo(-34, -742); c.moveTo(108, -716); c.lineTo(34, -742); c.stroke(); }
    c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 13; c.lineCap = 'round'; const o = talk ? Math.abs(Math.sin(t * 11)) : 0;
    c.beginPath(); if (o > 0.25) { c.ellipse(0, -340, 40, 8 + 20 * o, 0, 0, 7); c.fill(); } else if (mood > 0) { c.arc(0, -372, 46, 0.35, Math.PI - 0.35); c.stroke(); } else { c.arc(0, -306, 40, Math.PI + 0.45, -0.45); c.stroke(); }
  });
}
function scooter(x, y, s, col = '#f97316') {
  at(x, y, s, () => { c.lineCap = c.lineJoin = 'round'; for (const wx of [-62, 62]) { c.fillStyle = '#0b1220'; c.beginPath(); c.arc(wx, -24, 24, 0, 7); c.fill(); c.fillStyle = '#94a3b8'; c.beginPath(); c.arc(wx, -24, 10, 0, 7); c.fill(); }
    c.fillStyle = col; c.beginPath(); c.moveTo(-88, -46); c.quadraticCurveTo(-80, -92, -28, -90); c.lineTo(-18, -44); c.lineTo(26, -44); c.lineTo(50, -126); c.lineTo(66, -122); c.lineTo(62, -40); c.quadraticCurveTo(48, -28, 30, -28); c.lineTo(-66, -28); c.fill();
    c.fillStyle = '#0b1220'; rr(-84, -106, 66, 20, 10); c.fill(); c.strokeStyle = '#0b1220'; c.lineWidth = 9; c.beginPath(); c.moveTo(56, -122); c.lineTo(48, -150); c.lineTo(30, -152); c.stroke(); c.fillStyle = '#fef9c3'; c.beginPath(); c.arc(66, -112, 9, 0, 7); c.fill(); });
}
/** Téléphone verrouillé qui reçoit une notification (texte réel de l'appli). */
function lock(cx, cy, w, heure, lines, k, shake = 0) {
  const h = w * (1688 / 780); at(cx + Math.sin(shake * 60) * 9 * (shake > 0 && shake < 1 ? 1 : 0), cy, 1, () => {
    c.shadowColor = 'rgb(0 0 0 / 55%)'; c.shadowBlur = 70; c.fillStyle = '#020617'; rr(-w / 2 - 18, -h / 2 - 18, w + 36, h + 36, 78); c.fill(); c.shadowBlur = 0; rr(-w / 2, -h / 2, w, h, 60); c.clip();
    const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#312e81'); g.addColorStop(1, '#0c4a6e'); c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 150px ${F}`; c.fillText(heure, 0, -h / 2 + 260);
    if (k > 0) at(0, lerp(-120, 40, out(k)), 1, () => alpha(cl(k * 2), () => {
      const n = lines.length, hh = 118 + n * 46; c.fillStyle = 'rgb(255 255 255 / 95%)'; rr(-w / 2 + 24, -hh / 2, w - 48, hh, 34); c.fill(); c.fillStyle = '#3b82f6'; rr(-w / 2 + 48, -hh / 2 + 24, 56, 56, 14); c.fill(); c.fillStyle = '#fff'; c.font = `900 42px ${F}`; c.fillText('P', -w / 2 + 76, -hh / 2 + 54);
      c.textAlign = 'left'; c.fillStyle = '#475569'; c.font = `700 32px ${F}`; c.fillText('Parkavoo', -w / 2 + 122, -hh / 2 + 54); c.textAlign = 'right'; c.fillText('maintenant', w / 2 - 50, -hh / 2 + 54); c.textAlign = 'left'; c.fillStyle = INK; lines.forEach((s, i) => { c.font = `${i ? 600 : 800} 34px ${F}`; c.fillText(s, -w / 2 + 50, -hh / 2 + 116 + i * 46); });
    }));
  });
}

// ---------- la fin, avec le slogan (à partir du 25 décembre) ----------
/** QR code vers https://parkavoo.com (version 2, correction Q), une ligne de 25 cases par nombre. Ne pas retoucher à la main : relire l'image avec un lecteur après tout changement. */
const QR = '1fc7c7f 105e441 1740c5d 175ab5d 1755c5d 1041c41 1fd557f 1eb00 bd85da 1200e3e 5fe3d9 1c9464f 151d41 1d0c792 187bf5f 1721a2d 13737f6 17316 1fccd51 1059311 17507f3 175a3c3 174b29f 10538b7 1fc1909'.split(' ').map((l) => parseInt(l, 16));
/** Le QR code sur sa carte blanche : (x, y) coin haut gauche, m = taille d'une case, marge de 4 cases tout autour. */
function qrcode(x, y, m) {
  c.fillStyle = '#fff'; rr(x, y, 33 * m, 33 * m, 28); c.fill(); c.fillStyle = '#020617';
  QR.forEach((l, j) => { for (let i = 0; i < 25; i++) if ((l >> (24 - i)) & 1) c.fillRect(x + (i + 4) * m, y + (j + 4) * m, m, m); });
}
/** Le slogan « Parkavoo, une place à vous » (le logo, puis la suite en dessous), QR code et adresse côte à côte ; q = une question posée tout en haut (facultative). Compter au moins 4,5 s. */
function fin(t, a, q) {
  const k = seg(t, a, a + 0.35), u = t - a; if (k <= 0) return;
  alpha(k, () => {
    navy(); if (q) caption([].concat(q), 345, t, a + 0.1, 999, { size: 74, color: GOLD }); at(W / 2, 710, lerp(0.7, 1, back(seg(u, 0.1, 0.6))), () => wordmark(0, 0, 180));
    const p = seg(u, 0.95, 1.25); if (p > 0) at(W / 2, 880, lerp(0.6, 1, back(p)), () => alpha(cl(p * 2), () => { c.font = `900 100px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('une place à vous', 0, 0); }));
    // Le QR code pour qui regarde sur un autre écran ; l'adresse en grand pour qui regarde sur son téléphone
    alpha(seg(u, 0.7, 1), () => {
      qrcode(70, 975, 10); c.textAlign = 'center'; c.textBaseline = 'middle'; const x = 713; c.font = `600 42px ${F}`; c.fillStyle = '#cbd5e1'; c.fillText('Scanne, ou tape', x, 1022);
      c.fillStyle = '#15803d'; rr(x - 280, 1070, 560, 132, 40); c.fill(); c.font = `800 72px ${F}`; c.fillStyle = '#fff'; c.fillText('parkavoo.com', x, 1139); c.font = `600 42px ${F}`; c.fillStyle = '#cbd5e1'; c.fillText('Gratuit · iPhone et Android', x, 1254);
    });
    // La rouge s'en va, la blanche prend sa place
    c.fillStyle = 'rgb(255 255 255 / 14%)'; c.fillRect(0, 1454, W, 5); for (const x of [250, 830]) car(x, 1456, 250, '#475569'); const go = io(seg(u, 0.4, 1.5)), come = io(seg(u, 1, 2.3));
    if (go < 1) car(540 + go * 900, 1456 + 90 * io(seg(u, 0.4, 0.8)), 250, RED, { roll: go * 45, beam: 1 }); if (come > 0) car(lerp(-260, 540, come), lerp(1546, 1456, io(seg(u, 1.7, 2.3))), 250, '#fff', { roll: come * 40, beam: come < 1 ? 1 : 0 });
  });
}
/** Question de code avec la nouvelle fin : comme quiz(), plus fin (question du haut) et sky. 23,5 s. */
const question = ({ fin: q, sky: ciel, ...o }) => Object.assign(quiz({ ...o, clos: (t, a) => fin(t, a, q) }), { dur: 23.5, sky: ciel });

// ---------- lot 1 ----------
/** Une nuit d'hiver : il neige, le pot d'échappement fume jusqu'à la réponse. */
function hiver(t, rev) {
  street(620); parked([[30, COLORS[2]], [1050, COLORS[0]]]); car(540, 1326, 420, '#ef4444');
  for (let i = 0; i < 7; i++) { const a = (t * 0.55 + i / 7) % 1; if (rev && t - a / 0.55 > 5.3) continue; alpha((1 - a) * 0.75, () => { c.fillStyle = '#cbd5e1'; c.beginPath(); c.arc(330 - a * 210, 1296 - a * 150 + Math.sin(i * 9 + t * 2) * 14, 16 + a * 52, 0, 7); c.fill(); }); }
  c.fillStyle = 'rgb(255 255 255 / 85%)'; for (let i = 0; i < 90; i++) { const v = 90 + rnd(i) * 150, x = (rnd(i + 200) * W + Math.sin(t * 1.3 + i) * 34 + W) % W, y = (rnd(i + 400) * H + t * v) % 1420; c.beginPath(); c.arc(x, y, 3 + rnd(i + 7) * 6, 0, 7); c.fill(); }
  c.fillStyle = '#e2e8f0'; c.fillRect(0, 1330, W, 16);
}
/** Demi-écran : la bande de rue [870, 1830] est dessinée entre y0 et y0 + 960. */
function half(y0, fn) { c.save(); c.beginPath(); c.rect(0, y0, W, 960); c.clip(); c.translate(0, y0 - 870); fn(); c.restore(); }

Object.assign(VIDEOS, {
  // question de code de saison (article R318-1)
  moteur: quiz({ q: ['Garé, tu laisses', 'tourner le moteur', 'pour le chauffage ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Voiture garée,', 'moteur coupé.'], pv: '135 €', pont: ['Et tourner en rond', 'pour se garer ?', 'Ça pollue aussi.'], scene: hiver, at: [850, 1030], end: 'Moins de tours, moins de pollution' }),

  // les phrases qu'on dit tous
  phrases: { dur: 23, sky: 'jour', draw(t) {
    if (t < 2.8) { street(420 * t); row(420 * t); car(520, 1545, 440, '#f8fafc', { roll: t * 16, beam: 1 }); caption(['Ce qu\'on dit tous', 'en cherchant', 'une place'], 380, t, 0.05, 2.8, { size: 100 }); }
    else if (t < 7) { const u = t - 2.8, k = io(seg(u, 0, 1.3)); street(1500 + 300 * k); parked([[130, COLORS[3]], [950, COLORS[1]]]); alpha(seg(u, 1.5, 1.8), () => scooter(620, 1326, 1.35)); car(lerp(-300, 290, k), 1590, 440, '#f8fafc', { roll: k * 40, beam: 1 }); pill('N° 1', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); if (u < 1.75) bubble('Là ! Là !', 270, 1425, seg(u, 0.8, 1.1)); else bubble('Ah non…', 270, 1425, seg(u, 1.8, 2.1)); caption(['« Là ! Là ! »'], 430, t, 2.9, 4.6, { size: 120 }); caption(['C\'est', 'un scooter.'], 410, t, 4.65, 7, { size: 110 }); }
    else if (t < 11.2) { const u = t - 7; street(2300); parked([[120, COLORS[5]], [960, COLORS[4]]]); car(540, 1326, 330, '#16a34a'); car(lerp(-300, 300, out(seg(u, 0, 0.9))), 1570, 440, '#f8fafc', { beam: 1, roll: seg(u, 0, 0.9) * 40, blink: Math.floor(u * 3) % 2 }); pill('N° 2', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); caption(['« Il part, lui ? »'], 430, t, 7.1, 9.1, { size: 120 }); if (u > 2) bubble('Non, je mange.', 540, 1176, seg(u, 2.1, 2.4)); caption(['Il mange', 'son sandwich.'], 410, t, 9.15, 11.2, { size: 110 }); }
    else if (t < 14.6) { const u = t - 11.2, cam = 950 * u; street(cam); row(cam); car(480 + Math.sin(u * 5) * 30, 1550, 430, '#f8fafc', { roll: cam / 26, beam: 1 }); pill('N° 3', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); caption(['« Allez,', 'un dernier tour. »'], 410, t, 11.3, 14.6, { size: 110 }); const n = Math.min(12, 9 + Math.floor(u / 0.8)); pill(`${n}e dernier tour`, W / 2, 720, seg(u - (n - 9) * 0.8, 0, 0.22), { size: 60, bg: RED }); }
    else { navy(); phone(IM.proposition, W / 2, lerp(2300, PY, out(seg(t, 14.6, 15.1))), PW); tapOn(0.5, 0.967, seg(t, 17, 17.7)); caption(['Celui qui part', 'prévient', 'celui qui cherche.'], 150, t, 14.8, 18.6, { size: 80 }); endcard(t, 18.5, 'Et toi, tu dis quoi ?'); }
    [2.8, 7, 11.2, 14.6].forEach((a) => wipe(t, a));
  } },

  // la place de parking raconte sa matinée
  vieplace: { dur: 24.5, sky: 'jour', draw(t) {
    if (t < 7.2) {
      street(5200); parked([[90, COLORS[1]], [990, COLORS[2]]]); const go = io(seg(t, 5, 6.6)); panneau(540, 1322, 0.92, { t, talk: t < 3.2 || (t > 3.8 && t < 6), look: go }); if (go < 1) car(540 + go * 1000, 1326 + 190 * io(seg(t, 5, 5.5)), 330, RED, { roll: go * 45, beam: t > 4.6 ? 1 : 0, blink: t > 4 && Math.floor(t * 3) % 2 });
      caption(['Moi, je suis', 'une place de parking.'], 330, t, 0.2, 3.5, { size: 92 }); clock('8 h 02', seg(t, 3.7, 4)); caption(['Mon conducteur', 's\'en va.'], 440, t, 3.9, 7.2, { size: 92 });
    } else if (t < 10.6) {
      const u = t - 7.2, cam = 720 * u + 300; street(cam); row(cam); car(470, 1550, 440, '#f8fafc', { roll: cam / 26, beam: 1 }); clock('8 h 05', seg(u, 0.1, 0.4)); caption(['Toi, tu tournes', 'dans la rue', 'd\'à côté.'], 440, t, 7.4, 10.6, { size: 92 });
    } else if (t < 14.4) {
      street(5200); parked([[90, COLORS[1]], [990, COLORS[2]]]); panneau(540, 1322, 0.92, { t, mood: -1, talk: t < 13.4, look: Math.sin(t * 1.4) }); const d = seg(t, 10.8, 14.4); at(lerp(-80, 1160, d), 1440 - Math.abs(Math.sin(d * 16)) * 60, 1, () => { c.strokeStyle = '#b45309'; c.lineWidth = 5; for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(0, 0, 42, 42 - i * 7, i * 0.6, 0, 7); c.stroke(); } }, d * 20);
      clock('8 h 09', seg(t, 10.8, 11.1)); caption(['Je suis vide,', 'et personne ne le sait.'], 420, t, 11, 14.4, { size: 84 });
    } else if (t < 18) { navy(); phone(IM.proposition, W / 2, lerp(2300, PY, out(seg(t, 14.4, 14.9))), PW); tapOn(0.5, 0.967, seg(t, 16.9, 17.6)); caption(['Avec Parkavoo,', 'celui qui part prévient', 'celui qui cherche.'], 150, t, 14.6, 18, { size: 76 }); }
    else { street(5200); parked([[90, COLORS[1]], [990, COLORS[2]]]); const k = io(seg(t, 18, 19.2)); panneau(540, 1322, 0.92, { t, mood: 1, talk: t > 18.6, look: k - 1 }); car(lerp(-300, 540, k), lerp(1500, 1326, io(seg(t, 18.7, 19.2))), 330, '#f8fafc', { roll: k * 40, beam: k < 1 ? 1 : 0 }); caption(['Et hop,', 'je ne suis', 'plus seule !'], 330, t, 18.4, 20.6, { size: 92 }); endcard(t, 20.4, 'Ta place, à celui qui cherche'); }
    [7.2, 10.6, 14.4, 18].forEach((a) => wipe(t, a));
  } },

  // écran partagé : sans l'appli en haut, avec en bas
  course: { dur: 23, sky: 'soir', draw(t) {
    if (t < 14.4) {
      const cam = 640 * t; half(0, () => { street(cam); row(cam); car(500 + Math.sin(t * 3) * 24, 1560, 420, RED, { roll: cam / 26, beam: 1 }); });
      half(960, () => {
        const stop = 7.6, cb = 640 * Math.min(t, stop); if (t < stop) { street(cb); row(cb); car(500, 1560, 420, '#f8fafc', { roll: cb / 26, beam: 1 }); }
        else { const u = t - stop, go = io(seg(u, 0.1, 1.4)), k = io(seg(u, 0.9, 2.2)); street(5200); parked([[150, COLORS[1]], [930, COLORS[2]]]); if (go < 1) car(540 + go * 1000, 1326 + 170 * io(seg(u, 0.1, 0.6)), 330, '#a855f7', { roll: go * 45, beam: 1 }); car(lerp(-300, 540, k), lerp(1540, 1326, io(seg(u, 1.6, 2.2))), 330, '#f8fafc', { roll: k * 40, beam: k < 1 ? 1 : 0 }); if (u > 2.3) bubble('Garée !', 540, 1176, seg(u, 2.3, 2.6), '#dcfce7', '#166534'); }
      });
      c.fillStyle = '#fff'; c.fillRect(0, 954, W, 12); pill('AU HASARD', 250, 200, seg(t, 0.1, 0.4), { bg: RED, size: 46 }); pill('AVEC PARKAVOO', 306, 1056, seg(t, 0.3, 0.6), { bg: GREEN, size: 46 });
      const n = 1 + Math.floor(t / 1.6); if (t > 3.6) pill(`${n}e tour`, 820, 200, 1, { bg: GOLD, color: INK, size: 52 });
      if (t > 5 && t < 8) { const k = out(seg(t, 5, 5.4)) * (1 - seg(t, 7.7, 8)); at(W / 2, lerp(1140, 1230, k), 1, () => alpha(k, () => { c.shadowColor = 'rgb(0 0 0 / 50%)'; c.shadowBlur = 50; c.fillStyle = '#fff'; rr(-430, -92, 860, 184, 40); c.fill(); c.shadowBlur = 0; c.fillStyle = '#3b82f6'; rr(-396, -58, 116, 116, 28); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 88px ${F}`; c.fillText('P', -338, 6); c.textAlign = 'left'; c.fillStyle = INK; c.font = `900 50px ${F}`; c.fillText('Une place va se libérer', -250, -28); c.fillStyle = '#475569'; c.font = `700 42px ${F}`; c.fillText('À 350 m de ta destination', -250, 36); })); }
      caption(['Même quartier, même heure.'], 850, t, 0.3, 3.5, { size: 70 }); caption(['Elle tourne toujours…'], 850, t, 11.2, 14.4, { size: 84 });
    } else { rappel(t, 14.4); endcard(t, 18, 'Et toi, en haut ou en bas ?'); }
    wipe(t, 14.4);
  } },

  // l'alerte du soir
  soir: { dur: 23, draw(t) {
    if (t < 4.6) { const cam = 520 * t; street(cam); row(cam); car(500, 1550, 440, '#f8fafc', { roll: cam / 26, beam: 1 }); clock('19 h 00', seg(t, 0.1, 0.4)); caption(['Tous les soirs,', 'la même galère ?'], 450, t, 0.4, 4.6, { size: 100 }); }
    else if (t < 10.4) { navy(); phone(IM.alerte, W / 2, lerp(2300, PY, out(seg(t, 4.6, 5.1))), PW); tapOn(0.5, 0.64, seg(t, 6.4, 7)); tapOn(0.23, 0.755, seg(t, 7.3, 7.9)); tapOn(0.5, 0.872, seg(t, 9.2, 9.9)); caption(['Crée une alerte'], 180, t, 4.8, 7.2, { size: 92 }); caption(['Ta rue, tes jours,', 'tes heures.'], 150, t, 7.3, 10.4, { size: 84 }); }
    else if (t < 14.8) { navy(); lock(W / 2, PY, PW, '18:52', ['Une place va se libérer', 'à 120 m de « Maison »', '(dans 10 min).'], seg(t, 11.2, 11.6), t - 11.2); caption(['Quelqu\'un s\'en va ?', 'Tu le sais.'], 150, t, 10.6, 14.8, { size: 84 }); }
    else { rappel(t, 14.8); endcard(t, 18.4, 'Rentre tranquille'); }
    [4.6, 10.4, 14.8].forEach((a) => wipe(t, a));
  } },
});

// ---------- lot 2 (24 décembre) ----------
/** Symbole blanc de la place pour personne handicapée, centré, dans un carré bleu de 100. */
function pmr(x, y, s) { at(x, y, s, () => { c.fillStyle = '#1d4ed8'; rr(-50, -50, 100, 100, 14); c.fill(); c.strokeStyle = c.fillStyle = '#fff'; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.arc(-9, -32, 8, 0, 7); c.fill(); c.lineWidth = 8; c.beginPath(); c.moveTo(-8, -18); c.lineTo(-4, 8); c.lineTo(18, 8); c.lineTo(29, 32); c.moveTo(-6, -6); c.lineTo(15, -6); c.stroke(); c.lineWidth = 7; c.beginPath(); c.arc(-4, 16, 23, 0.35, Math.PI * 1.32); c.stroke(); }); }
function carte(t, rev) {
  street(1700); parked([[40, COLORS[2]], [1060, COLORS[4]]]); c.fillStyle = '#1d4ed8'; c.fillRect(320, 1316, 440, 30); c.fillStyle = '#fff'; c.fillRect(312, 1316, 10, 30); c.fillRect(758, 1316, 10, 30);
  c.fillStyle = '#94a3b8'; c.fillRect(246, 1000, 16, 320); pmr(254, 1010, 1.5); car(540, 1330, 380, RED, { blink: Math.floor(t * 2.4) % 2 }); if (rev) alpha(rev, () => { c.strokeStyle = '#f87171'; c.lineWidth = 12; rr(330, 1160, 420, 200, 40); c.stroke(); });
}
/** Passage au téléphone avec le principe écrit au-dessus, 3,6 s. */
function principe(t, a, b, lines = ['Avec Parkavoo,', 'celui qui part prévient', 'celui qui cherche.']) { navy(); phone(IM.proposition, W / 2, lerp(2300, PY, out(seg(t, a, a + 0.5))), PW); tapOn(0.5, 0.967, seg(t, a + 2.4, a + 3.1)); caption(lines, 150, t, a + 0.2, b, { size: 76 }); }
function reveil(x, y, s, t) {
  at(x, y, s, () => { c.fillStyle = '#ef4444'; for (const d of [-1, 1]) { c.beginPath(); c.arc(d * 92, -118, 52, 0, 7); c.fill(); c.save(); c.translate(d * 84, 118); c.rotate(-d * 0.5); rr(-13, -10, 26, 64, 12); c.fill(); c.restore(); }
    c.beginPath(); c.arc(0, 0, 150, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 120, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 11; c.lineCap = 'round';
    for (const d of [-44, 44]) { c.beginPath(); c.arc(d, -14, 21, 0.25, Math.PI - 0.25); c.stroke(); } c.fillStyle = INK; c.beginPath(); c.ellipse(0, 48, 15, 12 + 7 * Math.sin(t * 2.6), 0, 0, 7); c.fill();
    for (let i = 0; i < 3; i++) { const k = (t * 0.45 + i / 3) % 1; alpha(Math.sin(k * Math.PI), () => { c.font = `900 ${50 + k * 60}px ${F}`; c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText('Z', 130 + k * 170, -120 - k * 190); }); }
  }, Math.sin(t * 2.6) * 0.04);
}
function mouton(x, y, s, pas) {
  at(x, y - Math.abs(Math.sin(pas)) * 14 * s, s, () => { c.strokeStyle = '#1e293b'; c.lineWidth = 13; c.lineCap = 'round'; for (const [lx, d] of [[-44, 1], [-22, -1], [26, 1], [48, -1]]) { c.beginPath(); c.moveTo(lx, -46); c.lineTo(lx + Math.sin(pas) * 13 * d, -4); c.stroke(); }
    c.fillStyle = '#f8fafc'; c.beginPath(); for (const [dx, dy, r] of [[-52, -80, 34], [-20, -104, 38], [22, -104, 38], [52, -82, 34], [20, -62, 36], [-22, -62, 36]]) { c.moveTo(dx + r, dy); c.arc(dx, dy, r, 0, Math.PI * 2); } c.fill();
    c.fillStyle = '#1e293b'; c.beginPath(); c.ellipse(92, -104, 25, 32, 0.25, 0, 7); c.fill(); c.beginPath(); c.ellipse(68, -122, 17, 8, -0.4, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(98, -112, 8, 0, 7); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.arc(100, -112, 4, 0, 7); c.fill(); });
}
function chat(x, y, s, t) {
  at(x, y, s, () => { c.fillStyle = '#0b1220'; c.beginPath(); c.ellipse(0, -34, 44, 36, 0, 0, 7); c.fill(); c.beginPath(); c.arc(40, -78, 28, 0, 7); c.fill(); c.beginPath(); c.moveTo(16, -92); c.lineTo(22, -126); c.lineTo(42, -102); c.moveTo(42, -102); c.lineTo(62, -126); c.lineTo(66, -90); c.fill(); c.strokeStyle = '#0b1220'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(-38, -24); c.quadraticCurveTo(-88, -34, -74, -84 + Math.sin(t * 4) * 12); c.stroke(); c.fillStyle = '#bef264'; for (const d of [31, 51]) { c.beginPath(); c.ellipse(d, -80, 6, t % 2.3 < 0.12 ? 1 : 8, 0, 0, 7); c.fill(); } });
}
/** Conversation : from 1 = nous (bleu, à droite), 0 = l'autre (blanc, à gauche). */
function fil(msgs, t, a, y0 = 420) {
  let y = y0; const up = msgs.reduce((n, m) => n + (t > m.t ? io(seg(t, m.t - 0.1, m.t + 0.25)) * (m.lines.length * 86 + (m.h ? 204 : 114)) : 0), 0); y -= Math.max(0, up - 960);
  for (const m of msgs) {
    if (t < m.t) break; const k = back(seg(t, m.t, m.t + 0.3)), h = m.lines.length * 86 + 66; if (m.h) { c.font = `800 48px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = m.w ? GOLD : '#94a3b8'; c.fillText(m.h, W / 2, y + 24); y += 90; }
    c.font = `700 72px ${F}`; const w = Math.max(...m.lines.map((l) => c.measureText(l).width)) + 96, x = m.from ? W - 60 : 60;
    at(x, y + h / 2, k, () => { c.fillStyle = m.from ? '#2563eb' : '#fff'; rr(m.from ? -w : 0, -h / 2, w, h, 44); c.fill(); c.fillStyle = m.from ? '#fff' : INK; c.textAlign = 'left'; c.textBaseline = 'middle'; m.lines.forEach((l, i) => c.fillText(l, (m.from ? -w : 0) + 48, (i - (m.lines.length - 1) / 2) * 86 + 3)); }); y += h + 48;
  }
}
const FIL = [
  { t: 0.25, from: 1, h: '19 h 30', lines: ['Vous êtes où ?'] }, { t: 2.3, from: 0, lines: ['En bas de chez toi !', 'On cherche une place.'] },
  { t: 5.1, from: 1, h: '18 minutes plus tard', w: 1, lines: ['En bas de QUOI ?'] }, { t: 7.5, from: 0, lines: ['Il refait un tour.'] },
  { t: 10, from: 1, h: '20 h 05', lines: ['On a mangé l\'entrée.'] }, { t: 12.3, from: 0, lines: ['Gardez-nous', 'le dessert !!!'] },
];
/** Voiture vue du dessus. */
function dessus(x, y, col, s = 1, flip = 0) {
  at(x, y, s, () => { c.fillStyle = 'rgb(0 0 0 / 30%)'; rr(-43, -86, 92, 182, 26); c.fill(); c.fillStyle = col; rr(-46, -92, 92, 184, 26); c.fill(); rr(-55, -40, 110, 16, 6); c.fill(); c.fillStyle = 'rgb(15 23 42 / 72%)'; c.beginPath(); c.moveTo(-34, -28); c.lineTo(-38, -52); c.quadraticCurveTo(0, -66, 38, -52); c.lineTo(34, -28); c.fill(); c.beginPath(); c.moveTo(-32, 48); c.lineTo(-36, 66); c.quadraticCurveTo(0, 74, 36, 66); c.lineTo(32, 48); c.fill(); c.fillStyle = 'rgb(255 255 255 / 13%)'; rr(-32, -22, 64, 64, 12); c.fill(); c.fillStyle = '#fef9c3'; for (const d of [-32, 32]) { c.beginPath(); c.ellipse(d, -84, 9, 5, 0, 0, 7); c.fill(); } }, flip ? Math.PI : 0);
}
const CX = (i) => 118 + i * 120.5, RY = [590, 800, 1050, 1260, 1510, 1720], VIDE = [5, 3]; // la place libre : 6e colonne, 4e rangée
function parc(t) {
  c.fillStyle = '#334155'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgb(255 255 255 / 60%)'; for (let r = 0; r < 6; r++) for (let i = 0; i <= 8; i++) c.fillRect(CX(i) - 63, RY[r] - 98, 5, 196);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 8; i++) {
    if (i === VIDE[0] && r === VIDE[1]) continue; const x = CX(i), y = RY[r], n = r * 8 + i;
    if (n === 10) { c.fillStyle = '#94a3b8'; c.strokeStyle = '#e2e8f0'; c.lineWidth = 5; rr(x - 26, y - 40, 52, 76, 8); c.stroke(); for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(x - 26, y - 40 + k * 19); c.lineTo(x + 26, y - 40 + k * 19); c.stroke(); } c.fillRect(x - 32, y + 40, 64, 9); continue; }
    if (n === 23 || n === 33) { at(x, y, 1, () => { c.fillStyle = '#0b1220'; rr(-9, -72, 18, 144, 9); c.fill(); c.fillStyle = n === 23 ? '#f97316' : '#22d3ee'; rr(-17, -34, 34, 78, 16); c.fill(); c.fillStyle = '#0b1220'; rr(-36, -46, 72, 9, 4); c.fill(); }); continue; }
    dessus(x, y, ['#0ea5e9', '#e2e8f0', '#64748b', '#dc2626', '#7c3aed', '#94a3b8', '#16a34a', '#475569', '#f59e0b', '#1e293b'][Math.floor(rnd(n + 3) * 10)], 0.94, rnd(n + 60) > 0.5);
  }
}

Object.assign(VIDEOS, {
  // question de code (article R417-11)
  carte: question({ q: ['Place handicapée,', 'sans la carte,', 'juste deux minutes ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Même deux minutes,', 'même en restant au volant.'], pv: '135 €', pont: ['Cette place,', 'quelqu\'un en a', 'vraiment besoin.'], scene: carte, at: [860, 1050], sky: 'soir', fin: ['Laisse-la', 'à qui en a besoin'] }),

  // humour : les excuses quand on arrive en retard
  excuses: { dur: 23, sky: 'jour', draw(t) {
    if (t < 2.8) { street(520 * t); row(520 * t); person(540, 1590, 1.7, t * 15, '#f97316'); caption(['Les excuses', 'quand tu arrives', 'en retard'], 380, t, 0.05, 2.8, { size: 104 }); }
    else if (t < 6.2) { const u = t - 2.8; street(800); reveil(540, 1130, 1.25, t); pill('EXCUSE N° 1', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 50 }); caption(['« Mon réveil', 'n\'a pas sonné. »'], 420, t, 3, 6.2, { size: 104 }); }
    else if (t < 10) { const u = t - 6.2; street(2300); parked([[60, COLORS[5]], [1010, COLORS[4]]]); car(210, 1570, 440, '#f8fafc', { beam: 1 }); for (let i = 0; i < 5; i++) mouton(1000 - u * 125 + i * 205, 1480 + (i % 2) * 90, 1.15, t * 7 + i); pill('EXCUSE N° 2', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 50 }); caption(['« Il y avait', 'des moutons. »'], 420, t, 6.4, 10, { size: 104 }); if (u > 1.7) bubble('Bêêê', 720, 1330, seg(u, 1.7, 2)); }
    else if (t < 13.8) { const u = t - 10, cam = 900 * u; street(cam); row(cam); car(500 + Math.sin(u * 4) * 26, 1560, 440, '#f8fafc', { roll: cam / 26, beam: 1 }); pill('LA VÉRITÉ', W / 2, 250, seg(u, 0, 0.3), { bg: GREEN, size: 50 }); caption(['Tu cherchais', 'une place.'], 420, t, 10.2, 13.8, { size: 112 }); pill(`${Math.min(25, 5 + Math.floor(u * 6.5))} minutes`, W / 2, 740, seg(u, 0.7, 1), { bg: RED, size: 60 }); }
    else { principe(t, 13.8, 17.6); endcard(t, 17.6, 'Et toi, ta meilleure excuse ?'); }
    [2.8, 6.2, 10, 13.8].forEach((a) => wipe(t, a));
  } },

  // une conversation : c'est la passagère qui répond, jamais le conducteur
  messages: { dur: 23, draw(t) {
    if (t < 14.9) { c.fillStyle = '#0b1220'; c.fillRect(0, 0, W, H); fil(FIL, t, 0, 380);
      const tour = Math.floor(t / 2.5), u = (t % 2.5) / 2.5; c.fillStyle = '#0b1220'; c.fillRect(0, 1392, W, 600); c.fillStyle = '#334155'; c.fillRect(0, 1570, W, 8); car(lerp(-200, W + 260, u), 1570, 280, '#f8fafc', { roll: u * 60, beam: 1 }); if (tour) pill(`${tour + 1}e tour`, 540, 1690, 1, { bg: '#1e293b', color: GOLD, size: 46 });
      c.fillStyle = '#1e293b'; c.fillRect(0, 0, W, 300); c.fillStyle = '#f472b6'; c.beginPath(); c.arc(140, 190, 58, 0, 7); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 60px ${F}`; c.fillText('L', 140, 194); c.textAlign = 'left'; c.font = `800 56px ${F}`; c.fillText('Léa', 226, 168); c.font = `600 38px ${F}`; c.fillStyle = '#94a3b8'; c.fillText('dans la voiture, côté passager', 226, 226); }
    else { principe(t, 14.9, 18.6); endcard(t, 18.6, 'Arrive avant le dessert'); }
    wipe(t, 14.9);
  } },

  // trois façons de retrouver sa voiture garée
  cles: { dur: 24.5, sky: 'soir', draw(t) {
    if (t < 2.8) { street(300); parked([[30, '#64748b'], [370, '#64748b'], [710, '#64748b'], [1050, '#64748b']]); person(540, 1600, 1.7, 0.5 * Math.sin(t * 3)); caption(['3 façons de', 'retrouver', 'ta voiture'], 380, t, 0.05, 2.8, { size: 108 }); }
    else if (t < 6.8) { const u = t - 2.8; street(700); parked([[60, '#64748b'], [1010, '#475569']]); person(330, 1600, 1.6, 0.6); chat(700, 1326, 1.5, t); for (let i = 0; i < 3; i++) { const k = (u * 1.1 + i / 3) % 1; if (u < 2.1) alpha((1 - k) * 0.9, () => { c.strokeStyle = GOLD; c.lineWidth = 10; c.beginPath(); c.arc(455, 1430, 40 + k * 190, -0.75, 0.45); c.stroke(); }); } pill('N° 1', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); caption(['Appuyer sur la clé', 'dans toute la rue'], 420, t, 3, 6.8, { size: 92 }); if (u > 2.2) bubble('Miaou ?', 740, 1130, seg(u, 2.2, 2.5)); }
    else if (t < 10.4) { const u = t - 6.8, cam = 560 * u; street(cam); row(cam, 1326, 300); person(520, 1600, 1.6, t * 12); pill('N° 2', W / 2, 250, seg(u, 0, 0.3), { bg: GOLD, color: INK, size: 54 }); caption(['Faire tout', 'le quartier à pied'], 420, t, 7, 10.4, { size: 92 }); pill(`${String(Math.floor(180 + u * 1240)).replace(/(\d)(\d{3})$/, '$1 $2')} pas`, W / 2, 720, seg(u, 0.5, 0.8), { bg: RED, size: 60 }); }
    else if (t < 16.6) { const u = t - 10.4, z = io(seg(t, 13.5, 13.85)); navy(); if (z < 1) phone(IM.garee, W / 2 - z * 1100, lerp(2300, PY, out(seg(u, 0, 0.5))), PW); if (z > 0) phone(IM.marche, W / 2 + (1 - z) * 1100, PY, PW); tapOn(0.43, 0.772, seg(t, 12.8, 13.45)); caption(['N° 3 : tu notes ta place', 'en te garant'], 170, t, 10.6, 13.5, { size: 76 }); caption(['Et l\'appli', 'te ramène à pied'], 170, t, 13.8, 16.6, { size: 84 }); }
    else { rappel(t, 16.6); endcard(t, 20.2, 'Et toi : 1, 2 ou 3 ?'); }
    [2.8, 6.8, 10.4, 16.6].forEach((a) => wipe(t, a));
  } },

  // défi : trouver la seule place libre en cinq secondes
  defi: { dur: 23, sky: 'jour', draw(t) {
    const px = CX(VIDE[0]), py = RY[VIDE[1]];
    if (t < 10) {
      const z = io(seg(t, 7.1, 7.9)); c.save(); c.translate(W / 2, 1000); c.scale(1 + z * 0.75, 1 + z * 0.75); c.translate(-lerp(W / 2, lerp(W / 2, px, 0.75), z), -lerp(1000, py, z)); parc(t);
      if (z > 0) { const p = 1 + 0.06 * Math.sin(t * 9); c.strokeStyle = '#4ade80'; c.lineWidth = 13; at(px, py, p * back(seg(t, 7.1, 7.5)), () => { rr(-60, -104, 120, 208, 26); c.stroke(); }); } c.restore();
      c.fillStyle = 'rgb(11 18 36 / 88%)'; c.fillRect(0, 0, W, 470); caption(['Trouve la seule', 'place libre'], 160, t, 0.05, 7.1, { size: 96 }); caption(['Elle était là !'], 230, t, 7.1, 10, { size: 116, color: '#4ade80' });
      if (t > 1.9 && t < 6.9) { const k = 1 - seg(t, 1.9, 6.9); c.fillStyle = 'rgb(255 255 255 / 22%)'; rr(80, 400, 800, 18, 9); c.fill(); c.fillStyle = GOLD; rr(80, 400, Math.max(18, 800 * k), 18, 9); c.fill(); at(952, 400, lerp(1.3, 1, seg((t - 1.9) % 1, 0, 0.3)), () => { c.font = `900 96px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.fillText(String(Math.ceil(6.9 - t)), 0, 0); }); }
    } else if (t < 14) { const u = t - 10, cam = 760 * u; street(cam); row(cam); car(500 + Math.sin(u * 3) * 20, 1560, 440, '#f8fafc', { roll: cam / 26, beam: 1 }); caption(['Sauf que dans la rue,', 'tu n\'as pas', 'la vue du ciel.'], 400, t, 10.2, 14, { size: 88 }); }
    else { principe(t, 14, 17.8); endcard(t, 17.8, 'Tu as mis combien de secondes ?'); }
    [10, 14].forEach((a) => wipe(t, a));
  } },
});
// ---------- lot 3 (25 décembre) ----------
/** Une place de recharge : borne, câble rangé et voiture qui ne charge pas. */
function borne(t, rev) {
  street(2600); parked([[60, COLORS[2]], [1040, COLORS[5]]]); c.fillStyle = '#16a34a'; c.fillRect(330, 1316, 440, 30); c.fillStyle = '#fff'; c.fillRect(322, 1316, 10, 30); c.fillRect(768, 1316, 10, 30);
  c.strokeStyle = '#0b1220'; c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.moveTo(272, 1130); c.bezierCurveTo(350, 1150, 330, 1290, 286, 1256); c.stroke(); c.fillStyle = '#e2e8f0'; rr(190, 1010, 96, 312, 24); c.fill(); c.fillStyle = '#0b1220'; rr(204, 1030, 68, 78, 12); c.fill();
  c.fillStyle = Math.floor(t * 2) % 2 ? '#4ade80' : '#22c55e'; c.beginPath(); c.moveTo(244, 1038); c.lineTo(218, 1074); c.lineTo(236, 1074); c.lineTo(230, 1102); c.lineTo(258, 1062); c.lineTo(240, 1062); c.fill();
  car(552, 1330, 390, '#0ea5e9'); if (rev) alpha(rev, () => { c.strokeStyle = '#f87171'; c.lineWidth = 12; rr(338, 1156, 432, 204, 40); c.stroke(); });
}
/** Un GPS qui parle ; rage de 0 (poli) à 1 (furieux). */
function gps(x, y, s, { t = 0, rage = 0, talk = 0, rot = 0 } = {}) {
  at(x + Math.sin(t * 47) * 9 * rage, y + Math.sin(t * 5) * 6, s, () => {
    c.fillStyle = '#334155'; c.beginPath(); c.moveTo(-46, 200); c.lineTo(46, 200); c.lineTo(84, 330); c.lineTo(-84, 330); c.fill(); c.shadowColor = 'rgb(0 0 0 / 50%)'; c.shadowBlur = 50; c.fillStyle = '#020617'; rr(-330, -220, 660, 440, 70); c.fill(); c.shadowBlur = 0;
    c.save(); rr(-298, -188, 596, 376, 46); c.clip(); c.fillStyle = `rgb(${Math.round(lerp(29, 185, rage))} ${Math.round(lerp(78, 28, rage))} ${Math.round(lerp(216, 28, rage))})`; c.fillRect(-300, -190, 600, 380); c.strokeStyle = 'rgb(255 255 255 / 16%)'; c.lineWidth = 34; c.beginPath(); c.moveTo(-320, 120); c.lineTo(330, 40); c.moveTo(-170, -200); c.lineTo(-90, 200); c.moveTo(190, -200); c.lineTo(230, 200); c.stroke();
    for (const d of [-104, 104]) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(d, -38, 52, t % 2.7 < 0.1 ? 5 : lerp(60, 48, rage), 0, 0, 7); c.fill(); c.fillStyle = INK; c.beginPath(); c.arc(d + Math.sin(t * 1.7) * 12, -30, 24, 0, 7); c.fill(); }
    if (rage > 0.25) { c.strokeStyle = INK; c.lineWidth = 22; c.lineCap = 'round'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 172, -128 + 6 * rage); c.lineTo(d * 48, lerp(-126, -78, rage)); c.stroke(); } }
    c.fillStyle = INK; c.strokeStyle = '#fff'; c.lineWidth = 15; c.lineCap = 'round'; if (talk) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 96, 62, 14 + 26 * Math.abs(Math.sin(t * 13)), 0, 0, 7); c.fill(); } else { c.beginPath(); if (rage < 0.4) c.arc(0, 66, 60, 0.35, Math.PI - 0.35); else c.arc(0, 150, 60, Math.PI + 0.45, -0.45); c.stroke(); }
    c.restore();
  }, rot);
}
// La rue de 7 h à 22 h : l'heure en fonction du temps, puis le ciel en fonction de l'heure.
const HEURES = [[0, 7], [3, 7.4], [6.3, 9.2], [6.8, 12], [9.5, 13.4], [10.1, 19], [13, 19.9], [13.7, 22], [17, 22.3]];
const heure = (t) => { for (let i = 1; i < HEURES.length; i++) if (t < HEURES[i][0]) return lerp(HEURES[i - 1][1], HEURES[i][1], seg(t, HEURES[i - 1][0], HEURES[i][0])); return 22.3; };
const teinte = (a, b, k) => (a[0] !== '#' ? (k < 0.5 ? a : b) : `rgb(${[1, 3, 5].map((j) => Math.round(lerp(parseInt(a.slice(j, j + 2), 16), parseInt(b.slice(j, j + 2), 16), k))).join(' ')})`);
function ciel(h) {
  if (h > 9 && h < 17) { sky = 'jour'; return; } const [a, b, k] = h < 12 ? ['soir', 'jour', seg(h, 6.4, 9)] : h < 19 ? ['jour', 'soir', seg(h, 17, 19)] : ['soir', 'nuit', seg(h, 19.6, 21.8)];
  SKIES.mix = SKIES[a].map((x, i) => teinte(x, SKIES[b][i], k)); sky = 'mix';
}
const quitte = (t, a, x, col) => { const g = io(seg(t, a, a + 1.2)); if (g < 1) car(x + g * 1300, 1326 + 150 * io(seg(t, a, a + 0.4)), 250, col, { roll: g * 50, beam: g > 0 ? 1 : 0 }); };
const rentre = (t, a, x, col) => { const g = io(seg(t, a, a + 1.3)); if (g > 0) car(lerp(-300, x, g), lerp(1476, 1326, io(seg(t, a + 0.8, a + 1.3))), 250, col, { roll: g * 40, beam: g < 1 ? 1 : 0 }); };
/** Étal de marché, posé sur une place de parking. */
function etal(x, col, fruits) {
  c.fillStyle = '#e2e8f0'; for (const d of [-138, 126]) c.fillRect(x + d, 1040, 12, 290); c.fillStyle = '#92400e'; rr(x - 150, 1216, 300, 108, 10); c.fill(); c.fillStyle = '#78350f'; c.fillRect(x - 150, 1262, 300, 8);
  for (let i = 0; i < 14; i++) { c.fillStyle = fruits[i % fruits.length]; c.beginPath(); c.arc(x - 122 + (i % 7) * 41, 1206 - Math.floor(i / 7) * 30, 23, 0, 7); c.fill(); }
  for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#fff' : col; c.beginPath(); c.moveTo(x - 150 + i * 50, 980); c.lineTo(x - 100 + i * 50, 980); c.lineTo(x - 112 + i * 56 + 1, 1060); c.arc(x - 140 + i * 56, 1060, 28, 0, Math.PI); c.fill(); }
}
function pluie(t) { c.strokeStyle = 'rgb(191 219 254 / 55%)'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 130; i++) { const y = (rnd(i) * H + t * (1500 + rnd(i + 200) * 700)) % (H + 80) - 60, x = (rnd(i + 400) * (W + 300) - y * 0.12 + W + 300) % (W + 300) - 40; c.moveTo(x, y); c.lineTo(x - 9, y + 62); } c.stroke(); }
const rang = (n, u) => pill(`N° ${n}`, W / 2, 250, seg(u, 0, 0.3), { bg: n === 1 ? RED : GOLD, color: n === 1 ? '#fff' : INK, size: n === 1 ? 72 : 56 });

Object.assign(VIDEOS, {
  // question de code (article R417-10) : la place de recharge
  borne: question({ q: ['Place de recharge,', 'mais ta voiture', 'ne charge pas ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Cette place sert à recharger,', 'pas à se garer.'], pv: '35 €', pont: ['Pour te garer,', 'il y a plus simple.'], scene: borne, at: [880, 1050], sky: 'jour', fin: 'Tu le savais ?' }),

  // humour : le GPS qui n'en peut plus
  gps: { dur: 23.2, draw(t) {
    if (t < 14) {
      const cuts = [0, 3.4, 6.8, 10.2], n = cuts.filter((x) => t >= x).length - 1, u = t - cuts[n], cam = 700 * t, rage = [0, 0.3, 0.65, 1][n]; street(cam); row(cam); car(500 + Math.sin(t * 2) * 26, 1580, 430, '#f8fafc', { roll: cam / 26, beam: 1 });
      const bye = n === 3 ? seg(u, 2.3, 3.5) : 0; gps(540 + bye * 900, 960 - Math.sin(bye * Math.PI) * 40 + bye * bye * 700, 0.98 - bye * 0.2, { t, rage: rage * (1 - bye), talk: u > 0.35 && u < 2, rot: bye * 5 });
      pill(['1er tour', '4e tour', '7e tour', '10e tour'][n], W / 2, 250, seg(u, 0, 0.25), { bg: n === 3 ? RED : GOLD, color: n === 3 ? '#fff' : INK, size: 58 });
      caption([['« Vous êtes', 'arrivé. »'], ['« Vous êtes', 'ENCORE arrivé. »'], ['« On est déjà', 'passés ici. »'], ['« Je', 'démissionne. »']][n], 430, t, cuts[n] + 0.2, [3.4, 6.8, 10.2, 14][n], { size: 108 });
    } else { principe(t, 14, 17.8); fin(t, 17.8, 'Et ton GPS, il dit quoi ?'); }
    [3.4, 6.8, 10.2, 14].forEach((a) => wipe(t, a));
  } },

  // une rue, de 7 h à 22 h
  rue: { dur: 25, sky: 'jour', draw(t) {
    if (t < 16.8) {
      const h = heure(t), X = [135, 405, 675, 945]; ciel(h); street(5200); car(X[0], 1326, 250, '#a8a29e');
      if (t < 6.4) { quitte(t, 3.3, X[1], RED); quitte(t, 4.3, X[2], '#0ea5e9'); quitte(t, 5.1, X[3], '#f59e0b'); }
      if (t >= 6.4) { const b = t - 6.4; if (b < 2) rentre(t, 6.5, X[2], '#16a34a'); else quitte(t, 8.4, X[2], '#16a34a'); rentre(t, 7.2, X[1], '#7c3aed'); rentre(t, 8.7, X[3], '#f59e0b'); if (t >= 9.3) rentre(t, 9.3, X[2], '#dc2626'); }
      if (t > 10.2 && t < 13.9) ['#f8fafc', '#38bdf8', '#fb923c', '#a3e635'].forEach((k, i) => { const g = seg(t, 10.2 + i * 0.75, 11.9 + i * 0.75); if (g > 0 && g < 1) car(lerp(-300, W + 300, g), 1580, 330, k, { roll: g * 60, beam: 1 }); });
      if (t > 13.9) { const g = seg(t, 13.9, 17.4), x = lerp(-260, 900, g); car(x, 1580, 380, '#f8fafc', { roll: g * 40, beam: 1 }); if (t > 15) bubble('Allez, un dernier…', Math.max(380, Math.min(700, x)), 1440, seg(t, 15, 15.3)); }
      const m = Math.floor((h % 1) * 12) * 5; clock(`${Math.floor(h)} h ${String(m).padStart(2, '0')}`, seg(t, 0.1, 0.4));
      caption(['Une journée', 'dans ta rue'], 450, t, 0.3, 3.1, { size: 108 }); caption(['Le matin, tout', 'le monde part.'], 450, t, 3.3, 6.3, { size: 108 }); caption(['À midi,', 'ça va, ça vient.'], 450, t, 6.7, 9.8, { size: 108 }); caption(['À 19 h, tout', 'le monde cherche.'], 450, t, 10.2, 13.5, { size: 104 }); caption(['Et lui, à 22 h,', 'il tourne encore.'], 450, t, 13.9, 16.8, { size: 108 });
    } else { sky = 'jour'; rappel(t, 16.8); fin(t, 20.3, 'Et dans ta rue ?'); }
    wipe(t, 16.8);
  } },

  // annoncer son départ, en trois gestes (à l'arrêt, avant de démarrer)
  depart: { dur: 23.5, sky: 'soir', draw(t) {
    if (t < 3.2) { street(3100); parked([[130, COLORS[1]], [960, COLORS[2]]]); car(560, 1326, 340, RED); person(lerp(-60, 400, io(seg(t, 0, 2.8))), 1560, 1.5, t < 2.8 ? t * 9 : Math.PI, '#facc15'); caption(['Tu t\'en vas ?', 'Trois gestes', 'avant de démarrer.'], 340, t, 0.1, 3.2, { size: 100 }); }
    else if (t < 7.4) { navy(); phone(IM.annonce, W / 2, lerp(2300, PY, out(seg(t, 3.2, 3.7))), PW); tapOn(0.826, 0.711, seg(t, 4.8, 5.5)); tapOn(0.5, 0.882, seg(t, 6.2, 6.9)); pill('1', 110, 200, seg(t, 3.4, 3.7), { bg: GOLD, color: INK, size: 72 }); caption(['Tu dis', 'quand tu pars'], 170, t, 3.4, 7.4, { size: 88 }); }
    else if (t < 11.4) { navy(); phone(IM.demande, W / 2, lerp(2300, PY, out(seg(t, 7.4, 7.9))), PW); tapOn(0.5, 0.772, seg(t, 9.9, 10.6)); pill('2', 110, 200, seg(t, 7.6, 7.9), { bg: GOLD, color: INK, size: 72 }); caption(['Quelqu\'un vient :', 'tu acceptes'], 170, t, 7.6, 11.4, { size: 70 }); }
    else if (t < 15) { swap(t - 12); pill('3', W / 2, 220, seg(t, 11.6, 11.9), { bg: GOLD, color: INK, size: 84 }); caption(['Il arrive, tu pars.'], 440, t, 11.6, 15, { size: 104 }); if (t > 14) bubble('Merci !', 540, 1176, seg(t, 14, 14.3)); }
    else { navy(); phone(IM.points, W / 2, lerp(2300, PY, out(seg(t, 15, 15.5))), PW); tapOn(0.735, 0.78, seg(t, 16.9, 17.6)); caption(['Et tu gagnes', '10 points'], 170, t, 15.2, 18.6, { size: 88, color: GOLD }); fin(t, 18.5, 'Tu pars à quelle heure ?'); }
    [3.2, 7.4, 11.4, 15].forEach((a) => wipe(t, a));
  } },

  // classement : les pires moments pour chercher une place
  pires: { dur: 24.6, sky: 'soir', draw(t) {
    if (t < 2.8) { const cam = 760 * t; street(cam); row(cam); car(500, 1560, 440, '#f8fafc', { roll: cam / 26, beam: 1 }); caption(['Les pires moments', 'pour chercher', 'une place'], 380, t, 0.05, 2.8, { size: 104 }); }
    else if (t < 6.2) { const u = t - 2.8, cam = 420 * u + 900; street(cam); row(cam); const y = 1560 + Math.sin(u * 14) * 4; c.fillStyle = '#b45309'; rr(368, y - 262, 170, 96, 14); c.fill(); c.fillStyle = '#16a34a'; rr(548, y - 236, 120, 70, 14); c.fill(); c.fillStyle = '#ec4899'; rr(398, y - 332, 130, 66, 14); c.fill(); c.strokeStyle = '#fde68a'; c.lineWidth = 7; c.beginPath(); c.moveTo(372, y - 160); c.quadraticCurveTo(460, y - 372, 560, y - 160); c.stroke(); car(520, y, 470, '#38bdf8', { roll: cam / 26, beam: 1 }); rang(4, u); caption(['Le dimanche soir,', 'voiture pleine'], 440, t, 3, 6.2, { size: 104 }); }
    else if (t < 9.4) { const u = t - 6.2; sky = 'jour'; street(1500); etal(180, '#dc2626', ['#ef4444', '#f97316']); etal(540, '#16a34a', ['#84cc16', '#facc15']); etal(900, '#2563eb', ['#a855f7', '#fb7185']); car(lerp(-300, 620, out(seg(u, 0.2, 1.8))), 1590, 440, '#f8fafc', { roll: out(seg(u, 0.2, 1.8)) * 40, beam: 1, blink: u > 1.6 && Math.floor(u * 4) % 2 }); if (u > 1.7) bubble('Et les tomates, combien ?', 560, 1425, seg(u, 1.7, 2)); rang(3, u); caption(['Le jour', 'du marché'], 440, t, 6.4, 9.4, { size: 112 }); }
    else if (t < 12.6) { const u = t - 9.4, cam = 520 * u + 2000; sky = 'nuit'; street(cam); row(cam); car(500, 1560, 440, '#facc15', { roll: cam / 26, beam: 1 }); for (const d of [-150, 130]) { c.fillStyle = 'rgb(191 219 254 / 60%)'; for (let i = 0; i < 6; i++) { const k = (u * 2.4 + i / 6) % 1; c.beginPath(); c.arc(500 + d - 40 - k * 130, 1552 - Math.sin(k * Math.PI) * (30 + i * 13), 9, 0, 7); c.fill(); } } pluie(t); rang(2, u); caption(['Quand il pleut', 'des cordes'], 440, t, 9.6, 12.6, { size: 112 }); }
    else if (t < 16.2) { const u = t - 12.6; street(700); parked([[130, COLORS[0]], [470, COLORS[3]], [940, COLORS[5]]], 1326, 300); c.fillStyle = '#e2e8f0'; rr(630, 990, 170, 326, 12); c.fill(); c.fillStyle = '#1d4ed8'; rr(664, 1080, 102, 236, 8); c.fill(); pill('WC', 715, 1030, 1, { size: 44 }); const k = (u % 1.8) / 1.8; car(lerp(-300, W + 300, k) + Math.sin(t * 60) * 5, 1580 - Math.abs(Math.sin(t * 22)) * 14, 420, '#f8fafc', { roll: k * 60, beam: 1 }); rang(1, u); caption(['Avec une envie', 'pressante'], 460, t, 12.8, 16.2, { size: 112 }); pill('Vite, vite, vite !', W / 2, 760, seg(u, 1.5, 1.8), { bg: '#fff', color: INK, size: 60 }); }
    else { principe(t, 16.2, 19.9); fin(t, 19.8, 'Et toi, ton pire moment ?'); }
    [2.8, 6.2, 9.4, 12.6, 16.2].forEach((a) => wipe(t, a));
  } },
});

// ---------- lot 4 (26 décembre) ----------
/** Cycliste vu de côté ; (x, y) = bas des roues. */
function velo(x, y, s, t, col = '#facc15') {
  at(x, y, s, () => {
    c.lineCap = c.lineJoin = 'round'; const a = t * 8, line = (pts, w, k) => { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke(); };
    const leg = (ph, k) => { const f = [-6 + 20 * Math.cos(a + ph), -46 + 20 * Math.sin(a + ph)], h = [-30, -128], dx = f[0] - h[0], dy = f[1] - h[1], d = Math.hypot(dx, dy), q = Math.sqrt(Math.max(0, 54 * 54 - (d * d) / 4)); line([h, [(h[0] + f[0]) / 2 + (dy / d) * q, (h[1] + f[1]) / 2 - (dx / d) * q], f, [f[0] + 16, f[1] + 2]], 17, k); };
    leg(Math.PI, '#0f172a');
    for (const wx of [-74, 78]) { c.strokeStyle = '#0b1220'; c.lineWidth = 9; c.beginPath(); c.arc(wx, -46, 42, 0, 7); c.stroke(); for (let k = 0; k < 3; k++) { const r = a * 0.8 + (k * Math.PI) / 3; line([[wx - 40 * Math.cos(r), -46 - 40 * Math.sin(r)], [wx + 40 * Math.cos(r), -46 + 40 * Math.sin(r)]], 2.5, '#94a3b8'); } }
    line([[-74, -46], [-28, -108], [52, -118], [-6, -46], [-74, -46]], 9, col); line([[-28, -108], [-6, -46]], 9, col); line([[52, -118], [78, -46]], 9, col); line([[52, -118], [48, -142], [68, -146]], 9, '#0b1220'); line([[-46, -116], [-14, -116]], 13, '#0b1220');
    leg(0, '#1e293b'); line([[-28, -136], [16, -206]], 46, '#f97316'); line([[14, -202], [34, -164], [64, -148]], 15, '#fb923c');
    c.fillStyle = '#fcd9b8'; c.beginPath(); c.arc(36, -250, 29, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(34, -258, 33, Math.PI * 0.94, Math.PI * 2.06); c.fill(); c.fillStyle = '#0b1220'; c.beginPath(); c.arc(50, -248, 4.5, 0, 7); c.fill();
  });
}
/** Dessin du vélo blanc, comme sur les panneaux et au sol. */
function pictoVelo(x, y, s, sy = 1) { c.save(); c.translate(x, y); c.scale(s, s * sy); c.strokeStyle = '#fff'; c.lineWidth = 7; c.lineCap = c.lineJoin = 'round'; for (const d of [-32, 32]) { c.beginPath(); c.arc(d, 14, 20, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(-32, 14); c.lineTo(-13, -22); c.lineTo(20, -22); c.lineTo(-3, 14); c.lineTo(-32, 14); c.moveTo(-3, 14); c.lineTo(-17, -32); c.moveTo(-26, -34); c.lineTo(-9, -34); c.moveTo(32, 14); c.lineTo(17, -36); c.lineTo(30, -38); c.stroke(); c.restore(); }
function piste(t, rev) {
  street(2600); c.fillStyle = '#15803d'; c.fillRect(0, 1336, W, 122); c.fillStyle = '#fff'; for (let x = 10; x < W; x += 92) c.fillRect(x, 1454, 54, 9); for (const x of [150, 990]) pictoVelo(x, 1400, 1.05, 0.62);
  c.fillStyle = '#94a3b8'; c.fillRect(142, 1080, 16, 250); c.fillStyle = '#fff'; c.beginPath(); c.arc(150, 1050, 84, 0, 7); c.fill(); c.fillStyle = '#1d4ed8'; c.beginPath(); c.arc(150, 1050, 75, 0, 7); c.fill(); pictoVelo(150, 1056, 1.05);
  car(590, 1440, 430, RED, { blink: Math.floor(t * 2.4) % 2 }); if (rev) alpha(rev, () => { c.strokeStyle = '#f87171'; c.lineWidth = 12; rr(348, 1252, 484, 214, 40); c.stroke(); });
  const u = (t % 3.7) / 3.7, x = lerp(-200, W + 220, u), d = io(seg(x, 90, 330)) * (1 - io(seg(x, 880, 1080))), y = 1444 + d * 150; velo(x, y, 1.12, t); if (d > 0.5 && !rev) bubble('Hé !', Math.max(150, Math.min(930, x + 30)), y - 325, seg(d, 0.5, 0.9));
}
/** Grande bulle sur plusieurs lignes ; la pointe vise tx. */
function bulle(lines, tx, y, k, size = 74) {
  if (k <= 0) return; c.font = `800 ${size}px ${F}`; const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 96, h = lines.length * size * 1.18 + 62, bx = Math.max(w / 2 + 46, Math.min(W - w / 2 - 46, tx));
  c.save(); c.translate(tx, y); const z = back(cl(k)); c.scale(z, z); c.translate(bx - tx, 0); c.shadowColor = 'rgb(0 0 0 / 40%)'; c.shadowBlur = 40; c.fillStyle = '#fff'; rr(-w / 2, -h - 48, w, h, 44); c.fill(); c.shadowBlur = 0; c.beginPath(); c.moveTo(tx - bx - 32, -52); c.lineTo(tx - bx + 32, -52); c.lineTo(tx - bx, 0); c.fill();
  c.font = `800 ${size}px ${F}`; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, 0, -48 - h / 2 + (i - (lines.length - 1) / 2) * size * 1.18 + 3)); c.restore();
}
/** Voiture garée qui parle : yeux sur le pare-brise, bouche à l'avant. look : -1 vers l'arrière, 1 vers l'avant. */
function bavarde(x, y, w, col, { t = 0, talk = 0, look = 0, mood = 1 } = {}) {
  const b = talk ? Math.abs(Math.sin(t * 9)) * 7 : 0; car(x, y - b, w, col); at(x, y - b, w / 160, () => {
    c.translate(-80, -61); const shut = (t + x) % 2.9 < 0.12; for (const ex of [62, 91]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, 10, 13.5, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); if (shut) { c.beginPath(); c.moveTo(ex - 9, 10); c.lineTo(ex + 9, 10); c.stroke(); } else { c.fillStyle = INK; c.beginPath(); c.arc(ex + look * 6, 11.5, 5.8, 0, 7); c.fill(); if (mood < 0) { c.fillStyle = col; c.beginPath(); c.arc(ex, 10, 14, Math.PI, 0); c.lineTo(ex + 14, 6); c.lineTo(ex - 14, 6); c.fill(); } } }
    c.strokeStyle = c.fillStyle = '#0b1220'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); if (talk) { c.ellipse(137, 40, 8.5, 2.5 + 4.5 * Math.abs(Math.sin(t * 12)), 0, 0, 7); c.fill(); } else if (mood > 0) { c.arc(137, 34, 8, 0.4, Math.PI - 0.4); c.stroke(); } else { c.moveTo(129, 41); c.lineTo(146, 41); c.stroke(); }
  });
}
function pigeon(x, y, s, t) {
  at(x, y, s, () => { c.strokeStyle = '#f97316'; c.lineWidth = 5; c.lineCap = 'round'; for (const d of [-8, 10]) { c.beginPath(); c.moveTo(d, -18); c.lineTo(d, 0); c.stroke(); } c.fillStyle = '#94a3b8'; c.beginPath(); c.ellipse(0, -42, 44, 27, -0.18, 0, 7); c.fill(); c.beginPath(); c.moveTo(-34, -44); c.lineTo(-84, -26); c.lineTo(-32, -24); c.fill(); c.fillStyle = '#64748b'; c.beginPath(); c.ellipse(-8, -42, 28, 15, -0.1, 0, 7); c.fill();
    const h = Math.sin(t * 6) * 6; c.fillStyle = '#0d9488'; c.beginPath(); c.ellipse(34 + h * 0.5, -66, 15, 26, 0.35, 0, 7); c.fill(); c.fillStyle = '#64748b'; c.beginPath(); c.arc(44 + h, -90, 18, 0, 7); c.fill(); c.fillStyle = '#fde68a'; c.beginPath(); c.moveTo(60 + h, -94); c.lineTo(80 + h, -86); c.lineTo(59 + h, -82); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(48 + h, -94, 6.5, 0, 7); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.arc(50 + h, -94, 3.2, 0, 7); c.fill(); });
}
/** Quelqu'un d'assis à table (bas = 1400). mood : 1 sourire, 0 bouche droite, -1 agacé. */
function attable(x, { habit, cheveux, long = 0, mood = 1, look = 0, t = 0, peau = '#fcd9b8' }) {
  at(x, 1404, 1.12, () => {
    c.fillStyle = cheveux; if (long) { rr(-90, -372, 180, 236, 84); c.fill(); } c.fillStyle = habit; c.beginPath(); c.moveTo(-126, 0); c.quadraticCurveTo(-128, -168, -42, -184); c.lineTo(42, -184); c.quadraticCurveTo(128, -168, 126, 0); c.fill(); c.fillStyle = peau; rr(-25, -222, 50, 60, 18); c.fill(); c.beginPath(); c.arc(0, -284, 76, 0, 7); c.fill();
    c.fillStyle = cheveux; c.beginPath(); c.arc(0, -296, 82, Math.PI * 1.0, Math.PI * 2.0); c.quadraticCurveTo(30, -330, -20, -326); c.quadraticCurveTo(-60, -322, -82, -296); c.fill();
    c.fillStyle = c.strokeStyle = INK; c.lineCap = 'round'; c.lineWidth = 8; for (const d of [-28, 28]) { if ((t + x) % 3.1 < 0.12) { c.beginPath(); c.moveTo(d - 10, -276); c.lineTo(d + 10, -276); c.stroke(); } else { c.beginPath(); c.arc(d + look * 9, -276, 9, 0, 7); c.fill(); } if (mood < 0) { c.beginPath(); const q = (d < 0 ? -5 : 5) * (mood < -1 ? -1.6 : 1); c.moveTo(d - 17, -304 + q); c.lineTo(d + 17, -304 - q); c.stroke(); } }
    c.beginPath(); if (mood > 0) c.arc(0, -256, 26, 0.35, Math.PI - 0.35); else if (mood < 0) c.arc(0, -218, 22, Math.PI + 0.5, -0.5); else { c.moveTo(-18, -238); c.lineTo(18, -238); } c.stroke();
    for (const d of [-1, 1]) { c.strokeStyle = 'rgb(15 23 42 / 18%)'; c.lineWidth = 40; c.beginPath(); c.moveTo(d * 104, -64); c.lineTo(d * 58, -14); c.stroke(); c.strokeStyle = habit; c.lineWidth = 34; c.beginPath(); c.moveTo(d * 104, -66); c.lineTo(d * 60, -18); c.stroke(); c.fillStyle = peau; c.beginPath(); c.arc(d * 50, -14, 19, 0, 7); c.fill(); }
  });
}
/** La table du restaurant, avec la rue derrière la vitre. pass : 0 à 1, la voiture qui passe dehors. */
function resto(t, { pain = 5, mood = 1, lui = 0, cire = 1, pass = -1, dir = 1, look = 0 } = {}) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4a1d1f'); g.addColorStop(1, '#7c2d12'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); rr(70, 560, 940, 590, 26); c.clip(); c.translate(0, -262); street(5200); for (const x of [120, 460, 800, 1120]) car(x, 1326, 270, COLORS[(x / 10) % 7]); if (pass >= 0) { const x = lerp(-260, W + 260, dir > 0 ? pass : 1 - pass); car(x, 1392, 340, '#f8fafc', { roll: x / 24, beam: 1 }); } c.restore();
  c.strokeStyle = '#fcd9a8'; c.lineWidth = 20; rr(70, 560, 940, 590, 26); c.stroke(); c.lineWidth = 10; c.beginPath(); c.moveTo(540, 560); c.lineTo(540, 1150); c.stroke(); c.fillStyle = '#b91c1c'; for (const d of [0, 1]) { c.save(); if (d) { c.translate(W, 0); c.scale(-1, 1); } c.beginPath(); c.moveTo(40, 530); c.lineTo(270, 530); c.quadraticCurveTo(230, 800, 60, 960); c.lineTo(40, 1180); c.fill(); c.restore(); } c.fillStyle = '#fcd9a8'; rr(24, 512, 1032, 26, 13); c.fill();
  attable(290, { habit: '#db2777', cheveux: '#3f2a1d', long: 1, mood, look, t }); if (lui) attable(790, { habit: '#2563eb', cheveux: '#92400e', mood: 1, look: -0.6, t, peau: '#e8b58f' }); else { c.fillStyle = '#92400e'; rr(700, 1130, 180, 280, 34); c.fill(); c.fillStyle = '#7c2d12'; for (const y of [1172, 1240, 1308]) { rr(726, y, 128, 34, 14); c.fill(); } }
  c.fillStyle = '#f8fafc'; rr(70, 1396, 940, 60, 24); c.fill(); c.fillStyle = '#e2e8f0'; c.beginPath(); c.moveTo(100, 1440); c.lineTo(980, 1440); c.lineTo(940, 1720); for (let i = 0; i < 6; i++) c.quadraticCurveTo(870 - i * 140, 1770, 800 - i * 132, 1720); c.fill();
  const hb = 130 * cire; c.fillStyle = '#fef3c7'; rr(522, 1400 - hb, 36, hb, 8); c.fill(); c.fillStyle = '#94a3b8'; rr(494, 1390, 92, 16, 8); c.fill(); const fl = 1 + 0.12 * Math.sin(t * 17); c.shadowColor = '#fbbf24'; c.shadowBlur = 60; c.fillStyle = '#fbbf24'; c.beginPath(); c.ellipse(540, 1376 - hb, 13, 30 * fl, 0, 0, 7); c.fill(); c.shadowBlur = 0;
  for (const x of [452, 640]) { c.fillStyle = 'rgb(226 232 240 / 55%)'; c.beginPath(); c.moveTo(x - 27, 1286); c.lineTo(x + 27, 1286); c.quadraticCurveTo(x + 27, 1346, x, 1352); c.quadraticCurveTo(x - 27, 1346, x - 27, 1286); c.fill(); c.fillRect(x - 3, 1350, 6, 44); rr(x - 22, 1390, 44, 8, 4); c.fill(); }
  c.save(); c.translate(360, 1470); for (let i = 0; i < pain; i++) { c.save(); c.translate(-80 + i * 40, -46 - (i % 2) * 20); c.rotate(-0.35 + i * 0.17); c.fillStyle = '#b45309'; c.beginPath(); c.ellipse(0, 0, 40, 47, 0, 0, 7); c.fill(); c.fillStyle = '#fdeccb'; c.beginPath(); c.ellipse(0, 0, 31, 38, 0, 0, 7); c.fill(); c.fillStyle = '#ecd2a0'; for (const [dx, dy] of [[-10, -12], [9, -4], [-4, 12], [13, 15]]) { c.beginPath(); c.arc(dx, dy, 4, 0, 7); c.fill(); } c.restore(); } if (!pain) { c.fillStyle = '#d97706'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-150 + rnd(i) * 300, 34 + rnd(i + 9) * 34, 5, 0, 7); c.fill(); } } c.fillStyle = '#92400e'; c.beginPath(); c.moveTo(-126, -30); c.lineTo(126, -30); c.lineTo(98, 34); c.lineTo(-98, 34); c.fill(); c.strokeStyle = '#d97706'; c.lineWidth = 6; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(-108 + k * 40, -28); c.lineTo(-92 + k * 36, 32); c.stroke(); } c.restore();
}
function coeur(x, y, s, a) { alpha(a, () => at(x, y, s, () => { c.fillStyle = '#fb7185'; c.beginPath(); c.moveTo(0, 34); c.bezierCurveTo(-62, -8, -38, -52, 0, -22); c.bezierCurveTo(38, -52, 62, -8, 0, 34); c.fill(); })); }
/** Retour en arrière : deux flèches et des lignes de vieille cassette. */
function rembobine(t) { c.fillStyle = 'rgb(255 255 255 / 13%)'; for (let i = 0; i < 9; i++) c.fillRect(0, (rnd(i + Math.floor(t * 14)) * H) | 0, W, 5 + rnd(i) * 16); c.fillStyle = '#fff'; c.shadowColor = 'rgb(0 0 0 / 60%)'; c.shadowBlur = 40; const p = Math.floor(t * 5) % 2 ? 1 : 0.86; at(W / 2, 830, p, () => { for (const d of [-150, 10]) { c.beginPath(); c.moveTo(d, 0); c.lineTo(d + 150, -100); c.lineTo(d + 150, 100); c.fill(); } }); c.shadowBlur = 0; }
function sac(x, y, s, col) { at(x, y, s, () => { c.fillStyle = '#16a34a'; c.beginPath(); c.moveTo(-14, -62); c.quadraticCurveTo(-34, -118, -6, -84); c.quadraticCurveTo(6, -126, 10, -62); c.fill(); c.fillStyle = '#d6a15e'; rr(8, -98, 17, 50, 8); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(-36, -66); c.lineTo(36, -66); c.lineTo(30, 6); c.lineTo(-30, 6); c.fill(); }); }
/** Gros numéro dans un rond. */
const numero = (n, x, y, r, k, bg, col = '#fff') => { if (k > 0) at(x, y, back(cl(k)), () => { c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r + 9, 0, 7); c.fill(); c.fillStyle = bg; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.fillStyle = col; c.font = `900 ${r * 1.35}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 0, r * 0.06); }); };

Object.assign(VIDEOS, {
  // question de code (article R417-11) : la piste cyclable
  piste: question({ q: ['Sur la piste cyclable,', 'juste une minute ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Les vélos doivent passer', 'au milieu des voitures.'], pv: '135 €', pont: ['Se garer', 'vite et bien,', 'c\'est possible.'], scene: piste, at: [880, 1080], sky: 'jour', fin: 'Honnêtement, tu l\'as déjà fait ?' }),

  // humour : deux voitures garées discutent, la nuit
  bavardes: { dur: 24.8, draw(t) {
    if (t < 16.4) {
      street(1500); const A = 268, B = 812, dits = [[2.5, 4.9, A, ['Ça fait trois jours', 'que je n\'ai pas bougé.']], [5, 7.5, B, ['Moi, un pigeon', 'me prend pour', 'ses toilettes.']], [7.7, 10.8, A, ['Tiens, le revoilà.', 'C\'est son 8e tour.']], [10.9, 13.2, B, ['Dis-lui que je pars', 'dans cinq minutes !']], [13.4, 16.4, A, ['Je ne peux pas.', 'Je suis une voiture.']]];
      const d = dits.find(([a, b]) => t >= a && t < b), qui = d?.[2], parle = d && t < d[1] - 0.25; const u = seg(t, 7.6, 10.6), v = seg(t, 13.9, 16.6);
      bavarde(A, 1420, 500, '#0ea5e9', { t, talk: parle && qui === A, look: t > 7.7 && t < 10 ? lerp(-1, 1, u) : 1, mood: t > 13.4 ? -1 : 1 }); bavarde(B, 1420, 500, RED, { t: t + 1.3, talk: parle && qui === B, look: t > 7.7 && t < 10.6 ? lerp(-1, 1, u) : -1, mood: t > 5 && t < 7.5 ? -1 : 1 });
      pigeon(676, 1262, 1.25, t); const chute = seg(t, 6.3, 6.75); if (chute > 0 && chute < 1) { c.fillStyle = '#f8fafc'; c.beginPath(); c.ellipse(604, lerp(1238, 1300, chute * chute), 11, 17, 0, 0, 7); c.fill(); } if (chute === 1) { c.fillStyle = '#f8fafc'; for (const [dx, dy, r] of [[0, 0, 17], [-20, 9, 9], [18, 12, 11], [3, 23, 9]]) { c.beginPath(); c.arc(604 + dx, 1306 + dy, r, 0, 7); c.fill(); } }
      for (const [k, n] of [[u, 8], [v, 9]]) if (k > 0 && k < 1) { const x = lerp(-300, W + 300, k); car(x, 1660, 440, '#f8fafc', { roll: x / 26, beam: 1 }); pill(`${n}e tour`, Math.max(190, Math.min(890, x)), 1440, 1, { bg: GOLD, color: INK, size: 50 }); }
      caption(['Et si les voitures', 'garées parlaient ?'], 420, t, 0.05, 2.45, { size: 104 }); if (d) bulle(d[3], qui === A ? 440 : 890, 1118, seg(t, d[0], d[0] + 0.3));
    } else { principe(t, 16.4, 20.1); fin(t, 20, 'Et la tienne, elle dirait quoi ?'); }
    wipe(t, 16.4);
  } },

  // histoire : le premier rendez-vous, puis la même soirée rembobinée
  rdv: { dur: 24.4, sky: 'soir', draw(t) {
    if (t < 3) { resto(t, { look: 0.6 }); clock('20 h 00', seg(t, 0.1, 0.4), 170); caption(['Premier', 'rendez-vous'], 318, t, 0.2, 3, { size: 100 }); }
    else if (t < 6.8) { const u = t - 3; resto(t, { pain: 3, mood: 0, cire: 0.75, pass: seg(u, 0.5, 2.6), look: lerp(-1, 1, seg(u, 0.5, 2.6)) }); clock('20 h 10', 1, 170); caption(['Il est là aussi.', 'Enfin, il tourne.'], 318, t, 3.1, 6.8, { size: 92 }); if (u > 0.9 && u < 3) bubble('J\'arrive !', lerp(250, 830, seg(u, 0.9, 2.4)), 1000, seg(u, 0.9, 1.2)); }
    else if (t < 10) { const u = t - 6.8; resto(t, { pain: 0, mood: -1, cire: 0.3, pass: seg(u, 0.6, 2.4), look: lerp(-1, 1, seg(u, 0.6, 2.4)) }); clock('20 h 30', 1, 170); caption(['Elle a mangé', 'tout le pain.'], 318, t, 6.9, 10, { size: 100 }); }
    else if (t < 11.4) { const k = seg(t, 10, 11.4), m = Math.round(lerp(1230, 1190, k)); resto(t, { pain: Math.round(5 * k), mood: k < 0.5 ? 0 : 1, cire: lerp(0.3, 1, k), pass: (k * 2.6) % 1, dir: -1 }); rembobine(t); clock(`${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`, 1, 170); }
    else if (t < 14.7) { navy(); phone(IM.proposition, W / 2, lerp(2300, PY, out(seg(t, 11.4, 11.9))), PW); tapOn(0.5, 0.967, seg(t, 13.6, 14.3)); caption(['Avec Parkavoo,', 'quelqu\'un le prévient', 'qu\'il part.'], 150, t, 11.6, 14.7, { size: 76 }); }
    else if (t < 17.2) { swap(t - 14.35); clock('19 h 55', seg(t, 14.8, 15.1)); caption(['Garé', 'du premier coup.'], 440, t, 14.9, 17.2, { size: 100 }); }
    else { resto(t, { lui: 1, look: 0.6 }); clock('20 h 00', seg(t, 17.3, 17.6), 170); caption(['Et cette fois,', 'ils sont deux.'], 318, t, 17.4, 19.9, { size: 100 }); for (let i = 0; i < 5; i++) { const k = seg(t, 17.8 + i * 0.3, 19.4 + i * 0.3); if (k > 0 && k < 1) coeur(540 + Math.sin(i * 2.4 + k * 5) * 90, 1180 - k * 420, 0.8 + (i % 3) * 0.35, 1 - k * k); } fin(t, 19.6, ['Ton pire retard', 'à un rendez-vous ?']); }
    [3, 6.8, 11.4, 14.7, 17.2].forEach((a) => wipe(t, a));
  } },

  // signaler une place libre vue en marchant (vraies captures)
  signaler: { dur: 24.6, sky: 'soir', draw(t) {
    const vide = (k) => { const p = 1 + 0.04 * Math.sin(t * 7); alpha(k, () => at(540, 1262, p, () => { c.strokeStyle = '#4ade80'; c.lineWidth = 11; c.setLineDash([34, 22]); rr(-190, -92, 380, 172, 34); c.stroke(); c.setLineDash([]); c.font = `900 64px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#4ade80'; c.fillText('LIBRE', 0, -4); })); };
    if (t < 3.1) { street(5200); parked([[110, COLORS[1]], [970, COLORS[3]]]); vide(seg(t, 0.9, 1.2)); const w = io(seg(t, 0, 1.5)); person(lerp(-60, 245, w), 1600, 1.6, w < 1 ? t * 9 : Math.PI, '#facc15'); if (t > 1.6) bubble('Oh !', 245, 1200, seg(t, 1.6, 1.85)); caption(['Tu marches,', 'et tu vois ça.'], 400, t, 0.1, 3.1, { size: 108 }); }
    else if (t < 6.2) { const u = t - 3.1, cam = 800 * u; street(cam); row(cam); car(500 + Math.sin(u * 4) * 24, 1570, 440, '#f8fafc', { roll: cam / 26, beam: 1 }); caption(['Pas loin,', 'quelqu\'un tourne.'], 400, t, 3.2, 6.2, { size: 108 }); pill('depuis un quart d\'heure', W / 2, 690, seg(u, 0.9, 1.2), { bg: RED, size: 54 }); }
    else if (t < 9.4) { navy(); phone(IM.accueil, W / 2, lerp(2300, PY, out(seg(t, 6.2, 6.7))), PW); tapOn(0.5, 0.787, seg(t, 8.3, 9)); caption(['Alors tu touches', 'le bouton orange'], 170, t, 6.4, 9.4, { size: 84 }); }
    else if (t < 13) { navy(); phone(IM.signaler, W / 2, PY, PW); tapOn(0.25, 0.732, seg(t, 10.6, 11.2)); tapOn(0.72, 0.945, seg(t, 11.8, 12.5)); caption(['Où ? Quelle taille ?', 'Envoyé.'], 170, t, 9.6, 13, { size: 84 }); }
    else if (t < 16.6) { navy(); phone(IM.vue, W / 2, lerp(2300, PY, out(seg(t, 13, 13.5))), PW); tapOn(0.146, 0.794, seg(t, 15.3, 16)); caption(['Ceux qui cherchent', 'à côté le savent'], 170, t, 13.2, 16.6, { size: 84 }); }
    else { swap(t - 17); caption(['Et celui qui part', 'prévient celui', 'qui cherche.'], 370, t, 16.8, 20, { size: 92 }); fin(t, 19.7, ['Tu l\'aurais signalée,', 'cette place ?']); }
    [3.1, 6.2, 9.4, 13, 16.6].forEach((a) => wipe(t, a));
  } },

  // le choix : 1, 2… ou 3
  prefere: { dur: 23.6, draw(t) {
    if (t < 14.7) {
      const cam = 760 * t; sky = 'nuit'; half(0, () => { street(cam); row(cam); car(500 + Math.sin(t * 3) * 24, 1590, 420, RED, { roll: cam / 26, beam: 1 }); }); const b = seg(t, 4, 4.35);
      if (b < 1) { c.fillStyle = '#0b1220'; c.fillRect(0, 960, W, 960); } if (b > 0) { sky = 'jour'; c.save(); c.translate((1 - out(b)) * W, 0); half(960, () => { street(170 * t + 900); c.fillStyle = 'rgb(15 23 42 / 45%)'; c.fillRect(0, 0, W, H); person(500, 1668, 1.38, t * 9, '#facc15'); const a = Math.sin(t * 9) * 0.55; sac(500 - 92 - Math.sin(a) * 34, 1594, 1.3, '#f97316'); sac(500 + 92 + Math.sin(a) * 34, 1594, 1.3, '#a855f7'); if (t > 6.6) pluie(t); }); c.restore(); }
      c.fillStyle = '#fff'; c.fillRect(0, 954, W, 12); caption(['Tu préfères…'], 250, t, 0.05, 1.5, { size: 128 }); numero(1, 130, 226, 74, seg(t, 1.5, 1.8), RED); numero(2, 130, 1204, 74, seg(t, 4.2, 4.5), '#ea580c');
      const lab = (l, y, a) => { const k = seg(t, a, a + 0.35); if (k > 0) alpha(k, () => { c.textAlign = 'left'; c.textBaseline = 'middle'; c.shadowColor = 'rgb(0 0 0 / 70%)'; c.shadowBlur = 26; c.fillStyle = '#fff'; l.forEach((s, i) => { let z = 80; c.font = `900 ${z}px ${F}`; while (c.measureText(s).width > 780) c.font = `900 ${--z}px ${F}`; c.fillText(s, 236 + (1 - out(k)) * 60, y + i * 92); }); c.shadowBlur = 0; }); };
      lab(['Tourner en rond', '20 minutes'], 182, 1.6); lab(['Te garer loin et', 'marcher 20 minutes'], 1160, 4.3); if (t < 12.4) pill('avec les courses, sous la pluie', 560, 1342, seg(t, 6.8, 7.1), { bg: '#fff', color: INK, size: 46 });
      if (t > 9 && t < 12.2) { const r = 12 - t; c.fillStyle = 'rgb(11 18 36 / 88%)'; c.beginPath(); c.arc(W / 2, 960, 158, 0, 7); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 22; c.beginPath(); c.arc(W / 2, 960, 140, -Math.PI / 2, -Math.PI / 2 + Math.max(0, r / 3) * Math.PI * 2); c.stroke(); if (r > 0) at(W / 2, 960, lerp(1.35, 1, seg((t - 9) % 1, 0, 0.3)), () => { c.font = `900 170px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(String(Math.ceil(r)), 0, 8); }); }
      const z = seg(t, 12.2, 12.75); if (z > 0) { c.fillStyle = '#15803d'; c.beginPath(); c.arc(W / 2, 960, lerp(150, 1150, io(z)), 0, 7); c.fill(); caption(['Ou alors…'], 480, t, 12.5, 14.7, { size: 118 }); numero(3, W / 2, 940, 250, seg(t, 12.8, 13.2), '#fff', '#15803d'); }
    } else { sky = 'jour'; swap(t - 15.1); numero(3, W / 2, 230, 74, 1, GREEN); caption(['Quelqu\'un s\'en va,', 'il te prévient,', 'et tu te gares.'], 420, t, 14.9, 18.9, { size: 92 }); if (t > 17.6) bubble('Merci !', 540, 1176, seg(t, 17.6, 17.9)); fin(t, 18.7, 'Alors : 1, 2 ou 3 ?'); }
    wipe(t, 14.7);
  } },
});

// ---------- lot 5 (27 décembre) ----------
/** Ondes de klaxon devant une voiture ; k de 0 à 1. */
function tuut(x, y, k) { if (k <= 0 || k >= 1) return; alpha(1 - k * k, () => { c.strokeStyle = GOLD; c.lineWidth = 13; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x, y, 34 + i * 38 + k * 26, -0.62, 0.62); c.stroke(); } }); }
function klaxon(t, rev) {
  sky = 'jour'; street(2600); parked([[70, COLORS[1]], [1010, COLORS[2]]]); car(560, 1326, 360, RED, { blink: rev && Math.floor(t * 2.4) % 2 });
  const u = [0.05, 1.5, 2.9, 4.2].filter((a) => t >= a).at(-1) ?? 0, k = rev ? 0 : (t - u) / 0.75; car(250 + (k > 0 && k < 1 ? Math.sin(t * 60) * 4 : 0), 1590, 400, '#f8fafc', { beam: 1 }); tuut(462, 1530, k); if (k > 0 && k < 1) at(700, 1535, lerp(0.8, 1.1, out(k)), () => { c.font = `900 92px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.fillText('TUUUT !', 92, 0); }, -0.06);
  if (rev) bubble('Pardon…', 250, 1440, seg(t, 6.8, 7.1)); else bubble('Deux secondes !', 560, 1180, seg(t, 2, 2.3));
}
// Le créneau vu du dessus : [instant, x, y, angle] ; l'avant de la voiture est à droite quand l'angle vaut 0.
const CRENEAU = [[0.4, -200, 880, 0], [2.6, 800, 880, 0], [3.4, 800, 880, 0], [4.5, 680, 965, -0.5], [5.7, 548, 1098, -0.62], [6.9, 548, 1098, -0.62], [7.9, 610, 1040, -0.32], [8.5, 610, 1040, -0.32], [9.8, 540, 1110, 0]];
function match(t) {
  c.fillStyle = '#0b1220'; c.fillRect(0, 0, W, H); c.fillStyle = '#334155'; c.fillRect(0, 620, W, 590); c.fillStyle = 'rgb(248 250 252 / 55%)'; for (let x = 30; x < W; x += 190) c.fillRect(x, 722, 110, 10); c.fillStyle = '#cbd5e1'; c.fillRect(0, 1200, W, 150); c.fillStyle = '#f8fafc'; c.fillRect(0, 1196, W, 12);
  const joie = t > 9.8 ? 1 : seg(t, 5.7, 5.9) * (1 - seg(t, 7, 7.3)); for (let i = 0; i < 13; i++) { const x = 46 + i * 82, y = 1292 + (i % 2) * 22 - joie * Math.abs(Math.sin(t * 9 + i)) * 26; at(x, y, 1, () => { c.fillStyle = ['#f97316', '#22d3ee', '#a3e635', '#f472b6', '#facc15'][i % 5]; c.beginPath(); c.ellipse(0, 10, 36, 20, 0, 0, 7); c.fill(); if (joie) for (const d of [-30, 30]) { c.beginPath(); c.arc(d, -26, 11, 0, 7); c.fill(); } c.fillStyle = ['#3f2a1d', '#d6a15e', '#0b1220', '#92400e'][i % 4]; c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill(); }); }
  const haut = (x, y, col, r = 0) => at(x, y, 1, () => dessus(0, 0, col, 1.32), Math.PI / 2 + r); haut(196, 1110, '#0ea5e9'); haut(884, 1110, '#64748b');
  let i = CRENEAU.findIndex(([a]) => a > t); if (i < 0) i = CRENEAU.length; const p = CRENEAU[Math.max(0, i - 1)], q = CRENEAU[Math.min(i, CRENEAU.length - 1)], k = p === q ? 1 : io(seg(t, p[0], q[0])), choc = t > 5.7 && t < 6.2 ? Math.sin(t * 70) * 7 * (1 - seg(t, 5.7, 6.2)) : 0;
  haut(lerp(p[1], q[1], k), lerp(p[2], q[2], k) + choc, RED, lerp(p[3], q[3], k)); const b = seg(t, 5.7, 6.1); if (b > 0 && t < 7) at(452, 1206, back(b), () => { c.fillStyle = GOLD; c.beginPath(); for (let j = 0; j < 20; j++) { const r = j % 2 ? 44 : 86, a = (j * Math.PI) / 10; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.font = `900 40px ${F}`; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Aïe !', 0, 2); });
  if (t > 10) for (let j = 0; j < 60; j++) { const d = t - 10 - rnd(j) * 0.8; if (d > 0) { c.fillStyle = ['#f97316', '#22d3ee', '#a3e635', '#f472b6', '#facc15'][j % 5]; at(rnd(j + 50) * W, 600 + d * (190 + rnd(j + 9) * 160), 1, () => c.fillRect(-9, -5, 18, 10), d * 5 + j); } }
  // la cabine du commentateur
  const g = c.createLinearGradient(0, 1350, 0, H); g.addColorStop(0, '#1e3a8a'); g.addColorStop(1, '#0b1224'); c.fillStyle = g; c.fillRect(0, 1350, W, H - 1350); c.fillStyle = '#3b82f6'; c.fillRect(0, 1350, W, 8); const parle = t < 3 || (t > 3.5 && t < 5.2) || (t > 5.8 && t < 7) || (t > 7.4 && t < 9.4) || (t > 10 && t < 11.4) || (t > 12.2 && t < 15);
  at(540, 1860 - joie * Math.abs(Math.sin(t * 8)) * 30, 0.6, () => { panneau(0, 0, 1, { t, talk: parle, mood: 1, look: Math.sin(t * 1.4) }); c.strokeStyle = '#0b1220'; c.lineWidth = 24; c.beginPath(); c.arc(0, -560, 196, Math.PI * 1.06, -Math.PI * 0.06); c.stroke(); c.fillStyle = '#ef4444'; for (const d of [-190, 190]) { rr(d - 34, -590, 68, 130, 30); c.fill(); } c.strokeStyle = '#0b1220'; c.lineWidth = 12; c.beginPath(); c.moveTo(-190, -470); c.quadraticCurveTo(-180, -318, -84, -322); c.stroke(); c.fillStyle = '#0b1220'; c.beginPath(); c.arc(-76, -322, 24, 0, 7); c.fill(); });
  c.fillStyle = '#92400e'; rr(120, 1740, 840, 240, 30); c.fill(); c.fillStyle = '#b45309'; rr(100, 1720, 880, 44, 22); c.fill();
  pill('● EN DIRECT', 250, 170, 1, { bg: Math.floor(t * 1.5) % 2 ? RED : '#991b1b', size: 44 }); pill(t < 3.4 ? 'Échauffement' : t < 7.2 ? 'Manœuvre 1' : t < 8.5 ? 'Manœuvre 2' : t < 9.8 ? 'Manœuvre 3' : 'Garé !', 745, 170, 1, { bg: t < 9.8 ? '#1d4ed8' : GREEN, size: 44 });
}
/** Une bande de rue de 390 px de haut, posée à y0 : trois rues à la fois. */
function rue3(y0, cam, fn) { c.save(); c.beginPath(); c.rect(0, y0, W, 390); c.clip(); c.translate(0, y0 - 1110); street(cam); car(150, 1326, 250, '#64748b'); car(930, 1326, 250, '#94a3b8'); fn(); c.restore(); }
/** Plaque d'immatriculation dont on ne voit que la fin, comme dans l'appli. */
function plaque(s, x, y, k, z = 1) { if (k > 0) at(x, y, back(cl(k)) * z, () => { c.fillStyle = '#0b1220'; rr(-157, -44, 314, 88, 16); c.fill(); c.fillStyle = '#fff'; rr(-150, -37, 300, 74, 11); c.fill(); c.fillStyle = '#1d4ed8'; rr(-150, -37, 40, 74, 11); c.fill(); c.fillStyle = INK; c.font = `800 46px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 20, 3); }); }
/** Zoom sur la voiture à reconnaître, découpé dans la vraie capture. part : 0 couleur et modèle, 1 plaque. */
function zoom(img, k, part, kp) {
  if (k <= 0) return; at(W / 2, 1180, lerp(0.7, 1, back(cl(k))), () => alpha(cl(k * 2), () => { const w = 980, h = (w * 128) / 732; c.shadowColor = 'rgb(0 0 0 / 60%)'; c.shadowBlur = 60; c.fillStyle = '#fff'; rr(-w / 2, -h / 2, w, h, 40); c.fill(); c.shadowBlur = 0; c.save(); rr(-w / 2, -h / 2, w, h, 40); c.clip(); c.drawImage(img, 24, 1276, 732, 128, -w / 2, -h / 2, w, h); c.restore();
    alpha(kp, () => { c.strokeStyle = '#f59e0b'; c.lineWidth = 12; c.beginPath(); if (part) c.roundRect(116, -14, 356, 92, 24); else { c.arc(-418, 0, 60, 0, 7); c.moveTo(148, -42); c.roundRect(-344, -78, 492, 70, 22); } c.stroke(); }); }));
}
/** Fond de jeu télévisé : des rayons qui tournent. */
function rayons(t) { c.fillStyle = '#4c1d95'; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2, 1060); c.rotate(t * 0.12); c.fillStyle = '#5b21b6'; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 1700, (i * Math.PI) / 6, (i * Math.PI) / 6 + Math.PI / 12); c.fill(); } c.restore(); c.fillStyle = '#2e1065'; c.beginPath(); c.ellipse(W / 2, 1570, 470, 86, 0, 0, 7); c.fill(); }
/** Le panneau en ombre chinoise : on ne voit que ses yeux. */
function mystere(x, y, s, t, tasse = 1) { at(x, y, s, () => { c.scale(2 - tasse, tasse); c.fillStyle = '#0b0420'; rr(-13, -330, 26, 330, 10); c.fill(); rr(-150, -660, 300, 380, 50); c.fill(); for (const d of [-62, 62]) { c.beginPath(); c.arc(d, -672, 56, 0, 7); c.fill(); c.fillStyle = '#fff'; if (t % 2.3 > 0.13) { c.beginPath(); c.arc(d, -672, 40, 0, 7); c.fill(); c.fillStyle = '#0b0420'; c.beginPath(); c.arc(d + Math.sin(t * 2.2) * 17, -668, 18, 0, 7); c.fill(); } c.fillStyle = '#0b0420'; } c.fillStyle = GOLD; c.font = `900 250px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, -458); }); }

Object.assign(VIDEOS, {
  // question de code (article R416-1) : le klaxon en ville
  klaxon: question({ q: ['Il prend son temps', 'pour partir :', 'un coup de klaxon ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['En ville, c\'est seulement', 'en cas de danger immédiat.'], pv: '35 €', pont: ['Pas besoin', 'de s\'énerver.'], scene: klaxon, at: [860, 1080], sky: 'jour', fin: ['Et toi,', 'tu klaxonnes ?'] }),

  // humour : un créneau raconté comme un match
  creneau: { dur: 23.9, draw(t) {
    if (t < 15.4) {
      match(t); const l = [[0.1, 3.4, ['Bienvenue au grand', 'créneau du soir !']], [3.5, 5.6, ['Il recule…', 'il recule encore !']], [5.7, 7.2, ['Aïe !', 'Le trottoir !']], [7.4, 9.7, ['Il redresse.', 'Quelle maîtrise !']], [9.9, 12, ['Et c\'est garé !', 'C\'EST GARÉ !']], [12.1, 15.4, ['Trouver la place,', 'c\'est encore plus dur.']]].find(([a, b]) => t >= a && t < b); if (l) caption(l[2], 355, t, l[0], l[1], { size: 100, color: l[0] === 9.9 ? GOLD : '#fff' });
    } else { principe(t, 15.4, 18.9); fin(t, 18.8, ['Ton record :', 'combien de manœuvres ?']); }
    wipe(t, 15.4);
  } },

  // histoire : une personne prévient, trois se garent (trois rues à la fois)
  chaine: { dur: 23.8, sky: 'jour', draw(t) {
    if (t < 15.2) {
      c.fillStyle = INK; c.fillRect(0, 0, W, H); const Y = [520, 926, 1332], nom = (s, x, a, b, bg, col = '#fff') => { if (t < b) pill(s, x, 1166, seg(t, a, a + 0.25), { bg, color: col, size: 46 }); };
      const suit = (a, col) => { const g = io(seg(t, a, a + 1.3)); return [lerp(-300, 540, g), g, col]; };
      rue3(Y[0], 5200, () => { quitte(t, 4.4, 540, RED); rentre(t, 6, 540, '#2563eb'); if (t < 4.4) nom('Léa', 540, 0.4, 3.5, RED); if (t > 3.5) nom('Je pars !', 540, 3.5, 5, '#fff', INK); if (suit(6, 0)[1] >= 1) nom('Karim', 540, 7.3, 99, '#2563eb'); });
      rue3(Y[1], 3100, () => { quitte(t, 5.4, 540, '#2563eb'); rentre(t, 8.1, 540, '#facc15'); nom('Karim', 540, 0.6, 5.5, '#2563eb'); nom('Inès', 540, 9.4, 99, '#facc15', INK); });
      rue3(Y[2], 1500, () => { quitte(t, 7.5, 540, '#facc15'); rentre(t, 10.4, 540, '#16a34a'); nom('Inès', 540, 0.8, 7.6, '#facc15', INK); nom('Hugo', 540, 11.7, 99, '#16a34a'); const g = (t % 3.3) / 3.3; if (t < 9.9) car(lerp(-300, W + 300, g), 1480, 250, '#16a34a', { roll: g * 55, beam: 1 }); });
      if (t > 12.4) Y.forEach((y, i) => { const k = seg(t, 12.5 + i * 0.35, 12.8 + i * 0.35); if (k > 0) at(760, y + 78, back(k), () => { c.fillStyle = '#16a34a'; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill(); tick(0, 0, 44, '#fff'); }); });
      const l = [[0.1, 3.3, ['Une seule personne', 'prévient. Regarde.']], [3.4, 5.5, ['Léa s\'en va,', 'et elle prévient.']], [5.6, 7.7, ['Karim prend', 'sa place.']], [7.8, 10, ['Inès prend', 'celle de Karim.']], [10.1, 12.2, ['Hugo prend', 'celle d\'Inès.']], [12.3, 15.2, ['1 a prévenu,', '3 sont garés !']]].find(([a, b]) => t >= a && t < b); if (l) caption(l[2], 250, t, l[0], l[1], { size: 104, color: l[0] > 12 ? GOLD : '#fff' });
    } else { principe(t, 15.2, 18.8); fin(t, 18.7, ['Qui lance la chaîne', 'dans ta rue ?']); }
    wipe(t, 15.2);
  } },

  // reconnaître la bonne voiture (vraies captures des deux téléphones)
  laquelle: { dur: 23.8, sky: 'soir', draw(t) {
    const trois = (k) => [190, 540, 890].forEach((x, i) => { car(x, 1326, 330, RED, { glow: k && i === 1 ? '#4ade80' : null, blink: k && i === 1 && Math.floor(t * 3) % 2 }); });
    if (t < 3.4) { street(5200); trois(0); car(lerp(-300, 520, out(seg(t, 0.1, 1.5))), 1590, 420, '#f8fafc', { roll: out(seg(t, 0.1, 1.5)) * 40, beam: 1 }); [190, 540, 890].forEach((x, i) => { const k = seg(t, 1.7 + i * 0.2, 2 + i * 0.2); if (k > 0) at(x, 1130 + Math.sin(t * 5 + i) * 10, back(k), () => { c.font = `900 150px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.fillText('?', 0, 0); }); }); caption(['« C\'est la', 'voiture rouge. »'], 380, t, 0.1, 3.4, { size: 112 }); if (t > 1.9) caption(['Oui, mais laquelle ?'], 700, t, 1.9, 3.4, { size: 84, color: GOLD }); }
    else if (t < 9) { navy(); phone(IM.reconnait, W / 2, lerp(2300, PY, out(seg(t, 3.4, 3.9))), PW); if (t > 4.2) { alpha(seg(t, 4.2, 4.5) * 0.55, () => { c.fillStyle = INK; c.fillRect(0, 0, W, H); }); zoom(IM.reconnait, seg(t, 4.2, 4.6), t > 6.5, t > 6.5 ? seg(t, 6.6, 6.8) : seg(t, 4.8, 5)); } caption(['La couleur', 'et le modèle'], 150, t, 3.7, 6.5, { size: 98 }); caption(['Et la fin', 'de la plaque'], 150, t, 6.6, 9, { size: 98 }); }
    else if (t < 11.1) { street(5200); trois(1); [['••-•41-RM', 190], ['••-•82-KL', 540], ['••-•07-VD', 890]].forEach(([s, x], i) => alpha(i === 1 ? 1 : 0.55, () => plaque(s, x, 1140 - (i === 1 ? 30 : 0), seg(t, 9.05 + i * 0.08, 9.3 + i * 0.08), i === 1 ? 1.12 : 0.92))); car(520, 1590, 420, '#f8fafc', { beam: 1 }); caption(['C\'est elle !'], 480, t, 9.1, 11.1, { size: 140, color: '#4ade80' }); }
    else if (t < 14.1) { navy(); phone(IM.reconnu, W / 2, lerp(2300, PY, out(seg(t, 11.1, 11.5))), PW); if (t > 11.9) { alpha(seg(t, 11.9, 12.2) * 0.55, () => { c.fillStyle = INK; c.fillRect(0, 0, W, H); }); zoom(IM.reconnu, seg(t, 11.9, 12.3), 1, 0); } caption(['Et l\'autre', 'te reconnaît aussi'], 150, t, 11.3, 14.1, { size: 98 }); }
    else { swap(t - 14.7); caption(['Celui qui part', 'prévient celui', 'qui cherche.'], 370, t, 14.3, 18.9, { size: 96 }); if (t > 17) bubble('Merci !', 540, 1176, seg(t, 17, 17.3)); fin(t, 18.7, ['Ta voiture,', 'elle est de quelle couleur ?']); }
    [3.4, 9, 11.1, 14.1].forEach((a) => wipe(t, a));
  } },

  // devinette : trois indices, trois secondes
  devinette: { dur: 24.9, draw(t) {
    if (t < 16.8) {
      rayons(t); const X = W / 2, Yb = 1580; const tour = t > 3.1 && t < 6.1 ? (t - 3.1) * 2.9 : null, autour = (dev) => { if (tour === null) return; for (const d of [0, 2.1, 4.2]) { const a = tour + d, z = Math.sin(a); if (z > 0 === dev) car(X + Math.cos(a) * 390, 1480 + z * 120, 230 + z * 50, ['#f8fafc', '#22d3ee', '#fb923c'][d / 2.1], { dir: z > 0 ? -1 : 1, roll: a * 6 }); } };
      if (t < 14.4) {
        autour(false); const g = seg(t, 6.5, 8.3), px = lerp(-300, W + 300, g), sur = 1 - cl(Math.abs(px - X) / 260); mystere(X, Yb, 1.2, t, 1 - 0.16 * sur); autour(true);
        if (t < 3.1) { const a = Math.sin(t * 1.9) * 0.4; c.save(); c.globalAlpha = 0.24; c.fillStyle = GOLD; for (const [x0, s] of [[60, 1], [1020, -1]]) { c.save(); c.translate(x0, 1760); c.rotate(s * 0.45 + a * s); c.beginPath(); c.moveTo(-24, 0); c.lineTo(24, 0); c.lineTo(190, -1300); c.lineTo(-190, -1300); c.fill(); c.restore(); } c.restore(); }
        if (g > 0 && g < 1) car(px, 1210 - Math.sin(g * Math.PI) * 372, 330, '#f8fafc', { roll: g * 50 });
        const n = t < 3.1 ? 1 : t < 6.1 ? 2 : t < 8.7 ? 3 : 0; if (n) pill(`Indice ${n}`, X, 200, seg(t, [0, 0.05, 3.1, 6.1][n], [0, 0.3, 3.35, 6.35][n]), { bg: GOLD, color: INK, size: 58 });
        caption(['On me cherche', 'tous les soirs.'], 380, t, 0.2, 3.1, { size: 112 }); caption(['On tourne autour', 'de moi.'], 380, t, 3.2, 6.1, { size: 112 }); caption(['Et on finit par', 'me rouler dessus.'], 380, t, 6.2, 8.7, { size: 108 }); caption(['Qui suis-je ?'], 330, t, 8.8, 14.4, { size: 140, color: GOLD });
        if (t > 11.3) { const r = 14.3 - t; c.strokeStyle = 'rgb(255 255 255 / 22%)'; c.lineWidth = 24; c.beginPath(); c.arc(X, 560, 100, 0, 7); c.stroke(); c.strokeStyle = GOLD; c.beginPath(); c.arc(X, 560, 100, -Math.PI / 2, -Math.PI / 2 + Math.max(0, r / 3) * Math.PI * 2); c.stroke(); if (r > 0) at(X, 560, lerp(1.35, 1, seg((t - 11.3) % 1, 0, 0.3)), () => { c.font = `900 120px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(String(Math.ceil(r)), 0, 6); }); }
      } else {
        const k = seg(t, 14.4, 14.8); panneau(X, Yb, 1.2 * lerp(0.7, 1, back(k)), { t, talk: t < 16.5, mood: 1 }); for (let j = 0; j < 70; j++) { const d = t - 14.4, a = rnd(j) * 6.3, v = 420 + rnd(j + 30) * 620; c.fillStyle = ['#f97316', '#22d3ee', '#a3e635', '#f472b6', '#facc15'][j % 5]; at(X + Math.cos(a) * v * d, 960 + Math.sin(a) * v * d + 420 * d * d, 1, () => c.fillRect(-11, -6, 22, 12), d * 6 + j); } caption(['Une place', 'de parking !'], 330, t, 14.5, 16.8, { size: 132 });
      }
    } else { principe(t, 16.8, 20.2); fin(t, 20.1, ['Trouvée à quel indice ?', '1, 2 ou 3 ?']); }
    wipe(t, 16.8);
  } },
});


// ---------- lot 6 (28 décembre) ----------
/** Bus vu de côté ; x = centre, y = bas des roues. */
function bus(x, y, s, { roll = 0, stop = 0 } = {}) {
  at(x, y, s, () => {
    c.fillStyle = 'rgb(0 0 0 / 35%)'; c.beginPath(); c.ellipse(0, 0, 330, 14, 0, 0, 7); c.fill(); c.fillStyle = '#0d9488'; rr(-330, -290, 660, 262, 34); c.fill(); c.fillStyle = '#f8fafc'; c.fillRect(-330, -118, 660, 20);
    c.fillStyle = '#0f2f3a'; for (let i = 0; i < 5; i++) { rr(-300 + i * 108, -250, 94, 100, 12); c.fill(); } rr(246, -250, 76, 130, 14); c.fill(); c.fillStyle = 'rgb(255 255 255 / 20%)'; rr(148, -238, 6, 200, 3); c.fill();
    ['#fcd9b8', '#e8b58f', '#fcd9b8', '#c68a5e'].forEach((p, i) => { c.fillStyle = p; c.beginPath(); c.arc(-252 + i * 108, -184, 23, 0, 7); c.fill(); c.fillStyle = COLORS[i + 1]; rr(-282 + i * 108, -164, 60, 15, 6); c.fill(); });
    c.fillStyle = '#0b1220'; rr(130, -284, 180, 30, 8); c.fill(); c.fillStyle = GOLD; c.font = `800 24px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LIGNE 7', 220, -268); c.fillStyle = '#fef9c3'; rr(304, -78, 24, 26, 8); c.fill(); c.fillStyle = stop ? '#ef4444' : '#7f1d1d'; rr(-330, -82, 14, 34, 5); c.fill();
    for (const wx of [-210, 206]) { c.fillStyle = '#0b1220'; c.beginPath(); c.arc(wx, -34, 38, 0, 7); c.fill(); c.fillStyle = '#94a3b8'; c.beginPath(); c.arc(wx, -34, 19, 0, 7); c.fill(); c.strokeStyle = '#0b1220'; c.lineWidth = 5; for (let k = 0; k < 3; k++) { const a = roll + (k * Math.PI) / 3; c.beginPath(); c.moveTo(wx - 19 * Math.cos(a), -34 - 19 * Math.sin(a)); c.lineTo(wx + 19 * Math.cos(a), -34 + 19 * Math.sin(a)); c.stroke(); } }
  });
}
function arretbus(t, rev) {
  street(2600);
  c.fillStyle = '#475569'; for (const x of [92, 388]) c.fillRect(x, 1040, 14, 290); c.fillStyle = 'rgb(186 230 253 / 35%)'; c.fillRect(106, 1070, 282, 200); c.fillStyle = '#0d9488'; rr(66, 1018, 362, 34, 12); c.fill(); c.fillStyle = '#94a3b8'; rr(150, 1262, 200, 16, 6); c.fill(); person(214, 1330, 0.88, Math.PI, '#f472b6'); person(316, 1330, 0.82, Math.PI, '#a3e635');
  c.strokeStyle = '#facc15'; c.lineWidth = 13; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= 14; i++) c.lineTo(20 + i * 75, i % 2 ? 1440 : 1372); c.stroke();
  car(700, 1424, 440, RED, { blink: Math.floor(t * 2.4) % 2 }); if (rev) alpha(rev, () => { c.strokeStyle = '#f87171'; c.lineWidth = 12; rr(456, 1232, 488, 216, 40); c.stroke(); });
  const k = out(seg(t, 1.2, 3.4)); bus(lerp(-420, 290, k), 1770, 0.98, { roll: k * 18, stop: k > 0.95 }); if (rev) bubble('Et moi, je vais où ?', 420, 1500, seg(t, 6.9, 7.2)); else bubble('Deux secondes !', 640, 1236, seg(t, 2.6, 2.9) * (1 - seg(t, 5, 5.2)));
}
function clignote(t, rev) {
  street(2600); parked([[70, COLORS[1]], [1010, COLORS[2]]]);
  const cyc = rev ? 9 : t % 2.6, sort = rev ? 0 : io(seg(cyc, 0.5, 1.1)) * (1 - io(seg(cyc, 1.8, 2.4))), b = Math.floor(t * 3.2) % 2;
  car(540 + sort * 70, 1326 + sort * 92, 370, RED, { blink: rev && b, beam: sort > 0.4 ? 1 : 0 }); const frein = sort > 0.4 ? Math.sin(t * 60) * 4 : 0; car(200 + frein, 1640, 420, '#f8fafc', { beam: 1 });
  if (!rev && sort > 0.4) { bubble('Hé !', 210, 1500, seg(cyc, 0.9, 1.1)); } if (rev) { if (b) for (const [x, y] of [[716, 1262]]) { const g = c.createRadialGradient(x, y, 6, x, y, 120); g.addColorStop(0, 'rgb(251 191 36 / 85%)'); g.addColorStop(1, 'rgb(251 191 36 / 0%)'); c.fillStyle = g; c.fillRect(x - 120, y - 120, 240, 240); } bubble('Ah, merci !', 230, 1500, seg(t, 6.9, 7.2)); }
}
function soleil(x, y, r, t) { at(x, y, 1, () => { const g = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 3); g.addColorStop(0, 'rgb(253 224 71 / 70%)'); g.addColorStop(1, 'rgb(253 224 71 / 0%)'); c.fillStyle = g; c.fillRect(-r * 3, -r * 3, r * 6, r * 6); c.strokeStyle = c.fillStyle = '#fde047'; c.lineWidth = r * 0.16; c.lineCap = 'round'; for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + t * 0.5; c.beginPath(); c.moveTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3); c.lineTo(Math.cos(a) * r * 1.65, Math.sin(a) * r * 1.65); c.stroke(); } c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }); }
function nuage(x, y, s, col = '#64748b') { at(x, y, s, () => { c.fillStyle = col; c.beginPath(); for (const [dx, dy, r] of [[-90, 0, 60], [-20, -40, 80], [70, -14, 66], [0, 16, 60]]) { c.moveTo(dx + r, dy); c.arc(dx, dy, r, 0, 7); } c.fill(); }); }
/** Le bulletin : un écran avec la vraie rue, et le panneau « P » qui présente. n = numéro du tableau, u = temps dans ce tableau. */
function meteo(t, n, u, lieu, etat, bg) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0c4a6e'); g.addColorStop(1, '#0b1224'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgb(125 211 252 / 12%)'; c.lineWidth = 3; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(W / 2, 1500, 130 + i * 130, 60 + i * 100, 0, 0, 7); c.stroke(); }
  c.save(); rr(70, 560, 940, 640, 40); c.clip(); c.translate(0, -290); sky = n === 1 ? 'nuit' : n === 2 ? 'soir' : 'jour'; street(n * 900 + 400);
  const X = [130, 400, 670, 940];
  if (n === 0) { X.forEach((x, i) => car(x, 1326, 250, COLORS[i])); soleil(270, 1000, 54, t); nuage(560, 1010, 0.8, '#e2e8f0'); c.strokeStyle = '#fde047'; c.lineWidth = 16; c.lineJoin = 'round'; nuage(840, 990, 0.8); c.beginPath(); c.moveTo(850, 1040); c.lineTo(812, 1100); c.lineTo(850, 1100); c.lineTo(818, 1160); c.stroke(); }
  if (n === 1) { X.forEach((x, i) => car(x, 1326 - Math.abs(Math.sin(t * 13 + i)) * 5, 250, COLORS[i])); const k = (u % 1.7) / 1.7; car(lerp(-100, 1200, k), 1462, 280, '#f8fafc', { roll: k * 50, beam: 1 }); nuage(300, 930, 1.5, '#1e293b'); nuage(760, 910, 1.7, '#0f172a'); pluie(t); if (u % 1.4 < 0.14) { c.fillStyle = 'rgb(224 242 254 / 45%)'; c.fillRect(0, 800, W, 800); c.strokeStyle = '#fef08a'; c.lineWidth = 14; c.beginPath(); c.moveTo(560, 960); c.lineTo(500, 1080); c.lineTo(570, 1080); c.lineTo(510, 1220); c.stroke(); } }
  if (n === 2) { X.forEach((x, i) => car(x, 1326, 250, COLORS[i + 2])); const x = lerp(-60, 860, seg(u, 0, 3.4)); car(x, 1462, 290, '#f8fafc', { roll: x / 22, beam: 1 }); c.fillStyle = 'rgb(203 213 225 / 62%)'; c.fillRect(0, 800, W, 800); for (let i = 0; i < 7; i++) { c.globalAlpha = 0.5; nuage(((i * 230 + t * 60) % 1500) - 200, 950 + (i % 4) * 130, 2, '#e2e8f0'); } c.globalAlpha = 1; bubble('Allô ?', Math.max(210, Math.min(800, x)), 1330, seg(u, 1.2, 1.5)); }
  if (n === 3) { X.forEach((x, i) => { if (i !== 2) car(x, 1326, 250, COLORS[i]); }); const pris = io(seg(u, 1.4, 2.3)), gris = seg(u, 2.2, 2.6); if (gris < 1) { soleil(670, 990, 70, t); c.save(); c.globalAlpha = 0.35 * (1 - gris); c.fillStyle = '#fef08a'; c.beginPath(); c.moveTo(630, 1040); c.lineTo(710, 1040); c.lineTo(810, 1336); c.lineTo(530, 1336); c.fill(); c.restore(); } if (pris > 0) car(lerp(-100, 670, pris), lerp(1450, 1326, io(seg(u, 1.95, 2.3))), 250, '#f97316', { roll: pris * 40, beam: pris < 1 ? 1 : 0 }); alpha(gris, () => { c.fillStyle = 'rgb(15 23 42 / 45%)'; c.fillRect(0, 800, W, 800); nuage(lerp(1200, 690, out(gris)), 980, 1.7, '#475569'); }); const q = seg(u, 0.3, 2.6); car(lerp(-250, 330, q), 1476, 280, '#f8fafc', { roll: q * 25, beam: 1 }); }
  if (n === 4) { X.forEach((x, i) => { if (i !== 2) car(x, 1326, 250, COLORS[i]); }); soleil(250, 970, 80, t); quitte(t, 14.8, 670, RED); rentre(t, 15.8, 670, '#f8fafc'); if (u < 0.9) bubble('Je pars !', 670, 1210, seg(u, 0.1, 0.3)); if (t > 17.2) bubble('Merci !', 670, 1210, seg(t, 17.2, 17.4)); }
  c.restore(); c.strokeStyle = '#7dd3fc'; c.lineWidth = 10; rr(70, 560, 940, 640, 40); c.stroke();
  pill('● MÉTÉO DU PARKING', W / 2, 190, 1, { bg: '#0369a1', size: 44 }); if (lieu) { pill(lieu, 705, 1330, seg(u, 0.1, 0.4), { bg: '#fff', color: INK, size: 52 }); pill(etat, 705, 1462, seg(u, 0.6, 0.9), { bg, size: 60 }); }
  panneau(270, 1900, 0.9, { t, talk: n !== 3 || u < 1.9 || u > 2.3, mood: n === 1 || (n === 3 && u > 2.2) ? -1 : 1, look: u < 0.8 ? 0 : 0.8 }); at(270, 1650, 0.9, () => { c.fillStyle = '#ef4444'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-62, -34); c.lineTo(-62, 34); c.lineTo(62, -34); c.lineTo(62, 34); c.fill(); c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill(); });
}
/** La voiture du retour de week-end : coffre de toit, valises qui débordent et poisson rouge à l'arrière. */
function chargee(x, y, w, { roll = 0, beam = 0, t = 0, blink = 0 } = {}) {
  const b = Math.sin(t * 9) * 2 * beam; at(x, y - b, w / 160, () => { c.translate(-80, -61); c.lineCap = 'round'; const L = [['#b45309', 38, -20, 30, 22], ['#0d9488', 70, -26, 34, 28], ['#db2777', 44, -40, 26, 19]]; for (const [col, lx, ly, lw, lh] of L) { c.fillStyle = col; rr(lx, ly, lw, lh, 5); c.fill(); c.fillStyle = 'rgb(255 255 255 / 30%)'; c.fillRect(lx + lw * 0.45, ly, 4, lh); } c.fillStyle = '#facc15'; c.beginPath(); c.arc(82, -36, 10, 0, 7); c.fill(); c.strokeStyle = '#f97316'; c.lineWidth = 2; c.beginPath(); c.moveTo(73, -40); c.quadraticCurveTo(82, -32, 91, -40); c.stroke(); c.strokeStyle = '#0b1220'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(34, 6); c.lineTo(42, -46); c.moveTo(108, 6); c.lineTo(98, -30); c.stroke(); c.fillStyle = '#0b1220'; rr(34, 1, 78, 4, 2); c.fill(); });
  car(x, y - b, w, '#2563eb', { roll, beam, blink }); at(x, y - b, w / 160, () => { c.translate(-80, -61); c.fillStyle = 'rgb(186 230 253 / 90%)'; c.beginPath(); c.arc(47, 14, 7.5, 0, 7); c.fill(); c.fillStyle = '#f97316'; const f = Math.sin(t * 3) * 2; c.beginPath(); c.ellipse(47 + f, 15, 3.6, 2.3, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(44 + f, 15); c.lineTo(40.5 + f, 12.5); c.lineTo(40.5 + f, 17.5); c.fill(); for (const [ex, col] of [[64, '#fcd9b8'], [86, '#fcd9b8']]) { c.fillStyle = col; c.beginPath(); c.arc(ex, 16, 5.6, 0, 7); c.fill(); c.fillStyle = '#3f2a1d'; c.beginPath(); c.arc(ex, 14.6, 5.8, Math.PI, 0); c.fill(); c.strokeStyle = INK; c.lineWidth = 1; for (const d of [-2, 2.4]) { c.beginPath(); c.arc(ex + d, 16.4, 1.3, 0.2, Math.PI - 0.2); c.stroke(); } } });
}
function dodo(x, y, t) { c.fillStyle = '#e0f2fe'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 3; i++) { const k = (t * 0.5 + i / 3) % 1; alpha(Math.sin(k * Math.PI), () => { c.font = `900 ${44 + k * 44}px ${F}`; c.fillText('z', x + k * 90 + Math.sin(k * 7) * 14, y - k * 190); }); } }
function maison(x, y) { c.fillStyle = '#7c2d12'; c.fillRect(x - 190, y - 420, 380, 420); c.fillStyle = '#451a03'; c.beginPath(); c.moveTo(x - 226, y - 414); c.lineTo(x, y - 570); c.lineTo(x + 226, y - 414); c.fill(); c.fillStyle = '#fde68a'; for (const d of [-120, 50]) { rr(x + d, y - 360, 74, 86, 8); c.fill(); } rr(x - 120, y - 190, 74, 86, 8); c.fill(); c.fillStyle = '#15803d'; rr(x + 34, y - 210, 104, 210, 10); c.fill(); c.fillStyle = GOLD; c.beginPath(); c.arc(x + 120, y - 104, 8, 0, 7); c.fill(); }
/** Le quartier vu du dessus, façon plan : une seule voiture dorée. */
function quartier(t, k) {
  c.fillStyle = '#dbe4ee'; c.fillRect(0, 0, W, H); c.fillStyle = '#bbf7d0'; rr(60, 1330, 400, 420, 40); c.fill(); c.fillStyle = '#c7d2e0'; for (const [x, y, w, h] of [[60, 560, 400, 250], [640, 560, 380, 250], [60, 1010, 400, 220], [640, 1010, 380, 220], [640, 1330, 380, 420]]) { rr(x, y, w, h, 26); c.fill(); } c.fillStyle = '#fff'; c.fillRect(470, 0, 160, H); c.fillRect(0, 820, W, 180); c.fillRect(0, 1240, W, 80);
  c.fillStyle = '#94a3b8'; for (let y = 20; y < H; y += 90) c.fillRect(546, y, 8, 44); const d = (y) => ((y + t * 150) % 2300) - 200; dessus(590, 1900 - d(300), '#94a3b8', 0.6); dessus(510, d(1100), '#94a3b8', 0.6, 1); for (const [x, col] of [[860, '#64748b']]) at(x, 960, 1, () => dessus(0, 0, col, 0.6), Math.PI / 2);
  const p = 1 + 0.06 * Math.sin(t * 5); alpha(k, () => { const g = c.createRadialGradient(330, 915, 20, 330, 915, 260 * p); g.addColorStop(0, 'rgb(245 158 11 / 75%)'); g.addColorStop(1, 'rgb(245 158 11 / 0%)'); c.fillStyle = g; c.fillRect(60, 640, 540, 540); }); at(330, 915, lerp(0.6, 1.5, back(cl(k))), () => dessus(0, 0, k > 0 ? '#fbbf24' : '#94a3b8', 0.8), Math.PI / 2);
}

Object.assign(VIDEOS, {
  // question de code (article R417-10) : l'arrêt de bus
  arretbus: question({ q: ['Sur l\'arrêt de bus,', 'juste pour déposer', 'quelqu\'un ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Même pour un simple arrêt.', 'La place est au bus.'], pv: '35 €', pont: ['Le bus, lui,', 'n\'a nulle part', 'où aller.'], scene: arretbus, at: [880, 1080], sky: 'jour', fin: 'Honnêtement, ça t\'est arrivé ?' }),

  // humour : le bulletin météo des places de parking
  meteo: { dur: 25.2, draw(t) {
    if (t < 17.7) {
      const T = [[0, null, '', ''], [3.4, 'CENTRE-VILLE', '0 place', RED], [6.8, 'QUARTIER GARE', 'On ne voit rien', '#475569'], [10.1, 'DEVANT CHEZ TOI', 'Ah ! Une place', GREEN], [14, 'DEMAIN', 'Grand soleil', '#d97706']]; let n = T.findIndex(([a]) => a > t); n = (n < 0 ? T.length : n) - 1; const u = t - T[n][0], perdu = n === 3 && u > 2.3; meteo(t, n, u, T[n][1], perdu ? 'Trop tard' : T[n][2], perdu ? RED : T[n][3]);
      const l = [[0.1, 3.4, ['Bonsoir ! Voici', 'la météo du', 'stationnement.']], [3.5, 6.8, ['Avis de', 'tempête.']], [6.9, 10.1, ['Épais', 'brouillard.']], [10.2, 12.4, ['Une belle', 'éclaircie !']], [12.45, 14, ['Trop tard,', 'elle est passée.']], [14.1, 17.7, ['Un voisin', 'a prévenu', 'qu\'il partait.']]].find(([a, b]) => t >= a && t < b); if (l) caption(l[2], l[2].length > 2 ? 295 : 330, t, l[0], l[1], { size: l[2].length > 2 ? 84 : 104 });
    } else { principe(t, 17.7, 20.4); fin(t, 20.3, ['Et chez toi,', 'quel temps il fait ?']); }
    [3.4, 6.8, 10.1, 14, 17.7].forEach((a) => wipe(t, a));
  } },

  // histoire : le retour de week-end, la voiture pleine à craquer
  dimanche: { dur: 25, draw(t) {
    if (t < 11) {
      const cam = 520 * t; street(cam); if (t > 2.4) row(cam); chargee(520 + Math.sin(t * 1.2) * 20, 1560, 620, { roll: cam / 26, beam: 1, t }); if (t > 2.6 && t < 7.9) dodo(560, 1290, t); const h = t < 5.4 ? '21 h 04' : t < 6.4 ? '21 h 11' : t < 7.2 ? '21 h 18' : '21 h 26'; clock(h, 1);
      if (t > 5.4 && t < 7.9) { const n = t < 6.1 ? 1 : t < 6.8 ? 2 : 3; pill(n === 1 ? '1er tour' : `${n}e tour`, W / 2, 720, seg(t, [5.4, 6.1, 6.8][n - 1], [5.6, 6.3, 7][n - 1]), { bg: GOLD, color: INK, size: 64 }); } if (t > 8.2) bubble('Encore ?', 200, 1375, seg(t, 8.5, 8.8));
      const l = [[0.1, 2.7, ['Dimanche soir,', 'retour', 'de week-end.']], [2.8, 5.3, ['Le coffre est plein,', 'les enfants dorment.']], [5.4, 7.9, ['Et on tourne…']], [8, 11, ['Même le poisson', 'rouge s\'impatiente.']]].find(([a, b]) => t >= a && t < b); if (l) caption(l[2], 420, t, l[0], l[1], { size: 92 });
    } else if (t < 18.6) {
      street(5200); maison(540, 1318); car(90, 1326, 300, COLORS[1]); car(1000, 1326, 300, COLORS[2]); const go = io(seg(t, 13.9, 15.1)), k = io(seg(t, 14.7, 16.4)); if (t < 12.4) person(lerp(700, 560, seg(t, 11.1, 12.3)), 1340, 0.9, t * 9, '#34d399');
      if (go < 1) car(540 + go * 1100, 1326 + 170 * io(seg(t, 13.9, 14.4)), 330, RED, { roll: go * 48, beam: t > 13 ? 1 : 0, blink: t > 13 && Math.floor(t * 3) % 2 }); if (k > 0) chargee(lerp(-420, 540, k), lerp(1560, 1330, io(seg(t, 15.8, 16.4))), lerp(560, 370, io(seg(t, 15.2, 16.4))), { roll: k * 40, beam: k < 1 ? 1 : 0, t }); if (t > 12.5 && t < 14) bubble('Je pars !', 540, 1180, seg(t, 12.5, 12.8)); if (t > 16.6) dodo(560, 1130, t); clock('21 h 27', 1);
      const l = [[11.2, 14.4, ['Au même moment,', 'Nadia part travailler.']], [14.5, 16.9, ['La place est juste', 'devant la porte.']], [17, 18.6, ['Les enfants', 'n\'ont rien vu.']]].find(([a, b]) => t >= a && t < b); if (l) caption(l[2], 420, t, l[0], l[1], { size: 88 });
    } else { principe(t, 18.6, 20.7); fin(t, 20.6, ['Ton pire retour', 'de week-end ?']); }
    wipe(t, 11); wipe(t, 18.6);
  } },

  // l'appli : la carte de membre fondateur, ce qu'elle fait et ce qu'elle ne fait pas
  numero: { dur: 23.8, draw(t) {
    if (t < 6.3) {
      navy(); const o = out(seg(t, 0.5, 1.5)), y = lerp(1330, 900, o), z = io(seg(t, 3.9, 4.4)); ticket(W / 2, y + Math.sin(t * 2) * 6, lerp(0.92, 1.12, z), 'N° ?', -0.04 * (1 - z)); if (z < 1) alpha(1 - z, () => { c.fillStyle = '#1d4ed8'; rr(90, 1180, 900, 520, 30); c.fill(); c.fillStyle = '#2563eb'; c.beginPath(); c.moveTo(90, 1700); c.lineTo(540, 1390); c.lineTo(990, 1700); c.fill(); c.strokeStyle = '#1e40af'; c.lineWidth = 8; c.beginPath(); c.moveTo(96, 1190); c.lineTo(540, 1480); c.lineTo(984, 1190); c.stroke(); });
      if (t > 4.6) at(740, 1340, lerp(2.2, 1, out(seg(t, 4.6, 4.9))), () => alpha(seg(t, 4.6, 4.75), () => { c.strokeStyle = c.fillStyle = '#f87171'; c.lineWidth = 12; rr(-210, -78, 420, 156, 26); c.stroke(); c.font = `900 92px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('À TOI', 0, 6); }), -0.12);
      caption(['Les 10 000 premiers', 'ont une carte', 'avec un numéro.'], 270, t, 0.2, 3.9, { size: 84 }); caption(['Le tien ne sera à', 'personne d\'autre.'], 320, t, 4, 6.3, { size: 88 });
    } else if (t < 8.9) { quartier(t, seg(t, 6.9, 7.3)); NIGHT(); caption(['Dans l\'appli,', 'ta voiture', 'devient dorée.'], 280, t, 6.4, 8.9, { size: 92 }); }
    else if (t < 12.6) { sky = 'jour'; street(1500); const fier = t < 10.9; bavarde(268, 1420, 500, '#fbbf24', { t, talk: t > 9.2 && t < 10.5, look: 1, mood: t > 11.2 ? -1 : 1 }); bavarde(812, 1420, 500, '#64748b', { t: t + 1.3, talk: t > 11 && t < 12, look: -1 }); if (fier) bulle(['Pardon, je suis', 'en or !'], 330, 1215, seg(t, 9.2, 9.5)); else bulle(['Et alors ?', 'Chacun son tour.'], 780, 1215, seg(t, 10.9, 11.2)); caption(['Aucune priorité.', 'Juste la fierté.'], 420, t, 9, 12.6, { size: 100 }); }
    else if (t < 15.9) { navy(); ticket(W / 2, 960 + Math.sin(t * 2) * 8, 1.05, 'N° ?', -0.05, Math.cos((1 - out(seg(t, 12.6, 13.5))) * Math.PI * 2)); pill('0 €', 800, 1330, seg(t, 14, 14.3), { bg: GREEN, size: 110 }); caption(['Elle ne s\'achète pas.', 'Tu la reçois', 'en t\'inscrivant.'], 300, t, 12.7, 15.9, { size: 84 }); }
    else { principe(t, 15.9, 19.1); fin(t, 19, ['Ton numéro', 'porte-bonheur ?']); }
    [6.3, 8.9, 12.6, 15.9].forEach((a) => wipe(t, a));
  } },

  // question de code (article R412-10) : partir sans clignotant
  clignote: question({ q: ['Tu quittes ta place', 'sans clignotant.', 'Points perdus ?'], ch: ['0', '1', '3'], good: 2, rep: '3 POINTS', why: ['Le clignotant prévient', 'avant que tu bouges.'], pv: '35 €', pont: ['Prévenir les autres,', 'ça change tout.'], scene: clignote, at: [860, 1080], sky: 'soir', fin: ['Tu le mets', 'à chaque fois ?'] }),
});

// ---------- lot 7 (29 décembre) ----------
/** Dormir dans sa voiture : la rue la nuit, un bonnet derrière la vitre. */
function dormir(t, rev) {
  street(3100); at(880, 1010, 1, () => { c.fillStyle = '#fef9c3'; c.beginPath(); c.arc(0, 0, 58, 0, 7); c.fill(); c.fillStyle = '#152a5e'; c.beginPath(); c.arc(26, -14, 50, 0, 7); c.fill(); });
  parked([[20, COLORS[2]], [1060, COLORS[0]]]); const r = Math.sin(t * 1.6) * 3; car(540, 1334 + r * 0.4, 520, '#0ea5e9');
  at(540, 1334 + r * 0.4, 520 / 160, () => { c.translate(-80, -61); c.fillStyle = 'rgb(254 240 138 / 26%)'; c.fill(GLASS); c.fillStyle = '#fcd9b8'; c.beginPath(); c.arc(56, 15 + r * 0.12, 6.4, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 1; for (const d of [-2.4, 2.4]) { c.beginPath(); c.arc(56 + d, 15 + r * 0.12, 1.5, 0.2, Math.PI - 0.2); c.stroke(); } c.fillStyle = RED; c.beginPath(); c.moveTo(49.4, 12); c.quadraticCurveTo(54, 2, 65, 8); c.lineTo(62.4, 12.4); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(66, 9, 2.4, 0, 7); c.fill(); rr(48.6, 10.4, 14.6, 3, 1.5); c.fill(); c.fillStyle = '#7c3aed'; rr(38, 19.4, 34, 3, 1.4); c.fill(); });
  dodo(500, 1120, t); { const g = c.createRadialGradient(210, 1520, 10, 210, 1520, 250); g.addColorStop(0, 'rgb(253 224 71 / 60%)'); g.addColorStop(1, 'rgb(253 224 71 / 0%)'); c.fillStyle = g; c.fillRect(-60, 1345, 540, 430); } chat(200, 1590, 1.6, t); if (rev) bubble('Chut… il dort.', 330, 1420, seg(t, 6.9, 7.2));
}
/** Camion de livraison vu de côté. */
function camion(x, y, s, { roll = 0, blink = 0 } = {}) {
  at(x, y, s, () => {
    c.fillStyle = 'rgb(0 0 0 / 35%)'; c.beginPath(); c.ellipse(0, 0, 270, 12, 0, 0, 7); c.fill(); c.fillStyle = '#f8fafc'; rr(-270, -300, 370, 262, 16); c.fill(); c.fillStyle = '#ea580c'; c.fillRect(-270, -130, 370, 26); c.beginPath(); c.moveTo(106, -230); c.lineTo(190, -230); c.quadraticCurveTo(214, -226, 230, -170); c.lineTo(262, -140); c.lineTo(266, -38); c.lineTo(106, -38); c.fill(); c.fillStyle = '#0f2f3a'; c.beginPath(); c.moveTo(130, -208); c.lineTo(186, -208); c.lineTo(212, -140); c.lineTo(130, -140); c.fill();
    c.fillStyle = '#fcd9b8'; c.beginPath(); c.arc(166, -164, 19, 0, 7); c.fill(); c.fillStyle = '#ea580c'; c.beginPath(); c.arc(166, -170, 20, Math.PI, 0); c.fill(); c.fillRect(166, -174, 32, 6); c.fillStyle = '#b45309'; rr(-214, -262, 104, 104, 8); c.fill(); c.fillStyle = '#fde68a'; c.fillRect(-172, -262, 20, 104); c.fillStyle = INK; c.font = `900 40px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('COLIS', 0, -210); c.fillStyle = blink ? '#fbbf24' : '#fef9c3'; rr(246, -96, 20, 24, 6); c.fill();
    for (const wx of [-180, 186]) { c.fillStyle = '#0b1220'; c.beginPath(); c.arc(wx, -34, 38, 0, 7); c.fill(); c.fillStyle = '#94a3b8'; c.beginPath(); c.arc(wx, -34, 18, 0, 7); c.fill(); c.strokeStyle = '#0b1220'; c.lineWidth = 5; for (let k = 0; k < 3; k++) { const a = roll + (k * Math.PI) / 3; c.beginPath(); c.moveTo(wx - 18 * Math.cos(a), -34 - 18 * Math.sin(a)); c.lineTo(wx + 18 * Math.cos(a), -34 + 18 * Math.sin(a)); c.stroke(); } }
  });
}
function livraison(t, rev) {
  street(3700); c.fillStyle = '#7c2d12'; c.fillRect(70, 1040, 320, 280); c.fillStyle = '#fde68a'; rr(100, 1130, 170, 130, 8); c.fill(); c.fillStyle = '#431407'; rr(296, 1130, 74, 190, 6); c.fill(); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#fff' : RED; c.beginPath(); c.roundRect(60 + i * 57, 1050, 57, 58, [0, 0, 24, 24]); c.fill(); } person(190, 1330, 0.85, Math.PI, '#a3e635'); at(238, 1200, 1, () => { c.fillStyle = '#fff'; rr(-14, -12, 28, 24, 6); c.fill(); });
  c.strokeStyle = '#facc15'; c.lineWidth = 12; c.setLineDash([46, 26]); c.strokeRect(420, 1352, 600, 108); c.setLineDash([]); c.fillStyle = '#facc15'; c.font = `900 60px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LIVRAISON', 720, 1504); car(720, 1430, 450, '#7c3aed'); if (rev) alpha(rev, () => { c.strokeStyle = '#f87171'; c.lineWidth = 12; rr(476, 1236, 488, 216, 40); c.stroke(); });
  const k = out(seg(t, 1.2, 3.4)); camion(lerp(-360, 330, k), 1800, 1.02, { roll: k * 18, blink: k > 0.95 && Math.floor(t * 3) % 2 }); if (rev) bubble('Et mes colis ?', 420, 1500, seg(t, 6.9, 7.2)); else bubble('J\'arrive !', 250, 1130, seg(t, 2.4, 2.7) * (1 - seg(t, 5, 5.2)));
}
/** Le clignotant qui raconte : une ampoule orange avec un visage. on = allumé ; mood : 1 content, -1 triste. */
function ampoule(x, y, s, { t = 0, on = 1, mood = 1, talk = 0, look = 0 } = {}) {
  at(x, y + (mood > 0 ? Math.abs(Math.sin(t * 5)) * -10 : 0), s, () => {
    if (on) { const g = c.createRadialGradient(0, -20, 60, 0, -20, 330); g.addColorStop(0, 'rgb(251 191 36 / 70%)'); g.addColorStop(1, 'rgb(251 191 36 / 0%)'); c.fillStyle = g; c.fillRect(-330, -350, 660, 660); }
    c.fillStyle = '#475569'; rr(-84, 110, 168, 88, 18); c.fill(); c.fillStyle = '#334155'; for (const d of [128, 158]) c.fillRect(-84, d, 168, 10); c.fillStyle = on ? '#fbbf24' : '#92400e'; c.beginPath(); c.arc(0, -20, 156, 0, 7); c.fill(); c.fillStyle = `rgb(255 255 255 / ${on ? 45 : 14}%)`; c.beginPath(); c.ellipse(-68, -92, 40, 22, -0.7, 0, 7); c.fill();
    const shut = t % 2.6 < 0.12; for (const d of [-52, 52]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(d, -36, 38, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 6; if (shut) { c.beginPath(); c.moveTo(d - 26, -36); c.lineTo(d + 26, -36); c.stroke(); } else { c.fillStyle = INK; c.beginPath(); c.arc(d + look * 15, -32 + (mood < 0 ? 8 : 0), 17, 0, 7); c.fill(); } }
    c.strokeStyle = c.fillStyle = INK; c.lineWidth = 11; c.lineCap = 'round'; if (mood < 0) { c.beginPath(); c.moveTo(-88, -74); c.lineTo(-34, -94); c.moveTo(88, -74); c.lineTo(34, -94); c.stroke(); } c.beginPath(); const o = talk ? Math.abs(Math.sin(t * 11)) : 0; if (o > 0.25) { c.ellipse(0, 54, 32, 6 + 18 * o, 0, 0, 7); c.fill(); } else if (mood > 0) { c.arc(0, 32, 40, 0.35, Math.PI - 0.35); c.stroke(); } else { c.arc(0, 82, 34, Math.PI + 0.45, -0.45); c.stroke(); }
  });
}
function etoile(x, y, r, k, col = '#f59e0b') { at(x, y, k, () => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = col; c.lineWidth = r * 0.16; c.stroke(); c.fill(); }); }
/** La carte de note de l'appli, avec ses vrais textes. n = étoiles touchées, env = bouton pressé, fini = message de fin. */
function carteNote(y, n, t0, t, env, fini) {
  at(W / 2, y, 1, () => {
    c.shadowColor = 'rgb(0 0 0 / 50%)'; c.shadowBlur = 60; c.fillStyle = '#fff'; rr(-460, -330, 920, 660, 54); c.fill(); c.shadowBlur = 0; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK;
    if (fini) { c.fillStyle = '#16a34a'; c.beginPath(); c.arc(0, -170, 82 * back(cl(fini)), 0, 7); c.fill(); tick(0, -170, 78, '#fff'); c.fillStyle = INK; c.font = `900 84px ${F}`; c.fillText('Merci !', 0, -20); c.font = `700 50px ${F}`; c.fillText('Votre note reste anonyme :', 0, 96); c.fillStyle = '#475569'; c.fillText('Nadia ne saura pas', 0, 170); c.fillText('qui l\'a donnée.', 0, 234); return; }
    c.font = `700 52px ${F}`; c.fillText('Comment s\'est passé', 0, -240); c.fillText('l\'échange avec', -92, -172); c.font = `900 52px ${F}`; c.fillText('Nadia ?', 206, -172);
    for (let i = 0; i < 5; i++) { const x = -320 + i * 160; etoile(x, -14, 62, 1, '#e2e8f0'); if (i < n) etoile(x, -14, 62, back(seg(t, t0 + i * 0.28, t0 + i * 0.28 + 0.3))); }
    const b = seg(t, t0 + 1.4, t0 + 1.6); alpha(b, () => { c.fillStyle = env > 0 && env < 1 ? '#1e40af' : '#1d4ed8'; rr(-380, 140, 760, 128, 36); c.fill(); c.fillStyle = '#fff'; c.font = `800 54px ${F}`; c.fillText('Envoyer ma note', 0, 207); });
  }); if (!fini) tap(W / 2, y + 206, env);
}
/** Vrai ou faux, en plateau de jeu : la phrase, deux buzzers, la réponse. */
function plateau(t, i, u, l, ok, r, a) {
  rayons(t); const rev = seg(u, a, a + 0.25); pill(`${i + 1} / 3`, W / 2, 210, 1, { bg: GOLD, color: INK, size: 52 });
  at(W / 2, 560, back(seg(u, 0, 0.35)), () => { c.shadowColor = 'rgb(0 0 0 / 45%)'; c.shadowBlur = 60; c.fillStyle = '#fff'; rr(-470, -240, 940, 480, 56); c.fill(); c.shadowBlur = 0; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; l.forEach((s, j) => { let z = 90; c.font = `900 ${z}px ${F}`; while (c.measureText(s).width > 850) c.font = `900 ${--z}px ${F}`; c.fillText(s, 0, (j - (l.length - 1) / 2) * 118 + 4); }); });
  [['VRAI', '#16a34a', 290, 1], ['FAUX', RED, 790, 0]].forEach(([s, col, x, v]) => { const bon = v === ok; alpha(bon ? 1 : 1 - 0.75 * rev, () => { at(x, 1130, 1 + (bon ? 0.14 * rev : 0) + (rev ? 0 : 0.03 * Math.sin(t * 6 + v * 3)), () => { c.fillStyle = '#0b0420'; c.beginPath(); c.ellipse(0, 92, 214, 66, 0, 0, 7); c.fill(); const e = bon ? 26 * Math.sin(Math.PI * cl(rev)) : 0; c.fillStyle = col; rr(-180, -78 + e, 360, 170 - e, 74); c.fill(); c.fillStyle = 'rgb(255 255 255 / 25%)'; rr(-146, -64 + e, 292, 36, 18); c.fill(); c.fillStyle = '#fff'; c.font = `900 92px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 20 + e / 2); }); }); });
  panneau(W / 2, 1980, 0.95, { t, talk: u < a - 0.4 || u > a, look: u < a ? Math.sin(t * 3) : ok ? -0.8 : 0.8 }); caption(r, 895, u, a + 0.1, 9, { size: 72, color: GOLD });
}
const VF2 = [[['Avec les warnings,', 'tu peux te garer', 'en double file.'], 0, ['C\'est 35 € d\'amende.'], 3.2], [['Devant une bouche', 'd\'incendie,', 'c\'est 135 €.'], 1, ['Les pompiers en ont besoin.'], 3.2], [['Les points', 'Parkavoo', 's\'achètent.'], 0, ['Tu les gagnes en aidant.'], 2.6]];

Object.assign(VIDEOS, {
  // question de code : aucun article ne l'interdit, mais des villes si (arrêtés municipaux)
  dormir: question({ q: ['Dormir dans', 'ta voiture garée,', 'c\'est permis ?'], ch: ['OUI', 'NON'], good: 0, rep: 'OUI, MAIS…', why: ['Si tu es bien garé. Mais des villes', 'l\'interdisent, comme Paris.'], pont: ['Encore faut-il', 'trouver', 'la place.'], scene: dormir, sky: 'nuit', fin: ['Tu l\'as déjà fait ?'] }),

  // humour : le clignotant qui attend qu'une place se libère
  espoir: { dur: 24.7, draw(t) {
    if (t < 13.4) {
      street(2300); const T = 540, part = t > 7.4, go = io(seg(t, 3.2, 5.4)), re = io(seg(t, 7.6, 9.6)), on = t < 11 ? Math.floor(t * 3) % 2 === 0 : t < 12.3 ? rnd(Math.floor(t * 9)) > 0.62 : 0, triste = t > 7.4;
      parked([[150, COLORS[1]], [T, RED], [930, COLORS[2]]]); car(330, 1500, 380, '#f8fafc', { blink: on, beam: 1 }); if (t > 3.2 && t < 9.6) person(part ? lerp(660, 1200, re) : lerp(1180, 660, go), 1392, 0.95, part ? (re < 1 ? t * 9 : 0) : go < 1 ? t * 9 : Math.PI, '#34d399'); if (t > 7.1 && t < 9.6) sac(lerp(705, 1245, re), 1370, 0.8, '#fef3c7');
      if (t > 5.5 && t < 7.2) bubble('Bip bip !', T, 1190, seg(t, 5.5, 5.8)); if (t > 9.7) clock(t < 10.5 ? '18 h 40' : t < 11.3 ? '19 h 05' : '19 h 32', 1, 1100);
      ampoule(740, 1700, 0.95, { t, on, mood: triste ? -1 : 1, talk: [[0.2, 2.9], [3.3, 6], [6, 7.3], [7.6, 9.2], [9.8, 12.5]].some(([a, b]) => t > a && t < b), look: triste ? 0.4 : -0.7 });
      const l = [[0.1, 3.2, ['Je suis', 'un clignotant.', 'Et ce soir, j\'y crois.']], [3.3, 5.9, ['Il marche vers', 'sa voiture…']], [6, 7.4, ['Cette fois,', 'c\'est la bonne !']], [7.5, 9.6, ['Il a juste pris', 'son sac.']], [9.7, 13.4, ['Trois faux espoirs', 'plus tard…']]].find(([a, b]) => t >= a && t < b); if (l) caption(l[2], 290, t, l[0], l[1], { size: 92 });
    } else if (t < 19.6) { if (t < 16.6) principe(t, 13.4, 16.6); else { swap(t - 16.6); caption(['Et là, ça marche', 'vraiment.'], 400, t, 16.8, 19.5, { size: 92 }); } }
    fin(t, 19.4, ['Ton pire faux espoir ?']);
    wipe(t, 13.4); wipe(t, 16.6);
  } },

  // question de code (article R417-10) : la place de livraison
  livraison: question({ q: ['Place de livraison,', 'juste le temps', 'd\'un café ?'], ch: ['OK', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Sauf aux heures indiquées', 'sur le panneau.'], pv: '35 €', pont: ['Le livreur, lui,', 'fait trois fois', 'le tour.'], scene: livraison, at: [880, 1080], sky: 'jour', fin: 'Tu regardes le panneau, toi ?' }),

  // l'appli : la note après l'échange
  note: { dur: 24.2, sky: 'jour', draw(t) {
    if (t < 3.3) { swap(t); caption(['Elle part,', 'tu te gares.'], 400, t, 0.1, 3.3, { size: 104 }); bubble('Merci !', 540, 1176, seg(t, 2.4, 2.7)); }
    else if (t < 11.2) { navy(); const y = lerp(1900, 960, out(seg(t, 3.3, 3.8))), f = seg(t, 7.5, 7.8); carteNote(y, t < 4.6 ? 0 : 5, 4.6, t, seg(t, 6.7, 7.4), f); caption(['Dans l\'appli, tu notes', 'l\'autre conducteur.'], 290, t, 3.5, 7.4, { size: 84 }); caption(['Ta note', 'est anonyme.'], 290, t, 7.6, 11.2, { size: 100 }); }
    else if (t < 15.8) { street(1200); bavarde(290, 1420, 500, '#f8fafc', { t, look: 1, mood: 1 }); bavarde(800, 1420, 500, RED, { t: t + 1.3, look: -1, mood: 1, talk: t > 13 && t < 14.4 }); const k = seg(t, 12, 12.3); if (k > 0) at(800, 1090, back(k), () => { c.fillStyle = '#fff'; rr(-240, -78, 480, 156, 40); c.fill(); c.beginPath(); c.moveTo(-30, 76); c.lineTo(30, 76); c.lineTo(0, 118); c.fill(); for (let i = 0; i < 5; i++) etoile(-168 + i * 84, 0, 32, back(seg(t, 12.2 + i * 0.12, 12.5 + i * 0.12))); }); caption(['Et avant un échange,', 'tu vois sa moyenne.'], 330, t, 11.3, 14, { size: 88 }); caption(['Dès trois avis.'], 370, t, 14.1, 15.8, { size: 104 }); }
    else { principe(t, 15.8, 19.2); fin(t, 19.1, ['Et toi, combien', 'd\'étoiles ?']); }
    [3.3, 11.2, 15.8].forEach((a) => wipe(t, a));
  } },

  // vrai ou faux, deuxième partie (articles R417-10 et R417-11, puis l'appli)
  vraifaux2: { dur: 25, draw(t) {
    const D = [1.8, 6.7, 12.3, 17.2], i = t < D[1] ? 0 : t < D[2] ? 1 : 2;
    if (t < D[0]) { rayons(t); caption(['Vrai', 'ou faux ?'], 620, t, 0.05, 1.9, { size: 170 }); panneau(W / 2, 1980, 1.1, { t, talk: 1 }); } else if (t < D[3]) plateau(t, i, t - D[i], ...VF2[i]); else { principe(t, D[3], 20.2); fin(t, 20.1, ['Combien de bonnes', 'réponses ?']); }
    D.forEach((a) => wipe(t, a));
  } },
});
// ---------- lot 8 (30 décembre) ----------
/** Le disque bleu, l'heure d'arrivée dans la fenêtre. */
function disque(x, y, s, t, h) { at(x, y, s, () => { c.shadowColor = 'rgb(0 0 0 / 45%)'; c.shadowBlur = 40; c.fillStyle = '#1d4ed8'; rr(-170, -190, 340, 380, 30); c.fill(); c.shadowBlur = 0; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 40px ${F}`; c.fillText('HEURE D\'ARRIVÉE', 0, -140, 310); c.beginPath(); c.arc(0, 30, 130, 0, 7); c.fill(); c.strokeStyle = INK; c.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; c.lineWidth = i % 3 ? 5 : 10; c.beginPath(); c.moveTo(Math.cos(a) * 104, 30 + Math.sin(a) * 104); c.lineTo(Math.cos(a) * 120, 30 + Math.sin(a) * 120); c.stroke(); } for (const [a, l, w] of [[h / 12, 62, 16], [h % 1, 92, 10]]) { c.lineWidth = w; c.beginPath(); c.moveTo(0, 30); c.lineTo(Math.sin(a * Math.PI * 2) * l, 30 - Math.cos(a * Math.PI * 2) * l); c.stroke(); } c.fillStyle = RED; c.beginPath(); c.arc(0, 30, 13, 0, 7); c.fill(); }, Math.sin(t * 1.6) * 0.03); }
function zonebleue(t, rev) {
  street(3300); parked([[60, COLORS[2]], [1050, COLORS[4]]]); c.fillStyle = '#3b82f6'; c.fillRect(230, 1338, 640, 12); c.fillStyle = '#94a3b8'; c.fillRect(142, 1060, 16, 270); c.fillStyle = '#fff'; rr(52, 960, 196, 170, 16); c.fill(); c.fillStyle = '#1d4ed8'; rr(60, 968, 180, 154, 12); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 76px ${F}`; c.fillText('P', 150, 1020); c.font = `800 32px ${F}`; c.fillText('ZONE BLEUE', 150, 1090, 164);
  car(550, 1334, 420, RED, { blink: rev && Math.floor(t * 2.4) % 2 }); const k = seg(t, 5.8, 6.2); if (!rev) at(560, 1130, 1 + 0.05 * Math.sin(t * 5), () => { c.font = `900 150px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.fillText('?', 0, 0); }); else alpha(k, () => disque(480, 1640, 0.95 * back(k), t, 10.5));
}
/** Une portière ouverte vers la route : k = ouverture. */
function portiere(t, rev) {
  street(3700); parked([[1010, COLORS[2]]]); car(600, 1360, 520, RED); const k = io(seg(t, 1.1, 1.6)) * (1 - io(seg(t, 5.6, 6.2)));
  if (k > 0) { const x0 = 648, x1 = lerp(500, 530, k), d = 118 * k; c.fillStyle = '#991b1b'; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x0, 1232); c.lineTo(x1, 1232 + d); c.lineTo(x1, 1322 + d); c.lineTo(x0, 1322); c.closePath(); c.fill(); c.stroke(); c.fillStyle = 'rgb(186 230 253 / 85%)'; c.beginPath(); c.moveTo(x0 - 8, 1186); c.lineTo(x1 + 6, 1190 + d); c.lineTo(x1 + 4, 1232 + d); c.lineTo(x0 - 6, 1230); c.closePath(); c.fill(); c.stroke(); }
  const stop = out(seg(t, 0.2, 2)), x = t < 6.2 ? lerp(-260, 285, stop) : lerp(285, W + 260, io(seg(t, 6.2, 9))); velo(x, 1560, 1.25, stop < 1 || t > 6.2 ? t : 0.4); if (t > 1.9 && t < 5.2) bubble('Hé !', 285, 1230, seg(t, 1.9, 2.2)); if (rev && t > 6.6 && t < 7.7) bubble('Merci !', Math.min(880, x), 1230, seg(t, 6.6, 6.9));
}
/** Cœurs de vie et niveau, comme dans un vieux jeu. */
function pix(m, x, y, z, col) { c.fillStyle = col; m.forEach((l, j) => [...l].forEach((p, i) => { if (p === '#') c.fillRect(x + i * z, y + j * z, z + 0.5, z + 0.5); })); }
const COEUR = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
function jeu(t, vies, titre) {
  c.fillStyle = '#1e1b4b'; c.fillRect(0, 0, W, H); c.fillStyle = '#312e81'; for (let i = 0; i < 9; i++) { const x = (((i * 190 - t * 60) % 1710) + 1710) % 1710 - 200, h = 200 + rnd(i) * 330; c.fillRect(x, 1300 - h, 160, h); c.fillStyle = '#facc15'; for (let j = 0; j < 6; j++) if (rnd(i * 7 + j) > 0.45) c.fillRect(x + 24 + (j % 2) * 66, 1330 - h + Math.floor(j / 2) * 64, 32, 32); c.fillStyle = '#312e81'; }
  c.fillStyle = '#22c55e'; c.fillRect(0, 1300, W, 24); for (let y = 1324; y < H; y += 72) for (let x = -(((t * 330) % 144) + ((y / 72) % 2) * 72); x < W; x += 144) { c.fillStyle = '#9a3412'; c.fillRect(x, y, 144, 72); c.fillStyle = '#c2410c'; c.fillRect(x + 6, y + 6, 132, 60); }
  for (let i = 0; i < 3; i++) pix(COEUR, 70 + i * 100, 150, 11, i < vies ? '#f43f5e' : '#475569'); c.font = `900 56px ${F}`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(titre, W - 70, 184);
}
function casier(x, col, s) { c.strokeStyle = col; c.lineWidth = 12; c.setLineDash([36, 20]); c.strokeRect(x - 190, 1010, 380, 270); c.setLineDash([]); pill(s, x, 950, 1, { bg: col, size: 48 }); }
function choc(t, a) { const k = seg(t, a, a + 0.9); if (k > 0 && k < 1) { alpha(0.5 * (1 - k), () => { c.fillStyle = RED; c.fillRect(0, 0, W, H); }); alpha(1 - k, () => { c.font = `900 110px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fda4af'; c.fillText('−1 vie', W / 2, 860 - k * 90); }); } }
/** L'immeuble de la rue : n fenêtres allumées = n voisins inscrits. */
function immeuble(t, n) {
  street(1200); c.fillStyle = '#7c2d12'; c.fillRect(110, 590, 860, 730); c.fillStyle = '#451a03'; c.fillRect(80, 560, 920, 44); const O = [5, 6, 1, 8, 10, 3, 0, 7, 2, 9, 4, 11];
  for (let i = 0; i < 12; i++) { const x = 165 + (i % 4) * 200, y = 650 + Math.floor(i / 4) * 215, o = O.indexOf(i), on = o < Math.floor(n); c.fillStyle = on ? '#fde68a' : '#1e293b'; rr(x, y, 150, 165, 12); c.fill(); if (on) { const b = Math.sin(t * 3 + i) * 4; c.fillStyle = ['#0ea5e9', '#16a34a', '#db2777', '#7c3aed'][i % 4]; rr(x + 36, y + 104 + b, 78, 61 - b, 24); c.fill(); c.fillStyle = ['#fcd9b8', '#d6a15e', '#92400e'][i % 3]; c.beginPath(); c.arc(x + 75, y + 76 + b, 32, 0, 7); c.fill(); c.fillStyle = INK; for (const d of [-11, 11]) { c.beginPath(); c.arc(x + 75 + d, y + 72 + b, 4, 0, 7); c.fill(); } c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.arc(x + 75, y + 80 + b, 12, 0.3, Math.PI - 0.3); c.stroke(); } c.strokeStyle = '#fed7aa'; c.lineWidth = 8; rr(x, y, 150, 165, 12); c.stroke(); }
}
function chrono(t, a) { const u = Math.max(0, Math.min(15, t - a)), n = Math.ceil(15 - u); at(935, 480, 1 + (t > a && u < 15 ? 0.1 * (1 - seg((t - a) % 1, 0, 0.3)) : 0), () => { c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 104, 0, 7); c.fill(); c.strokeStyle = '#334155'; c.lineWidth = 16; c.beginPath(); c.arc(0, 0, 88, 0, 7); c.stroke(); c.strokeStyle = GOLD; c.beginPath(); c.arc(0, 0, 88, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - u / 15)); c.stroke(); c.fillStyle = '#fff'; c.font = `900 92px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 0, 5); }); }
const etape = (img, t, a, fx, fy, k) => { navy(); phone(img, W / 2, lerp(2300, PY, out(seg(t, a, a + 0.4))), PW); tapOn(fx, fy, seg(t, k, k + 0.7)); };

Object.assign(VIDEOS, {
  // question de code (article R417-3) : le disque de la zone bleue
  disque: question({ q: ['Zone bleue,', 'sans disque,', 'juste dix minutes ?'], ch: ['ÇA PASSE', 'AMENDE'], good: 1, rep: 'AMENDE', why: ['Disque obligatoire aux heures', 'indiquées sur le panneau.'], pv: '35 €', pont: ['Changer l\'heure', 'sans bouger,', 'ça ne marche pas.'], scene: zonebleue, at: [880, 1080], sky: 'jour', fin: 'Il est dans ta voiture, toi ?' }),

  // humour : chercher une place, version jeu vidéo
  jeu: { dur: 26.1, draw(t) {
    if (t < 18.4) {
      const V = t < 5.3 ? 3 : t < 8.5 ? 2 : t < 12 ? 1 : t < 15 ? 0 : 3; jeu(t < 13 ? t : t < 15 ? 13 : t, V, t < 9.4 ? 'NIVEAU 1' : t < 15 ? 'BOSS FINAL' : 'BONUS');
      if (t < 3.2) { car(540, 1300, 420, RED, { roll: t * 9, beam: 1 }); if (Math.floor(t * 2.5) % 2) pill('START', W / 2, 860, 1, { bg: GOLD, color: INK, size: 70 }); }
      else if (t < 9.4) { const a = t < 6.4 ? 3.2 : 6.4, u = t - a, x = lerp(1500, 800, out(seg(u, 0, 1.3))), non = u > 1.9; casier(x, non ? RED : '#22c55e', non ? 'RATÉ' : 'PLACE ?'); if (non) { if (a < 5) scooter(x, 1290, 1.1 * back(seg(u, 1.9, 2.2))); else at(x, 1150, back(seg(u, 1.9, 2.2)), () => { c.fillStyle = '#fff'; rr(-160, -95, 320, 190, 18); c.fill(); c.fillStyle = RED; c.font = `900 54px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SORTIE', 0, -34); c.fillText('DE GARAGE', 0, 34, 290); }); } car(290, 1300 - 90 * Math.sin(Math.PI * seg(u, 0.5, 1.2)), 400, RED, { roll: t * 9, beam: 1 }); }
      else if (t < 13) { const u = t - 9.4; casier(760, u > 2.6 ? RED : '#22c55e', u > 2.6 ? 'PRISE' : 'PLACE !'); car(250, 1300, 380, RED, { beam: 1 }); const k = io(seg(u, 1.6, 2.7)); bavarde(lerp(1500, 770, k), 1296, 470, '#0f172a', { t, mood: -1, talk: u > 2.8, look: -1 }); if (u > 2.9) bubble('Trop tard !', 760, 930, seg(u, 2.9, 3.2)); }
      else if (t < 15) { c.fillStyle = 'rgb(2 6 23 / 78%)'; c.fillRect(0, 0, W, H); caption(['GAME', 'OVER'], 760, t, 13, 15.1, { size: 220, color: '#f43f5e' }); if (Math.floor(t * 2.5) % 2) pill('CONTINUER ?', W / 2, 1200, 1, { bg: GOLD, color: INK, size: 64 }); }
      else { const u = t - 15, go = io(seg(u, 0.9, 2)), k = io(seg(u, 1.7, 2.8)); casier(720, '#22c55e', u > 2.7 ? 'GAGNÉ !' : 'BONUS'); if (go < 1) car(720 + go * 800, 1290, 360, '#22d3ee', { roll: go * 40, beam: 1 }); if (u < 1.2) bubble('Je pars !', 720, 1190, seg(u, 0.2, 0.5)); car(lerp(200, 720, k), 1296, 380, RED, { roll: k * 30, beam: 1 }); for (let i = 0; i < 5; i++) etoile(160 + i * 190, 800 - 40 * Math.sin(t * 4 + i), 44, seg(u, 2.6 + i * 0.08, 2.8 + i * 0.08), GOLD); }
      choc(t, 5.3); choc(t, 8.5); choc(t, 12);
      const l = [[0.1, 3.2, ['Et si chercher', 'une place était', 'un jeu vidéo ?']], [3.3, 6.4, ['Une place !', 'Ah non, un scooter.']], [6.5, 9.4, ['Une place !', 'Ah non, un garage.']], [9.5, 13, ['Celui qui arrive', 'juste avant toi.']], [15.1, 18.4, ['Bonus : un voisin', 'annonce son départ.']]].find(([a, b]) => t >= a && t < b); if (l) caption(l[2], 390, t, l[0], l[1], { size: 90 });
    } else { principe(t, 18.4, 21.5); fin(t, 21.4, ['Tu en es', 'à quel niveau ?']); }
    [3.2, 6.4, 9.4, 15, 18.4].forEach((a) => wipe(t, a));
  } },

  // question de code (article R417-7) : ouvrir sa portière sans regarder
  portiere: question({ q: ['Ouvrir sa portière', 'sans regarder,', 'ça coûte combien ?'], ch: ['RIEN', '11 €'], good: 1, rep: '11 €', why: ['Et ton passager risque', 'la même amende.'], pont: ['Un coup d\'œil', 'derrière,', 'et tout va bien.'], scene: portiere, sky: 'jour', fin: 'Tu regardes à chaque fois ?' }),

  // l'appli : inviter ses voisins (parrainage, textes vérifiés dans referral.js)
  voisins: { dur: 24.5, draw(t) {
    if (t < 9.6) { const n = t < 3.5 ? 1 : t < 6.4 ? 1 + seg(t, 3.9, 4) : 2 + 8 * seg(t, 6.6, 8.4); immeuble(t, n); parked([[150, COLORS[1]], [540, RED], [930, COLORS[2]]], 1420, 330); if (t > 8.3) bubble('Je pars !', 540, 1270, seg(t, 8.3, 8.6)); caption(['Tout seul dans ta rue,', 'tu attends longtemps.'], 330, t, 0.1, 3.5, { size: 88 }); caption(['Avec un voisin,', 'ça commence.'], 330, t, 3.6, 6.4, { size: 100 }); caption(['À dix, il y a', 'bien plus de départs.'], 330, t, 6.5, 9.6, { size: 92 }); }
    else if (t < 13) { etape(IM.avant, t, 9.6, 0.85, 0.873, 11.4); caption(['Touche « Inviter »', 'et envoie ton lien.'], 180, t, 9.8, 13, { size: 88 }); }
    else if (t < 16.6) { street(1500); bavarde(290, 1420, 480, RED, { t, look: 1, talk: 0 }); bavarde(800, 1420, 480, '#f8fafc', { t: t + 1.3, look: -1 }); for (const [x, a] of [[290, 14.4], [800, 14.8]]) { pill('+ points', x, 1120, seg(t, a, a + 0.3), { bg: GREEN, size: 62 }); etoile(x, 970 + 14 * Math.sin(t * 4 + x), 60, back(seg(t, a, a + 0.4))); } caption(['Son premier échange', 'réussi ? Des points', 'pour vous deux.'], 320, t, 13.1, 16.6, { size: 88 }); }
    else { principe(t, 16.6, 19.9); fin(t, 19.8, ['À qui tu l\'envoies', 'en premier ?']); }
    [9.6, 13, 16.6].forEach((a) => wipe(t, a));
  } },

  // résumé : l'appli en quinze secondes, chrono en main (de 2,2 à 17,2 s)
  quinze: { dur: 24.4, draw(t) {
    if (t < 2.2) { rayons(t); caption(['Parkavoo', 'expliqué en'], 420, t, 0.05, 2.3, { size: 110 }); caption(['15 s'], 780, t, 0.4, 2.3, { size: 300, color: GOLD }); panneau(W / 2, 1980, 1, { t, talk: 1 }); }
    else if (t < 6) { if (t < 4.2) etape(IM.accueil, t, 2.2, 0.5, 0.712, 3.4); else etape(IM.annonce, 9, 0, 0.5, 0.882, 99); tapOn(0.5, 0.882, seg(t, 5, 5.7)); caption(['1. Tu vas partir ?', 'Tu l\'annonces.'], 170, t, 2.3, 6, { size: 88 }); }
    else if (t < 9.8) { etape(IM.proposition, t, 6, 0.5, 0.967, 8.7); caption(['2. Quelqu\'un cherche ?', 'Il voit ta place.'], 170, t, 6.1, 9.8, { size: 84 }); }
    else if (t < 13.2) { etape(IM.demande, t, 9.8, 0.5, 0.775, 11.4); caption(['3. Tu acceptes,', 'et il te rejoint.'], 170, t, 9.9, 13.2, { size: 88 }); }
    else if (t < 17.3) { swap(Math.max(0, t - 14)); caption(['4. Tu pars,', 'il se gare.'], 330, t, 13.3, 17.3, { size: 110 }); if (t > 16.4) bubble('Merci !', 540, 1176, seg(t, 16.4, 16.7)); }
    else { rayons(t); panneau(W / 2, 1980, 1, { t, talk: t < 18.6, mood: 1 }); caption(['Quinze', 'secondes.', 'Pile !'], 420, t, 17.4, 19.6, { size: 150 }); fin(t, 19.5, ['Tu as tout compris ?']); }
    if (t >= 2.2 && t < 17.3) chrono(t, 2.2); [2.2, 6, 9.8, 13.2, 17.3].forEach((a) => wipe(t, a));
  } },
});
// ---------- lot 9 (31 décembre) ----------
/** Il raye la voiture garée, puis file : la rayure et l'autocollant « oups ». */
function fuite(t, rev) {
  street(2700); parked([[1080, COLORS[1]]]); const hit = seg(t, 1.5, 1.8), go = io(seg(t, 2.8, 5)), sh = hit > 0 && hit < 1 ? Math.sin(t * 90) * 9 : 0; car(700 + sh, 1334, 440, '#0ea5e9', { blink: t > 1.6 && Math.floor(t * 4) % 2 });
  if (hit > 0) { c.strokeStyle = '#f8fafc'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); for (const [dx, dy] of [[0, 0], [16, 15], [-8, 30]]) { c.moveTo(505 + dx + sh, 1262 + dy); c.lineTo(505 + dx + 92 * hit + sh, 1250 + dy); } c.stroke(); }
  const x = t < 2.8 ? lerp(-280, 330, out(seg(t, 0.2, 1.6))) : lerp(330, W + 420, go); if (go < 1) car(x, t < 2.8 ? 1500 : lerp(1500, 1560, go), 440, RED, { roll: x / 40, beam: 1 }); if (t > 1.6 && t < 2.7) bubble('Scrrrtch !', 420, 1170, seg(t, 1.6, 1.8)); if (t > 3 && t < 5.1) bubble('Personne n\'a vu…', Math.max(330, Math.min(720, x)), 1390, seg(t, 3, 3.2));
  if (rev && t < 9.2) { const k = seg(t, 6.6, 6.9); at(720, 1150, 1.05 * back(k), () => { c.fillStyle = '#fef9c3'; rr(-170, -95, 340, 190, 14); c.fill(); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 44px ${F}`; c.fillText('Désolé pour', 0, -44); c.fillText('la rayure !', 0, 8); c.font = `600 36px ${F}`; c.fillText('Mon numéro : …', 0, 60); }, -0.05); }
}
/** « C'est MA place ! » : la maison, son habitant, et la voiture du voisin garée devant. */
function devantchezmoi(t, rev) {
  street(4100); maison(300, 1322); car(600, 1400, 480, RED, { beam: t < 1.4 ? 1 : 0, roll: 0 }); person(900, 1400, 1.05, rev ? Math.PI : t * 7, '#f59e0b'); if (!rev && t > 1) bubble('C\'est MA place !', 740, 1180, seg(t, 1, 1.3)); if (rev && t < 9.2) bubble('Ah bon ?', 860, 1180, seg(t, 6.8, 7.1));
}
/** Un grand compteur au milieu de l'écran. */
function compteur(s, y, u, col = GOLD, z = 250) { at(W / 2, y, back(seg(u, 0, 0.35)), () => { c.shadowColor = 'rgb(0 0 0 / 45%)'; c.shadowBlur = 40; c.font = `900 ${z}px ${F}`; while (c.measureText(s).width > 940) c.font = `900 ${--z}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0); }); }
/** Fourgon d'artisan : un camion repeint, une échelle sur le toit. */
function fourgon(x, y, s, roll = 0) { camion(x, y, s, { roll }); at(x, y, s, () => { c.fillStyle = '#f8fafc'; rr(-240, -280, 325, 136, 10); c.fill(); c.fillStyle = '#1d4ed8'; c.font = `900 58px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PLOMBIER', -86, -212, 290); c.strokeStyle = '#facc15'; c.lineWidth = 9; c.beginPath(); c.moveTo(-250, -318); c.lineTo(80, -318); c.moveTo(-250, -346); c.lineTo(80, -346); for (let i = -230; i < 80; i += 44) { c.moveTo(i, -318); c.lineTo(i, -346); } c.stroke(); }); }
/** La cuisine qui prend l'eau : n = niveau de 0 à 1. */
function cuisine(t, n, mood) {
  c.fillStyle = '#7c2d12'; c.fillRect(0, 0, W, H); c.fillStyle = '#c2703d'; for (let y = 760; y < 1330; y += 95) for (let x = (y / 95) % 2 < 1 ? 0 : 60; x < W; x += 120) { rr(x + 4, y + 4, 112, 87, 8); c.fill(); } c.fillStyle = '#b45309'; c.fillRect(0, 1620, W, 300); c.fillStyle = '#0f766e'; rr(90, 1200, 560, 440, 20); c.fill(); c.fillStyle = '#e2e8f0'; rr(60, 1160, 620, 60, 14); c.fill(); c.strokeStyle = '#64748b'; c.lineWidth = 34; c.lineCap = 'round'; c.beginPath(); c.moveTo(370, 1160); c.lineTo(370, 1010); c.quadraticCurveTo(370, 940, 450, 940); c.quadraticCurveTo(520, 940, 520, 1010); c.stroke();
  c.fillStyle = '#38bdf8'; for (let i = 0; i < 9; i++) { const k = (t * 0.9 + i / 9) % 1, a = -2.8 + rnd(i) * 2.5; at(370 + Math.cos(a) * 330 * k, 1080 + Math.sin(a) * 200 * k + 460 * k * k, 1, () => { c.beginPath(); c.arc(0, 0, 15, 0, 7); c.fill(); }); }
  person(850, 1640, 1.7, Math.PI, '#db2777'); const y = lerp(1700, 1400, n); alpha(0.72, () => { c.fillStyle = '#0ea5e9'; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 30) c.lineTo(x, y + Math.sin(x / 90 + t * 3) * 12); c.lineTo(W, H); c.fill(); }); if (n > 0.3) at(230 + 40 * Math.sin(t), y - 6 + Math.sin(230 / 90 + t * 3) * 12, 1.5, () => { c.fillStyle = '#facc15'; c.beginPath(); c.ellipse(0, -22, 52, 30, 0, 0, 7); c.fill(); c.beginPath(); c.arc(42, -62, 28, 0, 7); c.fill(); c.fillStyle = '#ea580c'; c.beginPath(); c.moveTo(66, -68); c.lineTo(94, -58); c.lineTo(66, -50); c.fill(); c.fillStyle = INK; c.beginPath(); c.arc(50, -68, 5, 0, 7); c.fill(); });
}

Object.assign(VIDEOS, {
  // question de code (article L231-1, délit de fuite) : partir après avoir rayé une voiture garée
  fuite: question({ q: ['Tu rayes une voiture', 'garée et tu pars.', 'Tu risques quoi ?'], ch: ['UNE AMENDE', 'LA PRISON'], good: 1, rep: 'LA PRISON', why: ['Délit de fuite : jusqu\'à 3 ans,', '75 000 € et 6 points.'], pont: ['Laisse un mot,', 'avec ton nom', 'et ton numéro.'], scene: fuite, sky: 'soir', fin: 'On t\'a déjà fait le coup ?' }),

  // question de code : la rue devant chez soi n'est à personne
  devant: question({ tag: 'LE SAVAIS-TU ?', q: ['La place dans la rue,', 'devant chez toi,', 'elle est à toi ?'], ch: ['OUI', 'NON'], good: 1, rep: 'NON', why: ['La rue est à tout le monde,', 'même devant ta porte.'], pont: ['Alors, on', 's\'entraide', 'entre voisins ?'], scene: devantchezmoi, sky: 'jour', fin: 'Ton voisin le sait, lui ?' }),

  // le calcul : 10 min × 365 = 3 650 min, soit 60 h 50, environ 2 jours et demi
  calcul: { dur: 24.6, draw(t) {
    if (t < 3.4) { const cam = 620 * t; street(cam); row(cam); car(470, 1550, 440, RED, { roll: cam / 26, beam: 1 }); caption(['Tu cherches une place', 'dix minutes par jour ?'], 330, t, 0.1, 3.4, { size: 88 }); compteur('10 min', 780, t - 1.2); }
    else if (t < 8) { rayons(t); caption(['En un an, ça fait…'], 330, t, 3.5, 8, { size: 96 }); const k = out(seg(t, 4, 6.2)); compteur(`${Math.round(60 * k)} h`, 760, t - 3.8, '#fff', 380); pill('10 min × 365 jours', W / 2, 1060, seg(t, 4.2, 4.5), { bg: '#0b0420', size: 60 }); if (t > 6.2) caption(['Deux jours et demi', 'sans dormir !'], 1240, t, 6.3, 8, { size: 92, color: GOLD }); }
    else if (t < 12.6) { rayons(t); caption(['Soit trente films', 'au cinéma.'], 300, t, 8.1, 12.6, { size: 100 }); const n = Math.floor(30 * seg(t, 8.4, 11)); for (let i = 0; i < n; i++) at(180 + (i % 6) * 144, 640 + Math.floor(i / 6) * 150, 1, () => { c.fillStyle = '#0b1220'; rr(-60, -52, 120, 104, 12); c.fill(); c.fillStyle = '#fff'; for (let j = 0; j < 4; j++) { c.fillRect(-50 + j * 28, -46, 16, 12); c.fillRect(-50 + j * 28, 34, 16, 12); } c.fillStyle = GOLD; c.beginPath(); c.moveTo(-14, -22); c.lineTo(24, 0); c.lineTo(-14, 22); c.fill(); }); if (t > 11) caption(['Pour tourner en rond.'], 1490, t, 11.1, 12.6, { size: 96, color: GOLD }); }
    else if (t < 16) principe(t, 12.6, 16); else if (t < 19.6) { swap(t - 16); caption(['Moins de tours,', 'plus de temps', 'pour toi.'], 340, t, 16.2, 19.5, { size: 96 }); }
    fin(t, 19.5, ['Tu ferais quoi', 'de ces 60 heures ?']); [3.4, 8, 12.6, 16].forEach((a) => wipe(t, a));
  } },

  // histoire (drôle) : le plombier tourne, l'eau monte
  plombier: { dur: 26, sky: 'jour', draw(t) {
    const rue = (a, h, b) => { const u = t - a, cam = 640 * u + a * 300; street(cam); row(cam); fourgon(500, 1580, 1.25, cam / 40); clock(h, seg(u, 0.1, 0.3)); if (b) bubble(b, 640, 1130, seg(u, 0.7, 1)); };
    if (t < 3.4) { cuisine(t, 0.05); clock('9 h 00', seg(t, 0.1, 0.4)); caption(['Une fuite d\'eau !', 'Le plombier arrive.'], 420, t, 0.2, 3.4, { size: 90 }); }
    else if (t < 6.6) { rue(3.4, '9 h 05', 'Je me gare !'); caption(['Enfin, il arrive', 'dans la rue.'], 420, t, 3.6, 6.6, { size: 90 }); }
    else if (t < 9.4) { cuisine(t, 0.5); clock('9 h 20', seg(t, 6.7, 7)); caption(['Il cherche', 'une place.'], 420, t, 6.8, 9.4, { size: 96 }); }
    else if (t < 12) { rue(9.4, '9 h 35', 'Encore un tour…'); caption(['Il cherche toujours.'], 440, t, 9.6, 12, { size: 92 }); }
    else if (t < 14.8) { cuisine(t, 1); clock('9 h 50', seg(t, 12.1, 12.4)); caption(['Là, il faudrait', 'plutôt un maître nageur.'], 420, t, 12.2, 14.8, { size: 88 }); }
    else if (t < 18) principe(t, 14.8, 18);
    else { street(1500); parked([[110, COLORS[1]]]); const go = io(seg(t, 18, 19.2)), k = io(seg(t, 18.8, 20.2)); if (go < 1) car(620 + go * 900, 1326 + 170 * io(seg(t, 18, 18.5)), 330, '#7c3aed', { roll: go * 40, beam: 1 }); fourgon(lerp(-420, 620, k), lerp(1540, 1326, io(seg(t, 19.4, 20.2))), 0.95, k * 30); caption(['Une voisine part,', 'il prend la place.'], 380, t, 18.2, 21, { size: 96 }); fin(t, 20.9, ['À qui c\'est', 'déjà arrivé ?']); }
    [3.4, 6.6, 9.4, 12, 14.8, 18].forEach((a) => wipe(t, a));
  } },

  // la place parle, deuxième épisode : ses trois sortes de conducteurs
  vieplace2: { dur: 25.4, sky: 'soir', draw(t) {
    const place = (o) => { street(5200); parked([[90, COLORS[1]], [990, COLORS[2]]]); panneau(540, 1322, 0.92, { t, ...o }); };
    if (t < 3.6) { place({ talk: t < 3.2 }); caption(['Moi, la place,', 'je vois passer', 'tout le monde.'], 300, t, 0.1, 3.6, { size: 90 }); }
    else if (t < 7) { const u = t - 3.6, k = out(seg(u, 0, 1)); place({ mood: -1, talk: u < 2.6, look: 0 }); at(lerp(-300, 540, k), 1410, 1, () => car(0, 0, 400, '#0ea5e9', { roll: k * 20 }), -0.13); numero(1, 150, 330, 74, seg(u, 0.1, 0.4), BLUE); caption(['Celui qui se gare', 'de travers.'], 480, t, 3.8, 7, { size: 94 }); }
    else if (t < 10.8) { const u = t - 7, x = 540 + 170 * Math.sin(u * 2.6); place({ mood: -1, talk: u < 3, look: Math.sin(u * 2.6) }); car(x, 1440, 380, '#facc15', { roll: x / 20, blink: Math.floor(t * 4) % 2 }); numero(2, 150, 330, 74, seg(u, 0.1, 0.4), BLUE); caption(['Celui qui fait', 'douze manœuvres.'], 480, t, 7.2, 10.8, { size: 94 }); pill(`${Math.min(12, 1 + Math.floor(u * 3.6))} / 12`, W / 2, 1620, seg(u, 0.3, 0.6), { bg: '#020617', size: 64 }); }
    else if (t < 15) { const u = t - 10.8, go = io(seg(u, 2.4, 3.8)); place({ mood: 1, talk: u < 3.4, look: go }); if (go < 1) car(540 + go * 1000, 1326 + 170 * io(seg(u, 2.4, 2.9)), 340, RED, { roll: go * 40, beam: 1 }); if (u > 1.3 && u < 2.6) bubble('Je pars !', 540, 1210, seg(u, 1.3, 1.6)); numero(3, 150, 270, 74, seg(u, 0.1, 0.4), GREEN); caption(['Et mon préféré :', 'celui qui prévient', 'avant de partir.'], 372, t, 11, 15, { size: 82 }); coeur(850, 760 + 12 * Math.sin(t * 4), 1.5, seg(u, 0.5, 0.8)); }
    else if (t < 18.4) principe(t, 15, 18.4);
    else { place({ mood: 1, talk: t < 20 }); const k = io(seg(t, 18.4, 19.6)); car(lerp(-300, 540, k), lerp(1500, 1326, io(seg(t, 19, 19.6))), 330, '#f8fafc', { roll: k * 40, beam: k < 1 ? 1 : 0 }); caption(['Et je ne reste pas', 'seule longtemps.'], 330, t, 18.6, 20.6, { size: 90 }); fin(t, 20.5, ['Et toi, tu es', 'le 1, le 2 ou le 3 ?']); }
    [3.6, 7, 10.8, 15, 18.4].forEach((a) => wipe(t, a));
  } },
});

// ---------- lot 10 (1er janvier) ----------
/** Au volant, face à nous : une oreillette dans l'oreille et la musique qui s'en échappe. */
function oreillette(t, rev) {
  street(900 + t * 420); c.fillStyle = '#0b1220'; c.fillRect(0, 1380, W, 540);
  c.fillStyle = '#7c3aed'; rr(40, 1020, 1000, 760, 150); c.fill(); c.fillStyle = '#bae6fd'; rr(110, 1070, 860, 390, 90); c.fill(); c.save(); rr(110, 1070, 860, 390, 90); c.clip();
  at(0, 92, 1, () => attable(540, { habit: '#f59e0b', cheveux: '#3f2a1d', mood: rev ? 0 : 1, look: Math.sin(t * 2) * 0.7, t }));
  c.restore(); at(630, 1188, 1, () => { c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fill(); rr(-7, 6, 15, 46, 7); c.fill(); });
  c.strokeStyle = '#0b1220'; c.lineWidth = 26; c.beginPath(); c.arc(540, 1500, 150, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); c.fillStyle = '#6d28d9'; rr(40, 1455, 1000, 330, 80); c.fill(); for (const x of [170, 910]) { c.fillStyle = '#fef9c3'; c.beginPath(); c.arc(x, 1580, 62, 0, 7); c.fill(); } c.fillStyle = '#4c1d95'; rr(330, 1560, 420, 70, 30); c.fill();
  if (!rev) { c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#7c3aed'; for (let i = 0; i < 4; i++) { const k = (t * 0.6 + i / 4) % 1; alpha(Math.sin(k * Math.PI), () => { c.font = `900 ${60 + k * 30}px ${F}`; c.fillText(i % 2 ? '♪' : '♫', 690 + k * 230, 1200 - k * 70 + Math.sin(k * 9 + i) * 24); }); } }
}
/** La voiture qui dort au garage : poussière, toiles d'araignée et « zzz ». */
function augarage(t, rev) {
  c.fillStyle = '#334155'; c.fillRect(0, 0, W, H); c.fillStyle = '#1e293b'; c.fillRect(0, 1480, W, 440); c.fillStyle = '#3f4d61'; for (let y = 900; y < 1480; y += 90) for (let x = (y / 90) % 2 ? -60 : 0; x < W; x += 180) { rr(x + 5, y + 5, 168, 78, 6); c.fill(); }
  c.fillStyle = '#92400e'; c.fillRect(60, 1130, 300, 20); for (const [x, col, h] of [[90, '#dc2626', 70], [170, '#0ea5e9', 54], [250, '#facc15', 82]]) { c.fillStyle = col; rr(x, 1130 - h, 62, h, 8); c.fill(); }
  car(560, 1500, 760, '#0d9488'); c.fillStyle = 'rgb(226 232 240 / 26%)'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(230 + rnd(i) * 660, 1290 + rnd(i + 40) * 130, 8 + rnd(i + 80) * 20, 0, 7); c.fill(); }
  c.strokeStyle = 'rgb(255 255 255 / 75%)'; c.lineWidth = 4; const X = 1080, Y = 900; for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + (i * Math.PI) / 10; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * 320, Y + Math.sin(a) * 320); c.stroke(); } for (const r of [90, 170, 250]) { c.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + (i * Math.PI) / 10; c[i ? 'lineTo' : 'moveTo'](X + Math.cos(a) * r, Y + Math.sin(a) * r); } c.stroke(); }
  const ay = 1180 + 50 * Math.sin(t * 1.6); c.beginPath(); c.moveTo(930, 1100); c.lineTo(930, ay); c.stroke(); c.fillStyle = '#020617'; c.beginPath(); c.arc(930, ay + 20, 24, 0, 7); c.fill(); c.strokeStyle = '#020617'; c.lineWidth = 5; for (const d of [-1, 1]) for (const k of [-14, 4, 22]) { c.beginPath(); c.moveTo(930, ay + 20); c.lineTo(930 + d * 46, ay + 16 + k); c.stroke(); } c.fillStyle = '#fff'; for (const d of [-8, 8]) { c.beginPath(); c.arc(930 + d, ay + 16, 6, 0, 7); c.fill(); }
  if (!rev) dodo(560, 1230, t); else if (t < 9.2) bubble('Ah bon ?', 480, 1260, seg(t, 6.6, 6.9));
}
/** L'agent immobilier devant « son bien » : une place vide. */
function visite(t, { mot, k = 0, pris = 0 } = {}) {
  street(5200); parked([[90, COLORS[1]], [990, COLORS[2]]]); c.strokeStyle = '#fff'; c.lineWidth = 10; c.setLineDash([34, 20]); c.strokeRect(300, 1344, 480, 128); c.setLineDash([]);
  if (pris > 0) car(lerp(-300, 540, pris), lerp(1530, 1420, io(cl(pris * 2 - 1))), 400, '#facc15', { roll: pris * 40, beam: 1 });
  person(850, 1640, 1.55, pris ? t * 9 : Math.sin(t * 2) * 0.5, '#1d4ed8'); if (mot) bubble(mot, 760, 1230, k);
}
/** Le salon de l'anniversaire surprise. noir : lumière éteinte ; cire : bougies, de 1 à 0. */
function salon(t, { noir = 1, cire = 1, mood = 1 } = {}) {
  c.fillStyle = noir ? '#1e1b4b' : '#9a3412'; c.fillRect(0, 0, W, H); c.fillStyle = noir ? '#0f0d2e' : '#7c2d12'; c.fillRect(0, 1560, W, 360);
  const cols = ['#f43f5e', '#facc15', '#22c55e', '#38bdf8', '#c084fc']; alpha(noir ? 0.35 : 1, () => { for (let i = 0; i < 9; i++) { const x = 60 + i * 120, y = 700 + Math.sin((i / 8) * Math.PI) * 70; c.fillStyle = cols[i % 5]; c.beginPath(); c.moveTo(x - 46, y); c.lineTo(x + 46, y); c.lineTo(x, y + 92); c.fill(); } });
  const gens = [[210, '#db2777', '#3f2a1d', 1, '#fcd9b8'], [540, '#2563eb', '#1c1917', 0, '#a16244'], [870, '#16a34a', '#92400e', 1, '#e8b58f']];
  if (noir) for (const [x] of gens) { const y = 1190 + 10 * Math.sin(t * 2 + x), s = (t + x) % 2.3 < 0.12; for (const d of [-36, 36]) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x + d, y, 30, s ? 4 : 36, 0, 0, 7); c.fill(); if (!s) { c.fillStyle = INK; c.beginPath(); c.arc(x + d + 11 * Math.sin(t * 1.4), y + 5, 15, 0, 7); c.fill(); } } if (mood < 0) { c.strokeStyle = '#fff'; c.lineWidth = 10; c.lineCap = 'round'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * 62, y - 44); c.lineTo(x + d * 18, y - 58 + 22); c.stroke(); } } }
  else gens.forEach(([x, habit, cheveux, long, peau], i) => at(0, -40 * Math.abs(Math.sin(t * 6 + i)), 1, () => attable(x, { habit, cheveux, long, peau, t })));
  c.fillStyle = noir ? '#312e81' : '#0f766e'; rr(50, 1290, 980, 330, 60); c.fill(); c.fillStyle = noir ? '#3730a3' : '#0d9488'; for (const x of [90, 550]) { rr(x, 1330, 440, 190, 40); c.fill(); }
  at(540, 1760, 1.25, () => { c.fillStyle = '#e2e8f0'; rr(-210, 0, 420, 20, 10); c.fill(); c.fillStyle = '#fbcfe8'; rr(-160, -110, 320, 110, 22); c.fill(); c.fillStyle = '#db2777'; rr(-160, -110, 320, 36, 18); c.fill(); for (let i = 0; i < 5; i++) { const x = -110 + i * 55, h = 16 + 62 * cire; c.fillStyle = cols[i]; rr(x - 8, -110 - h, 16, h, 5); c.fill(); if (cire < 0.5) { c.beginPath(); c.ellipse(x, -108, 24, 9, 0, 0, 7); c.fill(); } c.shadowColor = '#fbbf24'; c.shadowBlur = 50; c.fillStyle = '#fbbf24'; c.beginPath(); c.ellipse(x, -126 - h, 8, 17 + 3 * Math.sin(t * 17 + i), 0, 0, 7); c.fill(); c.shadowBlur = 0; } });
  if (!noir) for (let i = 0; i < 70; i++) { c.fillStyle = cols[i % 5]; at((rnd(i) * W + Math.sin(t * 2 + i) * 30), ((rnd(i + 99) * H + t * (260 + rnd(i) * 200)) % H), 1, () => c.fillRect(-9, -5, 18, 10), t * 3 + i); }
}
/** Un conducteur et ses points, pour comparer qui passe d'abord. */
function rival(y, nom, col, pts, min, k, gagne) { if (k <= 0) return; at(W / 2 + lerp(900, 0, out(k)), y, 1, () => { c.fillStyle = gagne ? '#166534' : '#1e293b'; rr(-470, -130, 940, 260, 44); c.fill(); if (gagne) { c.strokeStyle = '#4ade80'; c.lineWidth = 10; c.stroke(); } car(-290, 66, 290, col); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = `900 72px ${F}`; c.fillText(nom, -100, -52); c.fillStyle = GOLD; c.font = `800 56px ${F}`; c.fillText(pts, -100, 42); c.textAlign = 'right'; c.fillStyle = '#7dd3fc'; c.fillText(min, 430, 42); }); }

Object.assign(VIDEOS, {
  // question de code (article R412-6-1) : une seule oreillette suffit pour l'amende
  oreillette: question({ q: ['Une seule oreillette', 'au volant,', 'c\'est permis ?'], ch: ['PERMIS', 'INTERDIT'], good: 1, rep: 'INTERDIT', why: ['Même une seule,', 'et 3 points en moins.'], pv: '135 €', at: [850, 1010], pont: ['Garde tes oreilles', 'pour la route.'], scene: oreillette, sky: 'jour', fin: 'Tu le fais, toi ?' }),

  // question : une voiture en état de rouler reste à assurer, même immobile au garage
  augarage: question({ tag: 'LE SAVAIS-TU ?', q: ['Ta voiture dort', 'au garage. Il faut', 'quand même l\'assurer ?'], ch: ['OUI', 'NON'], good: 0, rep: 'OUI', why: ['Tant qu\'elle peut rouler.', 'Sinon, jusqu\'à 3 750 €.'], pont: ['Et dans la rue,', 'elle a surtout besoin', 'd\'une place.'], scene: augarage, sky: 'soir', fin: 'Tu le savais ?' }),

  // humour : la visite d'une place de parking, façon agence immobilière
  visite: { dur: 26.4, sky: 'jour', draw(t) {
    if (t < 4.2) { visite(t, { mot: 'Coup de cœur !', k: seg(t, 0.3, 0.6) }); pill('À SAISIR', W / 2, 230, seg(t, 0, 0.3), { bg: RED, size: 60 }); caption(['12 m², en plein', 'centre-ville.'], 420, t, 0.8, 4.2, { size: 100 }); }
    else if (t < 7.6) { visite(t); at(300, 1330, 1, () => { c.fillStyle = '#0b1220'; c.fillRect(-9, -430, 18, 430); c.fillRect(-9, -430, 150, 14); c.fillStyle = '#fef9c3'; c.shadowColor = '#fde047'; c.shadowBlur = 90; rr(90, -420, 80, 34, 14); c.fill(); c.shadowBlur = 0; c.fillStyle = 'rgb(254 240 138 / 30%)'; c.beginPath(); c.moveTo(95, -386); c.lineTo(165, -386); c.lineTo(360, 130); c.lineTo(-60, 130); c.fill(); }); caption(['Très lumineux.', 'Sous le lampadaire.'], 420, t, 4.3, 7.6, { size: 96 }); }
    else if (t < 11) { visite(t); at(170, 1480, 1.5, () => { c.fillStyle = '#15803d'; rr(-70, -190, 140, 190, 14); c.fill(); c.fillStyle = '#166534'; rr(-82, -214, 164, 34, 12); c.fill(); c.fillStyle = '#0b1220'; for (const x of [-46, 46]) { c.beginPath(); c.arc(x, 2, 16, 0, 7); c.fill(); } c.strokeStyle = '#bef264'; c.lineWidth = 6; for (let i = 0; i < 3; i++) { c.beginPath(); for (let y = 0; y < 70; y += 6) c.lineTo(-40 + i * 40 + Math.sin(y / 11 + t * 5) * 9, -230 - y); c.stroke(); } }); caption(['Sans vis-à-vis.', 'Sauf la poubelle.'], 420, t, 7.7, 11, { size: 96 }); }
    else if (t < 14.6) { const u = t - 11, k = io(seg(u, 1.1, 2.1)); visite(t, { pris: k, mot: k > 0.8 ? 'Ah…' : 'Je vous la…', k: seg(u, k > 0.8 ? 2 : 0.2, k > 0.8 ? 2.2 : 0.5) }); if (u > 2) pill('DÉJÀ PRISE', W / 2, 230, seg(u, 2, 2.3), { bg: RED, size: 60 }); caption(['Ne réfléchissez pas', 'trop longtemps…'], 420, t, 11.1, 14.6, { size: 92 }); }
    else if (t < 18) principe(t, 14.6, 18);
    else { swap(t - 18); caption(['Et là, aucun dossier', 'à fournir.'], 380, t, 18.2, 21.5, { size: 96 }); fin(t, 21.4, 'Tu la visites ?'); }
    [4.2, 7.6, 11, 14.6, 18].forEach((a) => wipe(t, a));
  } },

  // histoire : l'anniversaire surprise, et l'invitée cherche une place
  anniversaire: { dur: 26.4, sky: 'soir', draw(t) {
    if (t < 4) { salon(t); clock('20 h 00', seg(t, 0.1, 0.4)); caption(['Chut ! Elle arrive !', 'Tout le monde se cache.'], 430, t, 0.2, 4, { size: 88 }); }
    else if (t < 7.2) { const cam = 640 * (t - 4); street(cam); row(cam); car(470, 1550, 440, RED, { roll: cam / 26, beam: 1 }); clock('20 h 05', seg(t, 4.1, 4.4)); bubble('Je me gare !', 560, 1330, seg(t, 4.8, 5.1)); caption(['Elle est en bas.', 'Elle cherche une place.'], 430, t, 4.2, 7.2, { size: 88 }); }
    else if (t < 11) { salon(t, { cire: 0.45, mood: 0 }); clock('20 h 30', seg(t, 7.3, 7.6)); caption(['Une demi-heure', 'derrière le canapé.'], 430, t, 7.4, 11, { size: 92 }); }
    else if (t < 14) { salon(t, { cire: 0, mood: -1 }); clock('20 h 50', seg(t, 11.1, 11.4)); caption(['Même les bougies', 'n\'en peuvent plus.'], 430, t, 11.2, 14, { size: 92 }); }
    else if (t < 17.4) principe(t, 14, 17.4);
    else if (t < 19.6) { swap(t - 17.5, RED); caption(['Un voisin part,', 'et elle se gare.'], 400, t, 17.6, 19.6, { size: 96 }); }
    else { salon(t, { noir: 0 }); caption(['Surprise !'], 430, t, 19.7, 21.6, { size: 150, color: GOLD }); fin(t, 21.4, ['Tu aurais tenu', 'combien de temps ?']); }
    [4, 7.2, 11, 14, 17.4, 19.6].forEach((a) => wipe(t, a));
  } },

  // appli : deux conducteurs pour une place, qui passe d'abord (sortCandidates dans engine.js)
  priorite: { dur: 26, sky: 'nuit', draw(t) {
    if (t < 4) { street(5200); parked([[110, COLORS[1]], [970, COLORS[2]]]); panneau(540, 1322, 0.7, { t, look: Math.sin(t * 3) }); const k = out(seg(t, 0.3, 1.6)); car(lerp(-300, 220, k), 1590, 360, '#0ea5e9', { roll: k * 30, beam: 1 }); car(lerp(W + 300, 860, k), 1590, 360, '#f97316', { dir: -1, roll: k * 30, beam: 1 }); caption(['Deux conducteurs,', 'une seule place.', 'Qui passe d\'abord ?'], 300, t, 0.1, 4, { size: 88 }); }
    else if (t < 9) { navy(); pill('DÉPART DANS 10 MIN', W / 2, 230, seg(t, 4, 4.3), { size: 52 }); caption(['Celui qui a', 'le plus aidé.'], 400, t, 4.3, 9, { size: 100 }); rival(830, 'Léo', '#0ea5e9', '★ 10 points', '4 min', seg(t, 4.6, 5), 0); rival(1130, 'Inès', '#f97316', '★ 40 points', '6 min', seg(t, 4.9, 5.3), t > 6.2); if (t > 6.9) caption(['Et qui peut arriver', 'à temps.'], 1400, t, 6.9, 9, { size: 76, color: GOLD }); }
    else if (t < 13) { navy(); pill('DÉPART MAINTENANT', W / 2, 230, seg(t, 9, 9.3), { bg: RED, size: 52 }); caption(['Celui qui arrive', 'le plus vite.'], 400, t, 9.2, 13, { size: 100 }); rival(830, 'Léo', '#0ea5e9', '★ 10 points', '4 min', 1, t > 10.4); rival(1130, 'Inès', '#f97316', '★ 40 points', '6 min', 1, 0); }
    else if (t < 17) { navy(); phone(IM.points, W / 2, lerp(2300, PY, out(seg(t, 13, 13.5))), PW); caption(['Tu transmets ta place ?', '+10 points.'], 180, t, 13.2, 17, { size: 84, color: GOLD }); }
    else if (t < 20.6) principe(t, 17, 20.6);
    fin(t, 20.5, ['Tu passerais', 'en premier ?']); [4, 9, 13, 17].forEach((a) => wipe(t, a));
  } },
});
// ---------- lot 11 (2 janvier) ----------
/** Au volant, un sandwich à la main : les miettes, la sauce, et le volant qui attend. */
function sandwich(t, rev) {
  street(2400 + t * 420); c.fillStyle = '#0b1220'; c.fillRect(0, 1380, W, 540);
  c.fillStyle = '#0369a1'; rr(40, 1020, 1000, 760, 150); c.fill(); c.fillStyle = '#bae6fd'; rr(110, 1070, 860, 390, 90); c.fill(); c.save(); rr(110, 1070, 860, 390, 90); c.clip();
  at(0, 92, 1, () => attable(540, { habit: '#16a34a', cheveux: '#1c1917', mood: rev ? -1 : 1, look: Math.sin(t * 2) * 0.5, t, peau: '#a16244' })); c.restore();
  c.strokeStyle = '#0b1220'; c.lineWidth = 26; c.beginPath(); c.arc(540, 1500, 150, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
  const m = rev ? 0 : Math.abs(Math.sin(t * 2.4)), sx = lerp(800, 660, m), sy = lerp(1330, 1262, m);
  at(sx, sy, 1.15, () => { c.strokeStyle = '#a16244'; c.lineWidth = 40; c.lineCap = 'round'; c.beginPath(); c.moveTo(60, 30); c.lineTo(150, 150); c.stroke(); c.fillStyle = '#d97706'; rr(-110, -48, 230, 44, 22); c.fill(); c.fillStyle = '#4ade80'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(-90 + i * 31, -2, 15, 0, 7); c.fill(); } c.fillStyle = '#ef4444'; rr(-100, 2, 210, 13, 6); c.fill(); c.fillStyle = '#b45309'; rr(-110, 12, 230, 40, 20); c.fill(); c.fillStyle = '#a16244'; for (let i = 0; i < 3; i++) { rr(20 + i * 30, -30, 24, 62, 12); c.fill(); } }, -0.18);
  c.fillStyle = '#075985'; rr(40, 1455, 1000, 330, 80); c.fill(); for (const x of [170, 910]) { c.fillStyle = '#fef9c3'; c.beginPath(); c.arc(x, 1580, 62, 0, 7); c.fill(); } c.fillStyle = '#0c4a6e'; rr(330, 1560, 420, 70, 30); c.fill();
  if (!rev) { c.fillStyle = '#fbbf24'; for (let i = 0; i < 9; i++) { const k = (t * 0.9 + i / 9) % 1; c.beginPath(); c.arc(600 + rnd(i) * 180, 1300 + k * 150, 5 + rnd(i + 5) * 5, 0, 7); c.fill(); } }
}
/** Le mégot qui vole par la fenêtre et finit par terre, encore fumant. */
function megot(t, rev) {
  street(3300); const go = io(seg(t, 2.6, 4.6)); car(430 + go * 1100, 1430, 620, '#db2777', { roll: go * 30, beam: 1 });
  const k = seg(t, 1, 1.9), x = lerp(470, 790, k), y = k < 1 ? 1235 - 210 * Math.sin(k * Math.PI * 0.85) + 300 * k * k : 1560;
  if (k > 0) { at(x, y, rev ? 1.7 : 1.25, () => { c.fillStyle = '#fff'; rr(-10, -11, 62, 22, 6); c.fill(); c.fillStyle = '#f59e0b'; rr(-52, -11, 44, 22, 6); c.fill(); c.fillStyle = '#ef4444'; rr(46, -11, 13, 22, 6); c.fill(); }, k < 1 ? k * 14 : -0.12); }
  if (k >= 1) for (let i = 0; i < 5; i++) { const s = (t * 0.45 + i / 5) % 1; alpha((1 - s) * 0.6, () => { c.fillStyle = '#e2e8f0'; c.beginPath(); c.arc(870 + Math.sin(s * 8 + i) * 22, 1540 - s * 230, 10 + s * 28, 0, 7); c.fill(); }); }
  if (!rev && t > 1.2 && t < 2.7) bubble('Hop !', 430, 1190, seg(t, 1.2, 1.4)); if (rev) pigeon(300, 1590, 1.5, t);
}
/** Une étape de la place volée : le visage du conducteur sur un fond de couleur. */
function stade(t, a, b, n, nom, lignes, fond, o) {
  const u = t - a; c.fillStyle = fond; c.fillRect(0, 0, W, H); c.fillStyle = 'rgb(255 255 255 / 9%)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(540, 1230, 190 + i * 130 + ((u * 60) % 130), 0, 7); c.lineWidth = 26; c.strokeStyle = 'rgb(255 255 255 / 7%)'; c.stroke(); }
  pill(`ÉTAPE ${n}`, W / 2, 215, seg(u, 0, 0.3), { bg: '#fff', color: INK, size: 54 }); caption([nom], 385, t, a + 0.1, b, { size: 140, color: GOLD }); caption(lignes, 590, t, a + 0.5, b, { size: 84 });
  const sh = o.rage ? Math.sin(t * 60) * 9 : 0; c.save(); c.translate(540 + sh, 1650); c.scale(1.7, 1.7); c.translate(-540, -1404); attable(540, { habit: '#2563eb', cheveux: '#3f2a1d', t, ...o }); if (o.pleure) { c.fillStyle = '#7dd3fc'; for (const d of [-32, 32]) for (let i = 0; i < 2; i++) { const k = (t * 0.8 + i / 2) % 1; c.beginPath(); c.ellipse(540 + d, 1112 + k * 120, 8, 13, 0, 0, 7); c.fill(); } } c.restore();
  c.strokeStyle = '#0b1220'; c.lineWidth = 46; c.beginPath(); c.arc(540, 1900, 330, Math.PI * 1.04, Math.PI * 1.96); c.stroke(); c.fillStyle = '#0b1220'; c.fillRect(0, 1830, W, 90);
}
/** Bandes noires de cinéma. */
function cinema(k = 1) { c.fillStyle = '#000'; c.fillRect(0, 0, W, 250 * k); c.fillRect(0, H - 250 * k, W, 250 * k); }
/** La couronne du roi. */
function couronne(x, y, s) { at(x, y, s, () => { c.fillStyle = '#facc15'; c.beginPath(); c.moveTo(-150, 90); c.lineTo(-170, -70); c.lineTo(-80, 10); c.lineTo(0, -120); c.lineTo(80, 10); c.lineTo(170, -70); c.lineTo(150, 90); c.fill(); c.fillStyle = '#eab308'; rr(-150, 70, 300, 44, 12); c.fill(); for (const [dx, dy, col] of [[-170, -80, '#ef4444'], [0, -130, '#38bdf8'], [170, -80, '#22c55e']]) { c.fillStyle = col; c.beginPath(); c.arc(dx, dy, 22, 0, 7); c.fill(); } }); }

Object.assign(VIDEOS, {
  // question (article R412-6) : manger n'est pas interdit en soi, mais il faut pouvoir manœuvrer tout de suite
  sandwich: question({ q: ['Un sandwich', 'en conduisant :', 'ça peut coûter ?'], ch: ['RIEN', '35 €'], good: 1, rep: '35 €', why: ['Si ça te gêne pour conduire.', 'Aucun point en moins.'], pont: ['Mange plutôt', 'une fois garé.'], scene: sandwich, sky: 'jour', fin: 'Ton pire repas en voiture ?' }),

  // question (Code pénal, article R634-2) : jeter un déchet sur la voie publique
  megot: question({ tag: 'LE SAVAIS-TU ?', q: ['Un mégot jeté', 'par la fenêtre :', 'quelle amende ?'], ch: ['35 €', '68 €', '135 €'], good: 2, rep: '135 €', why: ['Comme tout déchet', 'jeté dans la rue.'], pont: ['Dans la rue, laisse', 'plutôt une place.'], scene: megot, sky: 'soir', fin: 'Tu avais trouvé ?' }),

  // humour : les cinq étapes quand on te prend ta place
  etapes: { dur: 27.4, sky: 'jour', draw(t) {
    if (t < 3.8) { street(5200); parked([[150, COLORS[1]], [930, COLORS[2]]]); const k = io(seg(t, 0.2, 1.7)); car(lerp(-300, 540, k), lerp(1500, 1326, io(seg(t, 1.1, 1.7))), 330, '#facc15', { roll: k * 40 }); car(lerp(-500, 300, out(seg(t, 0.8, 2.2))), 1590, 440, RED, { beam: 1, roll: t * 6 }); if (t > 2) bubble('Hé !', 360, 1390, seg(t, 2, 2.2)); caption(['On vient de prendre', 'ta place.', 'Les 5 étapes.'], 330, t, 0.1, 3.8, { size: 92 }); }
    else if (t < 6.6) stade(t, 3.8, 6.6, 1, 'Le déni', ['« Il va repartir. »'], '#0f766e', { mood: 1, look: 0.6 });
    else if (t < 9.4) stade(t, 6.6, 9.4, 2, 'La colère', ['« Mais c\'est MA place ! »'], '#b91c1c', { mood: -1, rage: 1 });
    else if (t < 13) stade(t, 9.4, 13, 3, 'La négociation', ['« Si j\'en trouve une,', 'je me mets au sport. »'], '#6d28d9', { mood: 0, look: Math.sin(t * 3) });
    else if (t < 15.8) stade(t, 13, 15.8, 4, 'La tristesse', ['« Je vais dormir ici. »'], '#1e3a8a', { mood: -2, pleure: 1 });
    else if (t < 19) { stade(t, 15.8, 19, 5, 'La solution', ['Quelqu\'un te prévient', 'quand il part.'], '#15803d', { mood: 1 }); }
    else if (t < 22.4) principe(t, 19, 22.4);
    fin(t, 22.3, ['Tu en es à', 'quelle étape ?']); [3.8, 6.6, 9.4, 13, 15.8, 19].forEach((a) => wipe(t, a));
  } },

  // humour : la bande-annonce d'un film de parking
  film: { dur: 26.2, sky: 'nuit', draw(t) {
    if (t < 4) { const cam = 180 * t; street(cam); row(cam); pluie(t); cinema(out(seg(t, 0, 0.6))); caption(['Dans une ville', 'où toutes les places', 'sont prises…'], 430, t, 0.4, 4, { size: 92 }); }
    else if (t < 7.2) { const cam = 760 * (t - 4); street(cam); row(cam); car(500, 1560, 560, RED, { roll: cam / 30, beam: 1 }); pluie(t); cinema(); caption(['Un conducteur', 'va tout tenter.'], 430, t, 4.2, 7.2, { size: 100 }); }
    else if (t < 10.4) { const u = t - 7.2; street(900); parked([[150, COLORS[1]], [930, COLORS[3]]]); scooter(540, 1326, 1.35); car(lerp(-200, 420, out(seg(u, 0, 1.1))), 1570, 520, RED, { beam: 1, roll: u * 5 }); cinema(); caption(['Une place !', 'Ah non, un scooter.'], 430, t, 7.4, 10.4, { size: 98 }); }
    else if (t < 14) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); const k = seg(t, 10.5, 14); at(W / 2, 880, lerp(0.92, 1.06, k), () => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#f59e0b'; c.shadowBlur = 70; c.fillStyle = GOLD; c.font = `900 168px ${F}`; alpha(seg(t, 10.6, 11.1), () => { c.fillText('LA DERNIÈRE', 0, -100, 960); c.fillText('PLACE', 0, 90); }); }); alpha(seg(t, 12.3, 12.7), () => { c.fillStyle = '#cbd5e1'; c.textAlign = 'center'; c.font = `600 58px ${F}`; c.fillText('Bientôt près de chez toi.', W / 2, 1230); c.fillText('Enfin, peut-être.', W / 2, 1310); }); }
    else if (t < 17.4) principe(t, 14, 17.4);
    else { swap(t - 17.5); cinema(1 - seg(t, 17.4, 18)); caption(['Et là, le film', 'finit bien.'], 400, t, 17.7, 21, { size: 104 }); fin(t, 20.9, 'Tu donnes quelle note ?'); }
    [4, 7.2, 10.4, 14, 17.4].forEach((a) => wipe(t, a));
  } },

  // jeu : une charade, « pars » + « king »
  charade: { dur: 26.6, draw(t) {
    if (t < 17.4) {
      rayons(t);
      if (t < 4.6) { pill('MON PREMIER', W / 2, 215, seg(t, 0, 0.3), { bg: GOLD, color: INK, size: 60 }); caption(['Tu le dis', 'quand tu t\'en vas :', '« Je… »'], 390, t, 0.3, 4.6, { size: 100 }); const g = io(seg(t, 2, 4)); car(540 + g * 900, 1560, 480, RED, { roll: g * 40, beam: 1 }); person(200, 1570, 1.3, Math.sin(t * 9) * 1.5, '#38bdf8'); }
      else if (t < 8.4) { pill('MON SECOND', W / 2, 215, seg(t, 4.6, 4.9), { bg: GOLD, color: INK, size: 60 }); caption(['C\'est un roi,', 'mais en anglais.'], 400, t, 4.8, 8.4, { size: 104 }); c.save(); c.translate(540, 1610); c.scale(1.6, 1.6); c.translate(-540, -1404); attable(540, { habit: '#b91c1c', cheveux: '#92400e', t }); c.restore(); couronne(540, 905 + 8 * Math.sin(t * 3), 0.85); }
      else if (t < 15) { pill('MON TOUT', W / 2, 215, seg(t, 8.4, 8.7), { bg: GOLD, color: INK, size: 60 }); caption(['On le cherche', 'tous les soirs.'], 400, t, 8.6, 15, { size: 108 }); mystere(540, 1580, 1, t); if (t > 11.7) { const r = 14.9 - t; at(860, 760, lerp(1.3, 1, seg((t - 11.9) % 1, 0, 0.3)), () => { c.fillStyle = '#0b0420'; c.beginPath(); c.arc(0, 0, 100, 0, 7); c.fill(); c.font = `900 120px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(String(Math.max(1, Math.min(3, Math.ceil(r)))), 0, 6); }); } }
      else { pill('« pars » + « king »', W / 2, 215, seg(t, 15, 15.3), { bg: '#fff', color: INK, size: 60 }); caption(['PARKING !'], 400, t, 15.1, 17.4, { size: 170, color: GOLD }); panneau(540, 1580, 1.1, { t, talk: t < 16.8 }); for (let j = 0; j < 60; j++) { const d = t - 15, a = rnd(j) * 6.3, v = 420 + rnd(j + 30) * 620; c.fillStyle = ['#f97316', '#22d3ee', '#a3e635', '#f472b6', '#facc15'][j % 5]; at(540 + Math.cos(a) * v * d, 960 + Math.sin(a) * v * d + 420 * d * d, 1, () => c.fillRect(-11, -6, 22, 12), d * 6 + j); } }
    } else if (t < 21) principe(t, 17.4, 21);
    fin(t, 20.9, ['Tu as trouvé', 'avant la fin ?']); [4.6, 8.4, 17.4].forEach((a) => wipe(t, a));
  } },
});
// ---------- lot 12 (3 janvier) : nos personnages ----------
/** Un garage ouvert (la maison de Bibi) et, devant, la voiture d'un inconnu. */
function devantGarage(t, { part = 0 } = {}) {
  street(300); c.fillStyle = '#fda4af'; c.fillRect(60, 760, 960, 560); c.fillStyle = '#9f1239'; c.beginPath(); c.moveTo(10, 770); c.lineTo(540, 560); c.lineTo(1070, 770); c.fill(); c.fillStyle = '#1e293b'; c.fillRect(190, 880, 700, 440); c.fillStyle = '#e2e8f0'; c.fillRect(190, 880, 700, 46);
}
const D70 = [['bibi', 0, 2.05, ['UNE VOITURE BLOQUE', 'MON GARAGE !']], ['bibi', 2.2, 3.5, ['Je vais la pousser !']], ['pave', 3.7, 4.95, ['Non, surtout pas.']], ['prune', 5.05, 6.8, ['Tu pousses, ou tu', 'appelles la police ?'], 9.2], ['prune', 9.2, 11, ['Tu appelles la', 'police municipale !']], ['prune', 11.2, 12.95, ['35 €, et parfois', 'la fourrière !']], ['pave', 13.2, 15.05, ['Il cherchait juste', 'une place.']], ['bibi', 15.2, 17, ['Il fallait prendre', 'Parkavoo !']]];
const D71 = [['prune', 0, 1.2, ['ET HOP,', 'UNE PRUNE !']], ['bibi', 1.35, 3.85, ['C\'est injuste !', 'Je suis arrêtée !']], ['bibi', 4, 5.45, ['J\'ai mis', 'les warnings !']], ['pave', 5.6, 7.2, ['Alors, permis', 'ou interdit ?'], 9.5], ['prune', 9.5, 12.1, ['Non ! 135 €,', 'et 3 points.']], ['pave', 12.3, 15.55, ['Au bord de la route,', 'la loi dit que', 'tu circules encore.']], ['pave', 15.7, 17.2, ['Trouve une', 'vraie place.']], ['bibi', 17.35, 18.85, ['Où je trouve', 'une place ?']]];
Object.assign(VIDEOS, {
  // Suite de « Devant ton propre garage » (n° 2)
  garage2: { dur: 22.4, sky: 'jour', draw(t) {
    const p = (q) => parle(D70, t, q);
    if (t < 17.1) {
      if (t < 2.15) secoue(t, 0, () => { devantGarage(t); bibi(540, 1560, lerp(2.15, 1.9, out(seg(t, 0, 0.5))), { t, talk: p('bibi'), choc: 1, mood: -1 }); });
      else if (t < 3.65) { devantGarage(t); const k = io(seg(t, 2.3, 3.5)); bibi(540, lerp(1310, 1400, k), lerp(0.85, 1, k), { t, talk: p('bibi'), mood: -1 }); car(540, 1640, 800, '#64748b'); }
      else if (t < 13.1) secoue(t, 3.7, () => {
        devantGarage(t); bibi(t < 5 ? 540 : lerp(540, 350, out(seg(t, 5, 5.3))), 1300, 0.8, { t, mood: t > 9.2 ? 1 : 0, look: t < 5 ? -0.6 : 0.8, choc: t < 4.4 }); const g = io(seg(t, 11.5, 13)); car(540 - g * 1300, 1560, 640, '#64748b', { roll: -g * 30, dir: -1 });
        if (g > 0) { trait([[540 - g * 1300 - 290, 1500], [540 - g * 1300 - 420, 1440]], 16, '#0b1220'); camion(540 - g * 1300 - 640, 1570, 1, { roll: g * 30, blink: Math.floor(t * 6) % 2 }); }
        pave(t < 5 ? 540 : 150, 1770, t < 5 ? 1.35 : 0.72, { t, talk: p('pave'), sort: seg(t, 3.65, 3.95), look: t < 5 ? 0 : 0.6 });
        if (t > 5) prune(lerp(1500, 620, out(seg(t, 5, 5.35))), 1770, 1.25, { t, talk: p('prune'), look: -0.3, pv: t > 11.2 ? '35 €' : '', bras: out(seg(t, 11.2, 11.5)) });
      });
      else if (t < 15.1) { devantGarage(t); bibi(790, 1560, 0.95, { t, look: -0.8 }); pave(330, 1700, 1.5, { t, talk: p('pave'), look: 0.3, mood: -1 }); }
      else { devantGarage(t); pave(170, 1740, 0.7, { t, look: 0.8, mood: 1 }); bibi(560, 1660, lerp(1.5, 1.75, seg(t, 15.1, 17)), { t, talk: p('bibi') }); }
      if (t > 5.1 && t < 11.1) choix(['POUSSER', 'POLICE'], 1, t, 5.5, 6.9, 9.15, 700); dialogue(D70, t, t > 5 && t < 11.1 ? 300 : 330);
    }
    fin(t, 17.1, ['On t\'a déjà bloqué', 'ton garage ?']);
  } },
  // Suite de « Le téléphone au feu rouge » (n° 4)
  feu2: { dur: 24, sky: 'soir', draw(t) {
    const p = (q) => parle(D71, t, q), w = Math.floor(t * 3) % 2, arret = (x, y, s, o) => bibi(x, y, s, { t, warn: w, tel: 1, talk: p('bibi'), ...o });
    if (t < 18.95) {
      if (t < 1.3) secoue(t, 0.05, () => { c.fillStyle = '#4c1d95'; c.fillRect(-200, -200, W + 400, H + 400); c.fillStyle = '#5b21b6'; for (let i = 0; i < 12; i++) { const r = (i * Math.PI) / 6 + t * 0.3; c.beginPath(); c.moveTo(385, 1250); c.arc(385, 1250, 2200, r, r + 0.26); c.fill(); } prune(385, 1740, lerp(2.2, 1.95, out(seg(t, 0, 0.35))), { t, talk: p('prune'), pv: '135 €', bras: 1, mood: 1 }); }, 1.6);
      else if (t < 5.5) secoue(t, 1.3, () => { street(900); arret(t < 3.95 ? 500 : 540, 1640, t < 3.95 ? 1.75 : 2, { mood: -1, choc: t < 2.2, look: 0 }); });
      else if (t < 12.2) secoue(t, 9.45, () => { street(900); arret(t < 9.4 ? 300 : 215, 1460, 0.9, { mood: t > 9.4 ? -1 : 0, look: 0.7 }); pave(t < 9.4 ? 680 : 150, 1770, t < 9.4 ? 1.35 : 0.72, { t, talk: p('pave'), sort: t < 9.4 ? seg(t, 5.5, 5.8) : 1, look: t < 9.4 ? 0 : 0.6 }); if (t > 9.4) prune(lerp(1500, 610, out(seg(t, 9.4, 9.7))), 1770, 1.3, { t, talk: p('prune'), pv: '135 €', bras: 1, look: -0.3 }); });
      else if (t < 17.25) { street(900); arret(830, 1480, 0.85, { look: -0.8, mood: -1 }); pave(410, 1740, lerp(1.55, 1.8, seg(t, 12.2, 17)), { t, talk: p('pave'), look: 0.2 }); }
      else { street(900); arret(540, 1640, 1.95, { mood: -1, tel: 0, warn: 0, look: Math.sin(t * 7) }); }
      if (t > 5.8 && t < 12.2) choix(['PERMIS', 'INTERDIT'], 1, t, 6, 7.25, 9.45, 740); dialogue(D71, t, 330);
      if (t > 1.5 && t < 5.5) pill('SUITE DU FEU ROUGE', W / 2, 1810, seg(t, 1.5, 1.8), { bg: 'rgb(15 23 42 / 80%)', color: '#fff', size: 38 });
    }
    fin(t, 18.9, ['Toi aussi, tu croyais', 'que c\'était permis ?']);
  } },
});
window.durs = Object.fromEntries(Object.entries(VIDEOS).map(([k, v]) => [k, v.dur]));
