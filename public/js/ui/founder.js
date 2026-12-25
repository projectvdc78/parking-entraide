// Membres fondateurs : les 10 000 premiers inscrits ont un numéro à eux, leur voiture en doré sur la
// carte, et une carte à envoyer à leurs amis. Ni points ni priorité : tout le monde reste traité pareil.
import { html, useEffect, useRef, useState } from '../../vendor/htm-preact.js';
import { Btn, Modal, Section } from './components.js';
import { inviteLink } from '../services/invite.js';
import { t } from '../services/i18n-dom.js';
import CONFIG from '../../config.js';

const SEEN_KEY = 'pe-founder-seen';
const W = 1080;
const H = 680;
const NAVY = '#0f172a';
const BLUE = '#3b82f6';
const BLACK = '#0b1220';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INFINITY = 'M50 25C40 10 32 5 23 5a20 20 0 0 0 0 40c9 0 17-5 27-20S68 5 77 5a20 20 0 0 1 0 40c-9 0-17-5-27-20z';
// L'infini du logo, tracé en une seule boucle : l'épaisseur des lettres, avec un fin pointillé de route.
const ROAD = 'M77 5a20 20 0 0 1 0 40c-9 0-17-5-27-20S32 5 23 5a20 20 0 0 0 0 40c9 0 17-5 27-20S68 5 77 5z';

/** « ∞ Fondateur n° 128 », à côté du pseudonyme. */
export function FounderBadge({ n }) {
  if (!n) return null;
  return html`<span class="founder-badge">${`∞ Fondateur n° ${n}`}</span>`;
}

/** Dessine la carte dorée : la même image à l'écran et dans le message envoyé. */
function drawCard(canvas, { n, pseudo }) {
  const c = canvas.getContext('2d');
  const text = (s, x, y, size, { weight = 800, align = 'left', max } = {}) => {
    c.font = `${weight} ${size}px ${FONT}`;
    while (max && c.measureText(s).width > max && size > 18) c.font = `${weight} ${--size}px ${FONT}`;
    c.textAlign = align;
    c.fillText(s, x, y);
    return c.measureText(s).width;
  };
  const infinity = (x, y, width, color) => {
    c.save();
    c.translate(x, y);
    c.scale(width / 100, width / 100);
    c.lineWidth = 12;
    c.lineJoin = 'round';
    c.strokeStyle = color;
    c.stroke(new Path2D(INFINITY));
    c.restore();
  };
  const road = (x, y, width) => {
    c.save();
    c.translate(x, y);
    c.scale(width / 100, width / 100);
    c.strokeStyle = BLACK;
    c.lineWidth = 14.5;
    c.stroke(new Path2D(ROAD));
    c.strokeStyle = BLUE;
    c.lineWidth = 1.9;
    c.setLineDash([5.52, 4.33]);
    c.lineDashOffset = -2.17;
    c.stroke(new Path2D(ROAD));
    c.restore();
  };
  const gold = c.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, '#fef3c7');
  gold.addColorStop(0.45, '#fcd34d');
  gold.addColorStop(1, '#f59e0b');
  c.fillStyle = gold;
  c.fillRect(0, 0, W, H);
  infinity(470, 150, 720, 'rgb(255 255 255 / 30%)'); // en filigrane

  // le logo : tout le mot sur un panneau bleu, « P » blanc et le reste en noir
  const x = 64;
  const em = 84;
  const left = x + em * 0.25;
  c.font = `800 ${em}px ${FONT}`;
  const p = c.measureText('P').width;
  const loop = left + p + c.measureText('arkav').width + 5;
  c.fillStyle = BLUE;
  c.beginPath();
  c.roundRect(x, 132 - em * 1.02, loop + em * 1.29 - x, em * 1.37, em * 0.24);
  c.fill();
  c.fillStyle = '#fff';
  text('P', left, 132, em);
  c.fillStyle = BLACK;
  text('arkav', left + p, 132, em);
  road(loop, 132 - em * 0.27 - em * 0.257, em * 1.027);

  c.fillStyle = NAVY;
  text(t('MEMBRE FONDATEUR'), x, 296, 46, { max: W - 2 * x });
  text(t(`N° ${n}`), x - 6, 488, 200, { weight: 900, max: W - 2 * x });
  text(pseudo, x, 612, 44, { max: 440 });
  text(t('parmi les 10 000 premiers'), W - x, 612, 36, { weight: 600, align: 'right', max: 480 });
}

