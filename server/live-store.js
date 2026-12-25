// État gardé en mémoire, et seules les parties modifiées sont écrites.
//
// Pourquoi : l'ancien stockage relisait et réécrivait TOUT l'état (un seul gros document JSON) à chaque
// requête. Au-delà de quelques centaines d'utilisateurs actifs, ce travail dépasse les 10 ms de calcul
// par requête de l'offre gratuite de Cloudflare. Ici, l'état vit en mémoire dans un seul « Durable
// Object » Cloudflare (une seule instance pour toute l'appli, qui traite les requêtes l'une après
// l'autre) : une requête ne coûte plus que son propre travail, et n'écrit que ce qu'elle a changé
// (un utilisateur, une recherche, une réservation…).
//
// Comment on sait ce qui a changé : pendant une transaction, le moteur travaille sur un « Proxy » de
// l'état, qui note chaque écriture (ligne à réenregistrer + valeur d'avant, pour pouvoir annuler).
//
// Lignes enregistrées :
//   c/<collection>/<id>   une entrée d'une collection (users, vehicles, searches…)
//   t/<clé>               toute autre partie de l'état (compteurs, listes courtes…)
// Les positions en direct ne font pas partie de l'état enregistré (voir handler.js).

import { createState } from '../public/js/core/engine.js';

/** Collections « identifiant → objet » : une ligne par objet. */
export const LIVE_COLLECTIONS = ['users', 'vehicles', 'parkings', 'spots', 'searches', 'offers', 'reservations', 'chats', 'sharing', 'inbox'];
const COLLECTIONS = new Set(LIVE_COLLECTIONS);
const NOT_STORED = new Set(['positions']);

const rowOf = (coll, id) => `c/${coll}/${id}`;
const topRow = (key) => `t/${key}`;

/** Reconstruit l'état à partir des lignes enregistrées (Map clé → texte JSON). */
export function stateFromRows(rows) {
  const state = {};
  for (const c of LIVE_COLLECTIONS) state[c] = {};
  for (const [k, v] of rows) {
    if (k.startsWith('c/')) {
      const i = k.indexOf('/', 2);
      const coll = k.slice(2, i);
      (state[coll] ||= {})[k.slice(i + 1)] = JSON.parse(v);
    } else if (k.startsWith('t/')) state[k.slice(2)] = JSON.parse(v);
  }
  return state;
}

/** Toutes les lignes d'un état (première écriture, import de l'ancien stockage). */
export function rowsFromState(state) {
  const rows = new Map();
  for (const [key, value] of Object.entries(state)) {
    if (NOT_STORED.has(key) || value === undefined) continue;
    if (COLLECTIONS.has(key) && value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [id, item] of Object.entries(value)) if (item !== undefined) rows.set(rowOf(key, id), JSON.stringify(item));
    } else rows.set(topRow(key), JSON.stringify(value));
  }
  return rows;
}

// Proxy -> objet réel (les objets réels de l'état ne contiennent jamais de Proxy)
const RAW = new WeakMap();
const isObj = (v) => v !== null && typeof v === 'object';

/**
 * Valeur à ranger dans l'état : les Proxy sont remplacés par les objets réels, y compris dans un objet
 * tout neuf (ex. résultat d'un filter). Un objet déjà présent dans l'état et rangé à un autre endroit
 * est signalé (onAlias) : il sera copié à la fin de la transaction, pour que les deux endroits ne
 * partagent pas le même objet d'une requête à l'autre (comme avec l'ancien stockage JSON).
 */
function unwrapValue(value, container, key, onAlias, seen = new Set()) {
  if (!isObj(value)) return value;
  const raw = RAW.get(value);
  if (raw) {
    onAlias(container, key, raw);
    return raw;
  }
  if (seen.has(value)) return value;
  seen.add(value);
  for (const k of Object.keys(value)) {
    const child = value[k];
    if (isObj(child)) {
      const u = unwrapValue(child, value, k, onAlias, seen);
      if (u !== child) value[k] = u;
    }
  }
  return value;
}

/**
 * Suivi d'une transaction sur `root` (l'état réel).
 * proxy : l'état à donner au moteur ; dirty : lignes à réécrire ; replaced : collections remplacées en entier.
 */
