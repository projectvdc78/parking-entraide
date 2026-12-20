// Fonction Netlify : sert l'API en ligne sur /api/* (voir server/handler.js).
// Le stockage Netlify Blobs est fourni automatiquement par Netlify : aucune configuration.
import { getStore } from '@netlify/blobs';
import { createApi } from '../../server/handler.js';
import { netlifyBlobsStore } from '../../server/stores.js';
import CONFIG from '../../public/config.js';

let api = null;

export default async (request) => {
  if (!api) {
    const blobs = getStore({ name: 'parking-entraide', consistency: 'strong' });
    api = createApi({
      store: netlifyBlobsStore(blobs),
      // Si le site est servi depuis GitHub Pages, mettez son adresse ici (ou laissez « * »).
      allowOrigin: process.env.ALLOWED_ORIGIN || '*',
      // Code d'accès au mode démo (Site configuration > Environment variables > DEMO_CODE).
      // Sans cette variable, le mode démo n'est proposé à personne.
      demoCode: process.env.DEMO_CODE || '',
      // Connexion Google : ID client de public/config.js (ou variable GOOGLE_CLIENT_ID)
      google: { clientId: process.env.GOOGLE_CLIENT_ID || CONFIG.googleClientId || '' },
    });
  }
  return api(request);
};

export const config = { path: '/api/*' };
