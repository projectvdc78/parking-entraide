// Stockages possibles pour l'API.
// Interface commune :
//   getState()               -> { data, etag } | null
//   setState(data, etag)     -> true si écrit, false si quelqu'un a écrit entre-temps
//   getPositions(userIds)    -> { [userId]: position }
//   setPosition(userId, pos) / deletePosition(userId)
//   getMeta(key) / setMetaIfNew(key, data) -> réglages du serveur (clés des notifications push)
// Hébergements : Netlify Blobs (ici), mémoire, fichier ; Cloudflare D1 dans d1-store.js
// (fichier à part : Cloudflare n'a pas besoin des modules Node utilisés plus bas).

import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const STATE_KEY = 'state';
const posKey = (uid) => `pos/${uid}`;
const metaKey = (k) => `meta/${k}`;

/** Netlify Blobs (production). `blobs` = getStore({ name, consistency: 'strong' }). */
export function netlifyBlobsStore(blobs) {
  return {
    async getState() {
      const r = await blobs.getWithMetadata(STATE_KEY, { type: 'json' });
      return r ? { data: r.data, etag: r.etag } : null;
    },
    async setState(data, etag) {
      const res = await blobs.setJSON(STATE_KEY, data, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
      return !!res?.modified;
    },
    async getPositions(uids) {
      const out = {};
      await Promise.all(
        uids.map(async (id) => {
          const p = await blobs.get(posKey(id), { type: 'json' });
          if (p) out[id] = p;
        }),
      );
      return out;
    },
    setPosition: (uid, pos) => blobs.setJSON(posKey(uid), pos),
    deletePosition: (uid) => blobs.delete(posKey(uid)),
    getMeta: (k) => blobs.get(metaKey(k), { type: 'json' }),
    async setMetaIfNew(k, data) {
      const res = await blobs.setJSON(metaKey(k), data, { onlyIfNew: true });
      return !!res?.modified;
    },
  };
}

/** En mémoire (tests). */
export function memoryStore() {
  let data = null;
  let version = 0;
  const pos = new Map();
  const meta = new Map();
  return {
    async getState() {
      return data ? { data: structuredClone(data), etag: String(version) } : null;
    },
    async setState(next, etag) {
      const current = data ? String(version) : null;
      if ((etag ?? null) !== current) return false;
      data = structuredClone(next);
      version += 1;
      return true;
    },
    async getPositions(uids) {
      const out = {};
      for (const id of uids) if (pos.has(id)) out[id] = structuredClone(pos.get(id));
      return out;
    },
    async setPosition(uid, p) {
      pos.set(uid, structuredClone(p));
    },
    async deletePosition(uid) {
      pos.delete(uid);
    },
    async getMeta(k) {
      return meta.has(k) ? structuredClone(meta.get(k)) : null;
    },
    async setMetaIfNew(k, data) {
      if (meta.has(k)) return false;
      meta.set(k, structuredClone(data));
      return true;
    },
    _positions: pos,
    _meta: meta,
  };
}

/** Fichier JSON local (serveur de développement) : l'état survit aux redémarrages. */
export function fileStore(path) {
  const mem = memoryStore();
  if (existsSync(path)) {
    try {
      const saved = JSON.parse(readFileSync(path, 'utf8'));
      mem.setState(saved, null);
    } catch {
      /* fichier corrompu : on repart de zéro */
    }
  }
  // réglages (clés des notifications) dans un fichier voisin, pour survivre aux redémarrages
  const metaPath = `${path}.meta.json`;
  if (existsSync(metaPath)) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(readFileSync(metaPath, 'utf8')))) mem._meta.set(k, v);
    } catch {
      /* ignoré */
    }
  }
  return {
    ...mem,
    async setMetaIfNew(k, data) {
      const ok = await mem.setMetaIfNew(k, data);
      if (ok) {
        mkdirSync(dirname(metaPath), { recursive: true });
        writeFileSync(metaPath, JSON.stringify(Object.fromEntries(mem._meta)));
      }
      return ok;
    },
    async setState(next, etag) {
      const ok = await mem.setState(next, etag);
      if (ok) {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(`${path}.tmp`, JSON.stringify(next));
        renameSync(`${path}.tmp`, path);
      }
      return ok;
    },
  };
}
