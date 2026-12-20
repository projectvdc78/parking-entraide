// Rythme d'actualisation en mode en ligne : chaque actualisation est un appel au serveur (facturé
// au-delà de l'offre gratuite de Netlify). On n'interroge souvent que lorsqu'une réponse rapide compte.

const SEC = 1000;

/**
 * Délai avant la prochaine actualisation (ms), ou null pour ne plus actualiser
 * (onglet en arrière-plan sans rien en cours : on reprend dès que l'appli revient à l'écran).
 */
export function pollDelayMs(view, { hidden = false, online = true, failures = 0 } = {}) {
  if (!online) return Math.min(5 * SEC * 2 ** Math.min(failures, 3), 30 * SEC); // 5, 10, 20, 30 s
  const v = view || {};
  // une décision à prendre ou deux conducteurs qui se rejoignent : réactif
  if (v.reservation || v.proposal || v.giving?.request) return hidden ? 5 * SEC : 3 * SEC;
  // recherche ou départ en attente d'un conducteur : les propositions laissent 45 s pour répondre
  if (v.search || v.giving) return hidden ? 10 * SEC : 5 * SEC;
  // rien en cours : l'accueil n'affiche que des compteurs du quartier
  return hidden ? null : 30 * SEC;
}
