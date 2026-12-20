// Listes de choix affichées à l'écran.
import { RULES, COMFORT_LABELS, COMFORT_HINTS } from '../core/rules.js';
import { meters } from '../core/format.js';

export const DRIVE_M_PER_MIN = (RULES.citySpeedKmh * 1000) / 60 / RULES.detourFactor;
export const WALK_M_PER_MIN = RULES.walkMPerMin / 1.2;

/** §5 — marge de celui qui cherche */
export const COMFORT_OPTIONS = ['serre', 'normal', 'aise', 'perso'].map((v) => ({
  value: v,
  label: COMFORT_LABELS[v],
  hint: v === 'perso' ? COMFORT_HINTS[v] : `${COMFORT_HINTS[v]} (+${RULES.comfortMarginCm[v]} cm)`,
}));

/** §6 — « Comment est l'espace autour de votre voiture ? » */
export const SPACE_OPTIONS = [
  { value: 'serre', label: 'SERRÉ', hint: 'Pare-chocs presque collés' },
  { value: 'normal', label: 'NORMAL', hint: 'Espace habituel' },
  { value: 'aise', label: "À L'AISE", hint: 'Beaucoup de marge' },
  { value: 'perso', label: 'PERSONNALISÉ', hint: 'Je précise' },
];

/** §32 — qualification d'une place signalée */
export const REPORT_OPTIONS = [
  { value: 'serre', label: 'Serrée', hint: `≈ ${meters(RULES.reportLengthCm.serre)}` },
  { value: 'normal', label: 'Normale', hint: `≈ ${meters(RULES.reportLengthCm.normal)}` },
  { value: 'aise', label: "À l'aise", hint: `≈ ${meters(RULES.reportLengthCm.aise)}` },
  { value: 'perso', label: 'Personnalisé', hint: 'Longueur estimée' },
];

/** §10 */
export const DELAY_OPTIONS = [
  { value: 'now', label: 'MAINTENANT' },
  ...RULES.departureDelaysMin.filter((d) => d > 0).map((d) => ({ value: d, label: `${d} min` })),
  { value: 'perso', label: 'PERSONNALISÉ' },
];

export const DISTANCE_OPTIONS = [
  { value: 200, label: '200 m' },
  { value: 400, label: '400 m' },
  { value: 800, label: '800 m' },
  { value: 1500, label: '1,5 km' },
];
