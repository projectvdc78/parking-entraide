// Application : état global, choix de l'écran, carte, notifications.
import { html, render, useEffect, useMemo, useRef, useState, useCallback } from '../../vendor/htm-preact.js';
import CONFIG from '../../config.js';
import { MapView } from './map.js';
import { Toasts, Modal, Btn } from './components.js';
import { distanceM, destinationPoint } from '../core/geo.js';
import { COLOR_SWATCH } from '../core/format.js';
import { busyMessage } from '../backend/remote.js';
import { DRIVE_M_PER_MIN, WALK_M_PER_MIN } from './options.js';
import { beep, vibrate, systemNotify, unlockAudio } from '../services/notify.js';
import { Onboarding } from './screens/onboarding.js';
import { TermsGate } from './terms.js';
import { Home } from './screens/home.js';
import { SearchForm, Searching, Proposal } from './screens/search.js';
import { GiveForm, Giving } from './screens/give.js';
import { Reservation } from './screens/reservation.js';
import { ReportForm } from './screens/report.js';
import { AlertForm, Leaderboard, Feedback } from './screens/extras.js';
import { Profile } from './screens/profile.js';
import { VehicleWizard } from './screens/vehicle.js';
import { readSession, writeSession } from './session-state.js';
import { refreshPush, onPushMessage } from '../services/push.js';
import { useRoute, NavBanner, VoiceButton } from './navigation.js';
import { unreadMessages } from './chat.js';
import { remainingLine, snapToRoute } from '../core/route.js';
import { speak, unlockSpeech, voiceEnabled } from '../services/voice.js';
import { keepScreenOn } from '../services/wake-lock.js';
import { pendingReferral, clearPendingReferral, installHelpRequested, clearInstallHelp } from '../services/invite.js';
import { InstallHelp } from './install.js';
import { founderWelcomePending } from './founder.js';
import { installLater } from '../services/install.js';
import { isStandalone } from '../services/install.js';
import { RateCard, FlagModal } from './trust.js';
import { reverseAddress } from '../services/geocode.js';
import { DonateLink } from './donate.js';
import { getLang } from '../services/i18n-dom.js';

const SOUND_KINDS = new Set(['proposal', 'request', 'late_prompt', 'arrived', 'reminder', 'late', 'reassigned', 'cant_park', 'ready', 'message', 'warning']);
const SCREEN_ONLY = new Set(['proposal', 'request', 'message']); // déjà affichés à l'écran : pas de bandeau

const SNAP_M = 25; // en voiture, à moins de 25 m du trajet : le repère est posé sur la route
const FREE_MS = 15000; // en guidage, carte déplacée à la main : elle revient sur vous après 15 s

/** Ma position telle que la carte la montre : sur la route et dans son sens pendant le guidage en voiture. */
function shownPosition(pos, nav) {
  if (!pos) return null;
  if (nav?.mode !== 'car' || nav.target.kind === 'preview' || !nav.progress || nav.progress.offRouteM > SNAP_M) return pos;
  const on = snapToRoute(nav.route, nav.progress);
  const gap = pos.heading == null || on.heading == null ? 0 : Math.abs(((pos.heading - on.heading + 540) % 360) - 180);
  // à contresens du trajet et en mouvement : on montre la vraie direction
  return { ...pos, lat: on.lat, lng: on.lng, heading: on.heading == null || (gap > 100 && pos.speed > 2) ? pos.heading : on.heading };
}

/** Zoom du suivi : plus près de l'arrivée, plus de détails. */
function followZoom(screen, nav, pos) {
  if (!nav) return 16;
  const left = nav.progress?.remainingM ?? 1000;
  if (left <= 150 || nav.arrived) return 18;
  return nav.mode === 'car' && pos.speed > 16 ? 16 : 17;
}

function pickScreen(view, ui, hasAccount = false) {
  // compte connu mais écran pas encore reçu du serveur : on patiente, sans repasser par l'inscription
  if (!view || !view.me) return hasAccount ? 'loading' : 'onboarding';
  // conditions d'utilisation pas encore acceptées (profil plus ancien, ou nouvelle version) :
  // demandé seulement quand rien n'est en cours
  if (view.me.terms && !view.me.terms.accepted && !view.reservation && !view.proposal && !view.giving && !view.search) return 'terms';
  if (!view.vehicles.length) return 'onboarding';
  if (view.reservation) return 'reservation';
  if (view.proposal) return 'proposal';
  if (view.giving) return 'giving';
  // créer une alerte sans arrêter la recherche (une proposition passe toujours devant)
  if (view.search) return ui.screen === 'alert-form' ? 'alert-form' : 'searching';
  return ui.screen || 'home';
}

