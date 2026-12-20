// Stockages possibles pour l'API.
// Interface commune :
//   getState()               -> { data, etag } | null
//   setState(data, etag)     -> true si écrit, false si quelqu'un a écrit entre-temps
//   getPositions(userIds)    -> { [userId]: position }
//   setPosition(userId, pos) / deletePosition(userId)

import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const STATE_KEY = 'state';
const posKey = (uid) => `pos/${uid}`;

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
  };
}

/** En mémoire (tests). */
export function memoryStore() {
  let data = null;
  let version = 0;
  const pos = new Map();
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
    _positions: pos,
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
  return {
    ...mem,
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