/** Menu de partage du téléphone (image + message) ; sinon l'image est enregistrée et le message copié. */
async function shareCard({ blob, n, code }) {
  const url = code ? inviteLink(code) : CONFIG.siteUrl || CONFIG.publicUrl;
  const text = `${t(`Je suis membre fondateur n° ${n} de Parkavoo, l'appli gratuite pour se passer les places de stationnement. Prends ton numéro : il n'y en a que 10 000 !`)}\n${url}`;
  const file = blob && new File([blob], `parkavoo-${n}.png`, { type: 'image/png' });
  if (navigator.share) {
    try {
      await navigator.share(file && navigator.canShare?.({ files: [file] }) ? { files: [file], text } : { text });
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
    }
  }
  if (blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `parkavoo-${n}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return blob ? 'saved' : 'failed';
  }
}

function FounderTicket({ ctx }) {
  const { founder: n, pseudo, referral } = ctx.view.me;
  const canvas = useRef(null);
  const blob = useRef(null); // prêt d'avance : le téléphone n'ouvre le partage que juste après l'appui
  useEffect(() => {
    drawCard(canvas.current, { n, pseudo });
    canvas.current.toBlob((b) => (blob.current = b), 'image/png');
  }, [n, pseudo]);
  const send = async () => {
    const r = await shareCard({ blob: blob.current, n, code: referral?.code });
    if (r === 'copied') ctx.toast('Image enregistrée et message copié : envoyez-les à vos amis.', 'success');
    else if (r === 'saved') ctx.toast('Image enregistrée : envoyez-la à vos amis.', 'success');
    else if (r === 'failed') ctx.toast('Le partage ne marche pas sur ce navigateur.', 'warn');
  };
  return html`<canvas ref=${canvas} class="founder-ticket" width=${W} height=${H} role="img" aria-label=${`Carte de membre fondateur n° ${n}`}></canvas>
    <${Btn} kind="primary" onClick=${send}>Envoyer ma carte à un ami</${Btn}>`;
}

export const founderWelcomePending = (me) => !!me?.founder && localStorage.getItem(SEEN_KEY) !== me.id;

/** Une seule fois, sur l'accueil : « Vous êtes membre fondateur ». */
export function FounderWelcome({ ctx, onClose }) {
  const me = ctx.view.me;
  const close = () => {
    localStorage.setItem(SEEN_KEY, me.id);
    onClose();
  };
  return html`<${Modal} onClose=${close}><div class="founder-card">
    <p class="q-title">Vous êtes membre fondateur !</p>
    <p>Merci de faire partie des 10 000 premiers. Ce numéro est à vous, et votre voiture est en doré sur la carte.</p>
    <${FounderTicket} ctx=${ctx} />
    <${Btn} kind="ghost" class="btn-wide" onClick=${close}>Continuer</${Btn}>
  </div></${Modal}>`;
}

/** Dans « Mon profil ». */
export function FounderSection({ ctx }) {
  const me = ctx.view.me;
  if (!me.founder) return null;
  return html`<${Section} title="Membre fondateur">
    <${FounderTicket} ctx=${ctx} />
    <p class="muted small">Votre numéro ne change jamais et ne sera donné à personne d'autre. Il disparaît si vous supprimez votre compte.</p>
    ${me.account === 'device' ? html`<p class="muted small">Votre profil n'est enregistré que sur ce téléphone : reliez-le à Google pour ne pas perdre votre numéro.</p>` : null}
  </${Section}>`;
}

/** Avant l'inscription : ce que reçoivent les premiers inscrits, avec le vrai prochain numéro. */
export function FounderPromo({ ctx }) {
  const [next, setNext] = useState(null);
  useEffect(() => {
    let on = true;
    ctx.backend.publicStats?.().then((s) => on && s && s.founders < s.foundersMax && setNext(s.founders + 1));
    return () => {
      on = false;
    };
  }, []);
  if (!next) return null; // tous les numéros sont donnés, ou serveur injoignable : rien à promettre
  return html`<div class="founder-promo">
    <b>Les 10 000 premiers inscrits deviennent membres fondateurs</b>
    <span>Un numéro rien qu'à vous et votre voiture en doré sur la carte. C'est gratuit.</span>
    <span class="founder-next">${`Prochain numéro : n° ${next}`}</span>
  </div>`;
}
