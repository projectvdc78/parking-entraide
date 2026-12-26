// Position de l'utilisateur : GPS réel, ou position simulée (développement et tests seulement).
//
// En simulation, un « pilote automatique » peut déplacer la position vers une cible
// (la place réservée en voiture, ou sa propre voiture à pied), à vitesse réglable.

import { moveTowards, distanceM, bearingDeg } from '../core/geo.js';

const SIM_KEY = 'pe-sim-pos';
const LAST_KEY = 'pe-last-pos'; // dernière position GPS connue (centrage de la carte au démarrage)
const SPEED_KEY = 'pe-sim-speed';
let MODE_KEY = 'pe-pos-mode';
const AWAY_FIX_MS = 15000; // appli quittée : au-delà, la dernière position n'est plus envoyée comme actuelle
const HEADING_MIN_MPS = 1; // plus lent : le cap donné par le GPS n'a pas de sens
const HEADING_MIN_M = 8; // sans cap fourni : direction entre deux points assez éloignés

export class PositionService {
  constructor({ defaultCenter, allowSim = true, defaultMode = 'gps', timeScale = () => 1, scope = '' }) {
    MODE_KEY = `pe-pos-mode${scope ? `-${scope}` : ''}`;
    this.allowSim = allowSim;
    this.timeScale = timeScale;
    const saved = localStorage.getItem(MODE_KEY);
    this.mode = allowSim ? saved || defaultMode : 'gps';
    this.gps = { status: 'idle', fix: null, error: null };
    let sim = null;
    try {
      sim = JSON.parse(localStorage.getItem(SIM_KEY) || 'null');
    } catch {
      sim = null;
    }
    this.simPos = sim && Number.isFinite(sim.lat) ? sim : { ...defaultCenter };
    this.simWasSaved = !!(sim && Number.isFinite(sim.lat));
    this.speed = Number(localStorage.getItem(SPEED_KEY) || 1);
    this.target = null;
    this.listeners = new Set();
    this.watchId = null;
    this.lastStep = Date.now();
    this.timer = setInterval(() => this.autopilot(), 1000);
  }

