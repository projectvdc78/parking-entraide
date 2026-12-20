// Fonction Netlify : sert l'API en ligne sur /api/* (voir server/handler.js).
// Le stockage Netlify Blobs est fourni automatiquement par Netlify : aucune configuration.
import { getStore } from '@netlify/blobs';
import { createApi } from '../../server/handler.js';
import { netlifyBlobsStore } from '../../server/stores.js';

let api = null;

export default async (request) => {
  if (!api) {
    const blobs = getStore({ name: 'parking-entraide', consistency: 'strong' });
    api = createApi({
      store: netlifyBlobsStore(blobs),
      // Si le site est servi depuis GitHub Pages, mettez son adresse ici (ou laissez « * »).
      allowOrigin: process.env.ALLOWED_ORIGIN || '*',
    });
  }
  return api(request);
};

export const config = { path: '/api/*' };
