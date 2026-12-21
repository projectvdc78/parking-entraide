// État d'écran gardé pendant la session de l'onglet : un rafraîchissement de la page
// ne fait pas perdre le formulaire en cours (sessionStorage, effacé à la fermeture de l'onglet).
import { useEffect, useState } from '../../vendor/htm-preact.js';

export function readSession(key, fallback) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeSession(key, value) {
  try {
    if (value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage plein ou interdit : sans conséquence */
  }
}

/** Comme useState, mais la valeur survit à un rafraîchissement de la page. */
export function useSessionState(key, initial) {
  const [value, setValue] = useState(() => readSession(key, initial));
  useEffect(() => writeSession(key, value), [key, value]);
  return [value, setValue];
}
