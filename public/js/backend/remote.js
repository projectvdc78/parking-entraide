// Backend du mode en ligne : dialogue avec l'API (fonction Netlify, /api/*).
import { pollDelayMs } from './poll.js';

const TOKEN_KEY = 'pe-online-token';

export class RemoteBackend {
  constructor(apiBase) {
    this.mode = 'online';
    this.apiBase = apiBase.replace(/\/$/, '');
    this.token = localStorage.getItem(TOKEN_KEY);
    this.listeners = new Set();
    this.positionProvider = () => null;
    this.shouldSendPosition = () => false;
    this.lastView = null;
    this.lastViewAt = 0;
    this.offset = 0;
    this.pollTimer = null;
    this.inflight = null;
    this.online = true;
    this.failures = 0;
    this.onAuthLost = null;
    // retour au premier plan : actualisation immédiate si la dernière date un peu
    this.onVisible = () => {
      if (document.hidden || !this.token) return;
      if (Date.now() - this.lastViewAt > 2000) this.sync().catch(() => {});
      else this.schedule();
    };
    document.addEventListener('visibilitychange', this.onVisible);
  }

  /** Le serveur répond-il ? -> { online, demo, google } (demo : code démo configuré ; google : ID client). */
  static async probe(apiBase, timeoutMs = 3000) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(`${apiBase.replace(/\/$/, '')}/health`, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!res.ok) return { online: false, demo: false, google: null };
      const j = await res.json();
      return { online: !!(j && j.ok === true), demo: !!(j && j.demo), google: (j && typeof j.google === 'string' && j.google) || null };
    } catch {
      return { online: false, demo: false, google: null };
    }
  }

  /** Vérifie le code d'accès au mode démo auprès du serveur. Lève une erreur lisible sinon. */
  static async unlockDemo(apiBase, code) {
    let res;
    try {
      res = await fetch(`${apiBase.replace(/\/$/, '')}/demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
        cache: 'no-store',
      });
    } catch {
      throw new Error('Serveur injoignable. Vérifiez votre connexion.');
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j?.error?.message || 'Code refusé.');
    return true;
  }

  async init() {
    if (!this.token) return { hasUser: false };
    try {
      await this.sync();
      this.schedule();
      return { hasUser: !!this.lastView?.me };
    } catch (e) {
      if (e.code === 'auth') return { hasUser: false };
      // Hors ligne : on garde le jeton et on réessaiera
      this.schedule();
      return { hasUser: true, offline: true };
    }
  }

  onView(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  emit(view) {
    this.lastView = view;
    this.lastViewAt = Date.now();
    this.offset = view.now - Date.now();
    for (const cb of this.listeners) cb(view);
  }

  now() {
    return Date.now() + this.offset;
  }

  async request(path, body, { logoutOn401 = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    let res;
    try {
      res = await fetch(`${this.apiBase}${path}`, { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store' });
    } catch {
      this.failures++;
      this.setOnline(false);
      throw Object.assign(new Error('Connexion impossible. Vérifiez votre réseau.'), { code: 'network' });
    }
    this.failures = 0;
    this.setOnline(true);
    const json = await res.json().catch(() => ({}));
    if (res.status === 401 && logoutOn401) {
      this.logout();
      this.onAuthLost?.();
      throw Object.assign(new Error(json.error?.message || 'Session expirée'), { code: 'auth' });
    }
    if (!res.ok) throw Object.assign(new Error(json.error?.message || `Erreur ${res.status}`), { code: json.error?.code || 'http' });
    return json;
  }

  setOnline(v) {
    if (this.online !== v) {
      this.online = v;
      if (this.lastView) this.emit({ ...this.lastView, connection: v ? 'ok' : 'offline' });
    }
  }

  async register(pseudo) {
    const j = await this.request('/register', { pseudo });
    this.token = j.token;
    localStorage.setItem(TOKEN_KEY, j.token);
    this.emit(j.view);
    this.schedule();
    return j.view;
  }

  /**
   * Connexion avec Google. Renvoie { needPseudo, suggestion } pour un nouveau compte sans pseudo,
   * sinon enregistre la session sur ce téléphone et renvoie { view, linked }.
   * link : rattacher Google au profil actuel de ce téléphone.
   */
  async loginGoogle(credential, { pseudo, link = false } = {}) {
    const j = await this.request('/login', { credential, pseudo, link }, { logoutOn401: false });
    if (j.needPseudo) return { needPseudo: true, suggestion: j.suggestion || '' };
    this.token = j.token;
    localStorage.setItem(TOKEN_KEY, j.token);
    this.emit(j.view);
    this.schedule();
    return { view: j.view, linked: !!j.linked };
  }

  async call(action, payload = {}) {
    const position = this.shouldSendPosition(action) ? this.positionProvider() : null;
    const j = await this.request('/rpc', { action, payload, position });
    this.emit(j.view);
    this.schedule();
    return j;
  }

  async sync() {
    if (this.inflight) return this.inflight;
    this.inflight = this.call('sync')
      .then((j) => j.view)
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  /** Prochaine actualisation : voir poll.js (rapide seulement quand c'est utile). */
  schedule() {
    clearTimeout(this.pollTimer);
    if (!this.token) return;
    const ms = pollDelayMs(this.lastView, { hidden: document.hidden, online: this.online, failures: this.failures });
    if (ms == null) return;
    this.pollTimer = setTimeout(() => {
      this.sync().catch(() => {}).finally(() => this.schedule());
    }, ms);
  }

  logout() {
    this.token = null;
    localStorage.removeItem(TOKEN_KEY);
    clearTimeout(this.pollTimer);
  }

  destroy() {
    clearTimeout(this.pollTimer);
    document.removeEventListener('visibilitychange', this.onVisible);
  }
}
