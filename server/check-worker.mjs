// Garde-fou, lancé par Cloudflare avant chaque mise en ligne (wrangler.jsonc > build).
// Un autre Worker branché sur ce dépôt publierait une copie vide de l'appli et lui prendrait son adresse
// (c'est arrivé une fois) : seul le Worker « app », qui contient les comptes, a le droit de la publier.
const APP = 'app';
const target = process.env.WRANGLER_CI_OVERRIDE_NAME; // nom du Worker en cours de mise en ligne chez Cloudflare
if (target && target !== APP) {
  console.error(`Mise en ligne refusée : le Worker « ${target} » n'est pas l'appli (« ${APP} »). Il peut être supprimé dans Cloudflare.`);
  process.exit(1);
}
