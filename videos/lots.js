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
window.durs = Object.fromEntries(Object.entries(VIDEOS).map(([k, v]) => [k, v.dur]));