export function createTracker(root, { strict = false } = {}) {
  const dirty = new Set();
  const replaced = new Set();
  const undo = [];
  const cache = new WeakMap(); // objet réel -> Proxy (pour cette transaction)
  const handlers = new Map(); // ligne -> handler
  const aliases = [];
  const onAlias = (target, key, raw) => aliases.push({ target, key, raw });
  const store = (target, key, value) => {
    target[key] = unwrapValue(value, target, key, onAlias);
  };
  let closed = false;

  const record = (target, key) => {
    if (closed) {
      if (strict) throw new Error(`Modification de l'état hors transaction (${String(key)})`);
      return;
    }
    // tableau : la longueur d'avant est notée aussi (sinon annuler un push laisserait un trou)
    if (Array.isArray(target) && key !== 'length') undo.push({ target, key: 'length', had: true, old: target.length });
    undo.push({ target, key, had: Object.prototype.hasOwnProperty.call(target, key), old: target[key] });
  };

  const wrap = (value, handler) => {
    if (!isObj(value)) return value;
    let p = cache.get(value);
    if (!p) {
      p = new Proxy(value, handler);
      cache.set(value, p);
      RAW.set(p, value);
    }
    return p;
  };

  // objets à l'intérieur d'une ligne (ou non enregistrés si row = null)
  const handlerFor = (row) => {
    let h = handlers.get(row);
    if (h) return h;
    h = {
      get(target, key) {
        const v = target[key];
        return typeof key === 'symbol' ? v : wrap(v, h);
      },
      set(target, key, value) {
        // même valeur simple qu'avant : rien à écrire
        if (!isObj(value) && target[key] === value && Object.prototype.hasOwnProperty.call(target, key)) return true;
        record(target, key);
        store(target, key, value);
        if (row) dirty.add(row);
        return true;
      },
      deleteProperty(target, key) {
        if (!Object.prototype.hasOwnProperty.call(target, key)) return true;
        record(target, key);
        delete target[key];
        if (row) dirty.add(row);
        return true;
      },
      defineProperty(target, key, desc) {
        record(target, key);
        if ('value' in desc) desc = { ...desc, value: unwrapValue(desc.value, target, key, onAlias) };
        Reflect.defineProperty(target, key, desc);
        if (row) dirty.add(row);
        return true;
      },
    };
    handlers.set(row, h);
    return h;
  };

  // collection : chaque entrée a sa propre ligne
  const collHandlers = new Map();
  const collectionHandler = (coll) => {
    let h = collHandlers.get(coll);
    if (h) return h;
    h = {
      get(target, id) {
        const v = target[id];
        return typeof id === 'symbol' ? v : wrap(v, handlerFor(rowOf(coll, id)));
      },
      set(target, id, value) {
        record(target, id);
        store(target, id, value);
        dirty.add(rowOf(coll, id));
        return true;
      },
      deleteProperty(target, id) {
        if (!Object.prototype.hasOwnProperty.call(target, id)) return true;
        record(target, id);
        delete target[id];
        dirty.add(rowOf(coll, id));
        return true;
      },
      defineProperty(target, id, desc) {
        record(target, id);
        if ('value' in desc) desc = { ...desc, value: unwrapValue(desc.value, target, id, onAlias) };
        Reflect.defineProperty(target, id, desc);
        dirty.add(rowOf(coll, id));
        return true;
      },
    };
    collHandlers.set(coll, h);
    return h;
  };

  const rootHandler = {
    get(target, key) {
      const v = target[key];
      if (typeof key === 'symbol' || !isObj(v)) return v;
      if (NOT_STORED.has(key)) return wrap(v, handlerFor(null));
      if (COLLECTIONS.has(key) && !Array.isArray(v)) return wrap(v, collectionHandler(key));
      return wrap(v, handlerFor(topRow(key)));
    },
    set(target, key, value) {
      record(target, key);
      store(target, key, value);
      if (NOT_STORED.has(key)) return true;
      if (COLLECTIONS.has(key)) replaced.add(key);
      else dirty.add(topRow(key));
      return true;
    },
    deleteProperty(target, key) {
      if (!Object.prototype.hasOwnProperty.call(target, key)) return true;
      record(target, key);
      delete target[key];
      if (NOT_STORED.has(key)) return true;
      if (COLLECTIONS.has(key)) replaced.add(key);
      else dirty.add(topRow(key));
      return true;
    },
  };

  const proxy = new Proxy(root, rootHandler);
  RAW.set(proxy, root);

  return {
    proxy,
    dirty,
    replaced,
    get changed() {
      return dirty.size > 0 || replaced.size > 0;
    },
    savepoint: () => undo.length,
    /** Annule toutes les modifications faites depuis `sp` (les lignes restent marquées : réécrites telles quelles). */
    rollback(sp = 0) {
      for (let i = undo.length - 1; i >= sp; i--) {
        const { target, key, had, old } = undo[i];
        if (had) target[key] = old;
        else delete target[key];
      }
      undo.length = sp;
    },
    /** Fin de la transaction : plus aucune modification par ces Proxy, objets partagés copiés. */
    close({ aborted = false } = {}) {
      closed = true;
      if (!aborted) for (const { target, key, raw } of aliases) if (target[key] === raw) target[key] = structuredClone(raw);
      aliases.length = 0;
    },
  };
}

