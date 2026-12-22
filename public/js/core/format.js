// Mise en forme des textes affichés (français).

// Couleurs canoniques (masculin) -> forme féminine (« une Peugeot 208 blanche »)
export const COLORS = {
  blanc: 'blanche',
  noir: 'noire',
  gris: 'grise',
  argent: 'argentée',
  bleu: 'bleue',
  rouge: 'rouge',
  vert: 'verte',
  jaune: 'jaune',
  orange: 'orange',
  marron: 'marron',
  beige: 'beige',
  violet: 'violette',
  bordeaux: 'bordeaux',
  rose: 'rose',
  dore: 'dorée',
  kaki: 'kaki',
  bronze: 'bronze',
};

export const COLOR_SWATCH = {
  blanc: '#f8fafc',
  noir: '#111827',
  gris: '#6b7280',
  argent: '#c0c6cf',
  bleu: '#2563eb',
  rouge: '#dc2626',
  vert: '#16a34a',
  jaune: '#facc15',
  orange: '#f97316',
  marron: '#7c4a21',
  beige: '#d6c3a1',
  violet: '#7c3aed',
  bordeaux: '#7f1d1d',
  rose: '#f472b6',
  dore: '#c8a13a',
  kaki: '#6b6b3a',
  bronze: '#8c6239',
};

export function colorFem(color) {
  return COLORS[color] || color || '';
}

/** « Peugeot 208 blanche » */
export function vehicleLabel(v) {
  if (!v) return 'Véhicule';
  return [v.brand, v.model, colorFem(v.color)].filter(Boolean).join(' ');
}

/** « Peugeot 208 (II) · 4,06 m × 1,75 m » */
export function vehicleDetails(v) {
  if (!v) return '';
  const gen = v.generation ? ` (${v.generation})` : '';
  return `${v.brand} ${v.model}${gen} · ${meters(v.lengthCm)} × ${meters(v.widthCm)}`;
}

export function meters(cm) {
  if (!Number.isFinite(cm)) return '—';
  return `${(cm / 100).toFixed(2).replace('.', ',')} m`;
}

export function distanceText(m) {
  if (!Number.isFinite(m)) return '—';
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

export function minutesText(min) {
  if (!Number.isFinite(min)) return '—';
  const m = Math.max(1, Math.round(min));
  return `${m} min`;
}

const clockFormats = new Map();

/**
 * « 18 h 25 ». Sans fuseau : l'heure du téléphone. Le serveur, lui, n'est pas à l'heure de la personne
 * (il tourne en temps universel) : il doit toujours donner le fuseau (`tz`, ex. « Europe/Paris »).
 */
export function clockText(ts, tz) {
  if (!Number.isFinite(ts)) return '—';
  if (tz) {
    let f = clockFormats.get(tz);
    if (!f) {
      f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      clockFormats.set(tz, f);
    }
    const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
    return `${Number(p.hour) % 24} h ${p.minute}`;
  }
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h} h ${m}`;
}

/** Date et heure sur le téléphone : « 18 h 25 » aujourd'hui, sinon « hier à 18 h 25 », « le 20 déc. à 18 h 25 ». */
export function whenText(ts, now = Date.now(), lang = globalThis.__peLang) {
  if (!Number.isFinite(ts)) return '—';
  const clock = clockText(ts);
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  if (ts >= midnight.getTime()) return clock;
  midnight.setDate(midnight.getDate() - 1);
  const en = lang === 'en';
  if (ts >= midnight.getTime()) return en ? `yesterday at ${clock}` : `hier à ${clock}`;
  const day = new Date(ts).toLocaleDateString(en ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' });
  return en ? `${day} at ${clock}` : `le ${day} à ${clock}`;
}

export function reliabilityLabel(r) {
  if (r >= 90) return 'Excellente';
  if (r >= 75) return 'Bonne';
  if (r >= 50) return 'Moyenne';
  return 'Faible';
}

export function pluralize(n, one, many) {
  return `${n} ${n > 1 ? many : one}`;
}
