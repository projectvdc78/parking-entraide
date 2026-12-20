// Plaques d'immatriculation : saisie libre, mise au format, masquage.
//
// La plaque sert à reconnaître la bonne voiture au moment de la transmission. Le cahier des
// charges (§17) précise qu'il n'est pas nécessaire de montrer la plaque complète à l'autre
// conducteur : il n'en voit que la fin (voir RULES.plateVisibleChars), avec le modèle et la couleur.

const SIV = /^([A-Z]{2})(\d{3})([A-Z]{2})$/; // depuis 2009 : AB-123-CD
const FNI = /^(\d{1,4})([A-Z]{1,3})(\d{2,3}|2A|2B)$/; // ancien format : 1234 AB 75

/**
 * Met une plaque au format. Renvoie { plate, kind } ou null si ce n'est pas une plaque.
 * kind : 'siv' (France, actuel), 'fni' (France, ancien) ou 'autre' (étrangère, etc.).
 */
export function normalizePlate(input) {
  const raw = String(input ?? '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s\-–._/]/g, '');
  if (!raw || /[^A-Z0-9]/.test(raw)) return null;
  let m = raw.match(SIV);
  if (m) return { plate: `${m[1]}-${m[2]}-${m[3]}`, kind: 'siv' };
  m = raw.match(FNI);
  if (m) return { plate: `${m[1]} ${m[2]} ${m[3]}`, kind: 'fni' };
  if (raw.length >= 4 && raw.length <= 10 && /\d/.test(raw) && /[A-Z]/.test(raw)) return { plate: raw, kind: 'autre' };
  return null;
}

/** « AB-123-CD » -> « ••-•23-CD » : seuls les `visible` derniers caractères restent lisibles. */
export function maskPlate(plate, visible = 4) {
  if (!plate) return null;
  const total = plate.replace(/[^A-Z0-9]/g, '').length;
  if (visible >= total) return plate;
  let hide = total - visible;
  return plate.replace(/[A-Z0-9]/g, (c) => (hide-- > 0 ? '•' : c));
}
