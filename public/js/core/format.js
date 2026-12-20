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

export function clockText(ts) {
  if (!Number.isFinite(ts)) return '—';
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h} h ${m}`;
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
