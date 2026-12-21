// Fonction Netlify : sert l'API en ligne sur /api/* et le fichier /ads.txt (voir server/handler.js).
// Le stockage Netlify Blobs est fourni automatiquement par Netlify : aucune configuration.
import { getStore } from '@netlify/blobs';
import { createApi } from '../../server/handler.js';
import { netlifyBlobsStore } from '../../server/stores.js';
import CONFIG from '../../public/config.js';

let api = null;

export default async (request, context) => {
  if (!api) {
    // Nom du stockage gardé tel quel après le changement de nom de l'appli : les données restent.
    const blobs = getStore({ name: 'parking-entraide', consistency: 'strong' });
    api = createApi({
      store: netlifyBlobsStore(blobs),
      // Si le site est servi depuis GitHub Pages, mettez son adresse ici (ou laissez « * »).
      allowOrigin: process.env.ALLOWED_ORIGIN || '*',
      // Code d'accès au mode démo (Site configuration > Environment variables > DEMO_CODE).
      // Sans cette variable, le mode démo n'est proposé à personne.
      demoCode: process.env.DEMO_CODE || '',
      // Page de modération /admin.html (signalements) : variable ADMIN_CODE, 12 caractères au moins.
      adminCode: process.env.ADMIN_CODE || '',
      // Connexion Google : ID client de public/config.js (ou variable GOOGLE_CLIENT_ID)
      google: { clientId: process.env.GOOGLE_CLIENT_ID || CONFIG.googleClientId || '' },
      // Publicité : /ads.txt est produit à partir de public/config.js (adsense.client)
      adsense: CONFIG.adsense,
      // Notifications push : clés créées automatiquement et gardées dans le stockage (rien à configurer).
      // URL : adresse du site fournie par Netlify (sert d'identité de l'expéditeur auprès d'Apple / Google).
      push: { subject: process.env.URL || 'https://parklib.netlify.app', env: process.env },
    });
  }
  // waitUntil : les notifications partent juste après la réponse, sans faire attendre le conducteur
  return api(request, { waitUntil: typeof context?.waitUntil === 'function' ? (p) => context.waitUntil(p) : null });
};

export const config = { path: ['/api/*', '/ads.txt'] };
