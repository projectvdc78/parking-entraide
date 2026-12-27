// Règles métier calibrables de Parkavoo.
// Toutes les valeurs « à calibrer pendant les tests » du cahier des charges sont ici,
// au même endroit, pour pouvoir les ajuster sans toucher au moteur.

export const RULES = {
  // Conditions d'utilisation (public/conditions.html) : changer la date demande à chacun de les accepter à nouveau
  termsVersion: '2026-12-25',
  // §5 — marge demandée par celui qui cherche (ajoutée à la longueur de son véhicule).
  // Deux choix seulement (« Serré » retiré à la demande de l'équipe).
  comfortMarginCm: { normal: 50, aise: 100 },
  comfortCustomRangeCm: [10, 300],

  // §17 — reconnaître l'autre véhicule
  plateRequired: true, // la plaque est demandée à l'enregistrement d'un véhicule
  plateVisibleChars: 4, // l'autre conducteur ne voit que la fin de la plaque (ex. ••-•23-CD) ; 0 = plaque masquée

  // §6/§7 — espace libre total (devant + derrière) estimé autour du véhicule du donneur.
  // Longueur estimée de la place = longueur du véhicule du donneur + cette valeur.
  // ⚠ À calibrer pendant les tests (cf. §7).
  giverSpaceCm: { normal: 80, aise: 150 },
  giverCustomRangeCm: [0, 400],

  // §32 — longueur estimée d'une place signalée sans véhicule repère
  reportLengthCm: { normal: 500, aise: 600 },
  reportCustomRangeM: [3, 8],

  // Largeur : un véhicule plus large que celui du donneur + tolérance n'est pas proposé
  widthToleranceCm: 25,

  // §10 — délais proposés au donneur
  departureDelaysMin: [0, 5, 10, 15, 20, 30],
  departureCustomRangeMin: [1, 60],

  // §12 — temps compatible
  nowMaxEtaMin: 8, // « Maintenant » / urgence : temps d'arrivée maximal accepté
  minTimeWindowMin: 3, // fenêtre minimale même si le départ est imminent

  // §15/§16 — délais de réponse (à calibrer, cf. §38)
  offerTimeoutS: 45, // le chercheur a 45 s pour répondre à une proposition
  giverResponseTimeoutS: 60, // sans réponse du donneur, la réservation est confirmée automatiquement

  // §23 — retard
  lateToleranceMin: 2,
  waitMoreOptionsMin: [2, 5, 10],
  latePromptAutoCloseMin: 15, // si le donneur ne répond plus du tout, la réservation expire
  singleConfirmCloseMin: 10, // une seule des deux confirmations : clôture automatique après ce délai (§28)
  reservationMaxMin: 75, // garde-fou : aucune réservation ne dure plus longtemps

  // §20 — rappel au donneur quand le conducteur arrive dans X min
  giverReminderEtaMin: 3,

  // §22 — détection de proximité (30 à 50 m au départ, à ajuster en ville)
  proximityM: 50,
  maxAccuracyBonusM: 30, // on tolère une partie de l'imprécision GPS annoncée
  transmissionCoherenceM: 120, // §28 — les deux téléphones doivent être près de la place

  // §19 — confidentialité : position approximative du donneur tant qu'il est loin de sa voiture
  giverPreciseWithinM: 150,
  approxGridM: 250,
  giverNearCarM: 80, // « Paul est bientôt à son véhicule »
  livePositionMaxAgeS: 120,
  // Conducteur en route : sans position reçue depuis ce délai (Waze ou Maps ouvert, réseau coupé…),
  // celui qui attend est prévenu que la position n'est plus à jour
  positionLostAfterS: 30,

  // §29/§30 — points et anti-triche
  pointsPerTransmission: 10,
  giverRewardCooldownMin: 30,
  // Deux mêmes personnes, dans un sens ou dans l'autre : une récompense par 24 h, et 3 par mois au plus.
  // Au-delà, l'échange reste possible mais ne rapporte plus ni points, ni fiabilité, ni place au classement.
  // Le compteur repart à zéro le 1er de chaque mois (heure de Paris).
  pairRewardCooldownH: 24,
  pairRewardMaxPerMonth: 3,

  // §32 — signalements
  reportTtlMin: 5,
  reportMinIntervalS: 60,
  reportMaxPerHour: 10,
  reportFlagsToHide: 2,

  // §33 — une annonce sans preneur devient un signalement après ce délai
  spotGraceAfterReadyMin: 5,

  // Calcul d'itinéraire simplifié (MVP : distance à vol d'oiseau × facteur de détour)
  citySpeedKmh: 22,
  detourFactor: 1.35,
  walkMPerMin: 75,

  // Rayon de recherche : 800 m au maximum, élargissement automatique compris
  maxSearchRadiusM: 800,

  // §9 — rayon intelligent
  extendedRadius: {
    factor: 0.5, // jusqu'à +50 % du rayon demandé…
    maxExtraM: 500, // … sans dépasser +500 m
    longSearchMin: 5, // après 5 min de recherche, on élargit un peu plus
    longSearchExtraFactor: 0.25,
    minInRadiusCandidates: 2, // s'il y a déjà 2 candidats dans le rayon, on n'élargit pas
  },

  // §14/§35 — « temps proches » : écart en dessous duquel on départage par les points
  closeEtaMin: 1,

  // Une recherche sans résultat s'arrête automatiquement après ce délai
  searchMaxMin: 45,

  // Mise à jour de la position d'un chercheur dans l'état partagé (limite les écritures)
  searchPosMinMoveM: 75,
  searchPosMinAgeS: 45,

  // §25/§31 — fiabilité (indice sur 100)
  reliability: {
    initial: 100,
    min: 0,
    max: 100,
    successBonus: 1,
    windowDays: 30,
    quickCancelS: 60, // annulation « très rapide » : aucun impact
    earlyCancelRatio: 0.4, // annulation avant 40 % du trajet prévu…
    earlyCancelMinLeftMin: 3, // … et au moins 3 min avant l'arrivée prévue : faible impact
    earlyCancel: -2,
    lateCancel: -6,
    noShow: -12, // absence sans prévenir
    noShowFarM: 2000, // trop loin de la place au moment de la réattribution
    lateRepeat: [0, -3, -5], // 1er retard (sur 30 j) : rien, 2e : -3, 3e et + : -5
    fakeReportRepeat: [0, -3, -5],
    badSpotRepeat: [0, -2, -3],
    giverLeftNearArrival: -8,
  },

  // Parrainage (ajouté à la demande de l'équipe, hors cahier des charges). La récompense arrive
  // seulement quand le filleul réussit son premier échange avec quelqu'un d'autre que son parrain.
  referral: {
    sponsorPoints: 10, // pour le parrain
    welcomePoints: 5, // pour le filleul
    maxRewarded: 10, // filleuls récompensés au maximum par parrain (anti-triche)
    applyWithinDays: 7, // un code se saisit dans les 7 jours qui suivent l'inscription
  },
  // Notes entre conducteurs (ajoutées à la demande de l'équipe). Après un échange réussi, chacun
  // note l'autre de 1 à 5 étoiles. La moyenne n'est montrée qu'à partir de quelques avis, pour
  // qu'on ne puisse pas deviner qui a donné quelle note.
  rating: {
    minToShow: 3, // avis nécessaires avant d'afficher la moyenne
    windowDays: 7, // délai pour noter un échange
  },
  // Signalements et blocages. Un signalement n'est possible qu'envers quelqu'un avec qui on a eu
  // une réservation. Plusieurs signalements de personnes différentes suspendent le compte.
  moderation: {
    suspendAfter: 3, // conducteurs différents qui signalent le même compte…
    windowDays: 90, // … sur cette durée
    suspendDays: 14, // durée de la suspension automatique
    maxBlocked: 100,
    chatKeepDays: 90, // conversation jointe à un signalement : effacée après ce délai (ou dès que c'est classé)
  },
  // Messages entre celui qui arrive et celui qui part, pendant l'échange seulement (ajoutés à la
  // demande de l'équipe). Filtrés par moderation.js ; gardés un jour pour pouvoir être signalés.
  chat: {
    maxLength: 160,
    minIntervalS: 2,
    maxPerWindow: 10, // messages au plus…
    windowMin: 3, // … sur cette durée
    maxPerExchange: 60,
    repeatS: 30, // le même message tout prêt ne repart pas avant
    strikesToMute: 3, // messages bloqués pour insulte : plus de texte libre pour cet échange
    strikeWindowDays: 30,
    waitMoreMin: 5, // « Je vous attends 5 minutes de plus » repousse vraiment l'heure limite
    waitMoreMax: 6, // … au plus autant de fois
    keepHours: 24,
    freeTextMaxSpeed: 2, // m/s : au-dessus, on roule, l'appli ne propose plus d'écrire
  },
  partners: { keepDays: 30, max: 20 }, // derniers échanges gardés (pour noter ou signaler)

  // Membres fondateurs : les premiers inscrits reçoivent un numéro (1, 2, 3…), jamais réutilisé.
  // Ni points ni priorité : le numéro, la voiture dorée sur la carte et la carte à partager.
  founders: { max: 10000 },

  // Nettoyage de l'état partagé
  pruneEndedAfterMin: 60,
  inactiveAccountDays: 730, // compte sans aucune connexion pendant 2 ans : supprimé (RGPD)
  inboxMaxItems: 30,
  inboxMaxAgeMin: 180,
  historyMaxItems: 40,
};