/**
 * Stockage « en mémoire + lignes modifiées » au-dessus d'un `backing` :
 *   loadRows()                 -> Map(clé -> texte JSON) de toutes les lignes de l'état
 *   writeRows(puts, deletes)   -> écrit d'un bloc (puts : Map clé -> texte, deletes : clés)
 *   isInitialized() / markInitialized()
 *   getPositions / setPosition / deletePosition / getMeta / setMetaIfNew (comme les autres stockages)
 *
 * importFrom : () => { data, metas } — ancien stockage repris au tout premier démarrage (une seule fois).
 * verify     : après chaque écriture, relit tout et compare (tests seulement : coûteux).
 */
export function liveStore(backing, { importFrom = null, verify = false, clock = () => Date.now() } = {}) {
  let state = null;
  let loading = null;
  let queue = Promise.resolve();
  const persisted = new Map(); // collection -> Set(id) des lignes enregistrées

  const remember = (key, present) => {
    if (!key.startsWith('c/')) return;
    const i = key.indexOf('/', 2);
    const coll = key.slice(2, i);
    const id = key.slice(i + 1);
    let set = persisted.get(coll);
    if (!set) persisted.set(coll, (set = new Set()));
    if (present) set.add(id);
    else set.delete(id);
  };

  async function load() {
    let rows = await backing.loadRows();
    if (!rows.size && !(await backing.isInitialized())) {
      // tout premier démarrage : reprise de l'ancien stockage (D1), puis écriture complète
      const old = importFrom ? await importFrom() : null;
      const initial = old?.data || createState(clock());
      delete initial.positions;
      rows = rowsFromState(initial);
      // réglages d'abord : si l'arrêt tombe au milieu, la reprise recommence entièrement
      for (const [k, v] of Object.entries(old?.metas || {})) await backing.setMetaIfNew(k, v);
      await Promise.all([backing.writeRows(rows, []), backing.markInitialized()]);
    }
    for (const k of rows.keys()) remember(k, true);
    state = stateFromRows(rows);
  }
  const ensureLoaded = () =>
    state
      ? null
      : (loading ||= load().catch((e) => {
          loading = null;
          throw e;
        }));

  async function commit(tr) {
    if (!tr.changed) return;
    const puts = new Map();
    const deletes = new Set();
    const put = (k, v) => {
      puts.set(k, JSON.stringify(v));
      deletes.delete(k);
    };
    const del = (k) => {
      deletes.add(k);
      puts.delete(k);
    };
    for (const coll of tr.replaced) {
      const value = state[coll];
      const ids = isObj(value) && !Array.isArray(value) ? Object.keys(value) : [];
      for (const id of persisted.get(coll) || []) if (!ids.includes(id)) del(rowOf(coll, id));
      for (const id of ids) put(rowOf(coll, id), value[id]);
    }
    for (const row of tr.dirty) {
      if (row.startsWith('c/')) {
        const i = row.indexOf('/', 2);
        const coll = row.slice(2, i);
        if (tr.replaced.has(coll)) continue;
        const v = state[coll]?.[row.slice(i + 1)];
        if (v === undefined) del(row);
        else put(row, v);
      } else {
        const v = state[row.slice(2)];
        if (v === undefined) del(row);
        else put(row, v);
      }
    }
    if (!puts.size && !deletes.size) return;
    await backing.writeRows(puts, [...deletes]);
    for (const k of puts.keys()) remember(k, true);
    for (const k of deletes) remember(k, false);
  }

  /** Tests : l'état relu depuis les lignes enregistrées doit être identique à l'état en mémoire. */
  async function check() {
    const again = stateFromRows(await backing.loadRows());
    const mem = { ...state };
    delete mem.positions;
    const a = JSON.stringify(sortKeys(again));
    const b = JSON.stringify(sortKeys(mem));
    if (a !== b) throw new Error(`Stockage incohérent : l'état enregistré diffère de l'état en mémoire\n${firstDiff(sortKeys(again), sortKeys(mem))}`);
  }

  return {
    live: true,
    /** Lecture seule (statistiques publiques), entre deux requêtes : l'état réel, à ne pas modifier. */
    async getState() {
      await queue;
      await ensureLoaded();
      return { data: state, etag: 'live' };
    },
    async setState() {
      throw new Error('liveStore : utiliser transaction()');
    },
    /**
     * Exécute `fn(proxy, tx)` seul (les requêtes passent l'une après l'autre), puis écrit les lignes
     * modifiées. tx : { raw, savepoint(), rollback(sp) }. Une erreur annule toutes les modifications.
     */
    transaction(fn) {
      const run = async () => {
        await ensureLoaded();
        const tr = createTracker(state, { strict: verify });
        try {
          const out = await fn(tr.proxy, { raw: state, savepoint: tr.savepoint, rollback: tr.rollback });
          tr.close();
          await commit(tr);
          if (verify) await check();
          // la réponse ne doit pas garder de lien avec l'état (la requête suivante va le modifier)
          return out === undefined ? out : JSON.parse(JSON.stringify(out));
        } catch (e) {
          tr.rollback(0);
          tr.close({ aborted: true });
          throw e;
        }
      };
      const p = queue.then(run, run);
      queue = p.catch(() => {});
      return p;
    },
    getPositions: (uids) => backing.getPositions(uids),
    setPosition: (uid, pos) => backing.setPosition(uid, pos),
    deletePosition: (uid) => backing.deletePosition(uid),
    getMeta: (k) => backing.getMeta(k),
    setMetaIfNew: (k, v) => backing.setMetaIfNew(k, v),
    /** Tests : oublie l'état en mémoire (comme un redémarrage du serveur). */
    _forget() {
      state = null;
      loading = null;
      persisted.clear();
    },
  };
}

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (!isObj(v)) return v;
  const out = {};
  for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = sortKeys(v[k]);
  return out;
}

