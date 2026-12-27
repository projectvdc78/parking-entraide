// Alertes programmées, classement du quartier, « Retrouver ma voiture » et adresses favorites.
import { html, useEffect, useState } from '../../../vendor/htm-preact.js';
import { Btn, Section, Card, Banner, Tools } from '../components.js';
import { PlacePicker, FAV_ICONS, favPlace } from '../place-picker.js';
import { PushCard } from '../push-card.js';
import { ExternalNav } from '../navigation.js';
import { pushEnabledHere } from '../../services/push.js';
import { reverseAddress } from '../../services/geocode.js';
import { comfortChoice, DISTANCE_OPTIONS } from '../options.js';
import { distanceM } from '../../core/geo.js';
import { distanceText, minutesText, pluralize } from '../../core/format.js';
import { WantsFields, loadWants } from '../wants.js';
import { FounderBadge } from '../founder.js';

// ---------------------------------------------------------------------------
// Alertes
// ---------------------------------------------------------------------------

const EN = () => globalThis.__peLang === 'en';
const DAY_LETTERS_FR = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_LETTERS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAY_NAMES_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayNames = () => (EN() ? DAY_NAMES_EN : DAY_NAMES_FR);
/** 1er, 2e… / 1st, 2nd… */
const ordinal = (n) => (EN() ? `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}` : n === 1 ? '1er' : `${n}e`);
const RADII = [
  { value: 300, label: '300 m' },
  { value: 500, label: '500 m' },
  { value: 800, label: '800 m' },
];
const toTime = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const fromTime = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const hourText = (min) =>
  globalThis.__peLang === 'en' ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`;

/** « en semaine », « le week-end », « tous les jours », ou « lun., mer. » */
export function daysText(days) {
  const k = [...days].sort().join('');
  if (k === '0123456') return 'tous les jours';
  if (k === '01234') return 'en semaine';
  if (k === '56') return 'le week-end';
  if (days.length === 1) return `le ${dayNames()[days[0]]}`;
  return days.map((d) => `${dayNames()[d].slice(0, 3)}${EN() ? '' : '.'}`).join(', ');
}

export function watchSummary(w) {
  const hours = w.fromMin === w.toMin ? 'toute la journée' : `de ${hourText(w.fromMin)} à ${hourText(w.toMin)}`;
  return `${daysText(w.days)}, ${hours} · à moins de ${distanceText(w.radiusM)}${w.wants?.freeOnly ? ' · gratuites seulement' : ''}`;
}

const localTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  } catch {
    return 'Europe/Paris';
  }
};

/** Créer (ou modifier) une alerte : où, quels jours, à quelle heure. */
export function AlertForm({ ctx }) {
  const { view, ui, setUi, go } = ctx;
  const home = (view.me.favorites || []).find((f) => f.icon === 'home');
  const draft = ui.draft?.alert
    ? ui.draft
    : { alert: true, id: null, place: home ? favPlace(home) : null, radiusM: 500, days: [0, 1, 2, 3, 4], from: '17:30', to: '19:00' };
  useEffect(() => {
    if (!ui.draft?.alert) setUi({ draft });
  }, []);
  const set = (patch) => setUi((u) => ({ draft: { ...(u.draft?.alert ? u.draft : draft), ...patch } }));
  const toggleDay = (d) => set({ days: draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() });
  const fromMin = fromTime(draft.from);
  const toMin = fromTime(draft.to);
  const wants = draft.wants || loadWants(view.me.id);
  const ok = draft.place && draft.days.length && fromMin != null && toMin != null;

  const save = async () => {
    const p = draft.place;
    // « Ma position » change avec vous : l'alerte garde l'adresse de l'endroit
    const label = p.kind === 'me' ? (await reverseAddress(p))?.title || 'Endroit choisi' : p.label || p.title;
    const r = await ctx.act('saveWatch', {
      id: draft.id || undefined,
      place: { lat: p.lat, lng: p.lng, label },
      radiusM: draft.radiusM,
      days: draft.days,
      fromMin,
      toMin,
      tz: localTz(),
      wants,
    });
    if (!r.ok) return;
    ctx.toast(draft.id ? 'Alerte modifiée.' : `Alerte créée : vous serez prévenu ${daysText(draft.days)}${fromMin === toMin ? '' : ` de ${hourText(fromMin)} à ${hourText(toMin)}`}.`, 'success', 6000);
    go('home');
  };

  return html`<div class="form">
    <${Section} title=${draft.id ? 'Modifier l’alerte' : 'Me prévenir quand une place se libère'}>
      <p class="muted small">Parkavoo vous envoie une notification dès qu'un conducteur annonce son départ (ou qu'une place libre est signalée) près de cet endroit, aux heures choisies.</p>
      <${PlacePicker}
        ctx=${ctx}
        label="Près de quel endroit ?"
        placeholder="Maison, travail, une adresse…"
        pickTitle="Endroit à surveiller"
        value=${draft.place}
        onChange=${(p) => set({ place: p })}
      />
    </${Section}>
    <${Section} title="Jusqu'à quelle distance ?">
      <div class="chips" role="radiogroup" aria-label="Distance" style="grid-template-columns:repeat(3,1fr)">
        ${RADII.map(
          (o) => html`<button type="button" role="radio" aria-checked=${draft.radiusM === o.value ? 'true' : 'false'} class=${`chip${draft.radiusM === o.value ? ' on' : ''}`} onClick=${() => set({ radiusM: o.value })}>
            <span class="chip-label">${o.label}</span>
          </button>`,
        )}
      </div>
    </${Section}>
    <${Section} title="Quels jours ?">
      <div class="days" role="group" aria-label="Jours">
        ${(EN() ? DAY_LETTERS_EN : DAY_LETTERS_FR).map(
          (l, d) => html`<button type="button" class=${`day${draft.days.includes(d) ? ' on' : ''}`} aria-pressed=${draft.days.includes(d) ? 'true' : 'false'} aria-label=${dayNames()[d]} onClick=${() => toggleDay(d)}>${l}</button>`,
        )}
      </div>
      <div class="row days-quick">
        <button type="button" class="link-btn" onClick=${() => set({ days: [0, 1, 2, 3, 4] })}>En semaine</button>
        <button type="button" class="link-btn" onClick=${() => set({ days: [5, 6] })}>Le week-end</button>
        <button type="button" class="link-btn" onClick=${() => set({ days: [0, 1, 2, 3, 4, 5, 6] })}>Tous les jours</button>
      </div>
    </${Section}>
    <${Section} title="À quelle heure ?">
      <div class="time-range">
        <label>De <input type="time" class="input" value=${draft.from} onInput=${(e) => set({ from: e.target.value })} /></label>
        <label>à <input type="time" class="input" value=${draft.to} onInput=${(e) => set({ to: e.target.value })} /></label>
      </div>
      ${fromMin != null && toMin != null && toMin < fromMin ? html`<p class="muted small">L'alerte continue après minuit, jusqu'à ${hourText(toMin)}.</p>` : null}
    </${Section}>
    <${Section} title="Quelles places ?">
      <${WantsFields} value=${wants} onChange=${(w) => set({ wants: w })} note="Ces choix sont enregistrés avec l'alerte, jusqu'à ce que vous la supprimiez." />
    </${Section}>
    ${pushEnabledHere()
      ? null
      : html`<${Banner} tone="info" icon="🔔">
          <b>Pour être prévenu appli fermée, activez les notifications.</b>
          <${PushCard} ctx=${ctx} place="alert" />
        </${Banner}>`}
    <div class="sticky-actions">
      <${Btn} big kind="primary" disabled=${!ok} busy=${ctx.busy === 'saveWatch'} onClick=${save}>${draft.id ? 'Enregistrer' : 'Créer l’alerte'}</${Btn}>
      <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
    </div>
  </div>`;
}

/** Ouvrir le formulaire pour modifier une alerte existante. */
export function editWatchDraft(w) {
  return {
    alert: true,
    id: w.id,
    place: { kind: 'map', lat: w.place.lat, lng: w.place.lng, title: w.place.label, sub: '', label: w.place.label },
    radiusM: w.radiusM,
    wants: w.wants || undefined, // alerte d'avant ce choix : celui du téléphone
    days: [...w.days],
    from: toTime(w.fromMin),
    to: toTime(w.toMin),
  };
}

/** Liste des alertes (Mon profil). */
export function AlertsSection({ ctx, onNavigate }) {
  const watches = ctx.view.me.watches || [];
  const open = (draft) => {
    ctx.setUi({ overlay: null });
    ctx.go('alert-form', draft);
    onNavigate?.();
  };
  return html`<${Section} title="Mes alertes">
    ${watches.length
      ? html`<div class="list">
          ${watches.map(
            (w) => html`<div class="list-item alert-item" key=${w.id}>
              <span class="place-ico" aria-hidden="true">🔔</span>
              <span class="place-text">
                <b>${w.place.label}</b>
                <span class="li-sub">${watchSummary(w)}</span>
              </span>
              <label class="switch" title=${w.on ? 'Alerte active' : 'Alerte en pause'}>
                <input type="checkbox" checked=${w.on} aria-label=${`Alerte ${w.place.label} active`} onChange=${(e) => ctx.act('saveWatch', { id: w.id, on: e.target.checked })} />
              </label>
              <button type="button" class="icon-btn" aria-label=${`Modifier l'alerte ${w.place.label}`} onClick=${() => open(editWatchDraft(w))}>✎</button>
              <button type="button" class="icon-btn" aria-label=${`Supprimer l'alerte ${w.place.label}`} onClick=${() => ctx.act('deleteWatch', { id: w.id }, { okToast: 'Alerte supprimée.' })}>✕</button>
            </div>`,
          )}
        </div>`
      : html`<p class="muted small">Recevez une notification quand une place se libère près de chez vous ou de votre travail, aux heures où vous rentrez.</p>`}
    ${watches.length < 5 ? html`<${Btn} kind="ghost" onClick=${() => open(null)}>+ Nouvelle alerte</${Btn}>` : null}
  </${Section}>`;
}

const DISMISS_KEY = 'pe-watch-dismissed';

/** Dernière alerte « une place se libère près de… » pas encore refermée. */
export function watchPending(view) {
  const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
  return [...(view.inbox || [])].reverse().find((n) => n.kind === 'watch' && n.data?.dest && n.id > dismissed && view.now - n.at < 15 * 60000) || null;
}

/** Accueil : « Une place se libère près de Maison » avec un bouton pour lancer la recherche. */
export function WatchBanner({ ctx, onClose }) {
  const { view } = ctx;
  const hit = watchPending(view);
  if (!hit) return null;
  const close = () => (localStorage.setItem(DISMISS_KEY, String(hit.id)), onClose?.());
  const search = () => {
    const v = view.vehicles.find((x) => x.id === view.me.defaultVehicleId) || view.vehicles[0];
    if (!v) return;
    const maxDistM = (DISTANCE_OPTIONS.find((o) => o.value >= hit.data.radiusM) || DISTANCE_OPTIONS[DISTANCE_OPTIONS.length - 1]).value;
    const d = hit.data.dest;
    const wants = view.me.watches?.find((w) => w.id === hit.data.watchId)?.wants || undefined; // mêmes places que l'alerte
    localStorage.setItem(DISMISS_KEY, String(hit.id));
    ctx.go('search-form', { dest: { kind: 'map', lat: d.lat, lng: d.lng, title: d.label, sub: '', label: d.label }, maxDistM, wants, vehicleId: v.id, comfort: comfortChoice(v.comfort) });
  };
  return html`<${Banner} tone="info" icon="🔔">
    <b>${hit.text}</b>
    <div class="row">
      <${Btn} kind="search" onClick=${search}>Chercher une place là-bas</${Btn}>
      <${Btn} kind="ghost" onClick=${close}>Fermer</${Btn}>
    </div>
  </${Banner}>`;
}

// ---------------------------------------------------------------------------
// Retrouver ma voiture
// ---------------------------------------------------------------------------

export const BESIDE_M = 25; // plus près : pas besoin de guidage

/** Voiture garée : la retrouver à pied, dire l'espace autour, ou indiquer qu'on est reparti. */
export function ParkingTools({ ctx, onSpace }) {
  const pk = ctx.view.parking;
  const d = ctx.pos ? distanceM(ctx.pos, pk) : null;
  return html`<${Tools}
      items=${[
        d != null && d >= BESIDE_M && { icon: '🚶', label: `Retrouver ma voiture · ${distanceText(d)}`, onClick: () => (ctx.setUi({ walk: true }), ctx.panelTop()) },
        { icon: '📏', label: pk.quality ? 'Modifier l’espace' : 'Qualifier ma place', onClick: onSpace },
        { icon: '✕', label: 'Je ne suis plus garé', onClick: () => ctx.act('clearParking') },
      ]}
    />`;
}

/** Guidage à pied jusqu'à la voiture : la consigne est sur la carte, le reste tient en deux boutons. */
export function WalkToCar({ ctx }) {
  const { nav, setUi } = ctx;
  if (!ctx.ui.walk || nav?.target.kind !== 'car') return null;
  const stop = () => setUi({ walk: false });
  return html`<div class="walk-card">
    <p class="q-title">🚶 Retrouver ma voiture</p>
    ${nav.arrived
      ? html`<${Btn} big kind="primary" onClick=${stop}>J'ai retrouvé ma voiture</${Btn}>`
      : html`${nav.progress
            ? html`<p class="muted small">À pied : ${distanceText(nav.progress.remainingM)}, environ ${minutesText(Math.max(1, Math.round(nav.progress.remainingS / 60)))}.</p>`
            : null}
          <div class="row"><${ExternalNav} target=${nav.target} mode="foot" /><${Btn} kind="ghost" onClick=${stop}>Arrêter le guidage</${Btn}></div>`}
  </div>`;
}

// ---------------------------------------------------------------------------
// Classement du quartier
// ---------------------------------------------------------------------------

const MEDALS = ['🥇', '🥈', '🥉'];

function helpText(r) {
  const parts = [];
  if (r.gives) parts.push(pluralize(r.gives, 'place donnée', 'places données'));
  if (r.reports) parts.push(pluralize(r.reports, 'signalement utile', 'signalements utiles'));
  return parts.join(' · ') || 'Pas encore de place donnée';
}

export function Leaderboard({ ctx }) {
  const { view, go } = ctx;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [n, setN] = useState(0);
  const center = ctx.pos || view.parking || (view.me.favorites || []).find((f) => f.icon === 'home') || null;
  const hasCenter = !!center;
  useEffect(() => {
    if (!hasCenter) return;
    let on = true;
    ctx.backend
      .call('leaderboard', { lat: center.lat, lng: center.lng })
      .then((r) => on && (r.error ? setError(r.error.message) : (setData(r.result), setError(null))))
      .catch((e) => on && setError(e.message || 'Classement indisponible.'));
    return () => {
      on = false;
    };
  }, [hasCenter, n]);
  const setHidden = async (hidden) => {
    setData((d) => d && { ...d, me: { ...d.me, hidden } }); // la case change tout de suite
    const r = await ctx.act('updateProfile', { settings: { leaderboard: !hidden } });
    setN((x) => x + 1);
    if (r.ok) ctx.toast(hidden ? 'Vous n’apparaissez plus dans le classement.' : 'Vous apparaissez dans le classement.', 'success');
  };

  let body;
  if (!hasCenter) body = html`<p class="muted">Activez la localisation pour voir qui aide le plus autour de vous.</p>`;
  else if (error) body = html`<p class="muted">${error}</p>`;
  else if (!data) body = html`<p class="muted">Chargement du classement…</p>`;
  else if (!data.top.length)
    body = html`<div class="empty">
      <p><b>Personne n'a encore donné de place ici ces ${data.days} derniers jours.</b></p>
      <p class="muted small">Soyez le premier : annoncez votre départ quand vous reprenez votre voiture, ou signalez une place libre.</p>
    </div>`;
  else
    body = html`<ol class="board">
      ${data.top.map(
        (r) => html`<li class=${`board-row${r.me ? ' me' : ''}`} key=${`${r.rank}-${r.pseudo}`}>
          <span class="board-rank" aria-label=${ordinal(r.rank)}>${MEDALS[r.rank - 1] || r.rank}</span>
          <span class="board-name"><b>${r.pseudo}${r.me ? ' (vous)' : ''}</b> <${FounderBadge} n=${r.founder} /><span class="li-sub">${helpText(r)}</span></span>
        </li>`,
      )}
    </ol>
    ${data.me.rank && data.me.rank > data.top[data.top.length - 1].rank ? html`<p class="board-mine">Vous êtes <b>${ordinal(data.me.rank)}</b> sur ${data.total} · ${helpText(data.me)}</p>` : null}`;

  return html`<div class="form">
    <${Section} title="🏆 Classement du quartier">
      <p class="muted small">Les conducteurs qui ont le plus aidé à moins de ${data ? data.radiusM / 1000 : 3} km de vous, ces ${data ? data.days : 30} derniers jours. Une place compte quand elle a été transmise (avec points), un signalement quand quelqu'un l'a trouvé utile.</p>
      ${body}
    </${Section}>
    ${data
      ? html`<${Section} title="Ma participation">
          ${data.me.gives || data.me.reports ? html`<p>${helpText(data.me)} ces ${data.days} derniers jours. Merci !</p>` : null}
          <label class="check">
            <input type="checkbox" checked=${!data.me.hidden} onChange=${(e) => setHidden(!e.target.checked)} />
            <span>Apparaître dans le classement (avec mon pseudonyme)</span>
          </label>
          ${data.me.hidden ? html`<p class="muted small">Vous n'apparaissez pas dans le classement : seul vous voyez votre participation.</p>` : null}
        </${Section}>`
      : null}
    <div class="sticky-actions">
      <${Btn} kind="ghost" onClick=${() => go('home')}>Retour</${Btn}>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Adresses favorites (Mon profil)
// ---------------------------------------------------------------------------

export function FavoritesSection({ ctx }) {
  const favs = ctx.view.me.favorites || [];
  return html`<${Section} title="Mes adresses">
    ${favs.length
      ? html`<div class="list">
          ${favs.map(
            (f) => html`<div class="list-item" key=${f.id}>
              <span class="place-ico" aria-hidden="true">${FAV_ICONS[f.icon] || '⭐'}</span>
              <span class="place-text"><b>${f.name}</b><span class="li-sub">${[f.title, f.sub].filter(Boolean).join(', ') || 'Point sur la carte'}</span></span>
              <button type="button" class="icon-btn" aria-label=${`Supprimer ${f.name}`} onClick=${() => ctx.act('deleteFavorite', { id: f.id }, { okToast: 'Adresse supprimée.' })}>✕</button>
            </div>`,
          )}
        </div>`
      : null}
    <p class="muted small">${favs.length ? 'Elles apparaissent en un appui quand vous cherchez une place. ' : ''}Pour en ajouter une, choisissez un endroit dans une recherche puis touchez « ☆ Enregistrer cette adresse ».</p>
  </${Section}>`;
}

// ---------------------------------------------------------------------------
// Donner son avis (idées, problèmes)
// ---------------------------------------------------------------------------

const FEEDBACK_OPTIONS = [
  { value: 'idea', label: '💡 Idée' },
  { value: 'bug', label: '🐞 Problème' },
  { value: 'other', label: '💬 Autre' },
];

export function Feedback({ ctx }) {
  const { go } = ctx;
  const [kind, setKind] = useState('idea');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState(false);
  if (sent) {
    return html`<div class="form">
      <${Section} title="Merci !">
        <p>Votre message est bien arrivé. Nous lisons tous les messages : c'est grâce à eux que Parkavoo s'améliore.</p>
        ${contact.trim() ? html`<p class="muted small">Nous vous répondrons si besoin à ${contact.trim()}.</p>` : null}
      </${Section}>
      <div class="sticky-actions"><${Btn} big kind="primary" onClick=${() => go('home')}>Retour à l'accueil</${Btn}></div>
    </div>`;
  }
  const send = async () => {
    const standalone = navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
    const r = await ctx.act('sendFeedback', { kind, message, contact: contact.trim(), context: standalone ? 'appli installée' : 'navigateur' });
    if (r.ok) setSent(true);
  };
  return html`<div class="form">
    <${Section} title="Donner mon avis">
      <p class="muted small">Une idée, un problème, quelque chose de pas clair ? Dites-le-nous : chaque message est lu par l'équipe Parkavoo.</p>
      <div class="chips" role="radiogroup" aria-label="Type de message" style="grid-template-columns:repeat(3,1fr)">
        ${FEEDBACK_OPTIONS.map(
          (o) => html`<button type="button" role="radio" aria-checked=${kind === o.value ? 'true' : 'false'} class=${`chip${kind === o.value ? ' on' : ''}`} onClick=${() => setKind(o.value)}>
            <span class="chip-label">${o.label}</span>
          </button>`,
        )}
      </div>
      <textarea
        class="input feedback-text"
        rows="6"
        maxlength="1000"
        aria-label="Votre message"
        placeholder=${kind === 'bug' ? 'Que s’est-il passé ? Sur quel écran ?' : kind === 'idea' ? 'Votre idée pour améliorer Parkavoo…' : 'Votre message…'}
        value=${message}
        onInput=${(e) => setMessage(e.target.value)}
      ></textarea>
      <p class="muted tiny right">${message.length} / 1000</p>
      <label class="field-label" for="fb-mail">E-mail pour vous répondre (facultatif)</label>
      <input id="fb-mail" class="input" type="email" inputmode="email" autocomplete="email" maxlength="160" placeholder="vous@exemple.fr" value=${contact} onInput=${(e) => setContact(e.target.value)} />
      <p class="muted tiny">Votre pseudonyme est joint au message. N'y mettez pas d'informations sensibles.</p>
    </${Section}>
    <div class="sticky-actions">
      <${Btn} big kind="primary" disabled=${message.trim().length < 5} busy=${ctx.busy === 'sendFeedback'} onClick=${send}>Envoyer</${Btn}>
      <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
    </div>
  </div>`;
}
