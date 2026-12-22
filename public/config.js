// Configuration du site. Modifiez ce fichier pour adapter l'hébergement.
export default {
  // Adresse de l'API (même adresse que les pages) : '/api'.
  apiBase: '/api',

  // Application iPhone : elle contient les pages, mais pas le serveur. Elle a donc besoin de
  // l'adresse complète de l'API en ligne, ex. 'https://app.parklib.workers.dev/api'
  // (ou 'https://parkoala.com/api' une fois le nom de domaine branché).
  appApiBase: 'https://app.parklib.workers.dev/api',

  // Adresse publique de l'application (liens d'invitation envoyés depuis l'application iPhone).
  publicUrl: 'https://app.parklib.workers.dev/',
  // Site de présentation (dossier site/) : les liens d'invitation (parrainage) y mènent,
  // avec le code transmis à l'application. '' : les liens mènent directement à l'application.
  siteUrl: 'https://site.parklib.workers.dev/',

  // Contact de l'éditeur (affiché aux comptes suspendus pour contester, et dans les pages légales).
  contactEmail: 'projectvdc78@gmail.com',

  // Connexion « Continuer avec Google » : ID client OAuth (public, ce n'est pas un secret).
  // Créé sur console.cloud.google.com > Google Auth Platform > Clients (type « Application Web »),
  // avec l'adresse du site dans « Origines JavaScript autorisées ».
  // Laisser '' pour ne proposer que les comptes liés au téléphone.
  googleClientId: '242900296128-prmb34vfl99nvrnubes05qk0uq35i8e4.apps.googleusercontent.com',

  // Dons pour soutenir Parkoala (facultatif) : adresse de votre page de dons (Ko-fi, PayPal, Tipeee…),
  // ex. 'https://ko-fi.com/parkoala'. Laissez '' pour masquer les boutons « Soutenir Parkoala ».
  // Un don ne donne ni points ni priorité (une place sur la voie publique ne se vend pas).
  donationUrl: '',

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
    // à pied (« Retrouver ma voiture »)
    footUrl: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
    attribution: 'Itinéraire : OSRM / FOSSGIS, données © OpenStreetMap',
  },
};
