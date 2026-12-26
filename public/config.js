// Configuration du site. Modifiez ce fichier pour adapter l'hébergement.
export default {
  // Adresse de l'API (même adresse que les pages) : '/api'.
  apiBase: '/api',

  // Application iPhone : elle contient les pages, mais pas le serveur. Elle a donc besoin de
  // l'adresse complète de l'API en ligne, ex. 'https://app.parkavoo.com/api'
  appApiBase: 'https://app.parkavoo.com/api',

  // Adresse publique de l'application (liens d'invitation envoyés depuis l'application iPhone).
  publicUrl: 'https://app.parkavoo.com/',
  // Site de présentation (dossier site/) : les liens d'invitation (parrainage) y mènent,
  // avec le code transmis à l'application. '' : les liens mènent directement à l'application.
  siteUrl: 'https://parkavoo.com/',

  // Contact de l'éditeur (affiché aux comptes suspendus pour contester, et dans les pages légales).
  contactEmail: 'contact.parkavoo@gmail.com',

  // Connexion « Continuer avec Google » : ID client OAuth (public, ce n'est pas un secret).
  // Créé sur console.cloud.google.com > Google Auth Platform > Clients (type « Application Web »),
  // avec l'adresse du site dans « Origines JavaScript autorisées ».
  // Laisser '' pour ne proposer que les comptes liés au téléphone.
  googleClientId: '242900296128-prmb34vfl99nvrnubes05qk0uq35i8e4.apps.googleusercontent.com',

  // Dons pour soutenir Parkavoo (facultatif) : adresse de votre page de dons (Ko-fi, PayPal, Tipeee…),
  // ex. 'https://ko-fi.com/parkavoo'. Laissez '' pour masquer les boutons « Soutenir Parkavoo ».
  // Un don ne donne ni points ni priorité (une place sur la voie publique ne se vend pas).
  donationUrl: '',

  // Autoriser la « position simulée » (indispensable pour tester sans rouler).
  // À mettre à false pour une utilisation réelle : la triche serait sinon possible.
  allowSimulatedPosition: false,

  // Centre de la carte par défaut (Paris) si la position est inconnue
  defaultCenter: { lat: 48.8566, lng: 2.3522 },

  // Fond de carte : Plan IGN (Géoplateforme), gratuit, sans clé et sans limite d'usage pour les tuiles :
  // https://cartes.gouv.fr/cgu/ (annexe 3). Il ne couvre que la France : ailleurs, l'IGN répond « 404 »
  // et la tuile est demandée à OpenStreetMap (fallbackUrl), dont l'usage doit rester modéré :
  // https://operations.osmfoundation.org/policies/tiles/
  tiles: {
    url:
      'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2' +
      '&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    fallbackUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://cartes.gouv.fr">IGN</a>, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },

  // Recherche d'adresse : Géoplateforme IGN (France, gratuite, sans clé), puis Nominatim
  geocoders: ['geopf', 'nominatim'],

  // Guidage jusqu'à la place, et à pied jusqu'à la voiture : calcul d'itinéraire de l'IGN (Géoplateforme),
  // gratuit et sans clé, quelques demandes par seconde et par téléphone : https://cartes.gouv.fr/cgu/
  // En secours (IGN en panne, ou hors de France) : le serveur public d'OpenStreetMap (OSRM / FOSSGIS),
  // réservé à un usage modéré. '' : pas de secours.
  routing: {
    url: 'https://data.geopf.fr/navigation/itineraire',
    credit: 'Trajet : IGN', // affiché avec les sources de la carte
    fallbackUrl: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
    fallbackFootUrl: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
    fallbackCredit: 'Trajet : OSRM / FOSSGIS',
  },
};
