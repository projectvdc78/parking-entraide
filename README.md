# Parkavoo

Application web mobile (PWA) pour **transmettre sa place de stationnement** à un conducteur qui en cherche une.
Prototype MVP réalisé d'après le *Cahier des charges fonctionnel complet* (39 sections) : chaque règle
du moteur indique la section qu'elle applique (ex. `§13`).

> **J'aide les autres → je gagne des points → je suis prioritaire quand j'ai besoin d'une place.**

L'objectif du MVP (§37) est de **prouver que la transmission d'une place entre deux téléphones fonctionne** :
annonce du départ, choix du bon conducteur (taille, temps, points), réservation, guidage réciproque,
double confirmation et points.

---

## Pour qui

Une seule version, pour les vrais utilisateurs : l'appli <https://app.parkavoo.com>
(hébergée sur Cloudflare ; site de présentation : <https://parkavoo.com>)
(comptes, annonces, réservations et points sur le serveur). Il n'y a plus de mode démo : pour essayer,
il faut deux téléphones (ou deux fenêtres en local, voir plus bas).

---

## Démarrer en local

Prérequis : **Node.js 20 ou plus**.

```bash
npm install
```

```bash
npm run dev
```

Ouvrez <http://localhost:8888>. Le serveur de développement sert le site **et** l'API, avec exactement
le même code que la fonction Netlify (état enregistré dans `.data/dev-state.json`).

- `npm run dev -- --memory` : état en mémoire, effacé à l'arrêt.
- `ADMIN_CODE=uneLonguePhrase npm run dev` : active la page de modération `/admin.html` en local.
- `npm run dev -- --static` : pages seules, sans API (comme dans l'application iPhone).
- Le bouton Google ne fonctionne en local que si `http://localhost:8888` est dans les origines
  autorisées du client Google (voir plus bas) ; sinon, « Créer mon compte » (e-mail) ou « Continuer sans compte ».

**Tester à deux sur un seul ordinateur** : ouvrez une fenêtre normale et une fenêtre de navigation
privée (chacune a son propre compte), puis utilisez la **position simulée** : « Me placer sur la
carte », et pendant une réservation le trajet se fait tout seul (boutons *Arrêt / Normal / Rapide*).
Elle n'est proposée qu'en local (`localhost`) ou si `allowSimulatedPosition: true` dans
`public/config.js` : laissez `false` pour les vrais utilisateurs (sinon on pourrait tricher sur sa position).

> Sur téléphone, le GPS du navigateur exige **HTTPS** : pour tester avec deux vrais téléphones,
> utilisez l'adresse en ligne (Cloudflare, gratuit) plutôt que l'adresse locale.

---

## Déployer

### Cloudflare — gratuit, recommandé

Cloudflare héberge les pages (`public/`), l'API et les données (un **Durable Object**, voir
« Stockage » dans Architecture). Offre gratuite : les mises en ligne ne coûtent rien, les pages sont servies sans limite, et l'API a environ 100 000 appels par jour
(au-delà, elle répond en erreur jusqu'à minuit UTC, sans rien facturer ni couper le site pour le mois).
Chaque envoi sur GitHub met le site à jour tout seul.

En ligne : appli **https://app.parkavoo.com** (Worker `app`), site de présentation
**https://parkavoo.com** (Worker `site`), nom de domaine acheté chez Cloudflare (*Domains*).
Les domaines sont branchés par `routes` dans `wrangler.jsonc` et `site/wrangler.jsonc`. Les anciennes adresses
`app.` et `site.parkoom.workers.dev` marchent encore : la première garde les comptes des téléphones déjà installés,
la seconde renvoie vers le nouveau site (`site/site.js`).

**Nom et logo.** L'appli s'appelle **Parkavoo** (avant : Parklib, puis Parkoom). Le logo est le nom
écrit « Parkav∞ ». Classe `.wordmark` : tout le mot sur un panneau bleu, comme celui d'un parking ; `.pk` : le « P » en blanc, le reste est noir. Classe `.oo` : les deux « o » restent du vrai texte ; par-dessus,
un infini de la même couleur et de la même épaisseur que les lettres, avec un fin pointillé qui rappelle une route. Aucun
dessin à côté. Icônes sur fond foncé : `public/icons/icon.svg` (le mot, pour l'écran d'accueil), `icon-maskable.svg` (Android)
et `favicon.svg` (l'infini seul, pour les onglets ; copié dans `site/img/logo.svg`). Partout ailleurs dans les textes,
on écrit « Parkavoo ». L'ancien nom reste volontairement dans quelques identifiants techniques
(`ParklibState`, liaison `PARKLIB`, base D1 `parklib`) : renommer le stockage ferait perdre les comptes.
`tests/brand.test.js` vérifie que l'ancien nom n'apparaît nulle part à l'écran.

Deux façons, le même code :

**Workers (ce que Cloudflare propose par défaut)** — réglages dans `wrangler.jsonc` (application) et
`site/wrangler.jsonc` (site de présentation), entrée `server/worker.js`.

1. <https://dash.cloudflare.com> : créer un compte. Le stockage (Durable Object `ParklibState`) est créé tout
   seul à la première mise en ligne. L'ancienne base D1 `parklib` (liaison `DB`) n'est relue qu'une fois, à
   ce moment-là ; elle reste comme copie de secours de l'état d'avant.
2. *Workers & Pages → Create → Import a repository* → le dépôt GitHub. Nom du Worker : `app`.
   Commande de mise en ligne : `npx wrangler deploy` (proposée par défaut).
3. Site de présentation : un 2ᵉ Worker sur le même dépôt (`site`), avec la commande
   `npx wrangler deploy --config site/wrangler.jsonc` (*Settings → Build → Deploy command*), ou
   `npx wrangler deploy` si la case *Path* du build contient `site`.
4. Worker `app` → *Settings → Variables and Secrets* : `ADMIN_CODE` (type *Secret*).
5. Les adresses sont en `https://<worker>.<sous-domaine>.workers.dev` (onglet *Domains* du Worker ; le
   sous-domaine du compte se change dans *Workers & Pages → Account details → Subdomain*). Ajouter celle
   de l'appli aux origines JavaScript autorisées du client Google.

**Pages** — dossier `functions/` (→ `server/cloudflare.js`) : *Create → Pages → Connect to Git*, Build
output directory `public`, puis *Settings → Bindings → D1* nommée `DB` ; site de présentation : Build
output directory `site`.

**Essais des branches** : à chaque pull request, Cloudflare lance `npx wrangler preview`, réglé par le bloc
`previews` de chaque `wrangler.jsonc`. L'essai a ses propres données, vides au départ : il ne lit jamais la base
`parklib` (`PREVIEW`, dans `findDatabase`), et n'a pas d'adresse publique (`preview_urls: false`).

En cas de changement d'adresse : `site/site.js` (`APP_URL`), `site/index.html` (liens, `og:url`,
`og:image`, `canonical`), `site/img/qr-installer.svg` et `public/config.js` (`siteUrl`, `publicUrl`,
`appApiBase`).

En local, la version Cloudflare se lance avec `npx wrangler dev` (stockage local) ;
`E2E_EXTERNAL=1 E2E_ONLINE_PORT=8787 npm run test:e2e` y passe les scénarios navigateur.

### Netlify (ancienne solution)

L'appli a d'abord été hébergée sur Netlify (`parklib.netlify.app`) ; le code reste compatible.

Attention : sur l'offre gratuite de Netlify (300 crédits par mois), **chaque mise en ligne coûte
15 crédits** (et le dépôt en déclenche deux : l'application et le site de présentation). Crédits épuisés,
les sites sont mis en pause jusqu'au mois suivant.

Netlify héberge le site (`public/`) **et** l'API (`netlify/functions/api.mjs`), avec le stockage
**Netlify Blobs** fourni automatiquement : aucune base de données ni clé à configurer. Le même code
tourne sur Cloudflare et Netlify (les notifications n'utilisent que la cryptographie standard WebCrypto).

1. Poussez le projet sur GitHub.
2. Sur <https://app.netlify.com> : *Add new site → Import an existing project →* choisissez le dépôt.
3. Laissez les réglages proposés : ils viennent de `netlify.toml` (dossier publié `public`, fonctions
   dans `netlify/functions`, Node 22). Cliquez sur *Deploy*.
4. Ouvrez l'adresse `https://<votre-site>.netlify.app` sur deux téléphones.
5. Page de modération (signalements) : *Site configuration → Environment variables → Add a variable*,
   nom `ADMIN_CODE`, valeur : une longue phrase (12 caractères ou plus). Puis *Deploys → Trigger deploy →
   Deploy site*, et ouvrez `/admin.html`.

En ligne de commande, c'est aussi possible :

```bash
npx netlify-cli deploy --prod
```

(Le glisser-déposer « Netlify Drop » ne gère pas les fonctions : l'application n'y fonctionnerait pas.)

### Compte par e-mail et mot de passe

Sans Google, « Créer mon compte » demande un pseudonyme, un e-mail et un mot de passe ; « J'ai déjà un compte »
retrouve le même profil sur un autre téléphone. Un profil sans compte peut en recevoir un plus tard dans *Mon
profil* (points et véhicules gardés). Règles dans `public/js/core/account.js`, écrans dans `ui/account-form.js`.

- **Le mot de passe n'est jamais envoyé** : le téléphone en calcule une clé (PBKDF2, 600 000 tours), et le serveur
  n'en garde qu'une empreinte salée. Le calcul est fait par le téléphone car le plan gratuit de Cloudflare limite
  beaucoup le temps de calcul. Ne changez jamais `SALT_PREFIX` ni `KDF_ROUNDS` : plus personne ne pourrait entrer.
- **Essais en série** freinés (`server/throttle.js`, en mémoire) : 10 échecs par quart d'heure pour un e-mail depuis
  une même connexion, 60 par e-mail, 40 par connexion.
- **Changer de mot de passe** déconnecte les autres téléphones.
- **Mot de passe oublié** : l'application n'envoie pas d'e-mail automatique (payant chez Cloudflare vers des
  adresses quelconques). La personne écrit à l'adresse de contact ; sur `/admin.html`, « Mot de passe oublié » →
  taper l'e-mail du compte → « Envoyer le code », uniquement à cette adresse. Le code est valable 48 heures et une
  seule fois. L'adresse e-mail n'est pas vérifiée à l'inscription : le code prouve à qui elle appartient.

### Connexion avec Google

À l'accueil, « Continuer avec Google » crée le profil ou le retrouve : pseudonyme, véhicules, points et
historique suivent la personne sur tous ses téléphones. « Continuer sans compte » reste possible
(profil lié au téléphone), et un tel profil peut être rattaché à Google plus tard depuis *Mon profil*.
Les autres conducteurs ne voient toujours que le pseudonyme.

L'ID client Google est dans `public/config.js` (`googleClientId`). Il est public, ce n'est pas un secret.
Le serveur vérifie la signature du jeton envoyé par Google (avec les clés publiques de Google), qu'il est
bien destiné à cet ID client et qu'il n'a pas expiré. Il ne garde que l'identifiant Google du compte :
ni e-mail, ni nom, ni photo.

Réglages dans <https://console.cloud.google.com>, *Google Auth Platform* :

1. *Clients* → votre client « Application Web » → **Origines JavaScript autorisées** : ajoutez
   `https://app.parkavoo.com`. Pour tester
   en local : `http://localhost` et `http://localhost:8888`. Aucune URI de redirection n'est nécessaire.
2. *Audience* → **Publier l'application** : tant qu'elle est « en test », seuls les comptes ajoutés
   comme testeurs peuvent se connecter.
3. *Branding* : nom de l'application et e-mail d'assistance. Google peut demander un lien vers une
   politique de confidentialité.

Les aperçus de déploiement de Netlify (`deploy-preview-…--<votre-site>.netlify.app`) ont une autre
adresse : le bouton Google n'y fonctionne que si elle est ajoutée aux origines autorisées.

Pour changer d'ID client sans toucher au code : variable Netlify `GOOGLE_CLIENT_ID` (elle remplace
celle de `config.js`, pour le serveur comme pour le bouton). Pour retirer la connexion Google :
`googleClientId: ''` dans `public/config.js`.

### Notifications push

Rien à configurer. Une fois activées par l'utilisateur (carte « Être prévenu même appli fermée » sur
l'accueil, ou « Mon profil »), le téléphone est prévenu même appli fermée : proposition de place, demande
pour votre place, arrivée du conducteur, retard, annulation, transmission… Les clés qui signent les envois
(VAPID) sont créées automatiquement au premier besoin et gardées dans le stockage Netlify Blobs. Pour les
fixer vous-même : variables `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` dans Netlify (à générer avec
`npx web-push generate-vapid-keys` ; la clé privée ne doit jamais être publiée). Changer ces clés oblige
chaque téléphone à réactiver les notifications.

Les messages sont chiffrés pour le téléphone destinataire (Google, Apple ou Mozilla les transmettent sans
pouvoir les lire). Celui qui vient d'agir n'est pas notifié tant que son appli est à l'écran. Les adresses
d'abonnement refusées par le service (téléphone désabonné) sont oubliées automatiquement.

### Guidage GPS jusqu'à la place

Rien à configurer. Dès qu'une place est proposée, l'itinéraire en voiture apparaît sur la carte ;
pendant la réservation, le conducteur qui arrive est guidé dans l'appli : prochaine consigne en grand
**en haut de la carte** (« 120 m — Tournez à droite, rue de Rivoli »), distance et temps restants, **consignes à voix
haute** (bouton haut-parleur sur la carte), **nouvel itinéraire** si l'on s'écarte du trajet, et l'écran reste allumé.
Bouton « Waze, Maps » pour ouvrir le trajet dans **Waze**, **Google Maps** ou **Plans** (iPhone), avec le trafic en
temps réel. Même guidage pour rejoindre une place signalée (bouton « Y aller »).

**La carte suit le conducteur** (`public/js/ui/map.js`, `mapMode` dans `app.js`) : flèche tournée dans le sens de la
marche (cap du GPS, sinon calculé entre deux positions : `services/position.js`), posée sur la route à moins de 25 m du
trajet, qui glisse d'un point à l'autre ; la route devant soi reste visible ; zoom plus fort à l'approche. Un bouton
montre tout le trajet, un autre recentre ; carte déplacée à la main : elle revient toute seule après 15 s de guidage.
Le cap et la vitesse ne sont jamais envoyés au serveur. Celui qui part voit la carte se resserrer quand l'autre approche.

### Tout sur une page

Accueil, formulaires, recherche, proposition et échange tiennent sans défiler dès 360 × 640 et 375 × 560 (vérifié par le
test `fits` du parcours navigateur) : le panneau prend la hauteur de son contenu, la carte prend le reste. L'accueil
n'affiche qu'un message à la fois, du plus urgent au moins urgent.

### Messages entre les deux conducteurs

Pendant un échange, bouton « Message » : messages tout prêts (`QUICK_MESSAGES`, `core/rules.js`) en un appui, ou texte de
160 caractères, à l'arrêt seulement (champ fermé au-dessus de 2 m/s). « Je vous attends 5 minutes de plus » repousse
vraiment l'heure limite. Message reçu : son, notification, bandeau « Répondre », et lecture à voix haute pour celui qui
conduit. Réglages : `RULES.chat`.

- **Dictée** : bouton « Parler » (`services/dictation.js`, API Web Speech du navigateur). La voix devient du texte dans le
  champ ; on relit, puis on envoie. À l'arrêt seulement, comme l'écriture ; l'appli se tait pendant l'écoute. Aucun son
  n'arrive au serveur : la transcription est faite par le navigateur. Le bouton n'apparaît que là où la dictée marche :
  pas sur iPhone ni iPad, ni dans Firefox. Si elle échoue ailleurs, il disparaît et l'appli propose le micro du clavier.
- **Toujours fermable** : les fenêtres suivent la partie visible de l'écran (`useVisibleArea`, clavier ouvert compris), les
  messages d'information laissent la place du bouton « Fermer », et la discussion se ferme avec l'échange.
- **Filtre** (`core/moderation.js`, sur le serveur) : insultes, menaces, téléphone, e-mail, réseaux, liens et argent. Un
  message bloqué n'est ni transmis ni gardé. Après 3 messages insultants : messages tout prêts seulement.
- **Signalement** : la conversation est jointe. L'équipe la lit sur `/admin.html`, puis choisit « Problème confirmé :
  avertir » (avertissement avec le motif, sans le nom de l'auteur) ou « Rien de grave » (ne compte plus pour la suspension).
- **Durée** : effacés 24 h après l'échange ; copie d'un signalement effacée après la décision, 90 jours au plus.

Les itinéraires viennent de l'IGN (Géoplateforme, `data.geopf.fr/navigation`, ressource `bdtopo-osrm`), gratuit et sans clé.
Si l'IGN ne répond pas en 6 s, ou hors de France, l'appli demande au serveur OSRM public d'OpenStreetMap (FOSSGIS), à usage
modéré. Réglages : `routing` dans `public/config.js` ; lecture des deux formats : `parseIgn` et `parseOsrm` (`core/route.js`).
L'IGN ne donne pas le numéro de sortie des ronds-points : la consigne est « Prenez le rond-point », puis « Sortez du
rond-point, … ». Ses noms de rues en capitales sont remis en forme (`streetName`).
Si le service ne répond pas, l'appli le dit ; le bouton « Waze, Maps » reste utilisable.

### Choisir un endroit (recherche, départ, signalement)

Les trois formulaires utilisent le même sélecteur (`public/js/ui/place-picker.js`), comme une appli de
cartes :

- **Barre de recherche** : adresses **et lieux** (gare, magasin, monument, parking…) de la Géoplateforme de
  l'IGN (France, gratuite, sans clé), les plus proches en premier ; Nominatim (OpenStreetMap) en secours.
- **Ma position** : la position GPS, avec l'adresse affichée en dessous.
- **Choisir sur la carte** : la carte passe en plein écran avec un repère fixe au centre ; on déplace la
  carte (ou on la touche) et l'adresse sous le repère s'affiche en bas avant de **Valider cet endroit**.

L'adresse d'un point (`reverseAddress` dans `public/js/services/geocode.js`) est aussi affichée pour la
voiture garée sur l'accueil et dans le formulaire de départ.

### Langues (français, anglais)

- Boutons **Français / English** sur le premier écran et dans « Mon profil ». Sans choix, l'appli suit la langue du téléphone (français si le téléphone est en français, anglais sinon).
- Le texte de référence reste le français dans le code. `public/js/core/i18n.js` traduit tout ce qui s'affiche à partir d'un dictionnaire « texte français → traduction » (`i18n-en.js`, `i18n-en-ui.js`, `i18n-en-guide.js`). Une entrée peut contenir des trous : `'Reste {a} · environ {b}'`.
- Sont traduits : les écrans, les messages du serveur, les consignes vocales du guidage (voix anglaise), les heures (18:25), les nombres (1.5 km) et **les notifications push** (la langue est enregistrée sur le profil).
- **Pages d'information en anglais** : `about.html`, `privacy.html`, `legal-notice.html` (en face de `a-propos.html`, `confidentialite.html`, `mentions-legales.html`). Un bouton en haut de chaque page passe à l'autre langue ; les liens de l'appli suivent la langue choisie. La version française reste la version de référence : **modifier les deux** quand une règle change.
- **Site de présentation en anglais** : `site/en/index.html` (adresse `https://parkavoo.com/en/`), avec ses captures dans `site/img/en/`. Les deux pages se signalent l'une l'autre aux moteurs de recherche (`hreflang`). Un visiteur dont le téléphone n'est pas dans la langue de la page voit un petit bandeau « View this page in English » / « Voir cette page en français » (pas de redirection automatique).
- Les liens du site anglais ouvrent l'appli avec `?lang=en` : elle démarre directement en anglais.
- Reste en français : la page de modération (`/admin.html`).
- **Ajouter une langue** : copier les fichiers `i18n-en*.js` (par exemple en `i18n-es*.js`), traduire les valeurs, puis l'ajouter à `LANGS` et `DICTS` dans `i18n.js`.
- Vérifier que tout est traduit : `E2E_I18N_COLLECT=textes.json npm run test:e2e` relève tous les textes affichés pendant les tests.

### Commentaires des utilisateurs (« Donner mon avis »)

- Lien en bas de l'accueil et section « Votre avis » dans « Mon profil » : idée, problème ou autre, 1 000 caractères, e-mail facultatif pour une réponse.
- Limites : 5 messages par jour et par personne, 30 secondes entre deux messages ; 300 messages gardés au plus, pendant 1 an.
- Lecture sur la page de modération (`/admin.html`) : « Traité », « Supprimer », lien pour répondre par e-mail. Si le compte est supprimé, le message reste sans pseudonyme ni e-mail.

### Adresses favorites, alertes, « Retrouver ma voiture », classement du quartier

- **Adresses** (Maison, Travail, ou un autre nom) : « ☆ Enregistrer cette adresse » sous l'endroit choisi ;
  elles s'affichent ensuite en un appui sous la barre de recherche. Gardées sur le serveur avec le compte
  (10 au plus), supprimables dans *Mon profil*.
- **Alertes** (bouton « Alertes » de l'accueil) : un endroit, une distance (300, 500 ou 800 m), des jours
  et une plage horaire, à l'heure du téléphone (fuseau envoyé avec l'alerte ; une plage peut passer minuit,
  « de 0 h à 0 h » = toute la journée). Quand un départ est annoncé (et pas pris tout de suite par un
  conducteur qui cherche) ou qu'une place est signalée dans la zone, la personne reçoit une notification
  (au plus une toutes les 10 min par alerte, rien si elle cherche déjà) et un bandeau « Chercher une place
  là-bas » qui pré-remplit la recherche. 5 alertes au plus.
- **Recherche sans résultat** : tant que personne ne part près de la destination, l'écran de recherche propose
  « Créer une alerte ici » (endroit, distance, jours et heures déjà remplis ; la recherche continue).
  Si la recherche s'arrête toute seule
  (`searchMaxMin`), l'accueil propose le même bouton pendant 1 h.
- **Retrouver ma voiture** : sur l'accueil quand la voiture est garée, guidage **à pied** (IGN, profil
  `pedestrian`, OSRM en secours), voix, Google Maps / Plans à pied, écran
  allumé, et le guidage reprend après un rafraîchissement.
- **Classement du quartier** (bouton « Classement ») : conducteurs à moins de 3 km, 30 derniers jours,
  rangés par places transmises (seulement celles qui ont rapporté des points, pour éviter la triche entre
  amis) puis par signalements jugés utiles (premier « merci »). Le quartier de chaque aide est gardé à
  ~100 m près, 90 jours. On peut ne pas apparaître (*Mon profil* ou l'écran du classement).

### Dons

Mettez l'adresse de votre page de dons (Ko-fi, PayPal, Tipeee…) dans `donationUrl` de `public/config.js`
**et** dans `DONATION_URL` de `site/site.js`. Tant qu'elle est vide, rien n'est affiché. Sinon : partie
« Soutenir Parkavoo » dans *Mon profil*, petit lien en bas de l'accueil et après un échange réussi, réponse
dans *Règles de l'appli*, et partie « Soutenir Parkavoo » sur le site de présentation. Un don ne donne ni
points ni priorité. Pas de lien de don dans l'application iPhone (Apple impose ses achats intégrés pour les
dons à un particulier).

### Site de présentation (dossier `site/`)

Un site à part explique l'appli (fonctionnement en 4 étapes avec de vraies captures, fonctions,
installation, parrainage, questions fréquentes) et mène vers l'appli : « Installer » ouvre l'aide à
l'installation de l'appli (`?installer=1`), et un lien d'invitation (`?parrain=CODE`) transmet le code à
l'appli. Site statique, sans étape de build.

En ligne : **https://parkavoo.com** (Worker Cloudflare `site`, même dépôt, réglages dans
`site/wrangler.jsonc`). Son adresse est dans `siteUrl` de `public/config.js` (les liens d'invitation y mènent) et dans
les balises `og:url` / `og:image` de `site/index.html` (aperçu des liens partagés). L'adresse de l'appli
utilisée par le site est dans `site/site.js` (`APP_URL`) ; le QR code (`site/img/qr-installer.svg`) mène à
`https://app.parkavoo.com/?installer=1`.

**Animations** (`site/style.css`, `site/site.js`, sans bibliothèque) : scène de rue en haut, téléphone fixe qui
change d'écran pendant « Comment ça marche », cartes qui se superposent, petite voiture qui avance avec la
page. Elles dépendent de la classe `anim`, posée dans `<head>` seulement si le navigateur sait les faire et si
le visiteur n'a pas demandé à réduire les animations : sans elle, toute la page reste lisible. Les versions
française et anglaise gardent les mêmes parties dans le même ordre (vérifié par `tests/site.test.js`).

**Chiffres réels** : le site lit `https://app.parkavoo.com/api/stats` (membres, téléphones équipés,
places transmises, note moyenne des conducteurs, part des « j'aime ») et les affiche dans l'en-tête, la
bande « Ils utilisent déjà Parkavoo », la partie installation et l'appel final. Rien n'est écrit en dur.
Les petits chiffres restent cachés : chaque nombre apparaît tout seul à partir de 100, la note et les « j'aime » à partir
de 10 avis (`MIN_COUNT` et `MIN_REVIEWS` dans `site/site.js`). Les téléphones équipés sont comptés quand l'appli est ouverte depuis son
icône sur l'écran d'accueil. Le serveur garde ces totaux 5 minutes en cache.

### Installer l'appli sans App Store

Parkavoo est une application web installable (PWA) : **Android / ordinateur** : bouton « Installer
Parkavoo » (invitation du navigateur) ; **iPhone** : Safari › Partager › « Sur l'écran d'accueil »
(Apple n'autorise pas de bouton direct). L'appli le propose sur l'accueil (« Plus tard » : redemandé
après 7 jours), dans « Mon profil », et en grand avec le lien `?installer=1`. Une application iPhone
native ne peut pas être distribuée hors App Store au grand public.

### Parrainage

Chaque profil a un code de 6 caractères (« Mon profil › Parrainage », bouton « Partager mon lien
d'invitation »). Le code s'enregistre tout seul quand le filleul crée son profil depuis le lien, ou se
saisit dans « Mon profil » dans les 7 jours, avant le premier échange. Au **premier échange réussi du
filleul** avec quelqu'un d'autre que son parrain : **+10 points au parrain, +5 au filleul**, 10 filleuls
récompensés au plus par parrain. Valeurs dans `RULES.referral` (`public/js/core/rules.js`).

### Notes, signalements, blocages et modération

- **Notes** : après un échange réussi, chacun note l'autre de 1 à 5 étoiles (fenêtre de fin d'échange,
  carte sur l'accueil, ou « Mon profil › Mes derniers échanges »), dans les 7 jours. Notes anonymes ; la
  moyenne n'est montrée qu'à partir de 3 avis (proposition, demande, échange). Une même personne ne compte
  qu'une fois : sa dernière note remplace la précédente (échanges des 30 derniers jours).
- **Deux mêmes personnes** : 3 échanges récompensés par mois au plus (`pairRewardMaxPerMonth`). Au-delà,
  l'échange reste possible, sans points, ni fiabilité, ni classement ; le donneur est prévenu à l'avance.
- **Signaler** : seulement quelqu'un avec qui on a eu un échange (en cours, ou dans les 30 derniers
  jours) ; motif obligatoire (absent, place inexistante, véhicule différent, agressif, conduite dangereuse,
  message insultant, triche, autre avec précisions). Un signalement par personne et par compte signalé.
- **Bloquer** : la personne ne vous est plus jamais proposée, dans les deux sens (débloquer dans
  « Mon profil »).
- **Suspension automatique** : 3 conducteurs différents en 90 jours → 14 jours sans pouvoir chercher,
  annoncer ni signaler de place. Valeurs dans `RULES.rating` et `RULES.moderation`.
- **Modération** : page **`/admin.html`** (non référencée) : comptes signalés, motifs, précisions,
  messages échangés, avertir ou classer, suspendre 14 jours ou 1 an, lever une suspension, effacer les signalements ; et la liste de **tous les
  membres** (pseudo, dates, points, nombre de véhicules et d'échanges, sans plaque ni position) avec un
  bouton **Supprimer** (même effacement que « Supprimer mon compte », refusé pendant un échange en cours),
  utile pour retirer les profils de test. Elle s'ouvre avec le code de
  le secret **`ADMIN_CODE`** du Worker `app` (Cloudflare) (12 caractères au moins ; sans elle, la page est désactivée).
- « Vous aimez Parkavoo ? » (après la première note, et dans « Mon profil » une fois un échange fait) et les installations sur
  l'écran d'accueil alimentent les chiffres du site de présentation.

### Conditions d'utilisation

`public/conditions.html` (français, fait foi) et `public/terms.html` (anglais) : 18 ans ou plus, aucune place
vendue ni garantie, code de la route, engagements, modération, responsabilité, données. À relire par un
professionnel du droit avant un lancement à grande échelle.

- La case « J'ai 18 ans ou plus et j'accepte… » est obligatoire à l'inscription ; le serveur la vérifie
  (`terms_required`) et garde la version acceptée et la date.
- Comptes créés avant : l'écran « Conditions d'utilisation » s'affiche une fois. Un échange en cours se
  termine normalement.
- **Pour changer les conditions** : modifier les deux pages (dont la date), puis `termsVersion` dans
  `public/js/core/rules.js`. Tout le monde devra accepter la nouvelle version.

### Pas de publicité

Parkavoo n'affiche aucune publicité et n'utilise aucun traceur publicitaire (AdSense a été retiré).

Seule mesure : le compteur de visites **Cloudflare Web Analytics**, ajouté automatiquement par Cloudflare sur `parkavoo.com` et
`app.parkavoo.com` (rien dans le code), sans cookie, cité dans la politique de confidentialité. À lire ou à couper dans
Cloudflare, rubrique *Web Analytics*. S'il est coupé, retirer sa ligne de `confidentialite.html` et `privacy.html`.

Les pages `a-propos.html`, `confidentialite.html` et `mentions-legales.html` servent
aussi à l'écran de consentement Google. Elles sont complètes (éditeur Fabien Vandecandelaere, e-mail de
contact, hébergeur, durées de conservation) ; à relire si l'éditeur change (association, société).

### GitHub

GitHub garde le code et lance les tests automatiques à chaque envoi (workflow `.github/workflows/tests.yml`,
onglet *Actions*). L'application elle-même est hébergée sur Netlify : elle a besoin de son serveur
(comptes, annonces, réservations), ce que GitHub Pages ne sait pas faire.

Le dépôt peut être public ou privé. S'il est public, tout le monde peut lire le code : c'est sans
risque, aucun secret n'y est écrit (le code de modération est dans les variables Netlify ; l'ID client
Google n'est pas un secret).

---

## Membres fondateurs

Les 10 000 premiers inscrits (`RULES.founders.max`) reçoivent un numéro, dans l'ordre d'inscription : badge visible par
l'autre conducteur (messages) et dans le classement, voiture dorée sur la carte, carte (image) à partager. Ni points ni priorité. Le compteur
`state.founders` ne redescend jamais : un numéro n'est donné qu'une fois, même si le compte est supprimé. Les comptes créés
avant cette nouveauté ont été numérotés en premier. L'écran d'inscription affiche le prochain numéro, lu dans
`/api/stats` ; le site aussi, à partir de 100 fondateurs. Ils n'en parlent plus quand tout est donné. Le serveur accepte 12 000 comptes (`MAX_USERS`).

## Vidéos de publicité

`videos/` fabrique les vidéos verticales de publicité, avec de vraies captures de l'appli : l'image
(`node videos/render.mjs <nom> sortie.mp4`), la voix et les bruitages (`videos/voix.py`, textes dans `videos/textes.json`), puis
l'assemblage (`videos/monter.sh`). Les étapes, les règles et la liste des idées sont dans `videos/PROGRAMME.md`. Les vidéos
finies ne sont pas gardées dans le projet. Ce dossier n'est pas mis en ligne.

## Application iPhone (App Store)

Le dossier `ios/` contient le projet Xcode de l'application, créé avec **Capacitor** : les écrans sont
ceux du site (dossier `public/`, embarqué dans l'application), et l'application parle au même serveur
en ligne. Identifiant : `com.parkavoo.app` (iPhone seul, portrait, en français).

- **Pas besoin de Mac pour compiler** : le workflow GitHub « iOS » construit l'application sur un Mac de
  GitHub (gratuit pour un dépôt public). Pour l'instant il ne se lance qu'à la main (*Actions → iOS →
  Run workflow*), le temps de peaufiner le site. Un Mac reste utile pour essayer sur le simulateur :
  `npm run ios:sync` puis `npm run ios:open` (Xcode).
- L'application appelle le serveur à l'adresse `appApiBase` de `public/config.js`
  (`https://app.parkavoo.com/api`).
- Dans l'application : pas de bouton Google web
  (Google le refuse dans une application ; ce sera la connexion Google native et « Se connecter avec Apple »).

### Feuille de route vers l'App Store

| # | Étape | Qui |
|---|---|---|
| 1 | Nom Parkavoo, projet iOS, icône, compilation automatique sur Mac | ✅ fait |
| 2 | Compte **Apple Developer** (99 € par an), fiche de l'app dans App Store Connect, clé d'API App Store Connect dans les secrets GitHub | vous |
| 3 | Envoi automatique de chaque version vers **TestFlight** (installation sur vos iPhone) | Claude |
| 4 | Fonctions natives : **Se connecter avec Apple** (obligatoire si Google est proposé, règle 4.8), Google natif, GPS en arrière-plan pendant un échange, **notifications push**, écran maintenu allumé, vibrations | Claude (+ clés Apple dans Cloudflare) |
| 5 | Fiche App Store : captures d'écran 6,9 pouces, description, mots-clés, « confidentialité de l'app », âge, URL de support et de confidentialité, notes pour les vérificateurs (comment tester à deux) | Claude prépare, vous validez |
| 6 | Soumission, vérification par Apple (1 à 3 jours en général), corrections éventuelles, publication | vous |

Règles d'Apple déjà respectées : suppression du compte dans l'application (5.1.1), politique de
confidentialité, aucune publicité, chiffrement standard uniquement (déclaré dans
`Info.plist`).

## Ce qui est implémenté

| Cahier des charges | Dans l'application |
|---|---|
| §3 Profil | Pseudonyme seul (pas de nom, pas de téléphone), points, fiabilité, historique |
| §4 Véhicule | En trois étapes : **le modèle** (suggestions pendant la frappe : « Capt » → Captur I, II…, tolérant aux fautes ; dimensions issues d'une base constructeurs, l'outil **n'invente jamais** de dimensions : sinon saisie manuelle, marquée « saisie par vous »), puis **la couleur**, puis **la plaque d'immatriculation** (mise au format AB-123-CD, ancien format et plaques étrangères acceptés) |
| §5 Préférence | Serré / Normal / À l'aise (+30 / +50 / +100 cm), modifiable à chaque recherche. Le choix « Personnalisé » du cahier des charges a été retiré à la demande de l'équipe (§5, §6 et §32) : trois choix suffisent |
| §6–§7 Qualité de la place | « Ma voiture est garée ici », qualification maintenant ou plus tard (redemandée avant d'annoncer) ; longueur estimée = véhicule du donneur + espace autour |
| §8–§9 Recherche | Destination (adresse, carte ou position), rayon 200, 400, 600 ou 800 m (**800 m au maximum**, élargissement compris) ; **rayon intelligent** : une place un peu hors rayon (jamais au-delà de 800 m) est proposée s'il y a peu de candidats, avec le message « place à 520 m, vous aviez demandé 400 m » |
| §10–§11 Départ | Maintenant / 5 / 10 / 15 / 20 / 30 min / personnalisé ; rappel d'annonce ; **gratuite, payante ou « je ne sais pas »**, et zone spéciale facultative (zone bleue, résidents, handicap, recharge, livraison, autre), montrées à celui qui cherche avant qu'il accepte. C'est une information : le panneau fait foi. Celui qui cherche peut demander « gratuites seulement » ; les places handicap et de recharge ne sont proposées qu'à ceux qui ont coché y avoir droit (choix gardé sur le téléphone, envoyé avec la recherche, ou enregistré avec une alerte programmée, qui trie de la même façon) |
| §12–§14, §35 Priorités | Taille d'abord (les points ne rendent jamais compatible un véhicule incompatible), puis temps ; **départ différé : priorité aux points** ; **« Maintenant » : le plus rapide d'abord** (les points départagent les temps proches) ; avertissement « pas de points si personne ne récupère la place » |
| §15–§17 Proposition | Proposition à un seul conducteur à la fois, délai de réponse, puis le suivant ; le donneur voit « Peugeot 208 blanche souhaite récupérer votre place – arrivée estimée : 7 min » (modèle + couleur ; pas encore la plaque) ; une fois la place réservée, chacun voit aussi **la fin de la plaque** de l'autre (« ••-•82-KL », §17 : la plaque complète n'est jamais transmise) |
| §18–§19 Guidage | **Itinéraire GPS jusqu'à la place** (trajet sur la carte, consignes affichées et à voix haute, recalcul en cas d'écart, ou ouverture dans Waze / Google Maps / Plans) ; positions partagées **uniquement pendant la réservation** ; « Paul rejoint son véhicule – environ 4 min », « bientôt à son véhicule », « prêt » ; position du donneur **approximative** tant qu'il est loin de sa voiture ; arrêt automatique du partage |
| §20–§22 Arrivée | Rappel au donneur 3 min avant ; bouton **JE SUIS DANS MA VOITURE ET PRÊT À PARTIR** ; « ne bloquez pas la rue » ; détection de proximité 50 m (+ précision GPS) |
| §23–§24 Retard | Tolérance 2 min, avertissement, puis le donneur choisit : attendre +2 / +5 / +10 min / personnalisé, ou **réattribution urgente** (le plus rapide, puis points, puis fiabilité) |
| §25, §31 Annulations et fiabilité | Annulation rapide sans impact, tôt = faible impact, tard = malus, absence = malus fort (seulement si une position récente la prouve ; sinon, Waze ouvert par exemple, simple retard) ; retards et signalements faux **répétés** pénalisés ; fiabilité distincte des points |
| §26–§27 « Je ne peux pas me garer » | Sans malus seulement si le GPS confirme la présence sur place ; raisons ; la place est reproposée **uniquement à un véhicule plus petit** |
| §28–§30 Transmission | Double confirmation **PLACE TRANSMISE / JE SUIS GARÉ** avec cohérence GPS ; **+10 points au donneur seulement** ; anti-triche : pas de nouveaux points pendant 30 min, mêmes deux personnes : une récompense par 24 h et 3 par mois au plus (remise à zéro le 1er, heure de Paris) |
| §32–§33 Signalements | « Place signalée – disponibilité non garantie », expiration 5 min, « Merci », contestation (déjà prise / introuvable), limite anti-spam ; « partir sans attendre » = simple signalement + Merci |
| §34 Sécurité | Gros boutons, très peu de saisie, alertes sonores et vibrations, réglages à l'arrêt |
| §36 | Le scénario complet Paul / Léa est un test automatisé |

### Choix faits là où le cahier des charges laisse la valeur ouverte

Toutes ces valeurs sont dans **`public/js/core/rules.js`**, commentées, pour être calibrées pendant les tests
(§38) sans toucher au reste du code :

- **Temps compatible (§12)** : départ différé → le conducteur doit pouvoir arriver avant l'heure de départ
  annoncée (fenêtre minimale de 3 min) ; « Maintenant » ou urgence → arrivée en 8 min maximum.
- **Temps de trajet** : distance à vol d'oiseau × 1,35 à 22 km/h (pas de calcul d'itinéraire dans le MVP).
- **Délais de réponse (§15–§16)** : 45 s pour le conducteur à qui la place est proposée ; sans réponse du
  donneur en 60 s, la réservation est confirmée automatiquement (il conduit peut-être).
- **Espace autour du véhicule du donneur (§7)** : serré +40 cm, normal +80 cm, à l'aise +150 cm.
- **Une seule des deux confirmations (§28)** : la transmission est validée automatiquement après 10 min
  (le donneur ne doit pas toucher son téléphone en conduisant). Les points ne sont accordés que s'il y a
  une preuve de chaque côté (le donneur s'était déclaré prêt près de sa voiture, ou le GPS du conducteur
  est resté sur la place).
- **« Prêt à partir » (§20)** : refusé si le GPS place clairement le donneur loin de sa voiture.
- **Plaque (§17)** : demandée pour chaque véhicule (`plateRequired`) ; l'autre conducteur n'en voit que les
  4 derniers caractères (`plateVisibleChars`, 0 pour la masquer entièrement).
- **Fiabilité (§31)** : sur 100 ; annulation tardive −6, absence −12, retards répétés −3 puis −5,
  +1 par transmission réussie.

---

## Architecture

```
site/                        site de présentation (page unique, captures d'écran, QR code d'installation)
public/                      application (aucune étape de build)
  index.html, sw.js, manifest.webmanifest, icons/
  config.js                  adresse de l'API, fond de carte, Google, dons… (à adapter)
  js/core/                   ⚙ moteur métier pur, partagé serveur / tests
    rules.js                 toutes les règles calibrables
    engine.js                état, actions, priorités, réservations, points, fiabilité
    vehicle-parser.js        identification du véhicule et suggestions pendant la frappe
    plate.js                 plaques : mise au format, masquage
    vehicles-db.js           base de dimensions (échantillon à vérifier)
    geo.js, format.js
    moderation.js            filtre des messages (insultes, coordonnées, argent)
  js/backend/remote.js       appels à l'API + actualisation
  js/services/               GPS / position simulée, adresses, sons et notifications, Google
  js/ui/                     écrans (Preact + htm), carte (Leaflet + Plan IGN) ;
                             chat.js : messages ; trust.js : notes, signalements, blocages ; referral.js, install.js
  admin.html, js/admin.js    page de modération (code ADMIN_CODE)
  vendor/                    Preact/htm et Leaflet embarqués (aucun CDN)
server/
  handler.js                 API HTTP (inscription, connexion, actions, chiffres publics, modération),
                             écriture concurrente sûre
  google.js                  vérification des jetons Google (signature RS256, destinataire, date)
  stores.js                  stockage : Netlify Blobs, mémoire, fichier
  live-store.js              stockage en mémoire, seules les parties modifiées sont écrites
  durable.js                 Durable Object Cloudflare « ParklibState » (utilise live-store.js)
  d1-store.js                ancien stockage Cloudflare D1 (reprise des données, secours)
  cloudflare.js              API sur Cloudflare (envoie les requêtes au Durable Object)
  worker.js                  point d'entrée Cloudflare Workers (pages statiques + API)
  webpush.js                 notifications push (chiffrement et signature VAPID, WebCrypto)
  dev-server.mjs             serveur local
netlify/functions/api.mjs    fonction Netlify → /api/*
functions/                   fonctions Cloudflare Pages → /api/*
wrangler.jsonc               Cloudflare Workers : application ; site/wrangler.jsonc : site de présentation
ios/                         application iPhone (Capacitor, Xcode)
capacitor.config.json        identifiant et nom de l'application
tests/                       tests du moteur, de l'identification, de l'API ; e2e navigateur
```

- **Un seul moteur** (`engine.js`) applique toutes les règles. En ligne, il tourne **sur le serveur**
  (qui fait autorité : un téléphone ne peut pas s'attribuer des points).
- **API** : `POST /api/register` (pseudonyme → jeton), `POST /api/login` (jeton Google → jeton de
  l'appli, nouveau compte, ou rattachement avec `link`), `POST /api/account` (e-mail : `create`, `open`,
  `attach`, `recover`), `POST /api/rpc` (`{ action, payload, position }`
  → vue de l'utilisateur), `GET /api/stats` (chiffres publics), `POST /api/admin` (modération),
  `GET /api/health`. Chaque téléphone a son
  propre jeton ; le serveur n'en garde qu'une empreinte SHA-256 (10 téléphones par compte au plus).
- **Actualisation** (`public/js/backend/poll.js`) : toutes les 3 s pendant une réservation ou quand une
  réponse est attendue, 5 s pendant un départ, 10 s pendant une recherche, 30 s sur l'accueil, et plus du tout en
  arrière-plan sans rien en cours (reprise immédiate au retour à l'écran). Hors connexion : 5, 10, 20 puis 30 s.
  Limite du jour de Cloudflare atteinte : bandeau « Trop de monde… Retour prévu à 1 h 00 », un essai toutes les 2 min.
- **Suppression du compte** : « Mon profil » → « Supprimer mon compte » efface immédiatement compte,
  véhicules, plaques, points, historique et place enregistrée (refusé pendant une recherche, un départ ou
  une réservation en cours). Un compte sans connexion depuis 2 ans est supprimé automatiquement
  (`inactiveAccountDays`).
- **Stockage** (`server/live-store.js`) : sur Cloudflare, une seule instance (Durable Object) garde tout
  l'état en mémoire et traite les requêtes l'une après l'autre : pas d'écriture perdue. Pendant une requête,
  le moteur travaille sur un *Proxy* qui note ce qui change ; seules ces lignes sont écrites
  (`c/users/<id>`, `c/searches/<id>`, `t/<compteur>`…), et une action refusée est annulée sans rien relire.
  Mesures locales, par requête : 2 000 comptes très actifs, 212 ms avant → 1,4 ms ; 10 000 comptes, 6 ms ;
  450 conducteurs en recherche ou en départ en même temps, 6 ms. Le parcours de tous les comptes (nettoyage)
  ne se fait que toutes les 10 minutes. `npm run dev -- --memory` et les tests navigateur utilisent ce
  stockage, avec une vérification complète après chaque requête. Netlify et le serveur local par défaut
  gardent l'ancien principe (un document JSON relu et réécrit, contrôle de version).
  Les positions en direct sont stockées à part, **seulement pendant une réservation**, puis supprimées.
- **Vie privée** : chaque utilisateur ne reçoit que sa propre vue (pseudonyme, modèle et couleur de
  l'autre véhicule et fin de sa plaque pendant une réservation, position approximative puis précise près
  de la place) ; jamais la plaque complète, ni nom, ni e-mail.

---

## Tests

```bash
npm test
```

221 tests (moteur, comptes par e-mail (mot de passe jamais envoyé, essais en série, code de secours), dictée des messages, messages entre conducteurs (filtre, limites, signalement, vérification, effacement), conditions d'utilisation, stockage (lignes modifiées, annulation, redémarrage, reprise de l'ancienne base), traduction anglaise (phrases composées, notifications push dans la langue choisie), commentaires des utilisateurs, rayon de 800 m au maximum, adresses favorites, alertes programmées (heures, jours, fuseau, plage après minuit), classement du quartier, listes de choix, notifications push chiffrées, parrainage (codes, récompense au premier échange, plafond, triche), notes, signalements, blocages, suspension et modération, chiffres publics (totaux sans donnée personnelle), site de présentation (fichiers, liens, chiffres jamais écrits en dur), guidage (lecture de l'itinéraire, consignes en français, progression, écart au trajet), identification des véhicules, API avec stockage mémoire et
avec le serveur Netlify Blobs local), dont le **scénario complet Paul / Léa du §36** et les exemples
chiffrés du cahier des charges (§13 : A 6 min 520 pts passe avant B et C ; §14 : en « Maintenant »,
A à 2 min passe avant B à 5 min même avec 600 points), et la connexion Google avec des jetons de test
(signature falsifiée, mauvaise clé, jeton expiré, mauvais destinataire… sont refusés), les plaques
(format, masquage, jamais transmises en entier), la suppression du compte (rien ne reste), le rythme
d'actualisation et l'absence de publicité.

```bash
npm run test:e2e
```

Treize scénarios dans un vrai navigateur (Chromium) : passage en anglais et retour, transmission **entre deux téléphones en ligne**
(avec le guidage jusqu'à la place : consigne, voix, carte qui suit, liens Waze / Google Maps, les messages et leur filtre,
aucun bouton caché sur un petit téléphone,
puis les notes en étoiles, « Vous aimez Parkavoo ? », un signalement avec blocage, et les chiffres publics),
l'absence de tout mode démo, la limite du jour atteinte (message puis reprise), les comptes Google (création, même profil retrouvé sur un 2e téléphone, rattachement d'un profil existant,
suppression du compte)
avec un faux Google de test, les comptes par e-mail (création, mauvais mot de passe, même profil sur un 2e téléphone, ajout à un
profil existant, mot de passe oublié avec le code de l'équipe), l'absence de publicité (aucune annonce, aucun appel aux régies), et l'application
iPhone simulée (pages embarquées, API sur un autre domaine, sans Google web), et les notifications (la proposition arrive chiffrée
sur le téléphone via un faux service de notification), le rafraîchissement de la page (même écran, même
formulaire, jamais l'écran d'inscription), la carte en plein écran, et le guidage vers une place signalée
(« Y aller », voix coupée, arrêt du guidage), le parrainage et l'installation (lien d'invitation partagé,
ouvert sur un iPhone simulé avec l'aide à l'installation, code enregistré, visible des deux côtés), et
la localisation coupée puis retrouvée (refusée, autorisée puis retour dans l'appli, coupée en arrière-plan,
« Réessayer »), les deux messages quand celui qui roule passe dans Waze (avant de partir, puis chez celui qui
attend), ainsi que les notifications bloquées puis réautorisées (réabonnement automatique), et
« Retrouver ma voiture » à pied, l'adresse « Maison », une alerte reçue quand un autre conducteur part tout
près (puis la recherche pré-remplie) et le classement du quartier, et la recherche sans résultat (alerte).
Le calculateur d'itinéraire est remplacé par un faux trajet. `npm run test:e2e -- --only=google` ne lance que les scénarios dont le nom
contient ce texte.
Prérequis, une seule fois :

```bash
npm i -D playwright && npx playwright install chromium
```

---

## Limites connues et étapes suivantes

Ce prototype sert à valider le fonctionnement (§37). Avant une mise en service réelle :

- **Position simulée** : désactivée en ligne (`allowSimulatedPosition: false` dans `public/config.js`),
  à laisser ainsi : sinon un utilisateur pourrait tricher sur sa position.
- **Comptes** : avec Google, le profil suit la personne. Sans Google, il est lié au téléphone : effacer
  les données du navigateur le fait perdre. Pas encore de connexion Apple ni par e-mail.
- **Arrière-plan** : une application web ne peut pas suivre le GPS écran éteint, surtout sur iPhone.
  Pendant une réservation, l'appli garde l'écran allumé (si le navigateur le permet). Partir dans Waze
  ou Google Maps met Parkavoo en arrière-plan : la position n'est plus envoyée jusqu'au retour dans l'appli.
  Les deux conducteurs sont prévenus : celui qui roule dans la fenêtre « Waze, Maps », avant de changer d'appli ; celui
  qui attend dès 30 s sans position (`positionLostAfterS` dans `rules.js`), avec l'âge de la dernière position reçue et
  l'heure jusqu'à laquelle attendre. Une application native (ou Capacitor) sera
  nécessaire pour le suivi en arrière-plan.
- **Notifications push sur iPhone** : seulement si Parkavoo est ajouté à l'écran d'accueil (Partager ›
  Sur l'écran d'accueil, iOS 16.4 ou plus récent) — règle d'Apple. L'appli l'explique à l'utilisateur.
  Android et ordinateur : directement dans Chrome, Edge ou Firefox.
- **Échelle et coût** : le calcul n'est plus la limite (voir « Stockage »), c'est le quota gratuit de
  Cloudflare : 100 000 requêtes par jour. Ordres de grandeur par téléphone : 120 requêtes par heure sur
  l'accueil, 360 pendant une recherche, 1 200 pendant une réservation, aucune quand l'appli est en
  arrière-plan sans rien en cours ; soit environ 1 600 recherches de 10 minutes par jour. Au-delà : forfait
  *Workers Paid* (5 $ par mois), sans changer le code. Plafond de 12 000 comptes (`MAX_USERS`) : l'état tient
  en mémoire (128 Mo). Plus loin, il faudra un Durable Object par ville.
- **Temps de trajet** : le guidage utilise le vrai itinéraire, mais l'heure d'arrivée annoncée au donneur
  et les priorités restent calculées à vol d'oiseau (même règle pour tous, sans appel extérieur côté serveur).
- **Base véhicules** : environ 100 modèles courants, dimensions constructeurs **à vérifier** avant
  production. L'identification pourrait être complétée par une IA, toujours sans inventer de dimensions (§4).
- **Fond de carte** : Plan IGN (gratuit, sans limite d'usage pour les tuiles), en France seulement ; ailleurs,
  tuiles OpenStreetMap, dont l'usage doit rester modéré. Réglages : `tiles` dans `public/config.js`.
- **Recherche d'adresse** : Géoplateforme IGN puis Nominatim (OpenStreetMap), sans clé.
- **RGPD** : positions conservées seulement pendant la réservation ; mentions légales, politique de
  confidentialité, conditions d'utilisation et suppression de compte sont en place.

## Licences des composants

Leaflet (BSD-2-Clause), Preact (MIT) et htm (Apache-2.0) sont embarqués dans `public/vendor/` avec leurs licences (voir `public/vendor/README.txt`).
Données cartographiques © IGN et © contributeurs OpenStreetMap (ODbL).
