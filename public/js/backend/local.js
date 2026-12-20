// Backend du mode démo : tout tourne dans le navigateur.
//
// - L'état est gardé dans localStorage : plusieurs onglets/fenêtres du même navigateur
//   partagent le même « monde » (pratique pour simuler deux téléphones côte à côte).
// - Un verrou (Web Locks) évite que deux onglets écrivent en même temps.
// - Le moteur et les conducteurs virtuels avancent une fois par seconde.
// - L'horloge peut être accélérée (×2, ×5) pour les présentations.

import { createState, registerUser, dispatch, tick, buildView, updatePosition, EngineError } from '../core/engine.js';
import { initDemo, demoTick } from '../core/demo.js';

const KEY = 'pe-demo-state-v1';
const USER_KEY = 'pe-demo-user';
const CHANNEL = 'pe-demo';

export class LocalBackend {
  constructor() {
    this.mode = 'demo';
    this.listeners = new Set();
    this.userId = sessionStorage.getItem(USER_KEY) || localStorage.getItem(USER_KEY) || null;
    this.positionProvider = () => null;
    this.channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;
    if (this.channel) this.channel.onmessage = () => this.emit();
    this.timer = null;
  }

  // --- état persistant ----------------------------------------------------
  load() {
    let s = null;
    try {
      s = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch {
      s = null;
    }
    if (!s || s.v !== 1) {
      const now = Date.now();
      s = createState(now);
      s.clock = { realAt: now, simAt: now, scale: 1 };
      initDemo(s, { enabled: true, behavior: 'ponctuel' });
    }
    return s;
  }

  save(s) {
    localStorage.setItem(KEY, JSON.stringify(s));
    this.channel?.postMessage('changed');
  }

  simNow(s) {
    const c = s.clock || { realAt: Date.now(), simAt: Date.now(), scale: 1 };
    return c.simAt + (Date.now() - c.realAt) * c.scale;
  }

  async withState(fn) {
    const run = () => {
      const s = this.load();
      const out = fn(s, this.simNow(s));
      this.save(s);
      return out;
    };
    if (navigator.locks?.request) return navigator.locks.request('pe-demo-lock', run);
    return run();
  }

  // --- API commune avec RemoteBackend ---------------------------------------
  async init() {
    const s = this.load();
    if (this.userId && !s.users[this.userId]) this.userId = null;
    this.save(s);
    this.timer = setInterval(() => this.step(), 1000);
    return { hasUser: !!this.userId };
  }

  onView(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  emit() {
    if (!this.userId) return;
    const s = this.load();
    const view = buildView(s, this.userId, this.simNow(s));
    view.demo = this.demoInfo(s);
    this.lastView = view;
    this.lastViewAt = Date.now();
    this.scale = s.clock?.scale || 1;
    for (const cb of this.listeners) cb(view);
  }

  demoInfo(s) {
    return {
      enabled: s.demo?.enabled ?? true,
      behavior: s.demo?.behavior || 'ponctuel',
      scale: s.clock?.scale || 1,
      humans: Object.values(s.users)
        .filter((u) => !u.bot)
        .map((u) => ({ id: u.id, pseudo: u.pseudo })),
    };
  }

  async step() {
    await this.withState((s, now) => {
      if (this.userId) {
        const p = this.positionProvider();
        if (p) updatePosition(s, this.userId, p, now);
      }
      tick(s, now);
      demoTick(s, now);
    });
    this.emit();
  }

  /** Temps courant du moteur (accéléré en démo). */
  now() {
    if (!this.lastView) return Date.now();
    return this.lastView.now + (Date.now() - this.lastViewAt) * (this.scale || 1);
  }

  setUser(id) {
    this.userId = id;
    sessionStorage.setItem(USER_KEY, id);
    localStorage.setItem(USER_KEY, id);
  }

  async register(pseudo) {
    const id = await this.withState((s, now) => {
      try {
        return registerUser(s, { pseudo }, now);
      } catch (e) {
        if (e instanceof EngineError) throw Object.assign(new Error(e.message), { code: e.code });
        throw e;
      }
    });
    this.setUser(id);
    this.emit();
    return this.lastView;
  }

  async call(action, payload = {}) {
    if (!this.userId) throw new Error('Aucun profil');
    let error = null;
    let result = null;
    await this.withState((s, now) => {
      const p = this.positionProvider();
      if (p) updatePosition(s, this.userId, p, now);
      const snapshot = JSON.stringify(s);
      try {
        result = dispatch(s, this.userId, action, payload, now) ?? null;
      } catch (e) {
        if (!(e instanceof EngineError)) throw e;
        error = { code: e.code, message: e.message };
        Object.assign(s, JSON.parse(snapshot));
      }
    });
    this.emit();
    return { view: this.lastView, result, error };
  }

  async sync() {
    this.emit();
    return this.lastView;
  }

  logout() {
    this.userId = null;
    sessionStorage.removeItem(USER_KEY);
    localStorage.removeItem(USER_KEY);
  }

  destroy() {
    clearInterval(this.timer);
    this.channel?.close();
  }

  // --- réglages spécifiques à la démo --------------------------------------
  async setDemoOptions({ enabled, behavior, scale }) {
    await this.withState((s, now) => {
      initDemo(s);
      if (typeof enabled === 'boolean') s.demo.enabled = enabled;
      if (behavior) s.demo.behavior = behavior;
      if (scale) s.clock = { realAt: Date.now(), simAt: now, scale };
    });
    this.emit();
  }

  async resetDemo() {
    localStorage.removeItem(KEY);
    this.logout();
    this.channel?.postMessage('changed');
  }

  switchUser(id) {
    this.setUser(id);
    this.emit();
  }
}
