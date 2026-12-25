// Outils géographiques simples (aucune dépendance).
import { RULES } from './rules.js';

const R = 6371000; // rayon terrestre (m)
const rad = (d) => (d * Math.PI) / 180;

/** Distance à vol d'oiseau en mètres entre deux points {lat, lng}. */
export function distanceM(a, b) {
  if (!a || !b) return Infinity;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Temps de trajet estimé en voiture, en minutes (MVP : vol d'oiseau × détour / vitesse urbaine).
 * Le calcul routier précis (sens uniques, trafic) est prévu après le prototype (§38).
 */
export function driveEtaMin(from, to) {
  const d = distanceM(from, to);
  if (!Number.isFinite(d)) return Infinity;
  const metersPerMin = (RULES.citySpeedKmh * 1000) / 60;
  return (d * RULES.detourFactor) / metersPerMin;
}

/** Temps de marche estimé en minutes. */
export function walkMin(from, to) {
  const d = distanceM(from, to);
  if (!Number.isFinite(d)) return Infinity;
  return (d * 1.2) / RULES.walkMPerMin;
}

/** Point situé à dx mètres vers l'est et dy mètres vers le nord. */
export function offsetM(p, dxM, dyM) {
  const lat = p.lat + (dyM / R) * (180 / Math.PI);
  const lng = p.lng + ((dxM / R) * (180 / Math.PI)) / Math.cos(rad(p.lat));
  return { lat, lng };
}

/** Point à `meters` mètres de `p` dans la direction `bearingDeg` (0 = nord). */
export function destinationPoint(p, meters, bearingDeg) {
  const b = rad(bearingDeg);
  return offsetM(p, Math.sin(b) * meters, Math.cos(b) * meters);
}

/** Direction de `a` vers `b`, en degrés (0 = nord, 90 = est). */
export function bearingDeg(a, b) {
  const dx = rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2));
  const dy = rad(b.lat - a.lat);
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}

/** Avance de `meters` mètres de `from` vers `to` (sans dépasser `to`). */
export function moveTowards(from, to, meters) {
  const d = distanceM(from, to);
  if (!Number.isFinite(d) || d <= meters || d === 0) return { lat: to.lat, lng: to.lng };
  const t = meters / d;
  return { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t };
}

/**
 * Position approximative (confidentialité §19) : on aligne la position sur une grille
 * d'environ `gridM` mètres. Deux positions proches donnent le même point.
 */
export function approximate(p, gridM = RULES.approxGridM) {
  const stepLat = (gridM / R) * (180 / Math.PI);
  const stepLng = stepLat / Math.cos(rad(p.lat));
  return {
    lat: Math.round(p.lat / stepLat) * stepLat,
    lng: Math.round(p.lng / stepLng) * stepLng,
  };
}

export function isValidPoint(p) {
  return (
    p &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180
  );
}
