// Stockage sur Cloudflare D1 (même interface que server/stores.js), sans aucun module Node.

const posKey = (uid) => `pos/${uid}`;
const metaKey = (k) => `meta/${k}`;

/**
 * Cloudflare D1 (base SQLite gratuite de Cloudflare). `db` = la liaison D1 (variable DB).
 * Les tables sont créées automatiquement au premier appel : rien à faire dans la console.
 *
 * L'état est un seul document JSON, découpé en morceaux (une ligne D1 est limitée à 2 Mo).
 * Écriture sûre à plusieurs : chaque version a un identifiant aléatoire ; une écriture ne passe
 * que si la version lue est toujours la bonne, et tout se fait dans une seule transaction (batch).
 */
export function d1Store(db, { chunkSize = 1_000_000 } = {}) {
  let ready = null;
  const init = () =>
    (ready ||= db
      .batch([
        db.prepare('CREATE TABLE IF NOT EXISTS pk_version (id INTEGER PRIMARY KEY CHECK (id = 1), v TEXT NOT NULL, parts INTEGER NOT NULL)'),
        db.prepare('CREATE TABLE IF NOT EXISTS pk_state (i INTEGER PRIMARY KEY, data TEXT NOT NULL)'),
        db.prepare('CREATE TABLE IF NOT EXISTS pk_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
      ])
      .catch((e) => {
        ready = null;
        throw e;
      }));
  const newVersion = () => globalThis.crypto.randomUUID();
  return {
    async getState() {
      await init();
      // une seule transaction : la version et les morceaux lus vont ensemble
      const [ver, parts] = await db.batch([db.prepare('SELECT v, parts FROM pk_version WHERE id = 1'), db.prepare('SELECT i, data FROM pk_state ORDER BY i')]);
      const head = ver.results[0];
      if (!head) return null;
      const text = parts.results
        .filter((r) => r.i < head.parts)
        .map((r) => r.data)
        .join('');
      return { data: JSON.parse(text), etag: head.v };
    },
    async setState(data, etag) {
      await init();
      const text = JSON.stringify(data);
      const chunks = [];
      for (let i = 0; i < text.length; i += chunkSize) chunks.push(text.slice(i, i + chunkSize));
      if (!chunks.length) chunks.push('');
      const v = newVersion();
      const first = etag
        ? db.prepare('UPDATE pk_version SET v = ?1, parts = ?2 WHERE id = 1 AND v = ?3').bind(v, chunks.length, etag)
        : db.prepare('INSERT INTO pk_version (id, v, parts) VALUES (1, ?1, ?2) ON CONFLICT (id) DO NOTHING').bind(v, chunks.length);
      // les morceaux ne s'écrivent que si la version vient d'être prise par cette écriture
      const mine = '(SELECT v FROM pk_version WHERE id = 1) = ?';
      const stmts = [
        first,
        ...chunks.map((c, i) => db.prepare(`INSERT INTO pk_state (i, data) SELECT ?1, ?2 WHERE ${mine.replace('?', '?3')} ON CONFLICT (i) DO UPDATE SET data = excluded.data`).bind(i, c, v)),
        db.prepare(`DELETE FROM pk_state WHERE i >= ?1 AND ${mine.replace('?', '?2')}`).bind(chunks.length, v),
      ];
      const out = await db.batch(stmts);
      return out[0].meta.changes === 1;
    },
    async getPositions(uids) {
      if (!uids.length) return {};
      await init();
      const keys = uids.map(posKey);
      const { results } = await db.prepare(`SELECT k, v FROM pk_kv WHERE k IN (${keys.map(() => '?').join(',')})`).bind(...keys).all();
      const out = {};
      for (const r of results) out[r.k.slice(4)] = JSON.parse(r.v);
      return out;
    },
    async setPosition(uid, pos) {
      await init();
      await db.prepare('INSERT INTO pk_kv (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET v = excluded.v').bind(posKey(uid), JSON.stringify(pos)).run();
    },
    async deletePosition(uid) {
      await init();
      await db.prepare('DELETE FROM pk_kv WHERE k = ?1').bind(posKey(uid)).run();
    },
    async getMeta(k) {
      await init();
      const r = await db.prepare('SELECT v FROM pk_kv WHERE k = ?1').bind(metaKey(k)).first();
      return r ? JSON.parse(r.v) : null;
    },
    async setMetaIfNew(k, data) {
      await init();
      const r = await db.prepare('INSERT INTO pk_kv (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO NOTHING').bind(metaKey(k), JSON.stringify(data)).run();
      return r.meta.changes === 1;
    },
  };
}