  subscribe(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  emit() {
    for (const cb of this.listeners) cb(this.get());
  }

  /** Position courante : { lat, lng, acc, sim, heading, speed } ou null. heading : cap en degrés, ou null. speed : m/s. */
  get() {
    if (this.mode === 'sim') return { lat: this.simPos.lat, lng: this.simPos.lng, acc: 5, sim: true, heading: this.simHeading ?? null, speed: this.simSpeed || 0 };
    const f = this.gps.fix;
    if (!f || Date.now() - f.at > 120000) return null;
    return { lat: f.lat, lng: f.lng, acc: f.acc, sim: false, heading: f.heading, speed: f.speed };
  }

  /**
   * Position envoyée au serveur : ni le cap, ni la vitesse. Appli en arrière-plan (Waze ouvert…) : le GPS
   * est figé mais les appels continuent ; on n'envoie plus une vieille position, que l'autre croirait actuelle.
   */
  forServer() {
    if (this.mode === 'gps' && this.away && !this.fresh(AWAY_FIX_MS)) return null;
    const p = this.get();
    return p && { lat: p.lat, lng: p.lng, acc: p.acc, sim: p.sim };
  }

  /** Cap et vitesse : ceux du GPS s'il les donne, sinon calculés entre deux positions assez éloignées. */
  motion(coords, now) {
    const p = { lat: coords.latitude, lng: coords.longitude };
    const prev = this.anchor;
    let speed = Number.isFinite(coords.speed) && coords.speed >= 0 ? coords.speed : null;
    let heading = this.gps.fix?.heading ?? null;
    const d = prev ? distanceM(prev, p) : 0;
    const far = prev && d >= Math.max(HEADING_MIN_M, Math.min(coords.accuracy || 0, 40) / 2);
    if (speed == null) speed = far && now > prev.at ? Math.min(d / ((now - prev.at) / 1000), 60) : now - (prev?.at || now) > 10000 ? 0 : this.gps.fix?.speed || 0;
    if (Number.isFinite(coords.heading) && speed >= HEADING_MIN_MPS) heading = coords.heading;
    else if (far) heading = bearingDeg(prev, p);
    if (!prev || far) this.anchor = { ...p, at: now };
    return { heading, speed };
  }

  /** Dernière position connue (même ancienne), seulement pour centrer la carte. */
  lastKnown() {
    if (this.mode === 'sim') return { lat: this.simPos.lat, lng: this.simPos.lng };
    try {
      const p = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
      return p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? { lat: p.lat, lng: p.lng } : null;
    } catch {
      return null;
    }
  }

  saveLast(f) {
    const now = Date.now();
    if (this.lastSaved && now - this.lastSaved < 30000) return; // au plus toutes les 30 s
    this.lastSaved = now;
    localStorage.setItem(LAST_KEY, JSON.stringify({ lat: +f.lat.toFixed(5), lng: +f.lng.toFixed(5) }));
  }

  status() {
    if (this.mode === 'sim') return 'sim';
    return this.gps.status;
  }

  /**
   * Demande le GPS (affiche la demande d'autorisation du navigateur la première fois).
   * force : relance le suivi même s'il existe (retour dans l'appli, nouvel essai, réglages changés).
   */
  startGps({ force = false } = {}) {
    if (!('geolocation' in navigator)) {
      this.gps.status = 'unavailable';
      this.emit();
      return;
    }
    this.started = true;
    this.listenForChanges();
    if (this.watchId != null && !force) return;
    this.stopGps();
    if (this.gps.status !== 'ok') {
      this.gps.status = 'pending';
      this.emit();
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (id !== this.watchId) return;
        if (document.visibilityState === 'visible') this.away = false;
        this.gps = {
          status: 'ok',
          fix: { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now(), ...this.motion(p.coords, Date.now()) },
          error: null,
        };
        this.saveLast(this.gps.fix);
        this.emit();
      },
      (err) => {
        if (id !== this.watchId) return; // ancien suivi déjà remplacé
        if (err.code === 1) {
          // refusé (ou coupé par le téléphone quand l'appli était en arrière-plan) : ce suivi est
          // mort, il sera relancé au retour dans l'appli, au changement de réglage ou par « Réessayer »
          this.gps.status = 'denied';
          this.gps.deniedAt = Date.now();
          this.stopGps();
        } else if (!this.fresh()) this.gps.status = 'error'; // délai dépassé sans position récente
        this.gps.error = err.message;
        this.emit();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    this.watchId = id;
  }

  fresh(ms = 30000) {
    const f = this.gps.fix;
    return !!(f && Date.now() - f.at < ms);
  }

  /**
   * Le téléphone coupe souvent le GPS d'une appli web en arrière-plan (surtout sur iPhone) :
   * au retour dans l'appli, on relance le suivi ; et dès que l'autorisation change dans les
   * réglages, on réessaie sans attendre.
   */
  listenForChanges() {
    if (this.listening || typeof window === 'undefined') return;
    this.listening = true;
    const wake = () => {
      if (document.visibilityState !== 'visible') {
        this.away = true; // jusqu'à la première position reçue après le retour
        return;
      }
      if (this.mode !== 'gps' || !this.started) return;
      if (this.gps.status === 'ok' && this.fresh(AWAY_FIX_MS)) {
        this.away = false;
        return;
      }
      if (Date.now() - (this.lastWake || 0) < 3000) return; // plusieurs événements pour un même retour
      this.lastWake = Date.now();
      this.startGps({ force: true });
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('focus', wake);
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((st) => {
        st.addEventListener?.('change', () => {
          if (st.state !== 'denied' && this.mode === 'gps') this.startGps({ force: true });
        });
      })
      .catch(() => {});
  }

  /** Première utilisation de la simulation : partir de la vraie position si elle est déjà autorisée. */
  async seedSimFromGps() {
    if (this.simWasSaved || !navigator.permissions?.query || !('geolocation' in navigator)) return;
    try {
      const st = await navigator.permissions.query({ name: 'geolocation' });
      if (st.state !== 'granted') return;
      navigator.geolocation.getCurrentPosition((p) => {
        if (!this.simWasSaved) this.setSimPosition({ lat: p.coords.latitude, lng: p.coords.longitude });
      });
    } catch {
      /* ignoré */
    }
  }

  /** Nouvel essai (bouton « Réessayer », GPS faible, autorisation redonnée…). */
  retryGps() {
    this.lastWake = Date.now();
    this.retriedAt = Date.now();
    this.startGps({ force: true });
    // Réponse immédiate du navigateur sans demande : le refus est enregistré pour ce site
    this.permissionState().then((s) => {
      this.sitePermission = s;
      this.emit();
    });
  }

  /** 'granted' | 'denied' | 'prompt' | null (navigateur qui ne le dit pas) */
  async permissionState() {
    try {
      return (await navigator.permissions?.query({ name: 'geolocation' }))?.state || null;
    } catch {
      return null;
    }
  }

  /** Le dernier « Réessayer » a de nouveau été refusé par le téléphone. */
  stillDenied() {
    return !!(this.retriedAt && this.gps.status === 'denied' && this.gps.deniedAt >= this.retriedAt);
  }

  stopGps() {
    if (this.watchId != null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
  }

  ensure() {
    if (this.mode === 'gps') this.startGps();
  }

  setMode(mode) {
    if (mode === 'sim' && !this.allowSim) return;
    this.mode = mode;
    localStorage.setItem(MODE_KEY, mode);
    if (mode === 'gps') this.startGps();
    else if (this.gps.fix && !localStorage.getItem(SIM_KEY)) this.setSimPosition(this.gps.fix);
    this.emit();
  }

  setSimPosition(p) {
    this.simPos = { lat: p.lat, lng: p.lng };
    localStorage.setItem(SIM_KEY, JSON.stringify(this.simPos));
    this.emit();
  }

  /** Vitesse du trajet simulé : 0 = arrêté, 1 = normale, 3 = rapide. */
  setSpeed(f) {
    this.speed = f;
    localStorage.setItem(SPEED_KEY, String(f));
    this.emit();
  }

  /** Cible du pilote automatique : { lat, lng, mPerMin, path? } ou null (path : itinéraire [[lat, lng]…] à suivre). */
  setTarget(t) {
    const same = t && this.target && t.lat === this.target.lat && t.lng === this.target.lng && t.mPerMin === this.target.mPerMin && t.path === this.target.path;
    if (same) return;
    this.target = t;
    this.pathIdx = 0;
  }

  /** Prochain point à rejoindre : le long de l'itinéraire s'il y en a un, sinon tout droit. */
  waypoint() {
    const path = this.target.path;
    if (!path?.length) return this.target;
    if (this.pathIdx === 0) {
      // départ : le point de l'itinéraire le plus proche
      let best = 0;
      let bestD = Infinity;
      path.forEach(([lat, lng], i) => {
        const d = (lat - this.simPos.lat) ** 2 + (lng - this.simPos.lng) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      this.pathIdx = best + 1;
    }
    if (this.pathIdx >= path.length) return this.target;
    const [lat, lng] = path[this.pathIdx];
    return { lat, lng };
  }

  autopilot() {
    const now = Date.now();
    const dt = Math.min(now - this.lastStep, 5000);
    this.lastStep = now;
    this.simSpeed = 0;
    if (this.mode !== 'sim' || !this.target || !this.speed) return;
    let meters = (this.target.mPerMin * this.speed * this.timeScale() * dt) / 60000;
    let next = this.simPos;
    for (let guard = 0; guard < 50 && meters > 0.01; guard++) {
      const w = this.waypoint();
      const d = distanceM(next, w);
      next = moveTowards(next, w, meters);
      meters -= Math.min(meters, d);
      if (d > 0.5 && meters <= 0) break;
      if (w === this.target) break;
      this.pathIdx++;
    }
    if (next.lat === this.simPos.lat && next.lng === this.simPos.lng) return;
    const moved = distanceM(this.simPos, next);
    if (moved > 0.5) this.simHeading = bearingDeg(this.simPos, next);
    this.simSpeed = dt ? (moved * 1000) / dt : 0;
    this.simPos = next;
    localStorage.setItem(SIM_KEY, JSON.stringify(this.simPos));
    this.emit();
  }
}