/**
 * Destination du guidage : la place réservée (ou proposée, en aperçu), ou une place signalée
 * que l'on a choisi de rejoindre.
 */
function navTargetFor(screen, view, ui) {
  if (screen === 'reservation') {
    const r = view.reservation;
    return r.role === 'seeker' && !r.myConfirmed ? { lat: r.spot.lat, lng: r.spot.lng, kind: 'reservation' } : null;
  }
  if (screen === 'proposal') return { lat: view.proposal.spot.lat, lng: view.proposal.spot.lng, kind: 'preview' };
  // « Retrouver ma voiture » : itinéraire à pied jusqu'à la voiture garée
  if (screen === 'home' && ui.walk && view.parking) return { lat: view.parking.lat, lng: view.parking.lng, kind: 'car', goal: 'car', mode: 'foot' };
  if (screen === 'searching' && ui.nav) {
    const rep = (view.reports || []).find((x) => x.id === ui.nav.id);
    return rep ? { lat: rep.lat, lng: rep.lng, kind: 'report', id: rep.id } : null;
  }
  return null;
}

function mapSpec(screen, view, ui, pos, nav) {
  const L = [];
  const me = pos ? { lat: pos.lat, lng: pos.lng } : null;
  const reports = (view?.reports || []).map((r) => ({
    type: 'report',
    lat: r.lat,
    lng: r.lng,
    compatible: r.compatible,
    title: 'Place signalée – disponibilité non garantie',
  }));
  let fit = null;
  let size = 'medium';
  switch (screen) {
    case 'home': {
      if (view.parking) L.push({ type: 'parking', lat: view.parking.lat, lng: view.parking.lng, title: 'Ma voiture', gold: !!view.me.founder });
      if (nav?.target.kind === 'car') {
        fit = { key: `walk:${nav.route ? 1 : 0}`, points: [nav.target, me, ...bbox(nav.route)] };
        break;
      }
      L.push(...reports);
      const p = me || view.parking;
      fit = p ? { key: `home:${Math.round(p.lat * 500)}:${Math.round(p.lng * 500)}`, points: [p], zoom: 16 } : null;
      break;
    }
    case 'alert-form': {
      size = 'small';
      const d = ui.draft?.place;
      if (d) {
        L.push({ type: 'dest', lat: d.lat, lng: d.lng, title: d.label || 'Endroit surveillé' });
        L.push({ type: 'radius', lat: d.lat, lng: d.lng, radiusM: ui.draft.radiusM || 500 });
        fit = { key: `af:${d.lat}:${d.lng}:${ui.draft.radiusM}`, points: [destinationPoint(d, (ui.draft.radiusM || 500) * 1.2, 0), destinationPoint(d, (ui.draft.radiusM || 500) * 1.2, 180)] };
      }
      break;
    }
    case 'search-form': {
      size = 'small';
      const d = ui.draft?.dest;
      if (d) {
        L.push({ type: 'dest', lat: d.lat, lng: d.lng });
        L.push({ type: 'radius', lat: d.lat, lng: d.lng, radiusM: ui.draft.maxDistM || 400 });
      }
      fit = d ? { key: `sf:${d.lat}:${d.lng}:${ui.draft.maxDistM}`, points: [destinationPoint(d, ui.draft.maxDistM * 1.2, 0), destinationPoint(d, ui.draft.maxDistM * 1.2, 180)] } : null;
      break;
    }
    case 'searching':
    case 'proposal': {
      const s = view.search;
      L.push({ type: 'dest', lat: s.dest.lat, lng: s.dest.lng, title: s.dest.label || 'Destination' });
      L.push({ type: 'radius', lat: s.dest.lat, lng: s.dest.lng, radiusM: s.maxDistM });
      L.push({ type: 'radius', lat: s.dest.lat, lng: s.dest.lng, radiusM: s.extendedLimitM, dashed: true, color: '#64748b' });
      L.push(...reports);
      if (view.proposal) L.push({ type: 'spot', lat: view.proposal.spot.lat, lng: view.proposal.spot.lng, title: 'Place proposée' });
      if (nav?.target.kind === 'report') fit = { key: `navrep:${nav.target.id}:${nav.route ? 1 : 0}`, points: [nav.target, me, ...bbox(nav.route)] };
      else if (view.proposal) fit = { key: `prop:${view.proposal.offerId}:${nav?.route ? 1 : 0}`, points: [s.dest, view.proposal.spot, me, ...bbox(nav?.route)] };
      else fit = { key: `search:${s.id}`, points: [destinationPoint(s.dest, s.extendedLimitM, 0), destinationPoint(s.dest, s.extendedLimitM, 180), me] };
      break;
    }
    case 'give-form': {
      size = 'small';
      const c = view.parking || ui.draft?.car;
      if (c) L.push({ type: 'parking', lat: c.lat, lng: c.lng, title: 'Ma voiture', gold: !!view.me.founder });
      if (c) fit = { key: `gf:${c.lat}:${c.lng}`, points: [c], zoom: 17 };
      break;
    }
    case 'giving': {
      const g = view.giving;
      L.push({ type: 'spot', lat: g.spot.lat, lng: g.spot.lng, title: 'Ma place' });
      L.push(...reports);
      fit = { key: `giving:${g.spotId}`, points: [g.spot], zoom: 16 };
      break;
    }
    case 'reservation': {
      const r = view.reservation;
      L.push({ type: 'spot', lat: r.spot.lat, lng: r.spot.lng, title: 'La place' });
      const o = r.other.position;
      if (o) {
        if (r.role === 'giver') L.push({ type: 'car', lat: o.lat, lng: o.lng, color: COLOR_SWATCH[r.other.vehicle?.color], title: r.other.vehicle?.label, gold: !!r.other.founder });
        else if (o.approx) L.push({ type: 'approx', lat: o.lat, lng: o.lng, radiusM: o.radiusM });
        else L.push({ type: 'walker', lat: o.lat, lng: o.lng, title: r.other.pseudo });
      }
      // recadrage quand l'autre conducteur (ou l'itinéraire) apparaît, puis à mesure qu'il approche
      const near = o ? Math.round(2 * Math.log2(Math.max(60, distanceM(r.spot, o)))) : 0;
      fit = { key: `res:${r.id}:${near}:${me ? 1 : 0}:${nav?.route ? 1 : 0}`, points: [r.spot, o, me, ...bbox(nav?.route)] };
      break;
    }
    case 'report-form': {
      size = 'small';
      const p = ui.draft?.place;
      if (p) L.push({ type: 'pick', lat: p.lat, lng: p.lng, title: 'Place signalée' });
      fit = p ? { key: `rf:${p.lat}:${p.lng}`, points: [p], zoom: 17 } : null;
      break;
    }
    default:
      size = 'hidden';
  }
  if (nav?.route) L.unshift({ type: 'route', points: remainingLine(nav.route, nav.progress), preview: nav.target.kind === 'preview' });
  if (!fit && me) fit = { key: `me:${screen}`, points: [me], zoom: 16 };
  return { layers: L, fit, size };
}

