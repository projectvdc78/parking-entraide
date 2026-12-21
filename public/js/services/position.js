// Position de l'utilisateur : GPS réel ou position simulée (tests et démo).
//
// En simulation, un « pilote automatique » peut déplacer la position vers une cible
// (la place réservée en voiture, ou sa propre voiture à pied), à vitesse réglable.

import { moveTowards, distanceM } from '../core/geo.js';

const SIM_KEY = 'pe-sim-pos';
const LAST_KEY = 'pe-last-pos'; // dernière position GPS connue (centrage de la carte au démarrage)
const SPEED_KEY = 'pe-sim-speed';
let MODE_KEY = 'pe-pos-mode';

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

  /** Position courante : { lat, lng, acc, sim } ou null. */
  get() {
    if (this.mode === 'sim') return { lat: this.simPos.lat, lng: this.simPos.lng, acc: 5, sim: true };
    const f = this.gps.fix;
    if (!f || Date.now() - f.at > 120000) return null;
    return { lat: f.lat, lng: f.lng, acc: f.acc, sim: false };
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

  /** Demande le GPS (affiche la demande d'autorisation du navigateur la première fois). */
  startGps() {
    if (this.watchId != null || !('geolocation' in navigator)) {
      if (!('geolocation' in navigator)) this.gps.status = 'unavailable';
      return;
    }
    this.gps.status = 'pending';
    this.emit();
    this.watchId = navigator.geolocation.watchPosition(
      (p) => {
        this.gps = {
          status: 'ok',
          fix: { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() },
          error: null,
        };
        this.saveLast(this.gps.fix);
        this.emit();
      },
      (err) => {
        this.gps.status = err.code === 1 ? 'denied' : 'error';
        this.gps.error = err.message;
        this.emit();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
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

  /** Nouvel essai après une erreur (GPS faible…). */
  retryGps() {
    this.stopGps();
    this.startGps();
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
    this.simPos = next;
    localStorage.setItem(SIM_KEY, JSON.stringify(this.simPos));
    this.emit();
  }
}
