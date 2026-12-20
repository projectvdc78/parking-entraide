// Configuration du site. Modifiez ce fichier pour adapter l'hébergement.
export default {
  // Mode démo (conducteurs virtuels, tout se passe dans le navigateur) :
  //   'code' : caché ; accessible seulement avec le code défini sur Netlify (variable DEMO_CODE).
  //            Sans variable DEMO_CODE, la démo n'est proposée à personne.
  //   'open' : accessible à tous (utile pour une vitrine sur GitHub Pages, sans serveur)
  //   'off'  : supprimé
  demo: 'code',

  // Adresse de l'API. Sur Netlify : '/api'.
  // Si le site est sur GitHub Pages et l'API sur Netlify : 'https://VOTRE-SITE.netlify.app/api'
  apiBase: '/api',

  // Connexion « Continuer avec Google » : ID client OAuth (public, ce n'est pas un secret).
  // Créé sur console.cloud.google.com > Google Auth Platform > Clients (type « Application Web »),
  // avec l'adresse du site dans « Origines JavaScript autorisées ».
  // Laisser '' pour ne proposer que les comptes liés au téléphone.
  googleClientId: '242900296128-prmb34vfl99nvrnubes05qk0uq35i8e4.apps.googleusercontent.com',

  // Autoriser la « position simulée » (indispensable pour tester sans rouler).
  // À mettre à false pour une utilisation réelle : la triche serait sinon possible.
  allowSimulatedPosition: false,

  // Centre de la carte par défaut (Paris) si la position est inconnue
  defaultCenter: { lat: 48.8566, lng: 2.3522 },

  // Fond de carte (OpenStreetMap). Respectez la politique d'usage des tuiles :
  // https://operations.osmfoundation.org/policies/tiles/ — pour un vrai lancement,
  // prenez un fournisseur de tuiles (MapTiler, Stadia, IGN…).
  tiles: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },

  // Recherche d'adresse : Géoplateforme IGN (France, gratuite, sans clé), puis Nominatim
  geocoders: ['geopf', 'nominatim'],
};