export const COMFORT_LABELS = {
  normal: 'Normal',
  aise: "À l'aise",
  perso: 'Personnalisé',
};

export const COMFORT_HINTS = {
  normal: 'Je veux un espace normal',
  aise: 'Je préfère beaucoup de marge',
  perso: 'Je choisis ma marge',
};

/** Gratuite ou payante : dit par celui qui part (ou qui signale). Absent = non précisé. */
export const SPOT_PRICES = {
  free: { label: 'Gratuite', sentence: 'Place gratuite.' },
  paid: { label: 'Payante', sentence: 'Place payante.' },
};

/** Zones spéciales : informatif, l'appli ne vérifie pas le droit de s'y garer (le panneau fait foi). */
export const SPOT_ZONES = {
  blue: { label: 'Zone bleue', hint: 'Disque obligatoire', sentence: 'Zone bleue : disque obligatoire.' },
  resident: { label: 'Résidents', hint: 'Selon le panneau', sentence: 'Zone résidents : lisez le panneau.' },
  pmr: { label: 'Handicap', hint: 'Carte obligatoire', sentence: 'Place handicap : carte obligatoire.' },
  electric: { label: 'Recharge', hint: 'Voitures électriques', sentence: 'Place de recharge : voitures électriques seulement.' },
  delivery: { label: 'Livraison', hint: 'Selon les horaires', sentence: 'Place de livraison : lisez le panneau.' },
  other: { label: 'Autre', hint: 'Lire le panneau', sentence: 'Règle spéciale : lisez le panneau.' },
};

