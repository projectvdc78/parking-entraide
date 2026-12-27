// Listes de choix affichées à l'écran.
import { RULES, COMFORT_LABELS, COMFORT_HINTS, SPOT_PRICES, SPOT_ZONES } from '../core/rules.js';
import { meters } from '../core/format.js';

export const DRIVE_M_PER_MIN = (RULES.citySpeedKmh * 1000) / 60 / RULES.detourFactor;
export const WALK_M_PER_MIN = RULES.walkMPerMin / 1.2;

/** §5 — marge de celui qui cherche (deux choix simples, sans « Serré » ni valeur personnalisée) */
export const COMFORT_OPTIONS = ['normal', 'aise'].map((v) => ({
  value: v,
  label: COMFORT_LABELS[v],
  hint: `${COMFORT_HINTS[v]} (+${RULES.comfortMarginCm[v]} cm)`,
}));

/** Préférence d'un véhicule ramenée à l'un des choix (anciens véhicules « serré » ou « personnalisé » → normal). */
export function comfortChoice(c) {
  return COMFORT_OPTIONS.some((o) => o.value === c) ? c : 'normal';
}

/** §6 — « Comment est l'espace autour de votre voiture ? » */
export const SPACE_OPTIONS = [
  { value: 'normal', label: 'NORMAL', hint: 'Espace habituel' },
  { value: 'aise', label: "À L'AISE", hint: 'Beaucoup de marge' },
];

/** §32 — qualification d'une place signalée */
export const REPORT_OPTIONS = [
  { value: 'normal', label: 'Normale', hint: `≈ ${meters(RULES.reportLengthCm.normal)}` },
  { value: 'aise', label: "À l'aise", hint: `≈ ${meters(RULES.reportLengthCm.aise)}` },
];

/** Gratuite ou payante ? (« Je ne sais pas » : l'information n'est pas montrée aux autres) */
export const PRICE_OPTIONS = [
  ...Object.entries(SPOT_PRICES).map(([value, { label }]) => ({ value, label })),
  { value: 'unknown', label: 'Je ne sais pas' },
];

/** Zone spéciale, facultative */
export const ZONE_OPTIONS = Object.entries(SPOT_ZONES).map(([value, { label, hint }]) => ({ value, label, hint }));

/** §10 */
export const DELAY_OPTIONS = [
  { value: 'now', label: 'Maintenant', wide: true },
  ...RULES.departureDelaysMin.filter((d) => d > 0).map((d) => ({ value: d, label: `${d} min` })),
  { value: 'perso', label: 'Autre' },
];

export const DISTANCE_OPTIONS = [
  { value: 200, label: '200 m' },
  { value: 400, label: '400 m' },
  { value: 600, label: '600 m' },
  { value: 800, label: '800 m' },
]; // 800 m au maximum (au-delà, la place est trop loin de la destination)
