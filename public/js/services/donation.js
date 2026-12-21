// Adresse de la page de dons (public/config.js > donationUrl), ou '' si les dons sont masqués.
// Pas de lien de don dans l'application iPhone : Apple impose ses achats intégrés pour les dons à un particulier.
import { isNativeApp } from './native.js';

export function donationUrl(config) {
  const u = String(config?.donationUrl || '').trim();
  return !isNativeApp && /^https:\/\/\S+$/.test(u) ? u : '';
}