/** Motifs de signalement d'un conducteur */
export const FLAG_REASONS = {
  no_show: "Ne s'est pas présenté",
  place: 'Place inexistante ou déjà prise',
  vehicle: 'Véhicule différent de celui annoncé',
  message: 'Message insultant ou déplacé',
  rude: 'Comportement agressif ou insultant',
  dangerous: 'Conduite dangereuse',
  cheat: 'Faux profil ou triche aux points',
  other: 'Autre problème',
};

/** Messages tout prêts, en un appui (celui qui arrive : seeker ; celui qui part : giver). */
export const QUICK_MESSAGES = {
  seeker: [
    { id: 'traffic', text: 'Je suis dans les bouchons, j’aurai un peu de retard.' },
    { id: 'wait', text: 'Pouvez-vous m’attendre 5 minutes de plus ?' },
    { id: 'soon', text: 'J’arrive dans 2 minutes.' },
    { id: 'here', text: 'Je suis dans la rue, je vous cherche.' },
    { id: 'thanks', text: 'Merci beaucoup !' },
  ],
  giver: [
    { id: 'ok', text: 'D’accord, je vous attends.' },
    { id: 'wait5', text: 'Je vous attends 5 minutes de plus.' },
    { id: 'coming', text: 'J’arrive à ma voiture.' },
    { id: 'incar', text: 'Je suis dans ma voiture.' },
    { id: 'hurry', text: 'Je ne pourrai pas attendre longtemps.' },
  ],
};
