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

  // Application iPhone : elle contient les pages, mais pas le serveur. Elle a donc besoin de
  // l'adresse complète de l'API en ligne, ex. 'https://parklib.netlify.app/api'
  // (ou 'https://parklib.fr/api' une fois le nom de domaine branché).
  appApiBase: 'https://parklib.netlify.app/api',

  // Adresse publique de l'application (liens d'invitation envoyés depuis l'application iPhone).
  publicUrl: 'https://parklib.netlify.app/',
  // Site de présentation (dossier site/) : les liens d'invitation (parrainage) y mènent,
  // avec le code transmis à l'application. '' : les liens mènent directement à l'application.
  siteUrl: 'https://parklib-app.netlify.app/',

  // Contact de l'éditeur (affiché aux comptes suspendus pour contester, et dans les pages légales).
  contactEmail: 'projectvdc78@gmail.com',

  // Connexion « Continuer avec Google » : ID client OAuth (public, ce n'est pas un secret).
  // Créé sur console.cloud.google.com > Google Auth Platform > Clients (type « Application Web »),
  // avec l'adresse du site dans « Origines JavaScript autorisées ».
  // Laisser '' pour ne proposer que les comptes liés au téléphone.
  googleClientId: '242900296128-prmb34vfl99nvrnubes05qk0uq35i8e4.apps.googleusercontent.com',

  // Publicité Google AdSense (facultatif). Laissez vide tant que le site n'est pas validé par AdSense.
  //   client : votre identifiant éditeur, ex. 'ca-pub-1234567890123456'
  //            (AdSense > Compte > Paramètres > Informations sur le compte). Il est public.
  //   slot   : l'ID d'un bloc d'annonces « Display » (AdSense > Annonces > Par bloc d'annonces).
  // Le fichier /ads.txt est produit automatiquement à partir de « client ».
  // Les annonces ne s'affichent jamais pendant une recherche, un départ ou une réservation (conduite).
  adsense: {
    client: '',
    slot: '',
  },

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

  // Guidage jusqu'à la place : calcul d'itinéraire en voiture (format OSRM).
  // Par défaut, le serveur public d'OpenStreetMap (FOSSGIS), gratuit pour un usage modéré.
  // Pour un vrai lancement : votre propre serveur OSRM, ou un service compatible.
  routing: {
    url: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
    attribution: 'Itinéraire : OSRM / FOSSGIS, données © OpenStreetMap',
  },
};