function firstDiff(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return '';
  if (!isObj(a) || !isObj(b)) return `${path || '(racine)'} : enregistré ${JSON.stringify(a)?.slice(0, 120)} / en mémoire ${JSON.stringify(b)?.slice(0, 120)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = firstDiff(a[k], b[k], `${path}/${k}`);
    if (d) return d;
  }
  return path;
}

/** Lignes en mémoire (tests et serveur local). */
export function memoryBacking() {
  const rows = new Map();
  const kv = new Map();
  let init = false;
  return {
    rows,
    async loadRows() {
      return new Map(rows);
    },
    async writeRows(puts, deletes) {
      for (const [k, v] of puts) rows.set(k, v);
      for (const k of deletes) rows.delete(k);
    },
    async isInitialized() {
      return init;
    },
    async markInitialized() {
      init = true;
    },
    async getPositions(uids) {
      const out = {};
      for (const id of uids) if (kv.has(`p/${id}`)) out[id] = structuredClone(kv.get(`p/${id}`));
      return out;
    },
    async setPosition(uid, pos) {
      kv.set(`p/${uid}`, structuredClone(pos));
    },
    async deletePosition(uid) {
      kv.delete(`p/${uid}`);
    },
    async getMeta(k) {
      return kv.has(`m/${k}`) ? structuredClone(kv.get(`m/${k}`)) : null;
    },
    async setMetaIfNew(k, v) {
      if (kv.has(`m/${k}`)) return false;
      kv.set(`m/${k}`, structuredClone(v));
      return true;
    },
  };
}

/**
 * Lignes dans le stockage d'un Durable Object Cloudflare (`ctx.storage`, base SQLite incluse, gratuite).
 * Les écritures d'une même transaction partent ensemble, sans attente entre elles : Cloudflare les
 * regroupe en une seule écriture atomique.
 */
export function durableObjectBacking(storage) {
  const BATCH = 128; // maximum de clés par appel put/delete
  return {
    async loadRows() {
      const out = new Map();
      for (const prefix of ['c/', 't/']) {
        const m = await storage.list({ prefix });
        for (const [k, v] of m) out.set(k, v);
      }
      return out;
    },
    async writeRows(puts, deletes) {
      const ops = [];
      const entries = [...puts];
      for (let i = 0; i < entries.length; i += BATCH) ops.push(storage.put(Object.fromEntries(entries.slice(i, i + BATCH))));
      for (let i = 0; i < deletes.length; i += BATCH) ops.push(storage.delete(deletes.slice(i, i + BATCH)));
      await Promise.all(ops);
    },
    async isInitialized() {
      return (await storage.get('x/initialized')) === true;
    },
    async markInitialized() {
      await storage.put('x/initialized', true);
    },
    async getPositions(uids) {
      if (!uids.length) return {};
      const m = await storage.get(uids.map((id) => `p/${id}`));
      const out = {};
      for (const [k, v] of m) out[k.slice(2)] = v;
      return out;
    },
    setPosition: (uid, pos) => storage.put(`p/${uid}`, pos),
    deletePosition: (uid) => storage.delete(`p/${uid}`),
    getMeta: async (k) => (await storage.get(`m/${k}`)) ?? null,
    async setMetaIfNew(k, v) {
      if ((await storage.get(`m/${k}`)) !== undefined) return false;
      await storage.put(`m/${k}`, v);
      return true;
    },
  };
}
