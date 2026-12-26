// Rythme d'actualisation en mode en ligne : chaque actualisation est un appel au serveur (facturé
// au-delà de l'offre gratuite de Netlify). On n'interroge souvent que lorsqu'une réponse rapide compte.

const SEC = 1000;

/**
 * Délai avant la prochaine actualisation (ms), ou null pour ne plus actualiser
 * (onglet en arrière-plan sans rien en cours : on reprend dès que l'appli revient à l'écran).
 */
export function pollDelayMs(view, { hidden = false, online = true, busy = false, failures = 0 } = {}) {
  if (busy) return 120 * SEC; // limite du jour atteinte : inutile d'insister, on guette seulement la reprise
  if (!online) return Math.min(5 * SEC * 2 ** Math.min(failures, 3), 30 * SEC); // 5, 10, 20, 30 s
  const v = view || {};
  // une décision à prendre ou deux conducteurs qui se rejoignent : réactif
  if (v.reservation || v.proposal || v.giving?.request) return hidden ? 5 * SEC : 3 * SEC;
  // recherche : une proposition laisse 45 s pour répondre, et la notification push actualise tout de suite
  if (v.search) return 10 * SEC;
  // départ en attente d'un conducteur
  if (v.giving) return hidden ? 10 * SEC : 5 * SEC;
  // rien en cours : l'accueil n'affiche que des compteurs du quartier
  return hidden ? null : 30 * SEC;
}

/**
 * Le serveur a-t-il atteint sa limite du jour (offre gratuite de Cloudflare) ? Soit notre API le dit
 * (code « quota »), soit Cloudflare répond à sa place par sa propre page (erreur 1027).
 */
export function isQuotaReply(status, text) {
  if (status < 400) return false;
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* page de Cloudflare, pas notre API */
  }
  if (json?.error) return json.error.code === 'quota';
  return status === 429 || /\b1027\b/.test(text || '');
}

/** Heure de reprise : les limites du jour de Cloudflare repartent de zéro à minuit UTC. */
export const quotaResetAt = (now) => (Math.floor(now / 86400000) + 1) * 86400000;
