// Cloudflare Pages : toutes les adresses /api/... (voir server/cloudflare.js).
import { handleRequest } from '../../server/cloudflare.js';

export const onRequest = handleRequest;
