// Backend du mode en ligne : dialogue avec l'API (fonction Netlify, /api/*).
import { pollDelayMs, isQuotaReply, quotaResetAt } from './poll.js';
import { clockText } from '../core/format.js';
import { normalizeEmail, passwordKey } from '../core/account.js';

const TOKEN_KEY = 'pe-online-token';
const VIEW_KEY = 'pe-online-view'; // dernier écran reçu : affiché immédiatement après un rafraîchissement

function readCachedView(token) {
  try {
    const c = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null');
    return token && c && c.uid === token.split('.')[0] && c.view?.me ? { ...c.view, connection: 'stale' } : null;
  } catch {
    return null;
  }
}

/** Message affiché quand le serveur a atteint sa limite du jour. */
export const busyMessage = () => `Trop de monde aujourd'hui. Retour prévu à ${clockText(quotaResetAt(Date.now()))}.`;

export class RemoteBackend {
  constructor(apiBase) {
    this.mode = 'online';
    this.apiBase = apiBase.replace(/\/$/, '');
    this.token = localStorage.getItem(TOKEN_KEY);
    this.listeners = new Set();
    this.positionProvider = () => null;
    this.shouldSendPosition = () => false;
    // vue gardée du dernier passage (même compte) : l'appli s'affiche sans attendre le serveur
    this.lastView = readCachedView(this.token);
    this.lastViewAt = 0;
    this.offset = 0;
    this.pollTimer = null;
    this.inflight = null;
    this.online = true;
    this.busy = false; // limite du jour du serveur atteinte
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

  /** Le serveur répond-il ? -> { online, busy, google } (busy : limite du jour atteinte ; google : ID client pour « Continuer avec Google »). */
  static async probe(apiBase, timeoutMs = 8000) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(`${apiBase.replace(/\/$/, '')}/health`, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!res.ok) return { online: false, busy: isQuotaReply(res.status, await res.text()), google: null };
      const j = await res.json();
      return { online: !!(j && j.ok === true), google: (j && typeof j.google === 'string' && j.google) || null };
    } catch {
      return { online: false, google: null };
    }
  }

  /** Chiffres publics (nombre de membres, numéros de fondateur déjà donnés…), ou null. */
  async publicStats() {
    try {
      const res = await fetch(`${this.apiBase}/stats`);
      const s = res.ok ? await res.json() : null;
      return typeof s?.members === 'number' ? s : null;
    } catch {
      return null;
    }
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
    if (this.token && view?.me) {
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify({ uid: this.token.split('.')[0], view: { ...view, connection: undefined } }));
      } catch {
        /* stockage plein : sans conséquence */
      }
    }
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
    const text = await res.text().catch(() => '');
    const busy = isQuotaReply(res.status, text);
    this.setOnline(true, busy);
    if (busy) throw Object.assign(new Error(busyMessage()), { code: 'quota' });
    let json = {};
    try {
      json = JSON.parse(text);
    } catch {
      /* réponse illisible : traitée comme une erreur ci-dessous */
    }
    if (res.status === 401 && logoutOn401) {
      this.logout();
      this.onAuthLost?.();
      throw Object.assign(new Error(json.error?.message || 'Session expirée'), { code: 'auth' });
    }
    if (!res.ok) throw Object.assign(new Error(json.error?.message || `Erreur ${res.status}`), { code: json.error?.code || 'http' });
    return json;
  }

  setOnline(v, busy = false) {
    if (this.online === v && this.busy === busy) return;
    this.online = v;
    this.busy = busy;
    if (!this.lastView) return;
    // même vue qu'avant (pas « emit » : l'heure du serveur qu'elle contient est ancienne)
    this.lastView = { ...this.lastView, connection: busy ? 'busy' : v ? 'ok' : 'offline' };
    for (const cb of this.listeners) cb(this.lastView);
  }

  /** terms : version des conditions d'utilisation acceptées (case cochée à l'inscription). */
  async register(pseudo, { terms } = {}) {
    const j = await this.request('/register', { pseudo, terms });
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
  async loginGoogle(credential, { pseudo, link = false, terms } = {}) {
    const j = await this.request('/login', { credential, pseudo, link, terms }, { logoutOn401: false });
    if (j.needPseudo) return { needPseudo: true, suggestion: j.suggestion || '' };
    this.token = j.token;
    localStorage.setItem(TOKEN_KEY, j.token);
    this.emit(j.view);
    this.schedule();
    return { view: j.view, linked: !!j.linked };
  }

  /**
   * Compte par e-mail : 'create' | 'open' | 'recover' ouvrent une session sur ce téléphone, 'attach' ajoute
   * (ou change) l'e-mail et le mot de passe du profil actuel. Le mot de passe lui-même n'est jamais envoyé.
   */
  async account(op, { email, password, pseudo, code, terms }) {
    const key = await passwordKey(email, password);
    const j = await this.request('/account', { op, email: normalizeEmail(email), key, pseudo, code, terms }, { logoutOn401: op === 'attach' });
    if (j.token) {
      this.token = j.token;
      localStorage.setItem(TOKEN_KEY, j.token);
    }
    this.emit(j.view);
    this.schedule();
    return { view: j.view, changed: !!j.changed };
  }

  async call(action, payload = {}) {
    const position = this.shouldSendPosition(action) ? this.positionProvider() : null;
    // hidden : appli en arrière-plan, le serveur envoie alors aussi la notification push à ce téléphone
    const j = await this.request('/rpc', { action, payload, position, hidden: document.hidden || undefined });
    this.emit(j.view);
    this.schedule();
    return j;
  }

  /** Clé publique du serveur pour s'abonner aux notifications push. */
  async pushKey() {
    let res;
    try {
      res = await fetch(`${this.apiBase}/push`, { cache: 'no-store' });
    } catch {
      throw new Error('Connexion impossible. Vérifiez votre réseau.');
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.publicKey) throw new Error(j?.error?.message || 'Notifications indisponibles.');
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
    const ms = pollDelayMs(this.lastView, { hidden: document.hidden, online: this.online, busy: this.busy, failures: this.failures });
    if (ms == null) return;
    this.pollTimer = setTimeout(() => {
      this.sync().catch(() => {}).finally(() => this.schedule());
    }, ms);
  }

  logout() {
    this.token = null;
    this.lastView = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(VIEW_KEY);
    clearTimeout(this.pollTimer);
  }

  destroy() {
    clearTimeout(this.pollTimer);
    document.removeEventListener('visibilitychange', this.onVisible);
  }
}