/** Coins de l'itinéraire, pour que la carte le montre en entier. */
function bbox(route) {
  if (!route) return [];
  let [s, w, n, e] = [90, 180, -90, -180];
  for (const [la, ln] of route.line) {
    s = Math.min(s, la);
    n = Math.max(n, la);
    w = Math.min(w, ln);
    e = Math.max(e, ln);
  }
  return [
    { lat: s, lng: w },
    { lat: n, lng: e },
  ];
}

const UI_KEY = 'pe-ui';

/** Compte connu, en attente du serveur (démarrage lent ou hors connexion). */
function Loading({ ctx }) {
  return html`<div class="loading-screen">
    <div class="spinner" aria-hidden="true"></div>
    <p><b>Connexion à votre compte…</b></p>
    <p class="muted small">${ctx.backend.online === false ? 'Pas de réseau pour l’instant : nouvel essai automatique.' : 'Un instant.'}</p>
    <${Btn} kind="ghost" onClick=${() => location.reload()}>Réessayer</${Btn}>
  </div>`;
}

export function App({ backend, position, modeInfo }) {
  const [view, setView] = useState(backend.lastView || null);
  const [ui, setUiState] = useState(() => ({ screen: 'home', draft: null, overlay: null, ...readSession(UI_KEY, {}), pick: null }));
  const [pos, setPos] = useState(position.get());
  const [posStatus, setPosStatus] = useState(position.status());
  const [toasts, setToasts] = useState([]);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(null);
  const [mapFull, setMapFull] = useState(false); // carte en plein écran
  const [installHelp, setInstallHelp] = useState(installHelpRequested); // lien « Installer » du site
  const seen = useRef(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const uiRef = useRef(ui);
  uiRef.current = ui;

  const setUi = useCallback((patch) => setUiState((u) => ({ ...u, ...(typeof patch === 'function' ? patch(u) : patch) })), []);
  const go = useCallback((screen, draft = null) => setUiState((u) => ({ ...u, screen, draft, pick: null })), []);

  const toast = useCallback((text, level = 'info', ms) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, text, level }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms || (level === 'alert' || level === 'warn' ? 9000 : 4000));
  }, []);

  // Notifications reçues du moteur
  const handleInbox = useCallback(
    (v) => {
      if (!v?.me) return;
      const key = `pe-seen-${backend.mode}-${v.me.id}`;
      if (seen.current == null) seen.current = Number(localStorage.getItem(key) || 0);
      const fresh = (v.inbox || []).filter((n) => n.id > seen.current);
      if (!fresh.length) return;
      const first = seen.current === 0;
      seen.current = Math.max(...fresh.map((n) => n.id));
      localStorage.setItem(key, String(seen.current));
      for (const n of fresh) {
        if (first && v.now - n.at > 30000) continue;
        const shown = SCREEN_ONLY.has(n.kind) && !(n.kind === 'message' && uiRef.current.overlay);
        if (!shown && n.kind !== 'transmitted') toast(n.text, n.level === 'alert' ? 'alert' : n.level);
        if (SOUND_KINDS.has(n.kind) || n.level === 'alert') {
          beep(n.level === 'success' ? 'success' : n.level === 'warn' ? 'warn' : 'alert');
          vibrate(n.level);
        }
        // en conduisant, on écoute le message au lieu de le lire
        if (n.kind === 'message' && v.reservation?.role === 'seeker' && voiceEnabled()) speak(n.text);
        systemNotify(n.text, n.id);
        if (n.kind === 'transmitted') setModal({ type: 'success', data: n.data || {}, text: n.text });
      }
    },
    [backend, toast],
  );

  // Messages envoyés par le serveur : dans la langue de l'appli, et à l'heure de ce téléphone
  const serverLang = view?.me?.settings?.lang || 'fr';
  const serverTz = view?.me?.settings?.tz || 'Europe/Paris';
  useEffect(() => {
    if (!view?.me) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || serverTz;
    if (serverLang !== getLang() || serverTz !== tz) backend.call('updateProfile', { settings: { lang: getLang(), tz } }).catch(() => {});
  }, [!!view?.me, serverLang]);

  useEffect(() => {
    const off = backend.onView((v) => {
      setView(v);
      handleInbox(v);
    });
    backend.onAuthLost = () => {
      setView(null);
      toast('Votre session a expiré. Créez un nouveau profil.', 'warn');
    };
    if (backend.lastView) {
      // réponse du serveur arrivée entre le premier affichage et cet abonnement : à afficher aussi
      // (sinon l'écran gardait les anciennes données jusqu'à l'actualisation suivante, 30 s plus tard)
      setView(backend.lastView);
      handleInbox(backend.lastView);
    }
    return off;
  }, [backend]);

  useEffect(
    () =>
      position.subscribe((p) => {
        setPos(p);
        setPosStatus(position.status());
      }),
    [position],
  );

  // Position transmise : seulement quand c'est utile (recherche, réservation, actions localisées)
  useEffect(() => {
    backend.positionProvider = () => position.forServer();
    backend.shouldSendPosition = (action) => {
      const v = viewRef.current;
      return !!(v && (v.search || v.reservation)) || ['startSearch', 'respondOffer', 'giverRespond', 'reportSpot', 'announceDeparture', 'setParking', 'cantPark', 'confirmTransmission'].includes(action);
    };
  }, [backend, position]);

  // Notifications push : abonnement renvoyé au serveur à l'ouverture ; actualisation immédiate
  // quand une notification arrive pendant que l'appli est ouverte
  const hasMe = !!view?.me;
  useEffect(() => {
    if (backend.mode !== 'online' || !hasMe) return;
    refreshPush(backend);
    const onVisible = () => document.visibilityState === 'visible' && refreshPush(backend);
    document.addEventListener('visibilitychange', onVisible);
    const off = onPushMessage(() => backend.sync().catch(() => {}));
    return () => (off(), document.removeEventListener('visibilitychange', onVisible));
  }, [backend, hasMe]);

  // GPS : demandé dès l'ouverture de l'appli (la carte et toutes les actions en ont besoin)
  useEffect(() => {
    position.ensure();
  }, [position]);

  const act = useCallback(
    async (action, payload = {}, { okToast } = {}) => {
      unlockAudio();
      unlockSpeech();
      setBusy(action);
      try {
        const r = await backend.call(action, payload);
        if (r.error) {
          toast(r.error.message, 'warn');
          return { ok: false, error: r.error };
        }
        if (okToast) toast(okToast, 'success');
        return { ok: true, result: r.result };
      } catch (e) {
        toast(e.message || 'Erreur', 'danger');
        return { ok: false, error: e };
      } finally {
        setBusy(null);
      }
    },
    [backend, toast],
  );

  // Parrainage : code reçu par lien, enregistré dès que le profil existe (une seule tentative)
  const refTried = useRef(false);
  const canApplyRef = !!view?.me?.referral?.canApply;
  useEffect(() => {
    const code = pendingReferral();
    if (!code || !view?.me || backend.mode !== 'online' || refTried.current) return;
    refTried.current = true;
    clearPendingReferral();
    if (!canApplyRef) return; // profil trop ancien, ou déjà parrainé
    act('useReferral', { code }).then((r) => {
      if (r.ok) toast(`Invitation de ${r.result?.sponsor || 'votre ami'} enregistrée : +${view.me.referral.welcomePoints} points après votre premier échange.`, 'success', 6000);
    });
  }, [hasMe, canApplyRef]);

  // Appli ouverte depuis l'écran d'accueil : comptée une fois dans les installations (chiffres du site)
  const installedKnown = !!view?.me?.installed;
  useEffect(() => {
    if (backend.mode === 'online' && hasMe && !installedKnown && isStandalone()) backend.call('markInstalled').catch(() => {});
  }, [backend, hasMe, installedKnown]);

  const screen = pickScreen(view, ui, backend.mode === 'online' && !!backend.token);

  // Guidage jusqu'à la place
  const navTarget = view?.me ? navTargetFor(screen, view, ui) : null;
  const nav = useRoute(navTarget, pos);
  useEffect(() => {
    if (ui.nav && screen !== 'searching') setUi({ nav: null });
    if (ui.walk && screen !== 'home') setUi({ walk: false });
  }, [screen]);
  // la discussion se ferme avec l'échange (terminé, annulé, ou remplacé par un autre)
  useEffect(() => setUi((u) => (u.chat ? { chat: false } : {})), [screen === 'reservation', view?.reservation?.id]);
  useEffect(() => {
    if (ui.walk && view?.me && !view.parking) setUi({ walk: false }); // voiture retirée entre-temps
  }, [!!view?.parking]);

  // Pilote automatique de la position simulée (en voiture : le long de l'itinéraire)
  const simPath = nav?.target.kind === 'reservation' ? nav.route?.line : null;
  useEffect(() => {
    const r = view?.reservation;
    if (position.mode !== 'sim' || !r || r.myConfirmed) return position.setTarget(null);
    if (r.role === 'seeker') position.setTarget({ lat: r.spot.lat, lng: r.spot.lng, mPerMin: DRIVE_M_PER_MIN, path: simPath || undefined });
    else position.setTarget({ lat: r.spot.lat, lng: r.spot.lng, mPerMin: WALK_M_PER_MIN * 1.6 });
  }, [view?.reservation?.id, view?.reservation?.myConfirmed, posStatus, simPath]);

  // Écran allumé pendant une réservation (GPS envoyé, guidage visible)
  const resActive = (!!view?.reservation && !view.reservation.myConfirmed) || (!!ui.walk && screen === 'home');
  useEffect(() => {
    keepScreenOn(resActive);
    return () => keepScreenOn(false);
  }, [resActive]);

  // Rafraîchissement de la page : on retrouve le même écran et le formulaire en cours
  useEffect(() => {
    const keep = ['search-form', 'give-form', 'report-form', 'alert-form', 'leaderboard'].includes(ui.screen);
    writeSession(UI_KEY, { screen: keep ? ui.screen : 'home', draft: keep ? ui.draft : null, overlay: ui.overlay, walk: !!ui.walk && ui.screen === 'home' });
  }, [ui.screen, ui.draft, ui.overlay, ui.walk]);
  const ctx = {
    view,
    ui,
    setUi,
    go,
    act,
    busy,
    pos,
    posStatus,
    nav,
    position,
    backend,
    config: CONFIG,
    modeInfo,
    now: () => backend.now(),
    toast,
    modal,
    setModal,
    openProfile: () => setUi({ overlay: 'profile' }),
    panelTop: () => panelRef.current?.scrollTo({ top: 0, behavior: 'smooth' }),
  };

  // Revenir à l'accueil quand une activité se termine
  const prevScreen = useRef(screen);
  useEffect(() => {
    // alerte créée pendant une recherche : le formulaire reste ouvert, même après une proposition refusée
    const toAlert = screen === 'alert-form' && ['searching', 'proposal'].includes(prevScreen.current);
    if (!toAlert && ['reservation', 'giving', 'searching', 'proposal'].includes(prevScreen.current) && screen !== prevScreen.current && !['reservation', 'giving', 'searching', 'proposal'].includes(screen)) {
      setUiState((u) => ({ ...u, screen: 'home', draft: null, pick: null }));
    }
    prevScreen.current = screen;
  }, [screen]);

  // Chaque nouvel écran commence en haut (sinon l'accueil s'ouvre à moitié défilé),
  // et la carte agrandie se referme pour ne rien cacher d'important (proposition, réservation…)
  const panelRef = useRef(null);
  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
    setUi((u) => (u.pick ? { pick: null } : {})); // choix sur la carte en cours : il cacherait la proposition reçue
    setMapFull(false);
  }, [screen]);
  useEffect(() => {
    if (modal || view?.giving?.request) setMapFull(false);
  }, [modal, view?.giving?.request?.offerId]);

  // message reçu : on referme la carte agrandie, qui le cacherait
  const unread = unreadMessages(view?.reservation?.chat).length;
  useEffect(() => {
    if (unread) setMapFull(false);
  }, [unread]);

  const spec = useMemo(
    () => (screen === 'onboarding' || screen === 'loading' ? { layers: [], size: 'hidden' } : mapSpec(screen, view, ui, pos, nav)),
    [screen, view, ui, pos, nav?.route, nav?.progress?.alongM, nav?.target?.kind],
  );
  const picking = !!ui.pick && spec.size !== 'hidden';
  const full = (mapFull || picking) && spec.size !== 'hidden';

  // Carte : 'auto' = elle me suit (guidage, accueil) ou montre l'essentiel ; 'overview' = tout le trajet ;
  // 'free' = déplacée à la main. En guidage, elle revient toute seule sur moi.
  const guiding = !!nav && nav.target.kind !== 'preview' && !picking;
  const [mapMode, setMapMode] = useState('auto');
  const [recenter, setRecenter] = useState(0);
  const modeTimer = useRef(null);
  const changeMapMode = (mode) => {
    clearTimeout(modeTimer.current);
    setMapMode(mode);
    if (mode === 'auto') setRecenter((n) => n + 1);
    else if (guiding) modeTimer.current = setTimeout(() => changeMapMode('auto'), FREE_MS);
  };
  useEffect(() => {
    clearTimeout(modeTimer.current);
    setMapMode('auto');
  }, [screen, guiding, picking]);
  const shown = shownPosition(pos, nav);
  const canFollow = !!shown && !picking && (guiding || screen === 'home');
  const follow = canFollow && mapMode === 'auto' ? { key: `${screen}:${guiding ? 1 : 0}:${recenter}:${full ? 1 : 0}`, zoom: followZoom(screen, guiding ? nav : null, pos), ahead: guiding } : null;
  // en plein écran, on recadre sur les mêmes éléments (clé différente = nouveau cadrage) ;
  // pendant le choix d'un endroit ou après un déplacement à la main, la carte ne bouge pas toute seule
  const fit = picking || follow || mapMode === 'free' || !spec.fit ? null : { ...spec.fit, key: `${spec.fit.key}:${recenter}:${mapMode}:${full ? 1 : 0}` };

  // Choix d'un endroit sur la carte : repère au centre, adresse du centre affichée en bas
  const [pickCenter, setPickCenter] = useState(null);
  const [pickAddr, setPickAddr] = useState(null);
  const [centerReq, setCenterReq] = useState(null);
  useEffect(() => {
    if (!ui.pick) return setPickCenter(null);
    const start = ui.pick.start || pos || position.lastKnown() || CONFIG.defaultCenter;
    setCenterReq({ key: Date.now(), lat: start.lat, lng: start.lng, zoom: 18 });
  }, [!!ui.pick]);
  useEffect(() => {
    setPickAddr(null);
    if (!pickCenter) return;
    let on = true;
    const t = setTimeout(() => reverseAddress(pickCenter).then((a) => on && setPickAddr(a || false)), 350);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [pickCenter && pickCenter.lat, pickCenter && pickCenter.lng]);
  useEffect(() => {
    if (!ui.pick) return;
    const k = (e) => e.key === 'Escape' && setUi({ pick: null });
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [!!ui.pick]);
  const confirmPick = () => {
    const c = pickCenter;
    if (!c || !ui.pick) return;
    const a = pickAddr || null;
    const onPick = ui.pick.onPick;
    setUi({ pick: null });
    onPick({
      kind: 'map',
      lat: c.lat,
      lng: c.lng,
      title: a ? a.title : 'Point choisi sur la carte',
      sub: a ? a.sub : '',
      label: a ? a.label : 'Point choisi sur la carte',
    });
  };

  let body;
  if (screen === 'onboarding') body = html`<${Onboarding} ctx=${ctx} />`;
  else if (screen === 'terms') body = html`<${TermsGate} ctx=${ctx} />`;
  else if (screen === 'loading') body = html`<${Loading} ctx=${ctx} />`;
  else if (screen === 'reservation') body = html`<${Reservation} ctx=${ctx} />`;
  else if (screen === 'proposal') body = html`<${Proposal} ctx=${ctx} />`;
  else if (screen === 'giving') body = html`<${Giving} ctx=${ctx} />`;
  else if (screen === 'searching') body = html`<${Searching} ctx=${ctx} />`;
  else if (screen === 'search-form') body = html`<${SearchForm} ctx=${ctx} />`;
  else if (screen === 'give-form') body = html`<${GiveForm} ctx=${ctx} />`;
  else if (screen === 'report-form') body = html`<${ReportForm} ctx=${ctx} />`;
  else if (screen === 'alert-form') body = html`<${AlertForm} ctx=${ctx} />`;
  else if (screen === 'leaderboard') body = html`<${Leaderboard} ctx=${ctx} />`;
  else if (screen === 'feedback') body = html`<${Feedback} ctx=${ctx} />`;
  else body = html`<${Home} ctx=${ctx} />`;

  const me = view?.me;
  return html`<div class=${`app screen-${screen}${ui.overlay ? ' has-overlay' : ''}${ui.chat ? ' has-chat' : ''}${full ? ' map-is-full' : ''}${guiding ? ' guiding' : ''}`}>
    <header class="topbar">
      <div class="brand" onClick=${() => screen !== 'onboarding' && go('home')}>
        <span class="brand-name wordmark"><i class="pk">P</i>arkav<i class="oo">oo</i></span>
      </div>
      ${me
        ? html`<button class="me" onClick=${ctx.openProfile} aria-label="Mon profil">
            <span class="me-points" title="Points d'entraide">★ ${me.points}</span>
            ${me.reliability < 90 ? html`<span class="me-rel" title="Fiabilité : voir Mon profil">Fiabilité ${me.reliability} %</span>` : null}
            <span class=${`me-avatar${me.founder ? ' gold' : ''}`}>${me.pseudo.slice(0, 1).toUpperCase()}</span>
          </button>`
        : null}
    </header>
    ${view?.connection === 'offline' ? html`<div class="offline">Hors connexion — nouvelle tentative…</div>` : null}
    ${view?.connection === 'busy' ? html`<div class="offline">${busyMessage()}</div>` : null}
    ${spec.size !== 'hidden'
      ? html`<div class="map-wrap">
          <${MapView}
            layers=${spec.layers}
            fit=${fit}
            size=${full ? 'full' : spec.size}
            center=${pos || view?.parking || position.lastKnown() || CONFIG.defaultCenter}
            picking=${picking}
            onCenter=${setPickCenter}
            centerOn=${centerReq}
            me=${shown}
            follow=${follow}
            onDrag=${() => !picking && changeMapMode('free')}
            credit=${nav?.route?.credit || null}
          />
          ${guiding ? html`<${NavBanner} nav=${nav} />` : null}
          ${picking
            ? null
            : html`<div class="map-tools">
                ${guiding ? html`<${VoiceButton} />` : null}
                ${guiding && mapMode === 'auto' && nav.route
                  ? html`<button type="button" class="map-btn" aria-label="Voir tout le trajet" onClick=${() => changeMapMode('overview')}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19a2 2 0 1 0 0-.01M18 5a2 2 0 1 0 0-.01M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7" /></svg>
                    </button>`
                  : null}
                ${mapMode !== 'auto' && (shown || spec.fit)
                  ? html`<button type="button" class="map-btn on" aria-label="Me recentrer" onClick=${() => changeMapMode('auto')}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2" /><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" /></svg>
                    </button>`
                  : null}
              </div>`}
          ${picking
            ? html`<div class="pick-hint">Déplacez la carte pour placer le repère</div>
                ${pos
                  ? html`<button type="button" class="pick-locate" aria-label="Revenir à ma position" onClick=${() => setCenterReq({ key: Date.now(), lat: pos.lat, lng: pos.lng, zoom: 18 })}>◎</button>`
                  : null}
                <div class="pick-sheet" role="dialog" aria-label=${ui.pick.title || 'Choisir sur la carte'}>
                  <div class="pick-title">${ui.pick.title || 'Choisir sur la carte'}</div>
                  <div class="pick-addr">
                    <span aria-hidden="true">📌</span>
                    <span>${pickAddr ? (pickAddr.sub ? `${pickAddr.title}, ${pickAddr.sub}` : pickAddr.title) : pickAddr === false ? 'Point choisi sur la carte' : 'Recherche de l’adresse…'}</span>
                  </div>
                  <div class="pick-buttons">
                    <button type="button" class="btn btn-ghost" onClick=${() => setUi({ pick: null })}>Annuler</button>
                    <button type="button" class="btn btn-primary" disabled=${!pickCenter} onClick=${confirmPick}>Valider cet endroit</button>
                  </div>
                </div>`
            : null}
          ${pos?.sim ? html`<div class="sim-badge" title="Position simulée">Position simulée</div>` : null}
          ${picking
            ? null
            : full
              ? html`<button type="button" class="map-shrink" onClick=${() => setMapFull(false)}>Réduire la carte</button>`
              : html`<button type="button" class="map-grow" aria-label="Agrandir la carte" onClick=${() => setMapFull(true)}>⤢<span class="map-grow-text"> Agrandir</span></button>`}
        </div>`
      : null}
    <main class="panel" ref=${panelRef}>${body}</main>
    <${Toasts} items=${toasts} onDismiss=${(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    ${modal?.type === 'success'
      ? html`<${Modal} onClose=${() => setModal(null)} tone="success">
          <div class="success">
            <div class="success-icon" aria-hidden="true">${modal.data.role === 'giver' ? (modal.data.points ? `+${modal.data.points}` : '✓') : 'P'}</div>
            <h2>${modal.data.role === 'giver' ? 'Place transmise !' : 'Vous êtes garé !'}</h2>
            <p>${String(modal.text).replace(/^(Place transmise !|Vous êtes garé,)\s*/, '').replace(/^./, (c) => c.toUpperCase())}</p>
            ${modal.data.resId && modal.data.pseudo
              ? html`<${RateCard} ctx=${ctx} item=${{ resId: modal.data.resId, pseudo: modal.data.pseudo }} inModal onDone=${() => setModal(null)} />`
              : html`<${Btn} big kind="primary" onClick=${() => setModal(null)}>OK</${Btn}>`}
            <${DonateLink} ctx=${ctx}>Parkavoo vous a aidé ? Soutenez-nous</${DonateLink}>
          </div>
        </${Modal}>`
      : null}
    ${modal?.type === 'rate'
      ? html`<${Modal} onClose=${() => setModal(null)}>
          <${RateCard} ctx=${ctx} item=${modal.data} inModal onDone=${() => setModal(null)} />
        </${Modal}>`
      : null}
    ${modal?.type === 'flag' ? html`<${FlagModal} ctx=${ctx} data=${modal.data} onClose=${() => setModal(null)} />` : null}
    ${ui.overlay === 'profile' && view?.me ? html`<${Profile} ctx=${ctx} onClose=${() => setUi({ overlay: null })} />` : null}
    ${installHelp && !modal && screen === 'home' && !founderWelcomePending(view?.me) // après l'inscription et la carte de fondateur
      ? html`<${InstallHelp} ctx=${ctx} onClose=${() => (clearInstallHelp(), installLater(), setInstallHelp(false))} />`
      : null}
    ${ui.overlay === 'vehicle' && view?.me
      ? html`<div class="overlay">
          <div class="overlay-head">
            <h2>Ajouter un véhicule</h2>
            <button class="btn btn-ghost" onClick=${() => setUi({ overlay: 'profile' })}>Fermer</button>
          </div>
          <${VehicleWizard} ctx=${ctx} onDone=${() => setUi({ overlay: 'profile' })} />
        </div>`
      : null}
  </div>`;
}

export function mount(el, props) {
  render(html`<${App} ...${props} />`, el);
}

export { distanceM };
