// Frein aux essais de mots de passe en série. Compteurs en mémoire seulement : rien n'est écrit, et
// l'adresse IP est oubliée au bout de la fenêtre.
export function createThrottle({ windowMs = 15 * 60000, maxKeys = 5000 } = {}) {
  const seen = new Map(); // clé -> { n, until }
  const live = (key, now) => {
    const e = seen.get(key);
    if (e && e.until <= now) seen.delete(key);
    return seen.get(key);
  };
  return {
    blocked: (key, max, now) => (live(key, now)?.n || 0) >= max,
    hit(key, now) {
      const e = live(key, now);
      if (e) e.n += 1;
      else {
        if (seen.size >= maxKeys) for (const [k, v] of seen) if (v.until <= now || seen.size >= maxKeys) seen.delete(k);
        seen.set(key, { n: 1, until: now + windowMs });
      }
    },
    clear: (key) => seen.delete(key),
  };
}
