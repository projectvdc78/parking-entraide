// Moteur de Parkavoo.
//
// Ce module est « pur » : il ne dépend ni du navigateur ni du serveur. Il reçoit un état
// (objet JSON), un utilisateur, une action et l'heure courante, et modifie l'état.
// Le même code tourne :
//   - sur le serveur Netlify (server/handler.js),
//   - dans les tests automatisés (tests/*.test.js).
//
// Règle d'or : une action vérifie tout AVANT de modifier l'état (elle lève une
// EngineError sinon), pour ne jamais laisser l'état à moitié modifié.

import { RULES, FLAG_REASONS, QUICK_MESSAGES, SPOT_PRICES, SPOT_ZONES } from './rules.js';
import { distanceM, driveEtaMin, walkMin, approximate, isValidPoint } from './geo.js';
import { vehicleLabel, reliabilityLabel, clockText, distanceText, minutesText, COLORS } from './format.js';
import { normalizePlate, maskPlate } from './plate.js';
import { blockedReason, BLOCKED_TEXT } from './moderation.js';

const MIN = 60000;
const DAY = 24 * 60 * MIN;
const QUALITIES = ['normal', 'aise', 'perso'];
/** « Serré » n'existe plus : une ancienne valeur (ou une ancienne version de l'appli) vaut « normal ». */
const normQ = (q) => (q === 'serre' ? 'normal' : q);
/** Gratuite / payante et zone spéciale : une valeur inconnue (ou une ancienne version de l'appli) vaut « non précisé ». */
const cleanKind = ({ price, zone } = {}) => ({
  price: Object.hasOwn(SPOT_PRICES, price ?? '') ? price : null,
  zone: Object.hasOwn(SPOT_ZONES, zone ?? '') ? zone : null,
});
const kindView = (s) => ({ price: s.price || null, zone: s.zone || null });
/** « Place payante. Zone bleue : disque obligatoire. », ajouté à la fin d'un message. */
const kindText = (s) => [SPOT_PRICES[s.price], SPOT_ZONES[s.zone]].filter(Boolean).map((k) => ` ${k.sentence}`).join('');
/** Places que cette personne accepte : le handicap et la recharge ne sont proposés qu'à ceux qui ont dit y avoir droit. */
const cleanWants = (w) => ({ freeOnly: w?.freeOnly === true, pmr: w?.pmr === true, electric: w?.electric === true });
export function kindSuits(spot, wants) {
  if ((spot.zone === 'pmr' || spot.zone === 'electric') && !wants?.[spot.zone]) return false;
  return !wants?.freeOnly || spot.price === 'free';
}
/** Préférences proposées pour un véhicule ; « serré » et « personnalisé » deviennent « normal ». */
const VEHICLE_COMFORTS = ['normal', 'aise'];
const vehicleComfort = (c) => (VEHICLE_COMFORTS.includes(c) ? c : 'normal');

/** Données enregistrées avant le retrait de « Serré » : passées en « normal », une seule fois. */
function migrate(state) {
  if ((state.schema || 0) >= 2) return;
  for (const v of Object.values(state.vehicles || {})) if (v.comfort === 'serre') v.comfort = 'normal';
  for (const p of Object.values(state.parkings || {})) if (p.quality === 'serre') p.quality = 'normal';
  for (const s of Object.values(state.spots || {})) if (s.quality === 'serre') s.quality = 'normal';
  for (const s of Object.values(state.searches || {})) if (s.comfort === 'serre') s.comfort = 'normal';
  state.schema = 2;
}

export class EngineError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
const fail = (code, message) => {
  throw new EngineError(code, message);
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Heure écrite dans un message : celle du téléphone de la personne qui le lit, pas celle du serveur. */
const clockFor = (u, ts) => clockText(ts, u?.settings?.tz || DEFAULT_TZ);
const pushUnique = (arr, v) => {
  if (!arr.includes(v)) arr.push(v);
};

// ---------------------------------------------------------------------------
// État
// ---------------------------------------------------------------------------

export function createState(now) {
  return {
    v: 1,
    schema: 2,
    seq: 0,
    noteSeq: 0,
    createdAt: now,
    users: {},
    vehicles: {},
    parkings: {},
    spots: {},
    searches: {},
    offers: {},
    reservations: {},
    chats: {}, // reservationId -> messages entre les deux conducteurs (effacés un jour après)
    sharing: {}, // userId -> reservationId : partage de position en cours (§18/§19)
    positions: {}, // userId -> {lat, lng, acc, at} (non persisté côté serveur)
    inbox: {},
    rewards: [],
  };
}

function newId(state, prefix) {
  state.seq = (state.seq || 0) + 1;
  const rnd = Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, '0');
  return `${prefix}${state.seq.toString(36)}${rnd}`;
}

function notify(state, now, userId, kind, text, level = 'info', data = null) {
  const u = state.users[userId];
  if (!u || u.bot) return;
  state.noteSeq = (state.noteSeq || 0) + 1;
  const box = (state.inbox[userId] ||= []);
  box.push({ id: state.noteSeq, at: now, kind, text, level, ...(data ? { data } : {}) });
  if (box.length > RULES.inboxMaxItems) box.splice(0, box.length - RULES.inboxMaxItems);
}

// ---------------------------------------------------------------------------
// Parrainage : un code par utilisateur, saisi par le filleul (lien ou à la main),
// récompense au premier échange réussi du filleul
// ---------------------------------------------------------------------------

const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0/O, 1/I/L
export const REF_CODE_RE = /^[A-Z2-9]{6}$/;

export function normalizeRefCode(code) {
  return String(code ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

function ensureRefCode(state, u) {
  if (u.refCode || u.bot) return u.refCode || null;
  const used = new Set(Object.values(state.users).map((x) => x.refCode).filter(Boolean));
  let c;
  do {
    c = '';
    for (let i = 0; i < 6; i++) c += REF_ALPHABET[Math.floor(Math.random() * REF_ALPHABET.length)];
  } while (used.has(c));
  u.refCode = c;
  return c;
}

/** Le filleul peut encore saisir un code : compte récent, sans parrain ni échange réussi. */
function canApplyReferral(u, now) {
  if (u.bot || u.referredBy || u.firstExchangeAt) return false;
  if (now - u.createdAt > RULES.referral.applyWithinDays * 24 * 60 * MIN) return false;
  return !u.history.some((h) => /^Place (transmise|récupérée)/.test(h.label)); // échanges d'avant le parrainage
}

function useReferral(state, userId, { code } = {}, now) {
  const u = getUser(state, userId);
  const c = normalizeRefCode(code);
  if (u.referredBy) fail('referral_already', 'Un code de parrainage est déjà enregistré sur votre profil.');
  if (!canApplyReferral(u, now)) {
    fail('referral_too_late', `Un code de parrainage se saisit dans les ${RULES.referral.applyWithinDays} jours suivant l'inscription, avant le premier échange.`);
  }
  if (!REF_CODE_RE.test(c)) fail('referral_invalid', 'Code de parrainage invalide (6 caractères).');
  const sponsor = Object.values(state.users).find((x) => x.refCode === c && !x.bot);
  if (!sponsor) fail('referral_unknown', 'Ce code de parrainage n’existe pas.');
  if (sponsor.id === u.id) fail('referral_self', 'Vous ne pouvez pas utiliser votre propre code.');
  if (sponsor.referredBy === u.id) fail('referral_loop', 'Cette personne a déjà été parrainée par vous.');
  u.referredBy = sponsor.id;
  u.referredAt = now;
  const p = RULES.referral;
  notify(
    state,
    now,
    sponsor.id,
    'referral',
    `${u.pseudo} a rejoint Parkavoo avec votre code de parrainage. Vous recevrez +${p.sponsorPoints} points après son premier échange réussi.`,
    'success',
  );
  return { sponsor: sponsor.pseudo };
}

/** Premier échange réussi : récompense du filleul et de son parrain (si l'autre conducteur n'est pas le parrain). */
function referralOnExchange(state, u, partnerId, now) {
  if (!u || u.bot) return;
  const first = !u.firstExchangeAt;
  if (first) u.firstExchangeAt = now;
  if (!u.referredBy || u.referralRewardedAt) return;
  if (partnerId === u.referredBy) return; // échange avec son propre parrain : ne compte pas
  u.referralRewardedAt = now;
  const p = RULES.referral;
  const sponsor = state.users[u.referredBy];
  u.points += p.welcomePoints;
  addHistory(u, now, 'Bienvenue : premier échange réussi (parrainage)', p.welcomePoints);
  notify(state, now, u.id, 'referral', `Premier échange réussi : +${p.welcomePoints} points de bienvenue grâce au parrainage.`, 'success');
  if (!sponsor) return; // parrain qui a supprimé son compte
  sponsor.referralRewards = (sponsor.referralRewards || 0) + 1;
  if (sponsor.referralRewards > p.maxRewarded) return;
  sponsor.points += p.sponsorPoints;
  addHistory(sponsor, now, `Parrainage : ${u.pseudo} a fait son premier échange`, p.sponsorPoints);
  notify(state, now, sponsor.id, 'referral', `Parrainage : ${u.pseudo} a fait son premier échange. +${p.sponsorPoints} points !`, 'success');
}

function referralView(state, u, now) {
  if (u.bot) return null;
  const code = ensureRefCode(state, u);
  const invited = Object.values(state.users)
    .filter((x) => x.referredBy === u.id)
    .sort((a, b) => (a.referredAt || 0) - (b.referredAt || 0))
    .map((x) => ({ pseudo: x.pseudo, done: !!x.referralRewardedAt }));
  const p = RULES.referral;
  return {
    code,
    invited: invited.slice(-30),
    invitedCount: invited.length,
    rewardedCount: Math.min(u.referralRewards || 0, p.maxRewarded),
    pointsEarned: Math.min(u.referralRewards || 0, p.maxRewarded) * p.sponsorPoints,
    sponsor: u.referredBy ? state.users[u.referredBy]?.pseudo || 'un ancien membre' : null,
    rewarded: !!u.referralRewardedAt,
    canApply: canApplyReferral(u, now),
    sponsorPoints: p.sponsorPoints,
    welcomePoints: p.welcomePoints,
    maxRewarded: p.maxRewarded,
  };
}

function addHistory(u, now, label, points = 0, reliability = 0) {
  u.history.push({ at: now, label, points, reliability });
  if (u.history.length > RULES.historyMaxItems) u.history.splice(0, u.history.length - RULES.historyMaxItems);
}

function applyReliability(state, now, userId, delta, label) {
  const u = state.users[userId];
  if (!u) return 0;
  const before = u.reliability;
  u.reliability = clamp(before + delta, RULES.reliability.min, RULES.reliability.max);
  addHistory(u, now, label, 0, u.reliability - before);
  return u.reliability - before;
}

function recentCount(list, now) {
  return list.filter((t) => now - t <= RULES.reliability.windowDays * DAY).length;
}
const repeatPenalty = (table, n) => table[Math.min(Math.max(n, 1), table.length) - 1];

// ---------------------------------------------------------------------------
// Accès
// ---------------------------------------------------------------------------

function getUser(state, userId) {
  const u = state.users[userId];
  if (!u) fail('auth', 'Compte introuvable. Créez un nouveau profil.');
  return u;
}

function ownVehicle(state, userId, vehicleId) {
  const id = vehicleId || state.users[userId]?.defaultVehicleId;
  const v = id && state.vehicles[id];
  if (!v || v.userId !== userId) fail('vehicle_required', "Enregistrez d'abord votre véhicule.");
  return v;
}

export function activeSearchOf(state, userId) {
  return Object.values(state.searches).find(
    (s) => s.userId === userId && (s.status === 'active' || s.status === 'offered' || s.status === 'reserved'),
  );
}

export function activeSpotOf(state, userId) {
  return Object.values(state.spots).find(
    (s) => s.userId === userId && s.kind === 'depart' && (s.status === 'open' || s.status === 'offered' || s.status === 'reserved'),
  );
}

export function activeReservationOf(state, userId) {
  return Object.values(state.reservations).find(
    (r) => r.status === 'active' && (r.giverId === userId || r.seekerId === userId),
  );
}

function assertFree(state, userId) {
  if (activeReservationOf(state, userId)) fail('busy_reservation', 'Vous avez déjà un échange en cours.');
  if (activeSearchOf(state, userId)) fail('busy_search', 'Vous avez déjà une recherche en cours.');
  if (activeSpotOf(state, userId)) fail('busy_spot', 'Vous avez déjà annoncé votre départ.');
}

/** Dernière position connue et récente d'un utilisateur. */
function livePos(state, userId, now, maxAgeS = RULES.livePositionMaxAgeS) {
  const p = state.positions?.[userId];
  if (p && now - p.at <= maxAgeS * 1000) return p;
  return null;
}

function anyPos(state, userId) {
  return state.positions?.[userId] || null;
}

function searchPos(state, search, now) {
  return livePos(state, search.userId, now) || search.pos;
}

function proximityLimitM(pos) {
  return RULES.proximityM + Math.min(pos?.acc || 0, RULES.maxAccuracyBonusM);
}

// ---------------------------------------------------------------------------
// Profil et véhicules (§3, §4, §5)
// ---------------------------------------------------------------------------

function cleanPseudo(p) {
  const s = String(p || '')
    .replace(/[<>]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 24);
  if (s.length < 2) fail('pseudo', "Choisissez un pseudonyme d'au moins 2 caractères.");
  return s;
}

/** Numéro de membre fondateur : dans l'ordre d'inscription, jusqu'au 10 000e, jamais réutilisé. */
function giveFounderNumber(state, u) {
  if (u.bot || u.founder || state.founders >= RULES.founders.max) return;
  state.founders += 1;
  u.founder = state.founders;
}

/** Comptes créés avant les numéros : servis en premier, du plus ancien au plus récent (une seule fois). */
function ensureFounders(state) {
  if (state.founders != null) return;
  state.founders = 0;
  for (const u of Object.values(state.users).sort((a, b) => a.createdAt - b.createdAt)) giveFounderNumber(state, u);
}

export function registerUser(state, { pseudo, bot = false, points = 0, reliability } = {}, now) {
  ensureFounders(state);
  const id = newId(state, 'u');
  const u = (state.users[id] = {
    id,
    pseudo: cleanPseudo(pseudo),
    points,
    reliability: reliability ?? RULES.reliability.initial,
    createdAt: now,
    bot,
    settings: { reminders: true },
    defaultVehicleId: null,
    lastRewardAt: null,
    marks: { late: [], lateCancel: [], noShow: [], fakeReport: [], badSpot: [] },
    reportTimes: [],
    history: [],
  });
  ensureRefCode(state, u);
  giveFounderNumber(state, u);
  return id;
}

/** Acceptation des conditions d'utilisation (version en vigueur seulement). */
export function acceptTerms(state, userId, { version } = {}, now) {
  const u = getUser(state, userId);
  if (version !== RULES.termsVersion) fail('terms_outdated', "Les conditions d'utilisation ont changé : relisez-les puis acceptez-les.");
  u.termsVersion = RULES.termsVersion;
  u.termsAt = now;
}

export const termsAccepted = (u) => !!u && (u.bot || u.termsVersion === RULES.termsVersion);

function updateProfile(state, userId, { pseudo, settings } = {}) {
  const u = getUser(state, userId);
  const p = pseudo !== undefined ? cleanPseudo(pseudo) : u.pseudo;
  u.pseudo = p;
  if (settings && typeof settings === 'object') {
    if (typeof settings.reminders === 'boolean') u.settings.reminders = settings.reminders;
    if (typeof settings.leaderboard === 'boolean') u.settings.leaderboard = settings.leaderboard;
    if (['fr', 'en'].includes(settings.lang)) u.settings.lang = settings.lang; // langue des notifications push
    if (settings.tz && validTz(settings.tz) === settings.tz) u.settings.tz = settings.tz; // heure écrite dans les messages
  }
}

function comfortMarginCm(comfort, customCm) {
  if (comfort === 'perso') {
    const [a, b] = RULES.comfortCustomRangeCm;
    return clamp(Math.round(Number(customCm) || 50), a, b);
  }
  return RULES.comfortMarginCm[comfort] ?? RULES.comfortMarginCm.normal;
}

export function needCm(vehicle, comfort, customCm) {
  return vehicle.lengthCm + comfortMarginCm(comfort, customCm);
}

function sanitizeVehicle(input, partial = false) {
  const out = {};
  const str = (v, max) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
  if (!partial || input.brand !== undefined) {
    out.brand = str(input.brand, 30);
    if (!out.brand) fail('vehicle_invalid', 'Marque manquante.');
  }
  if (!partial || input.model !== undefined) {
    out.model = str(input.model, 40);
    if (!out.model) fail('vehicle_invalid', 'Modèle manquant.');
  }
  if (!partial || input.generation !== undefined) out.generation = str(input.generation, 30) || null;
  if (!partial || input.year !== undefined) {
    const y = input.year == null || input.year === '' ? null : Math.round(Number(input.year));
    if (y != null && !(y >= 1950 && y <= 2100)) fail('vehicle_invalid', 'Année invalide.');
    out.year = y;
  }
  if (!partial || input.color !== undefined) {
    const c = input.color || null;
    if (c && !COLORS[c]) fail('vehicle_invalid', 'Couleur inconnue.');
    out.color = c;
  }
  if (!partial || input.lengthCm !== undefined) {
    const l = Math.round(Number(input.lengthCm));
    if (!(l >= 200 && l <= 700)) fail('vehicle_invalid', 'Longueur invalide (entre 2 et 7 m).');
    out.lengthCm = l;
  }
  if (!partial || input.widthCm !== undefined) {
    const w = Math.round(Number(input.widthCm));
    if (!(w >= 120 && w <= 260)) fail('vehicle_invalid', 'Largeur invalide (entre 1,2 et 2,6 m).');
    out.widthCm = w;
  }
  if (!partial || input.plate !== undefined) {
    const raw = String(input.plate ?? '').trim();
    if (raw) {
      const p = normalizePlate(raw);
      if (!p) fail('plate_invalid', "Plaque d'immatriculation non reconnue (ex. AB-123-CD).");
      out.plate = p.plate;
    } else if (partial || !RULES.plateRequired) out.plate = null;
    else fail('plate_required', "Indiquez la plaque d'immatriculation : elle aide l'autre conducteur à vous reconnaître.");
  }
  if (!partial || input.source !== undefined) out.source = input.source === 'base' ? 'base' : 'manuel';
  if (!partial || input.dbId !== undefined) out.dbId = input.dbId ? str(input.dbId, 60) : null;
  if (!partial || input.comfort !== undefined) {
    const c = normQ(input.comfort || 'normal');
    if (!QUALITIES.includes(c)) fail('vehicle_invalid', 'Préférence de stationnement inconnue.');
    out.comfort = vehicleComfort(c);
  }
  if (!partial || input.comfortCustomCm !== undefined) {
    out.comfortCustomCm = input.comfortCustomCm == null ? null : comfortMarginCm('perso', input.comfortCustomCm);
  }
  return out;
}

function addVehicle(state, userId, input = {}, now) {
  const u = getUser(state, userId);
  const v = sanitizeVehicle(input);
  const owned = Object.values(state.vehicles).filter((x) => x.userId === userId);
  if (owned.length >= 5) fail('vehicles_max', 'Vous pouvez enregistrer 5 véhicules au maximum.');
  const id = newId(state, 'v');
  state.vehicles[id] = { id, userId, ...v, createdAt: now };
  if (!u.defaultVehicleId || input.makeDefault) u.defaultVehicleId = id;
  return id;
}

function updateVehicle(state, userId, { vehicleId, ...patch } = {}) {
  if (!vehicleId) fail('vehicle_required', 'Véhicule manquant.');
  const v = ownVehicle(state, userId, vehicleId);
  const clean = sanitizeVehicle(patch, true);
  // Si l'utilisateur corrige les dimensions, elles ne viennent plus de la base.
  if ((clean.lengthCm !== undefined && clean.lengthCm !== v.lengthCm) || (clean.widthCm !== undefined && clean.widthCm !== v.widthCm)) {
    clean.source = 'manuel';
  }
  Object.assign(v, clean);
}

function vehicleInUse(state, vehicleId) {
  return (
    Object.values(state.searches).some((s) => s.vehicleId === vehicleId && ['active', 'offered', 'reserved'].includes(s.status)) ||
    Object.values(state.spots).some((s) => s.vehicleId === vehicleId && ['open', 'offered', 'reserved'].includes(s.status))
  );
}

function deleteVehicle(state, userId, { vehicleId } = {}) {
  const u = getUser(state, userId);
  if (!vehicleId) fail('vehicle_required', 'Véhicule manquant.');
  const v = ownVehicle(state, userId, vehicleId);
  if (vehicleInUse(state, v.id)) fail('vehicle_in_use', 'Ce véhicule est utilisé par une recherche ou une annonce en cours.');
  delete state.vehicles[v.id];
  if (state.parkings[userId]?.vehicleId === v.id) delete state.parkings[userId];
  if (u.defaultVehicleId === v.id) {
    const next = Object.values(state.vehicles).find((x) => x.userId === userId);
    u.defaultVehicleId = next ? next.id : null;
  }
}

function setDefaultVehicle(state, userId, { vehicleId } = {}) {
  const v = ownVehicle(state, userId, vehicleId);
  state.users[userId].defaultVehicleId = v.id;
}

// ---------------------------------------------------------------------------
// Place actuelle (§6)
// ---------------------------------------------------------------------------

function parkingSpaceCm(quality, customCm) {
  if (quality === 'perso') {
    const [a, b] = RULES.giverCustomRangeCm;
    return clamp(Math.round(Number(customCm) || 0), a, b);
  }
  return RULES.giverSpaceCm[quality] ?? RULES.giverSpaceCm.normal;
}

/** Longueur estimée de la place laissée par un véhicule (§7). */
export function spotLengthCm(vehicle, quality, customCm) {
  return vehicle.lengthCm + parkingSpaceCm(quality, customCm);
}

function setParking(state, userId, { lat, lng, vehicleId, quality = null, customCm = null } = {}, now) {
  getUser(state, userId);
  if (activeSpotOf(state, userId)) fail('busy_spot', 'Vous avez déjà annoncé votre départ.');
  if (activeReservationOf(state, userId)) fail('busy_reservation', 'Vous avez un échange en cours.');
  const p = { lat: Number(lat), lng: Number(lng) };
  if (!isValidPoint(p)) fail('position_required', 'Position de la voiture inconnue.');
  const v = ownVehicle(state, userId, vehicleId);
  quality = normQ(quality);
  if (quality && !QUALITIES.includes(quality)) fail('quality_invalid', 'Réponse inconnue.');
  state.parkings[userId] = {
    userId,
    vehicleId: v.id,
    lat: p.lat,
    lng: p.lng,
    quality: quality || null,
    customCm: quality === 'perso' ? parkingSpaceCm('perso', customCm) : null,
    since: now,
    deferredAt: null,
  };
}

function qualifyParking(state, userId, { quality, customCm } = {}, now) {
  getUser(state, userId);
  const p = state.parkings[userId];
  if (!p) fail('no_parking', "Aucune place enregistrée.");
  if (quality === 'later') {
    p.deferredAt = now;
    return;
  }
  quality = normQ(quality);
  if (!QUALITIES.includes(quality)) fail('quality_invalid', 'Réponse inconnue.');
  p.quality = quality;
  p.customCm = quality === 'perso' ? parkingSpaceCm('perso', customCm) : null;
  p.deferredAt = null;
}

function clearParking(state, userId) {
  getUser(state, userId);
  if (activeSpotOf(state, userId)) fail('busy_spot', 'Votre départ est annoncé : utilisez les boutons de l’annonce.');
  delete state.parkings[userId];
}

// ---------------------------------------------------------------------------
// Recherche (§8, §9)
// ---------------------------------------------------------------------------

function startSearch(state, userId, { vehicleId, dest, maxDistM, comfort, comfortCustomCm, pos, wants } = {}, now) {
  assertNotSuspended(getUser(state, userId), now);
  assertFree(state, userId);
  const v = ownVehicle(state, userId, vehicleId);
  const d = dest && { lat: Number(dest.lat), lng: Number(dest.lng) };
  if (!isValidPoint(d)) fail('dest_required', 'Indiquez votre destination.');
  const p = pos && { lat: Number(pos.lat), lng: Number(pos.lng) };
  if (!isValidPoint(p)) {
    fail('position_required', 'Activez la localisation (ou la position simulée) pour lancer la recherche.');
  }
  const asked = normQ(comfort || v.comfort || 'normal');
  if (!QUALITIES.includes(asked)) fail('comfort_invalid', 'Préférence de stationnement inconnue.');
  const c = vehicleComfort(asked);
  const custom = null;
  const id = newId(state, 's');
  state.searches[id] = {
    id,
    userId,
    vehicleId: v.id,
    dest: { lat: d.lat, lng: d.lng, label: String(dest.label || '').slice(0, 120) },
    maxDistM: clamp(Math.round(Number(maxDistM) || 400), 100, RULES.maxSearchRadiusM),
    comfort: c,
    comfortCustomCm: custom,
    needCm: needCm(v, c, custom),
    widthCm: v.widthCm,
    wants: cleanWants(wants),
    pos: { lat: p.lat, lng: p.lng, at: now },
    status: 'active',
    createdAt: now,
    declinedSpots: [],
    currentOfferId: null,
    reservationId: null,
    endedAt: null,
  };
  state.positions ||= {};
  if (!livePos(state, userId, now)) state.positions[userId] = { lat: p.lat, lng: p.lng, acc: null, at: now };
  runMatching(state, now);
  return id;
}

function cancelSearch(state, userId, _p, now) {
  const s = activeSearchOf(state, userId);
  if (!s) fail('no_search', 'Aucune recherche en cours.');
  if (s.status === 'reserved') fail('use_cancel_reservation', "Vous avez un échange en cours : utilisez « Annuler l'échange ».");
  if (s.currentOfferId) {
    const o = state.offers[s.currentOfferId];
    if (o) releaseOffer(state, o, 'cancelled', now, { exclude: false });
  }
  s.status = 'cancelled';
  s.endedAt = now;
  runMatching(state, now);
}

export function extendedLimitM(search, now) {
  const x = RULES.extendedRadius;
  let f = x.factor;
  if (now - search.createdAt >= x.longSearchMin * MIN) f += x.longSearchExtraFactor;
  return Math.min(search.maxDistM + Math.min(search.maxDistM * f, x.maxExtraM), Math.max(search.maxDistM, RULES.maxSearchRadiusM));
}

export function sizeCompatible(spot, need, widthCm) {
  if (spot.lengthCm != null && need > spot.lengthCm) return false;
  if (spot.maxNeedCm != null && need >= spot.maxNeedCm) return false;
  if (spot.widthCm != null && widthCm != null && widthCm > spot.widthCm + RULES.widthToleranceCm) return false;
  return true;
}

function spotTimeLimitMin(spot, now) {
  if (spot.mode === 'now' || spot.urgent) return RULES.nowMaxEtaMin;
  return Math.max((spot.readyBy - now) / MIN, RULES.minTimeWindowMin);
}

export function priorityMode(spot) {
  return spot.mode === 'now' || spot.urgent ? 'fast' : 'points';
}

/**
 * §12 — critères obligatoires. Renvoie null si le chercheur n'est pas compatible.
 * Les points n'interviennent PAS ici : ils ne rendent jamais compatible un véhicule incompatible.
 */
export function evaluateCandidate(state, spot, search, now) {
  if (!search || search.status !== 'active') return null;
  if (search.userId === spot.userId) return null;
  if (spot.triedSearches.includes(search.id) || search.declinedSpots.includes(spot.id)) return null;
  const user = state.users[search.userId];
  if (!user) return null;
  if (isSuspended(user, now) || isBlocked(state, spot.userId, search.userId)) return null; // signalements, blocages
  if (activeReservationOf(state, search.userId)) return null;
  if (!sizeCompatible(spot, search.needCm, search.widthCm)) return null; // taille
  if (!kindSuits(spot, search.wants)) return null; // gratuite seulement, handicap, recharge
  const distDestM = distanceM(spot, search.dest); // destination
  let outOfRadius = false;
  if (distDestM > search.maxDistM) {
    if (distDestM > extendedLimitM(search, now)) return null;
    outOfRadius = true;
  }
  const etaMin = driveEtaMin(searchPos(state, search, now), spot); // temps
  if (!(etaMin <= spotTimeLimitMin(spot, now))) return null;
  return {
    searchId: search.id,
    userId: search.userId,
    etaMin,
    distDestM,
    outOfRadius,
    points: user.points,
    reliability: user.reliability,
  };
}

/**
 * §13, §14, §24, §35 — ordre de priorité entre candidats compatibles.
 *  - 'points' : départ dans X minutes -> plus de points, puis fiabilité
 *  - 'fast'   : « Maintenant » ou réattribution urgente -> arrivée la plus rapide,
 *               puis points si les temps sont proches, puis fiabilité
 */
export function sortCandidates(list, mode) {
  const byMerit = (a, b) => b.points - a.points || b.reliability - a.reliability || a.etaMin - b.etaMin;
  if (mode === 'points') return [...list].sort(byMerit);
  const sorted = [...list].sort((a, b) => a.etaMin - b.etaMin);
  const groups = [];
  for (const c of sorted) {
    const g = groups[groups.length - 1];
    if (g && c.etaMin - g[0].etaMin <= RULES.closeEtaMin) g.push(c);
    else groups.push([c]);
  }
  return groups.flatMap((g) => g.sort(byMerit));
}

function hasOtherInRadiusSpot(state, search, exceptSpotId, now) {
  for (const sp of Object.values(state.spots)) {
    if (sp.id === exceptSpotId || sp.kind !== 'depart' || sp.status !== 'open') continue;
    const c = evaluateCandidate(state, sp, search, now);
    if (c && !c.outOfRadius) return true;
  }
  return false;
}

/** Liste ordonnée des candidats pour une place (rayon intelligent §9 inclus). */
export function rankCandidates(state, spot, now) {
  const all = [];
  for (const s of Object.values(state.searches)) {
    const c = evaluateCandidate(state, spot, s, now);
    if (c) all.push(c);
  }
  const mode = priorityMode(spot);
  const inRadius = sortCandidates(
    all.filter((c) => !c.outOfRadius),
    mode,
  );
  // S'il y a déjà assez de demandeurs proches, inutile d'alerter ceux qui ont demandé un rayon plus petit.
  if (inRadius.length >= RULES.extendedRadius.minInRadiusCandidates) return inRadius;
  const extended = all.filter((c) => c.outOfRadius && !hasOtherInRadiusSpot(state, state.searches[c.searchId], spot.id, now));
  return inRadius.concat(sortCandidates(extended, mode));
}

function runMatching(state, now) {
  const open = Object.values(state.spots)
    .filter((s) => s.kind === 'depart' && s.status === 'open')
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.createdAt - b.createdAt);
  for (const spot of open) {
    const ranked = rankCandidates(state, spot, now);
    if (ranked.length) createOffer(state, spot, ranked[0], now);
  }
}

// ---------------------------------------------------------------------------
// Propositions (§15, §16)
// ---------------------------------------------------------------------------

function createOffer(state, spot, cand, now) {
  const search = state.searches[cand.searchId];
  const id = newId(state, 'o');
  state.offers[id] = {
    id,
    spotId: spot.id,
    searchId: search.id,
    seekerId: search.userId,
    giverId: spot.userId,
    etaMin: cand.etaMin,
    distDestM: cand.distDestM,
    outOfRadius: cand.outOfRadius,
    maxDistM: search.maxDistM,
    priority: priorityMode(spot),
    status: 'pending',
    createdAt: now,
    expiresAt: now + RULES.offerTimeoutS * 1000,
    seekerAcceptedAt: null,
    giverExpiresAt: null,
    endedAt: null,
  };
  spot.status = 'offered';
  spot.currentOfferId = id;
  search.status = 'offered';
  search.currentOfferId = id;
  const text = cand.outOfRadius
    ? `Une place compatible va se libérer à ${distanceText(cand.distDestM)} de votre destination. Vous aviez demandé ${distanceText(search.maxDistM)}. Voulez-vous quand même la voir ?`
    : `Une place compatible va se libérer à ${distanceText(cand.distDestM)} de votre destination.`;
  notify(state, now, search.userId, 'proposal', text + kindText(spot), 'alert');
}

/** Termine une proposition et remet la place / la recherche en circulation. */
function releaseOffer(state, offer, status, now, { exclude = true } = {}) {
  offer.status = status;
  offer.endedAt = now;
  const spot = state.spots[offer.spotId];
  const search = state.searches[offer.searchId];
  if (spot && spot.currentOfferId === offer.id) {
    spot.currentOfferId = null;
    if (spot.status === 'offered') spot.status = 'open';
    if (exclude) pushUnique(spot.triedSearches, offer.searchId);
  }
  if (search && search.currentOfferId === offer.id) {
    search.currentOfferId = null;
    if (search.status === 'offered') search.status = 'active';
    if (exclude) pushUnique(search.declinedSpots, offer.spotId);
  }
}

function respondOffer(state, userId, { offerId, accept } = {}, now) {
  const offer = state.offers[offerId];
  if (!offer || offer.seekerId !== userId) fail('offer_not_found', "Cette proposition n'existe plus.");
  if (offer.status !== 'pending' || now >= offer.expiresAt) fail('offer_closed', "Cette proposition n'est plus disponible.");
  if (!accept) {
    releaseOffer(state, offer, 'declined', now);
    runMatching(state, now);
    return;
  }
  const spot = state.spots[offer.spotId];
  const search = state.searches[offer.searchId];
  const eta = driveEtaMin(searchPos(state, search, now), spot);
  if (Number.isFinite(eta)) offer.etaMin = eta;
  offer.status = 'seeker_accepted';
  offer.seekerAcceptedAt = now;
  offer.giverExpiresAt = now + RULES.giverResponseTimeoutS * 1000;
  const sv = state.vehicles[search.vehicleId];
  notify(
    state,
    now,
    offer.giverId,
    'request',
    `${vehicleLabel(sv)} souhaite récupérer votre place – arrivée estimée : ${minutesText(offer.etaMin)}`,
    'alert',
  );
}

function giverRespond(state, userId, { offerId, accept } = {}, now) {
  const offer = state.offers[offerId];
  if (!offer || offer.giverId !== userId) fail('offer_not_found', "Cette demande n'existe plus.");
  if (offer.status !== 'seeker_accepted') fail('offer_closed', "Cette demande n'est plus d'actualité.");
  if (!accept) {
    releaseOffer(state, offer, 'giver_refused', now);
    notify(state, now, offer.seekerId, 'info', "Le conducteur qui libère la place n'a pas pu accepter. La recherche continue.", 'info');
    runMatching(state, now);
    return;
  }
  createReservation(state, offer, now, false);
}

// ---------------------------------------------------------------------------
// Réservation, suivi, retard (§16 à §24)
// ---------------------------------------------------------------------------

function createReservation(state, offer, now, auto) {
  const spot = state.spots[offer.spotId];
  const search = state.searches[offer.searchId];
  const pos = searchPos(state, search, now);
  let eta = driveEtaMin(pos, spot);
  if (!Number.isFinite(eta)) eta = offer.etaMin;
  let expectedAt = now + Math.max(eta, 0.5) * MIN;
  // Si le donneur a annoncé un départ dans X min, inutile d'arriver avant qu'il soit prêt.
  if (!spot.urgent && spot.mode === 'delay') expectedAt = Math.max(expectedAt, spot.readyBy);
  const id = newId(state, 'r');
  state.reservations[id] = {
    id,
    spotId: spot.id,
    searchId: search.id,
    offerId: offer.id,
    giverId: spot.userId,
    seekerId: search.userId,
    seekerVehicleId: search.vehicleId,
    giverVehicleId: spot.vehicleId,
    createdAt: now,
    etaMinAtBooking: eta,
    bookingDistM: distanceM(pos, spot),
    expectedAt,
    toleranceUntil: expectedAt + RULES.lateToleranceMin * MIN,
    status: 'active',
    autoConfirmed: auto,
    giverReady: false,
    giverReadyAt: null,
    seekerArrivedAt: null,
    lateWarnedAt: null,
    latePromptOpen: false,
    latePromptAt: null,
    giverRemindedAt: null,
    giverConfirmedAt: null,
    seekerConfirmedAt: null,
    waitExtensions: 0,
    pointsAwarded: null,
    noPointsReason: null,
    outcome: null,
    endedAt: null,
  };
  offer.status = 'confirmed';
  offer.endedAt = now;
  spot.status = 'reserved';
  spot.currentOfferId = null;
  spot.reservationId = id;
  search.status = 'reserved';
  search.currentOfferId = null;
  search.reservationId = id;
  state.sharing[spot.userId] = id;
  state.sharing[search.userId] = id;

  const giver = state.users[spot.userId];
  const seeker = state.users[search.userId];
  const gv = state.vehicles[spot.vehicleId];
  const sv = state.vehicles[search.vehicleId];
  notify(
    state,
    now,
    seeker.id,
    'reserved',
    `Place trouvée ! Repérez la ${vehicleLabel(gv)} de ${giver.pseudo}. Arrivée prévue ${clockFor(seeker, expectedAt)}.`,
    'success',
  );
  notify(
    state,
    now,
    giver.id,
    'reserved',
    auto
      ? `Sans réponse de votre part, l'échange avec ${seeker.pseudo} (${vehicleLabel(sv)}) a été confirmé automatiquement.`
      : `${seeker.pseudo} vient prendre votre place (${vehicleLabel(sv)}). Arrivée prévue ${clockFor(giver, expectedAt)}.`,
    'success',
  );
  return id;
}

function endReservation(state, r, status, now) {
  r.status = status;
  r.endedAt = now;
  addPartners(state, r, now);
  if (state.chats?.[r.id]) state.chats[r.id].endedAt = now;
  if (state.sharing[r.giverId] === r.id) delete state.sharing[r.giverId];
  if (state.sharing[r.seekerId] === r.id) delete state.sharing[r.seekerId];
}

function reopenSpot(state, spot, now, { urgent = false, excludeSearchId = null } = {}) {
  spot.status = 'open';
  spot.reservationId = null;
  spot.currentOfferId = null;
  if (urgent) {
    spot.urgent = true;
    spot.readyBy = Math.min(spot.readyBy, now);
  }
  spot.convertAt = Math.max(spot.convertAt, now + RULES.spotGraceAfterReadyMin * MIN);
  if (excludeSearchId) pushUnique(spot.triedSearches, excludeSearchId);
}

function resumeSearch(search, spotId) {
  search.status = 'active';
  search.reservationId = null;
  search.currentOfferId = null;
  pushUnique(search.declinedSpots, spotId);
}

function convertToReport(state, spot, now, origin) {
  spot.status = 'report';
  spot.reportOrigin = origin;
  spot.reservationId = null;
  spot.currentOfferId = null;
  spot.expiresAt = now + RULES.reportTtlMin * MIN;
  if (state.parkings[spot.userId]) delete state.parkings[spot.userId];
}

function myReservation(state, userId, role) {
  const r = activeReservationOf(state, userId);
  if (!r) fail('no_reservation', 'Aucun échange en cours.');
  if (role === 'giver' && r.giverId !== userId) fail('not_giver', 'Action réservée à celui qui libère la place.');
  if (role === 'seeker' && r.seekerId !== userId) fail('not_seeker', 'Action réservée à celui qui arrive.');
  return r;
}

function giverReady(state, userId, _p, now) {
  const r = myReservation(state, userId, 'giver');
  if (r.giverReady) return;
  // §20 : « je suis dans ma voiture ». Si le GPS dit clairement le contraire, on refuse
  // (sinon le conducteur qui arrive croirait la place prête). Sans GPS récent : on fait confiance.
  const pos = livePos(state, userId, now);
  const spot = state.spots[r.spotId];
  if (pos && spot) {
    const d = distanceM(pos, spot);
    if (d > RULES.giverPreciseWithinM + Math.min(pos.acc || 0, RULES.maxAccuracyBonusM)) {
      fail('far_from_car', `Vous semblez encore à ${distanceText(d)} de votre voiture. Appuyez quand vous y êtes installé.`);
    }
  }
  r.giverReady = true;
  r.giverReadyAt = now;
  const g = state.users[r.giverId];
  notify(state, now, r.seekerId, 'ready', `${g.pseudo} est dans sa voiture et prêt à partir : la place va bientôt se libérer.`, 'success');
}

function giverWaitMore(state, userId, { minutes } = {}, now) {
  const r = myReservation(state, userId, 'giver');
  if (r.seekerArrivedAt) fail('seeker_arrived', 'Le conducteur est déjà arrivé à proximité.');
  if (!r.latePromptOpen && now < r.toleranceUntil) fail('not_late_yet', "Le conducteur n'est pas encore en retard.");
  const m = clamp(Math.round(Number(minutes) || 2), 1, 30);
  r.toleranceUntil = now + m * MIN;
  r.latePromptOpen = false;
  r.waitExtensions += 1;
  const g = state.users[r.giverId];
  notify(state, now, r.seekerId, 'wait', `${g.pseudo} accepte de vous attendre encore ${m} min.`, 'warn');
}

function giverStopWaiting(state, userId, _p, now) {
  const r = myReservation(state, userId, 'giver');
  if (r.seekerArrivedAt) fail('seeker_arrived', 'Le conducteur est déjà arrivé à proximité.');
  if (now < r.toleranceUntil) fail('not_late_yet', "Le conducteur n'est pas encore en retard.");
  const spot = state.spots[r.spotId];
  const search = state.searches[r.searchId];
  const seeker = state.users[r.seekerId];
  const R = RULES.reliability;

  // Absence sans prévenir = le conducteur ne s'est pas du tout rapproché de la place. Il faut une position
  // récente pour l'affirmer : sinon (Waze ouvert, réseau coupé…), il arrivait peut-être, c'est un simple retard.
  const pos = anyPos(state, r.seekerId) || search.pos;
  const dist = pos ? distanceM(pos, spot) : Infinity;
  const absent = !seekerPositionLost(state, r, now) && (!pos || dist > R.noShowFarM || (dist > 300 && dist >= r.bookingDistM - 50));

  endReservation(state, r, 'reassigned', now);
  r.outcome = absent ? 'no_show' : 'late';
  if (absent) {
    seeker.marks.noShow.push(now);
    applyReliability(state, now, seeker.id, R.noShow, 'Absence sans prévenir à un échange');
  } else {
    seeker.marks.late.push(now);
    const d = repeatPenalty(R.lateRepeat, recentCount(seeker.marks.late, now));
    applyReliability(state, now, seeker.id, d, d ? 'Retards répétés' : 'Retard ponctuel (sans sanction)');
  }
  notify(state, now, seeker.id, 'reassigned', 'Vous aviez trop de retard : la place a été réattribuée à un autre conducteur. La recherche continue.', 'warn');
  resumeSearch(search, spot.id);
  reopenSpot(state, spot, now, { urgent: true, excludeSearchId: search.id });
  notify(state, now, r.giverId, 'info', 'Nous cherchons immédiatement un autre conducteur : priorité au plus rapide.', 'info');
  runMatching(state, now);
}

function cancelPenalty(r, now, seekerEtaMin) {
  const R = RULES.reliability;
  const elapsed = now - r.createdAt;
  if (elapsed <= R.quickCancelS * 1000) return { delta: 0, label: 'Annulation très rapide (sans impact)', late: false };
  const total = Math.max(r.expectedAt - r.createdAt, MIN);
  const leftMin = Number.isFinite(seekerEtaMin) ? seekerEtaMin : (r.expectedAt - now) / MIN;
  if (elapsed <= total * R.earlyCancelRatio && leftMin >= R.earlyCancelMinLeftMin && !r.seekerArrivedAt) {
    return { delta: R.earlyCancel, label: 'Annulation suffisamment tôt (faible impact)', late: false };
  }
  return { delta: R.lateCancel, label: 'Annulation tardive', late: true };
}

function cancelReservation(state, userId, _p, now) {
  const r = myReservation(state, userId, 'seeker');
  const spot = state.spots[r.spotId];
  const search = state.searches[r.searchId];
  const seeker = state.users[userId];
  const pos = livePos(state, userId, now);
  const pen = cancelPenalty(r, now, pos ? driveEtaMin(pos, spot) : NaN);
  endReservation(state, r, 'cancelled_seeker', now);
  r.outcome = 'seeker_cancelled';
  if (pen.late) seeker.marks.lateCancel.push(now);
  applyReliability(state, now, userId, pen.delta, pen.label);
  search.status = 'cancelled';
  search.endedAt = now;
  reopenSpot(state, spot, now, { urgent: r.giverReady, excludeSearchId: search.id });
  notify(state, now, r.giverId, 'cancelled', `${seeker.pseudo} a annulé l'échange. Nous cherchons un autre conducteur.`, 'warn');
  runMatching(state, now);
}

/** « Je pars sans attendre » (leave = true) ou « Finalement je reste » (leave = false). */
function giverCancel(state, userId, { leave = true } = {}, now) {
  const spot = activeSpotOf(state, userId);
  if (!spot) fail('no_spot', 'Aucune annonce en cours.');
  const giver = state.users[userId];
  const r = spot.reservationId ? state.reservations[spot.reservationId] : null;
  const offer = spot.currentOfferId ? state.offers[spot.currentOfferId] : null;
  const R = RULES.reliability;

  if (r && r.status === 'active') {
    const search = state.searches[r.searchId];
    const sPos = livePos(state, r.seekerId, now);
    const pen = cancelPenalty(r, now, sPos ? driveEtaMin(sPos, spot) : NaN);
    let delta = pen.delta;
    let label = pen.label.replace('Annulation', 'Annulation du départ');
    if (pen.late && leave) {
      delta = R.giverLeftNearArrival;
      label = 'Départ sans attendre alors que le conducteur arrivait';
    }
    endReservation(state, r, 'cancelled_giver', now);
    r.outcome = leave ? 'giver_left' : 'giver_cancelled';
    if (pen.late) giver.marks.lateCancel.push(now);
    applyReliability(state, now, userId, delta, label);
    resumeSearch(search, spot.id);
    notify(
      state,
      now,
      r.seekerId,
      'cancelled',
      leave
        ? `${giver.pseudo} a dû partir sans attendre : sa place devient un simple signalement, non garanti. La recherche continue.`
        : `${giver.pseudo} a annulé son départ : la place n'est plus disponible. La recherche continue.`,
      'warn',
    );
  } else if (offer && (offer.status === 'pending' || offer.status === 'seeker_accepted')) {
    releaseOffer(state, offer, 'cancelled', now, { exclude: false });
    notify(state, now, offer.seekerId, 'info', "La place proposée n'est plus disponible. La recherche continue.", 'info');
  }

  if (leave) {
    convertToReport(state, spot, now, 'giver_left');
    addHistory(giver, now, 'Place signalée en partant (merci !)', 0, 0);
    notify(state, now, userId, 'thanks', "Merci d'avoir alerté la communauté ! Pas de transmission confirmée = pas de points.", 'success');
  } else {
    spot.status = 'cancelled';
    spot.endedAt = now;
    notify(state, now, userId, 'info', 'Annonce annulée.', 'info');
  }
  runMatching(state, now);
}

// ---------------------------------------------------------------------------
// « Je ne peux pas me garer » (§26, §27)
// ---------------------------------------------------------------------------

function cantPark(state, userId, { reason, sizeHint } = {}, now) {
  const r = myReservation(state, userId, 'seeker');
  if (!['too_short', 'access', 'other'].includes(reason)) fail('reason_invalid', 'Choisissez un motif.');
  const hint = ['bit', 'much', 'unknown'].includes(sizeHint) ? sizeHint : 'unknown';
  const spot = state.spots[r.spotId];
  const pos = livePos(state, userId, now);
  if (!pos || distanceM(pos, spot) > proximityLimitM(pos)) {
    fail(
      'too_far',
      "Le GPS ne vous détecte pas à proximité de la place : ce motif n'est pas accepté. Si vous souhaitez abandonner, utilisez « Annuler l'échange ».",
    );
  }
  const search = state.searches[r.searchId];
  const giver = state.users[r.giverId];
  const seeker = state.users[userId];
  endReservation(state, r, 'cant_park', now);
  r.outcome = reason;
  if (reason === 'too_short') {
    const delta = { bit: 0, much: 50, unknown: 15 }[hint];
    const limit = search.needCm - delta;
    spot.maxNeedCm = spot.maxNeedCm == null ? limit : Math.min(spot.maxNeedCm, limit);
    giver.marks.badSpot.push(now);
    const d = repeatPenalty(RULES.reliability.badSpotRepeat, recentCount(giver.marks.badSpot, now));
    if (d) applyReliability(state, now, giver.id, d, 'Places régulièrement mal décrites');
  }
  addHistory(seeker, now, 'Place inadaptée signalée sur place (sans malus)', 0, 0);
  resumeSearch(search, spot.id);
  notify(state, now, userId, 'info', 'Merci, aucun malus. Nous cherchons une autre place pour vous.', 'info');
  reopenSpot(state, spot, now, { urgent: true, excludeSearchId: search.id });
  notify(
    state,
    now,
    giver.id,
    'cant_park',
    reason === 'too_short'
      ? `Le véhicule de ${seeker.pseudo} ne rentre pas dans la place. Nous cherchons un véhicule plus petit : vous pouvez attendre ou partir.`
      : `${seeker.pseudo} n'a pas pu se garer (accès impossible ou autre problème). Nous cherchons un autre conducteur : vous pouvez attendre ou partir.`,
    'warn',
  );
  runMatching(state, now);
}

// ---------------------------------------------------------------------------
// Transmission, points, anti-triche (§28, §29, §30)
// ---------------------------------------------------------------------------

function confirmTransmission(state, userId, _p, now) {
  const r = myReservation(state, userId);
  const spot = state.spots[r.spotId];
  const pos = livePos(state, userId, now);
  const tooFar = !pos || distanceM(pos, spot) > RULES.transmissionCoherenceM + Math.min(pos.acc || 0, RULES.maxAccuracyBonusM);
  const giver = state.users[r.giverId];
  const seeker = state.users[r.seekerId];
  if (r.giverId === userId) {
    if (r.giverConfirmedAt) return;
    if (tooFar) fail('gps_far', 'Votre position GPS est trop loin de la place pour confirmer la transmission.');
    if (!r.seekerArrivedAt && !r.seekerConfirmedAt) fail('seeker_not_here', "Votre correspondant n'est pas encore détecté à proximité de la place.");
    r.giverConfirmedAt = now;
    r.giverConfirmPos = { lat: pos.lat, lng: pos.lng };
    if (!r.giverReady) {
      r.giverReady = true;
      r.giverReadyAt = now;
    }
    if (!r.seekerConfirmedAt) {
      notify(state, now, r.seekerId, 'confirm', `${giver.pseudo} confirme « Place transmise ». Garez-vous puis appuyez sur « Je suis garé ».`, 'success');
    }
  } else {
    if (r.seekerConfirmedAt) return;
    if (tooFar) fail('gps_far', 'Votre position GPS est trop loin de la place pour confirmer.');
    r.seekerConfirmedAt = now;
    r.seekerConfirmPos = { lat: pos.lat, lng: pos.lng };
    if (!r.seekerArrivedAt) r.seekerArrivedAt = now;
    if (!r.giverConfirmedAt) {
      notify(state, now, r.giverId, 'confirm', `${seeker.pseudo} confirme « Je suis garé ». Confirmez « Place transmise » pour valider.`, 'success');
    }
  }
  if (r.giverConfirmedAt && r.seekerConfirmedAt) finalizeTransmission(state, r, now);
}

const monthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' });

/** Mois en cours à l'heure de Paris (« 2026-12 ») : les compteurs du mois repartent à zéro le 1er. */
export function monthKey(now) {
  const p = Object.fromEntries(monthFormat.formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}`;
}

/** Récompenses obtenues ce mois-ci entre `u` et `otherId`, dans un sens ou dans l'autre. */
function pairCountThisMonth(u, otherId, now) {
  return u?.pairMonth?.key === monthKey(now) ? u.pairMonth.n[otherId] || 0 : 0;
}

function countPair(u, otherId, now) {
  const key = monthKey(now);
  if (u.pairMonth?.key !== key) u.pairMonth = { key, n: {} };
  u.pairMonth.n[otherId] = (u.pairMonth.n[otherId] || 0) + 1;
}

/** Deux personnes qui font trop d'échanges ensemble : l'échange ne compte plus (ou null). */
export function pairLimitReason(state, a, b, now) {
  const max = RULES.pairRewardMaxPerMonth;
  if (pairCountThisMonth(state.users[a], b, now) >= max) {
    return `vous avez déjà été récompensés ${max} fois ensemble ce mois-ci (remise à zéro le 1er)`;
  }
  const pairWindow = RULES.pairRewardCooldownH * 60 * MIN;
  const recent = state.rewards.some(
    (x) => now - x.at < pairWindow && ((x.giverId === a && x.seekerId === b) || (x.giverId === b && x.seekerId === a)),
  );
  return recent ? `vous avez déjà été récompensés ensemble ces dernières ${RULES.pairRewardCooldownH} h` : null;
}

/** Raison pour laquelle une transmission ne rapporterait pas de points (ou null). */
export function noRewardReason(state, giverId, seekerId, now) {
  const g = state.users[giverId];
  if (g.lastRewardAt && now - g.lastRewardAt < RULES.giverRewardCooldownMin * MIN) {
    return `vous avez déjà reçu des points il y a moins de ${RULES.giverRewardCooldownMin} min`;
  }
  return pairLimitReason(state, giverId, seekerId, now);
}

function finalizeTransmission(state, r, now, { noPointsReason = null, auto = false } = {}) {
  const spot = state.spots[r.spotId];
  const search = state.searches[r.searchId];
  const giver = state.users[r.giverId];
  const seeker = state.users[r.seekerId];
  r.autoClosed = auto;
  endReservation(state, r, 'transmitted', now);
  r.outcome = 'transmitted';
  spot.status = 'transmitted';
  spot.endedAt = now;
  search.status = 'done';
  search.endedAt = now;

  const tooOften = pairLimitReason(state, giver.id, seeker.id, now); // toujours les deux mêmes : ne compte plus
  const reason = noPointsReason || noRewardReason(state, giver.id, seeker.id, now);
  const points = reason ? 0 : RULES.pointsPerTransmission;
  if (points) {
    giver.points += points;
    giver.lastRewardAt = now;
    state.rewards.push({ at: now, giverId: giver.id, seekerId: seeker.id });
    countPair(giver, seeker.id, now);
    countPair(seeker, giver.id, now);
    addHelp(giver, now, spot, 'give'); // classement du quartier (seulement les échanges qui rapportent des points)
  }
  r.pointsAwarded = points;
  r.noPointsReason = reason;
  counters(state).transmissions++;
  const bonus = tooOften ? 0 : RULES.reliability.successBonus;
  const gBefore = giver.reliability;
  giver.reliability = clamp(gBefore + bonus, 0, 100);
  addHistory(giver, now, points ? 'Place transmise' : `Place transmise, sans points (${reason})`, points, giver.reliability - gBefore);
  const sBefore = seeker.reliability;
  seeker.reliability = clamp(sBefore + bonus, 0, 100);
  addHistory(seeker, now, 'Place récupérée', 0, seeker.reliability - sBefore);

  delete state.parkings[giver.id];
  state.parkings[seeker.id] = {
    userId: seeker.id,
    vehicleId: r.seekerVehicleId,
    lat: spot.lat,
    lng: spot.lng,
    quality: null,
    customCm: null,
    since: now,
    deferredAt: null,
  };
  notify(
    state,
    now,
    giver.id,
    'transmitted',
    points
      ? `Place transmise ! +${points} points. Merci pour votre aide.`
      : `Place transmise ! Pas de points cette fois : ${reason}. Merci quand même !`,
    'success',
    { role: 'giver', points, reason, resId: r.id, pseudo: seeker.pseudo },
  );
  notify(state, now, seeker.id, 'transmitted', 'Vous êtes garé, bonne journée ! Le suivi de position est arrêté.', 'success', { role: 'seeker', resId: r.id, pseudo: giver.pseudo });
  referralOnExchange(state, giver, seeker.id, now);
  referralOnExchange(state, seeker, giver.id, now);
}

// ---------------------------------------------------------------------------
// Annoncer son départ (§10, §14, §33)
// ---------------------------------------------------------------------------

function announceDeparture(state, userId, { delayMin, wait = true, lat, lng, quality, customCm, vehicleId, price, zone } = {}, now) {
  assertNotSuspended(getUser(state, userId), now);
  assertFree(state, userId);
  let parking = state.parkings[userId];
  if (!parking) {
    const p = { lat: Number(lat), lng: Number(lng) };
    if (!isValidPoint(p)) fail('position_required', 'Indiquez où est garée votre voiture.');
    const v = ownVehicle(state, userId, vehicleId);
    parking = { userId, vehicleId: v.id, lat: p.lat, lng: p.lng, quality: null, customCm: null, since: now, deferredAt: null };
  }
  const vehicle = state.vehicles[parking.vehicleId];
  if (!vehicle) fail('vehicle_required', "Enregistrez d'abord votre véhicule.");
  const q = normQ(quality || parking.quality);
  if (!QUALITIES.includes(q)) fail('quality_required', "Comment est l'espace autour de votre voiture ?");
  const custom = q === 'perso' ? parkingSpaceCm('perso', customCm ?? parking.customCm) : null;
  const isNow = delayMin === 'now' || Number(delayMin) === 0;
  const [dMin, dMax] = RULES.departureCustomRangeMin;
  const delay = isNow ? 0 : clamp(Math.round(Number(delayMin)), dMin, dMax);
  if (!isNow && !Number.isFinite(delay)) fail('delay_invalid', 'Délai invalide.');

  const kind = cleanKind({ price, zone });
  state.parkings[userId] = { ...parking, quality: q, customCm: custom, ...kind };
  const id = newId(state, 'p');
  const readyBy = now + delay * MIN;
  const spot = {
    id,
    kind: 'depart',
    userId,
    vehicleId: vehicle.id,
    lat: parking.lat,
    lng: parking.lng,
    lengthCm: spotLengthCm(vehicle, q, custom),
    widthCm: vehicle.widthCm,
    quality: q,
    ...kind,
    mode: isNow ? 'now' : 'delay',
    delayMin: delay,
    createdAt: now,
    readyBy,
    convertAt: readyBy + RULES.spotGraceAfterReadyMin * MIN,
    status: 'open',
    urgent: false,
    maxNeedCm: null,
    triedSearches: [],
    currentOfferId: null,
    reservationId: null,
    thanks: [],
    flags: { gone: [], fake: [] },
    expiresAt: null,
    reportOrigin: null,
    endedAt: null,
  };
  state.spots[id] = spot;
  if (isNow && !wait) {
    convertToReport(state, spot, now, 'giver_left');
    addHistory(state.users[userId], now, 'Place signalée en partant (merci !)', 0, 0);
    notify(state, now, userId, 'thanks', 'Merci pour le signalement ! Votre place est visible quelques minutes par la communauté.', 'success');
    notifyWatchers(state, spot, now);
    return id;
  }
  runMatching(state, now);
  // personne ne l'a prise tout de suite : on prévient ceux qui ont une alerte sur ce quartier
  if (spot.status === 'open') notifyWatchers(state, spot, now);
  return id;
}

// ---------------------------------------------------------------------------
// Signaler une place libre (§32)
// ---------------------------------------------------------------------------

function reportSpot(state, userId, { lat, lng, quality, customLengthM, refVehicleId, price, zone } = {}, now) {
  const u = getUser(state, userId);
  assertNotSuspended(u, now);
  const p = { lat: Number(lat), lng: Number(lng) };
  if (!isValidPoint(p)) fail('position_required', 'Indiquez où se trouve la place.');
  quality = normQ(quality);
  if (!QUALITIES.includes(quality)) fail('quality_required', 'Comment est la place ?');
  const recent = u.reportTimes.filter((t) => now - t < 60 * MIN);
  if (recent.length && now - Math.max(...recent) < RULES.reportMinIntervalS * 1000) {
    fail('report_too_soon', 'Vous venez déjà de signaler une place. Patientez une minute.');
  }
  if (recent.length >= RULES.reportMaxPerHour) fail('report_limit', 'Trop de signalements en une heure.');
  let lengthCm;
  let widthCm = null;
  let vehicleId = null;
  if (quality === 'perso') {
    const [a, b] = RULES.reportCustomRangeM;
    lengthCm = Math.round(clamp(Number(customLengthM) || 5, a, b) * 100);
  } else if (refVehicleId) {
    const v = ownVehicle(state, userId, refVehicleId);
    lengthCm = spotLengthCm(v, quality, null);
    widthCm = v.widthCm;
    vehicleId = v.id;
  } else {
    lengthCm = RULES.reportLengthCm[quality];
  }
  const id = newId(state, 'p');
  state.spots[id] = {
    id,
    kind: 'report',
    userId,
    vehicleId,
    lat: p.lat,
    lng: p.lng,
    lengthCm,
    widthCm,
    quality,
    ...cleanKind({ price, zone }),
    mode: null,
    delayMin: null,
    createdAt: now,
    readyBy: now,
    convertAt: now,
    status: 'report',
    urgent: false,
    maxNeedCm: null,
    triedSearches: [],
    currentOfferId: null,
    reservationId: null,
    thanks: [],
    flags: { gone: [], fake: [] },
    expiresAt: now + RULES.reportTtlMin * MIN,
    reportOrigin: 'passerby',
    endedAt: null,
  };
  u.reportTimes = [...recent, now];
  notify(state, now, userId, 'thanks', `Merci ! Place signalée – disponibilité non garantie. Le signalement expire dans ${RULES.reportTtlMin} min.`, 'success');
  notifyWatchers(state, state.spots[id], now);
  return id;
}

function getReport(state, spotId) {
  const s = state.spots[spotId];
  if (!s || s.status !== 'report') fail('report_not_found', "Ce signalement n'est plus actif.");
  return s;
}

function thankReport(state, userId, { spotId } = {}, now) {
  const u = getUser(state, userId);
  const s = getReport(state, spotId);
  if (s.userId === userId) fail('own_report', "C'est votre propre signalement.");
  if (s.thanks.includes(userId)) return;
  s.thanks.push(userId);
  if (s.thanks.length === 1 && state.users[s.userId]) addHelp(state.users[s.userId], now, s, 'report');
  notify(state, now, s.userId, 'thanks', `${u.pseudo} vous remercie pour votre signalement 👍`, 'success');
}

function flagReport(state, userId, { spotId, kind } = {}, now) {
  getUser(state, userId);
  const s = getReport(state, spotId);
  if (s.userId === userId) fail('own_report', "C'est votre propre signalement.");
  const k = kind === 'fake' ? 'fake' : 'gone';
  pushUnique(s.flags[k], userId);
  if (s.flags.gone.length + s.flags.fake.length >= RULES.reportFlagsToHide) {
    s.status = 'expired';
    s.endedAt = now;
  }
  if (k === 'fake' && s.reportOrigin === 'passerby' && s.flags.fake.length === RULES.reportFlagsToHide) {
    const reporter = state.users[s.userId];
    if (reporter) {
      reporter.marks.fakeReport.push(now);
      const d = repeatPenalty(RULES.reliability.fakeReportRepeat, recentCount(reporter.marks.fakeReport, now));
      applyReliability(state, now, reporter.id, d, d ? 'Faux signalements répétés' : 'Signalement contesté (sans sanction)');
    }
  }
}

// ---------------------------------------------------------------------------
// Position (§18, §22)
// ---------------------------------------------------------------------------

export function updatePosition(state, userId, pos, now) {
  if (!state.users[userId] || !pos) return;
  const p = { lat: Number(pos.lat), lng: Number(pos.lng) };
  if (!isValidPoint(p)) return;
  state.positions ||= {};
  state.positions[userId] = {
    lat: p.lat,
    lng: p.lng,
    acc: Number.isFinite(Number(pos.acc)) ? clamp(Number(pos.acc), 0, 5000) : null,
    at: now,
    sim: !!pos.sim,
  };
  const s = activeSearchOf(state, userId);
  if (s && s.status !== 'reserved') {
    const moved = s.pos ? distanceM(s.pos, p) : Infinity;
    if (moved >= RULES.searchPosMinMoveM || (moved >= 20 && now - s.pos.at >= RULES.searchPosMinAgeS * 1000)) {
      s.pos = { lat: p.lat, lng: p.lng, at: now };
    }
  }
}

// ---------------------------------------------------------------------------
// Horloge : délais, retards, proximité (appelé régulièrement)
// ---------------------------------------------------------------------------

function tickReservation(state, r, now) {
  const spot = state.spots[r.spotId];
  const giver = state.users[r.giverId];
  const seekerPos = livePos(state, r.seekerId, now);

  // §28 — une seule des deux confirmations (ex. le donneur est reparti au volant et ne touche plus
  // son téléphone, §34) : clôture automatique. Les points exigent une preuve de chaque côté :
  //  - le conducteur a confirmé « Je suis garé » (GPS vérifié) : points si le donneur s'était déclaré
  //    prêt (bouton refusé si son GPS le plaçait loin de sa voiture) ;
  //  - seul le donneur a confirmé : points si le GPS du conducteur est toujours sur la place.
  const firstConfirm = r.giverConfirmedAt || r.seekerConfirmedAt;
  if (firstConfirm && now - firstConfirm >= RULES.singleConfirmCloseMin * MIN) {
    let noPointsReason = null;
    if (r.seekerConfirmedAt) {
      if (!r.giverReady) noPointsReason = `${giver.pseudo} n'a confirmé ni son départ ni la transmission`;
    } else {
      const sp = seekerPos;
      const onSpot = sp && distanceM(sp, spot) <= RULES.transmissionCoherenceM + Math.min(sp.acc || 0, RULES.maxAccuracyBonusM);
      if (!onSpot) noPointsReason = `${state.users[r.seekerId]?.pseudo || 'le conducteur'} n'a pas confirmé « Je suis garé »`;
    }
    finalizeTransmission(state, r, now, { noPointsReason, auto: true });
    return;
  }

  // §22 — détection de proximité
  if (!r.seekerArrivedAt && seekerPos && distanceM(seekerPos, spot) <= proximityLimitM(seekerPos)) {
    r.seekerArrivedAt = now;
    r.latePromptOpen = false;
    notify(state, now, r.giverId, 'arrived', `${state.users[r.seekerId]?.pseudo || 'Le conducteur'} est à proximité de votre place.`, 'alert');
    if (!r.giverReady) {
      notify(
        state,
        now,
        r.seekerId,
        'dont_block',
        `${giver.pseudo} n'est pas encore prêt. Ne bloquez pas la rue : continuez et refaites un tour si nécessaire. L'échange reste actif.`,
        'warn',
      );
    }
  }

  // §20 — rappel au donneur
  if (!r.giverReady && !r.giverRemindedAt && !r.seekerArrivedAt) {
    const eta = seekerPos ? driveEtaMin(seekerPos, spot) : (r.expectedAt - now) / MIN;
    if (eta <= RULES.giverReminderEtaMin) {
      r.giverRemindedAt = now;
      notify(
        state,
        now,
        r.giverId,
        'reminder',
        `Votre conducteur arrive dans environ ${Math.max(1, Math.round(eta))} min. Pensez à rejoindre votre voiture.`,
        'alert',
      );
    }
  }

  // §23 — alerte de retard au conducteur qui arrive
  if (!r.seekerArrivedAt && !r.lateWarnedAt && now >= r.expectedAt) {
    r.lateWarnedAt = now;
    notify(
      state,
      now,
      r.seekerId,
      'late',
      `Vous avez du retard. L'échange risque d'être annulé si vous n'arrivez pas dans les ${RULES.lateToleranceMin} prochaines minutes.`,
      'warn',
    );
  }

  // §23 — à +2 min, le donneur décide
  if (!r.seekerArrivedAt && !r.latePromptOpen && now >= r.toleranceUntil) {
    r.latePromptOpen = true;
    r.latePromptAt = now;
    const lateMin = Math.max(1, Math.round((now - r.expectedAt) / MIN));
    notify(state, now, r.giverId, 'late_prompt', `Votre conducteur a ${lateMin} min de retard. Voulez-vous continuer à l'attendre ?`, 'alert');
  }

  // Garde-fous : le donneur ne répond plus, ou la réservation dure anormalement
  const promptStale = r.latePromptOpen && now - r.latePromptAt >= RULES.latePromptAutoCloseMin * MIN;
  const tooLong = now - r.createdAt >= RULES.reservationMaxMin * MIN;
  if (promptStale || tooLong) {
    const search = state.searches[r.searchId];
    endReservation(state, r, 'expired', now);
    r.outcome = 'expired';
    spot.status = 'expired';
    spot.endedAt = now;
    if (state.parkings[spot.userId]) delete state.parkings[spot.userId];
    if (search) resumeSearch(search, spot.id);
    notify(state, now, r.seekerId, 'expired', "L'échange a expiré. La recherche continue.", 'warn');
    notify(state, now, r.giverId, 'expired', "L'échange a expiré faute de réponse.", 'warn');
  }
}

// ---------------------------------------------------------------------------
// Suppression du compte (RGPD) : à la demande, ou après une longue inactivité
// ---------------------------------------------------------------------------

/** Le compte a-t-il une activité en cours (recherche, départ, réservation) ? */
function accountBusy(state, userId) {
  return (
    Object.values(state.searches).some((s) => s.userId === userId && ['active', 'offered', 'reserved'].includes(s.status)) ||
    Object.values(state.spots).some((s) => s.userId === userId && ['open', 'offered', 'reserved'].includes(s.status)) ||
    Object.values(state.reservations).some((r) => r.status === 'active' && (r.giverId === userId || r.seekerId === userId))
  );
}

/** Efface toutes les données d'un compte sans activité en cours. */
function removeUserData(state, userId) {
  for (const [id, v] of Object.entries(state.vehicles)) if (v.userId === userId) delete state.vehicles[id];
  for (const [id, s] of Object.entries(state.searches)) if (s.userId === userId) delete state.searches[id];
  for (const [id, s] of Object.entries(state.spots)) {
    if (s.userId === userId) delete state.spots[id];
    else if (s.status === 'report') {
      if (s.thanks?.includes(userId)) s.thanks = s.thanks.filter((x) => x !== userId);
      for (const k of Object.keys(s.flags || {})) if (s.flags[k].includes(userId)) s.flags[k] = s.flags[k].filter((x) => x !== userId);
    }
  }
  for (const [id, o] of Object.entries(state.offers)) if (o.seekerId === userId || o.giverId === userId) delete state.offers[id];
  for (const [id, r] of Object.entries(state.reservations)) if (r.giverId === userId || r.seekerId === userId) delete state.reservations[id];
  for (const [id, c] of Object.entries(state.chats || {})) if (c.giverId === userId || c.seekerId === userId) delete state.chats[id];
  if (state.rewards.some((x) => x.giverId === userId || x.seekerId === userId)) {
    state.rewards = state.rewards.filter((x) => x.giverId !== userId && x.seekerId !== userId);
  }
  // chez les autres : plus d'échange ni de blocage à son nom ; ses signalements restent, anonymes
  for (const o of Object.values(state.users)) {
    if (o.id === userId) continue;
    if (o.partners?.some((p) => p.id === userId)) o.partners = o.partners.filter((p) => p.id !== userId);
    if (o.blocked?.some((x) => x.id === userId)) o.blocked = o.blocked.filter((x) => x.id !== userId);
    if (o.pairMonth?.n[userId]) delete o.pairMonth.n[userId];
    for (const f of o.flags || []) {
      if (f.by === userId) {
        f.by = `supprime-${f.resId}`;
        f.byPseudo = 'compte supprimé';
      }
    }
  }
  for (const f of state.feedback || []) {
    if (f.userId === userId) Object.assign(f, { userId: null, pseudo: 'compte supprimé', contact: null });
  }
  delete state.parkings[userId];
  delete state.inbox[userId];
  delete state.sharing[userId];
  if (state.positions) delete state.positions[userId];
  delete state.users[userId];
}

// ---------------------------------------------------------------------------
// Notifications push : un abonnement par téléphone (adresse fournie par le navigateur)
// ---------------------------------------------------------------------------

const PUSH_MAX_DEVICES = 5;
const B64URL = /^[A-Za-z0-9_-]+$/;

function validPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
  try {
    const u = new URL(endpoint);
    // https obligatoire (http seulement en local, pour les tests)
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname));
  } catch {
    return false;
  }
}

function pushSubscribe(state, userId, { subscription } = {}, now) {
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!validPushEndpoint(endpoint)) fail('push_invalid', 'Abonnement aux notifications invalide.');
  if (typeof p256dh !== 'string' || !B64URL.test(p256dh) || p256dh.length < 80 || p256dh.length > 100) fail('push_invalid', 'Abonnement aux notifications invalide.');
  if (typeof auth !== 'string' || !B64URL.test(auth) || auth.length < 16 || auth.length > 40) fail('push_invalid', 'Abonnement aux notifications invalide.');
  // un téléphone ne prévient que le compte qui y est connecté
  for (const u of Object.values(state.users)) {
    if (u.pushSubs?.some((s) => s.endpoint === endpoint)) u.pushSubs = u.pushSubs.filter((s) => s.endpoint !== endpoint);
    if (u.pushSubs && !u.pushSubs.length) delete u.pushSubs;
  }
  const u = getUser(state, userId);
  u.pushSubs = [...(u.pushSubs || []), { endpoint, p256dh, auth, at: now }].slice(-PUSH_MAX_DEVICES);
  return { devices: u.pushSubs.length };
}

function pushUnsubscribe(state, userId, { endpoint } = {}) {
  const u = getUser(state, userId);
  if (u.pushSubs) u.pushSubs = u.pushSubs.filter((s) => s.endpoint !== endpoint);
  if (u.pushSubs && !u.pushSubs.length) delete u.pushSubs;
  return { devices: u.pushSubs?.length || 0 };
}

/** Abonnements refusés par le service de notifications (téléphone désabonné) : retirés. */
export function dropPushEndpoints(state, gone) {
  for (const { uid, endpoint } of gone) {
    const u = state.users[uid];
    if (!u?.pushSubs) continue;
    u.pushSubs = u.pushSubs.filter((s) => s.endpoint !== endpoint);
    if (!u.pushSubs.length) delete u.pushSubs;
  }
}

// ---------------------------------------------------------------------------
// Confiance entre conducteurs : notes en étoiles, signalements, blocages
// (ajoutés à la demande de l'équipe, hors cahier des charges)
// ---------------------------------------------------------------------------

/** À la fin d'une réservation (réussie ou non), chacun garde l'autre dans ses « derniers échanges ». */
function addPartners(state, r, now) {
  const pairs = [
    [r.giverId, r.seekerId, 'giver'],
    [r.seekerId, r.giverId, 'seeker'],
  ];
  for (const [a, b, role] of pairs) {
    const u = state.users[a];
    const o = state.users[b];
    if (!u || !o) continue;
    const list = (u.partners || []).filter((p) => p.resId !== r.id);
    list.push({ resId: r.id, id: b, pseudo: o.pseudo, role, at: now, outcome: r.status, rate: r.status === 'transmitted' ? 'pending' : null });
    u.partners = list.slice(-RULES.partners.max);
  }
}

/** La personne de l'échange `resId` : réservation en cours, ou l'un des derniers échanges. */
function partnerOf(state, u, resId) {
  const r = typeof resId === 'string' ? state.reservations[resId] : null;
  if (r && r.status === 'active' && (r.giverId === u.id || r.seekerId === u.id)) {
    const id = r.giverId === u.id ? r.seekerId : r.giverId;
    return { resId, id, pseudo: state.users[id]?.pseudo || 'un ancien membre', entry: null };
  }
  const p = (u.partners || []).find((x) => x.resId === resId);
  if (!p) fail('partner_unknown', 'Échange introuvable : seuls les échanges des 30 derniers jours peuvent être notés ou signalés.');
  return { resId, id: p.id, pseudo: p.pseudo, entry: p };
}

export function isBlocked(state, a, b) {
  return !!(state.users[a]?.blocked?.some((x) => x.id === b) || state.users[b]?.blocked?.some((x) => x.id === a));
}

export const isSuspended = (u, now) => !!(u && u.suspendedUntil && u.suspendedUntil > now);

function assertNotSuspended(u, now) {
  if (isSuspended(u, now)) {
    fail('suspended', "Votre compte est suspendu pour le moment, après plusieurs signalements d'autres conducteurs. Détails dans « Mon profil ».");
  }
}

/** Moyenne affichée aux autres : seulement à partir de quelques avis. */
function publicRating(u) {
  const count = u?.ratingCount || 0;
  if (count < RULES.rating.minToShow) return { avg: null, count };
  return { avg: Math.round((u.ratingSum / count) * 10) / 10, count };
}

function rateExchange(state, userId, { resId, stars } = {}, now) {
  const u = getUser(state, userId);
  const p = (u.partners || []).find((x) => x.resId === resId);
  if (!p || p.rate == null) fail('rating_unknown', 'Seuls les échanges réussis peuvent être notés.');
  if (p.rate === 'done') fail('rating_done', 'Vous avez déjà noté cet échange.');
  if (now - p.at > RULES.rating.windowDays * DAY) fail('rating_expired', 'Il est trop tard pour noter cet échange.');
  const n = Number(stars);
  if (!Number.isInteger(n) || n < 1 || n > 5) fail('rating_invalid', 'Choisissez de 1 à 5 étoiles.');
  // une même personne ne compte qu'une fois dans la moyenne : sa nouvelle note remplace la précédente
  // (parmi ses échanges des 30 derniers jours), sinon deux amis pourraient se gonfler leur note
  const before = u.partners.find((x) => x.resId !== p.resId && x.id === p.id && x.stars && x.inAverage !== false);
  if (before) before.inAverage = false;
  p.rate = 'done';
  p.stars = n;
  const t = state.users[p.id];
  if (t) {
    t.ratingSum = (t.ratingSum || 0) + n - (before?.stars || 0);
    t.ratingCount = (t.ratingCount || 0) + (before ? 0 : 1);
  }
  return { stars: n };
}

function skipRating(state, userId, { resId } = {}) {
  const u = getUser(state, userId);
  const p = (u.partners || []).find((x) => x.resId === resId);
  if (p && p.rate === 'pending') p.rate = 'skipped';
}

function blockEntry(u, target) {
  const list = (u.blocked || []).filter((x) => x.id !== target.id);
  list.push(target);
  u.blocked = list.slice(-RULES.moderation.maxBlocked);
}

function flagUser(state, userId, { resId, reason, details, block = true } = {}, now) {
  const u = getUser(state, userId);
  if (!Object.prototype.hasOwnProperty.call(FLAG_REASONS, reason)) fail('flag_reason', 'Choisissez un motif.');
  const p = partnerOf(state, u, resId);
  const text = String(details ?? '').replace(/[<>]/g, '').trim().slice(0, 300);
  if (reason === 'other' && text.length < 5) fail('flag_details', 'Décrivez le problème en quelques mots.');
  const t = state.users[p.id];
  if (t) {
    // une personne = un signalement ouvert ; ceux déjà vérifiés par l'équipe restent dans le dossier
    const flags = (t.flags || []).filter((f) => f.by !== userId || f.verdict);
    const chat = chatExcerpt(state, p.resId, userId);
    flags.push({ by: userId, byPseudo: u.pseudo, reason, details: text, at: now, resId: p.resId, ...(chat.length ? { chat } : {}) });
    t.flags = flags.slice(-50);
    checkSuspension(state, t, now);
  }
  if (block) blockEntry(u, { id: p.id, pseudo: p.pseudo, at: now, key: p.resId });
  return { flagged: true, blocked: !!block, pseudo: p.pseudo };
}

/** Plusieurs conducteurs différents signalent le même compte : suspension automatique. */
function checkSuspension(state, t, now) {
  const M = RULES.moderation;
  if (t.bot || isSuspended(t, now)) return;
  const since = Math.max(now - M.windowDays * DAY, t.suspendedAt || 0);
  const by = new Set((t.flags || []).filter((f) => f.at > since && f.verdict !== 'nothing').map((f) => f.by));
  if (by.size < M.suspendAfter) return;
  t.suspendedAt = now;
  t.suspendedUntil = now + M.suspendDays * DAY;
  t.suspensions = (t.suspensions || 0) + 1;
  notify(
    state,
    now,
    t.id,
    'suspended',
    `Votre compte est suspendu pour ${M.suspendDays} jours : plusieurs conducteurs ont signalé un problème. Détails dans « Mon profil ».`,
    'alert',
  );
}

// ---------------------------------------------------------------------------
// Messages pendant l'échange : celui qui arrive prévient d'un bouchon, celui qui part dit s'il attend.
// Messages tout prêts en un appui, ou texte court filtré (moderation.js).
// ---------------------------------------------------------------------------

/** Conversation d'un échange, vue par celui qui signale (pour la page de modération). */
function chatExcerpt(state, resId, reporterId) {
  return (state.chats?.[resId]?.items || []).slice(-40).map((m) => ({ mine: m.by === reporterId, text: m.text, at: m.at }));
}

/** Messages bloqués pour insulte ces 30 derniers jours. */
const recentStrikes = (u, now) => (u.chatStrikes || []).filter((t) => now - t < RULES.chat.strikeWindowDays * DAY);

/**
 * Envoie un message à l'autre conducteur. quick : identifiant d'un message tout prêt ; sinon text.
 * Un message refusé par le filtre n'est pas une erreur : { sent: false, reason, message }
 * (l'essai est compté, et au bout de quelques insultes le texte libre est coupé pour cet échange).
 */
function sendMessage(state, userId, { quick, text } = {}, now) {
  const C = RULES.chat;
  const u = getUser(state, userId);
  const r = myReservation(state, userId);
  const otherId = r.giverId === userId ? r.seekerId : r.giverId;
  if (isBlocked(state, userId, otherId)) fail('chat_closed', 'Les messages sont coupés pour cet échange.');
  const role = r.giverId === userId ? 'giver' : 'seeker';
  const chat = state.chats?.[r.id];
  const mine = (chat?.items || []).filter((m) => m.by === userId);
  const last = mine[mine.length - 1];
  let body;
  if (quick != null) {
    body = QUICK_MESSAGES[role].find((m) => m.id === quick)?.text;
    if (!body) fail('chat_quick', 'Message inconnu.');
    if (mine.some((m) => m.quick === quick && now - m.at < C.repeatS * 1000)) fail('chat_repeat', 'Message déjà envoyé.');
  } else {
    body = String(text ?? '')
      .replace(/[<>\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, C.maxLength);
    if (!body) fail('chat_empty', 'Écrivez un message.');
    if ((chat?.strikes?.[userId] || 0) >= C.strikesToMute) fail('chat_muted', 'Messages écrits coupés pour cet échange : utilisez les messages tout prêts.');
  }
  if (last && now - last.at < C.minIntervalS * 1000) fail('chat_fast', 'Patientez une seconde avant le prochain message.');
  if (mine.length >= C.maxPerExchange || mine.filter((m) => now - m.at < C.windowMin * MIN).length >= C.maxPerWindow) {
    fail('chat_limit', 'Trop de messages : patientez quelques minutes.');
  }
  const c = ((state.chats ||= {})[r.id] ||= { giverId: r.giverId, seekerId: r.seekerId, startedAt: now, endedAt: null, seq: 0, items: [], seen: {}, strikes: {} });
  const reason = quick == null ? blockedReason(body) : null;
  if (reason) {
    if (reason === 'insult') {
      c.strikes[userId] = (c.strikes[userId] || 0) + 1;
      u.chatStrikes = [...recentStrikes(u, now), now].slice(-20);
    }
    return { sent: false, reason, message: BLOCKED_TEXT[reason] };
  }
  c.seq += 1;
  c.items.push({ id: c.seq, by: userId, at: now, text: body, ...(quick != null ? { quick } : {}) });
  // « Je vous attends 5 minutes de plus » : l'heure limite est vraiment repoussée
  if (quick === 'wait5' && !r.seekerArrivedAt && r.waitExtensions < C.waitMoreMax) {
    r.toleranceUntil = Math.max(now, r.toleranceUntil) + C.waitMoreMin * MIN;
    r.latePromptOpen = false;
    r.waitExtensions += 1;
  }
  notify(state, now, otherId, 'message', `Message de ${u.pseudo} : ${body}`, 'info', { resId: r.id });
  return { sent: true, id: c.seq };
}

/** Messages lus jusqu'à `id` : l'autre voit « Vu ». */
function readMessages(state, userId, { id } = {}, now) {
  const r = activeReservationOf(state, userId);
  const c = r && state.chats?.[r.id];
  if (!c) return;
  const n = Math.min(Number(id) || 0, c.seq);
  if (n > (c.seen[userId] || 0)) c.seen[userId] = n;
}

function chatView(state, r, userId, now) {
  const c = state.chats?.[r.id];
  const otherId = r.giverId === userId ? r.seekerId : r.giverId;
  return {
    messages: (c?.items || []).slice(-40).map((m) => ({ id: m.id, mine: m.by === userId, quick: m.quick || null, text: m.text, at: m.at })),
    seen: c?.seen?.[userId] || 0,
    otherSeen: c?.seen?.[otherId] || 0,
    closed: isBlocked(state, userId, otherId),
    textOff: (c?.strikes?.[userId] || 0) >= RULES.chat.strikesToMute,
  };
}

function blockUser(state, userId, { resId } = {}, now) {
  const u = getUser(state, userId);
  const p = partnerOf(state, u, resId);
  blockEntry(u, { id: p.id, pseudo: p.pseudo, at: now, key: p.resId });
  return { pseudo: p.pseudo };
}

/** « J'ai compris » sous un avertissement de l'équipe. */
function ackWarning(state, userId) {
  delete getUser(state, userId).warning;
}

function unblockUser(state, userId, { key } = {}) {
  const u = getUser(state, userId);
  u.blocked = (u.blocked || []).filter((x) => x.key !== key);
}

/** « Vous aimez Parkavoo ? » : oui, non, ou rien (null). */
function setAppLike(state, userId, { like } = {}, now) {
  const u = getUser(state, userId);
  u.appLike = like === true ? true : like === false ? false : null;
  u.appLikeAt = now;
}

/** L'appli a été installée sur l'écran d'accueil d'un téléphone de ce membre. */
function markInstalled(state, userId, _p, now) {
  const u = getUser(state, userId);
  if (!u.installedAt) u.installedAt = now;
}

function trustView(state, u, now) {
  const win = RULES.rating.windowDays * DAY;
  const partners = (u.partners || []).filter((p) => now - p.at <= RULES.partners.keepDays * DAY);
  const blockedIds = new Set((u.blocked || []).map((x) => x.id));
  return {
    toRate: partners
      .filter((p) => p.rate === 'pending' && now - p.at <= win)
      .reverse()
      .map((p) => ({ resId: p.resId, pseudo: p.pseudo, role: p.role, at: p.at })),
    exchanges: partners
      .slice()
      .reverse()
      .slice(0, 10)
      .map((p) => ({
        resId: p.resId,
        pseudo: p.pseudo,
        role: p.role,
        at: p.at,
        done: p.outcome === 'transmitted',
        canRate: p.rate === 'pending' && now - p.at <= win,
        stars: p.stars || null,
        flagged: !!state.users[p.id]?.flags?.some((f) => f.by === u.id),
        blocked: blockedIds.has(p.id),
      })),
  };
}

/**
 * Modération par l'éditeur (page admin.html, protégée par le code ADMIN_CODE du serveur).
 *   list      -> comptes signalés ou suspendus, avec les signalements
 *   suspend   { userId, days } ; unsuspend { userId } ; clearFlags { userId }
 *   review    { userId, id, verdict } -> un signalement vérifié : 'abuse' (la personne reçoit un
 *             avertissement) ou 'nothing' (rien de grave : ne compte plus pour la suspension)
 */
const flagKey = (f) => `${f.resId || '-'}|${f.at}`;

export function moderate(state, op, { userId, days, id, verdict } = {}, now) {
  if (op === 'feedback') {
    const feedback = (state.feedback || [])
      .slice()
      .reverse()
      .map((f) => ({ id: f.id, at: f.at, pseudo: f.pseudo, kind: FEEDBACK_KINDS[f.kind] || f.kind, message: f.message, contact: f.contact, context: f.context, done: !!f.done }));
    return { feedback };
  }
  if (op === 'feedbackDone' || op === 'feedbackDelete') {
    const f = (state.feedback || []).find((x) => x.id === Number(id));
    if (!f) fail('feedback_unknown', 'Message introuvable.');
    if (op === 'feedbackDone') f.done = !f.done;
    else state.feedback = state.feedback.filter((x) => x !== f);
    return { ok: true };
  }
  if (op === 'list') {
    const users = Object.values(state.users)
      .filter((u) => !u.bot && (u.flags?.length || u.suspendedUntil || recentStrikes(u, now).length >= RULES.chat.strikesToMute))
      .map((u) => ({
        id: u.id,
        pseudo: u.pseudo,
        createdAt: u.createdAt,
        lastSeenAt: u.lastSeenAt || null,
        points: u.points,
        reliability: u.reliability,
        rating: publicRating(u),
        suspendedUntil: isSuspended(u, now) ? u.suspendedUntil : null,
        suspensions: u.suspensions || 0,
        warnings: u.warnings || 0,
        blockedMessages: recentStrikes(u, now).length,
        flags: (u.flags || [])
          .slice()
          .reverse()
          .map((f) => ({ id: flagKey(f), reason: FLAG_REASONS[f.reason] || f.reason, details: f.details, at: f.at, by: f.byPseudo, verdict: f.verdict || null, chat: f.chat || [] })),
      }))
      // à vérifier d'abord, puis du plus récent au plus ancien
      .sort((a, b) => b.flags.some((f) => !f.verdict) - a.flags.some((f) => !f.verdict) || (b.flags[0]?.at || 0) - (a.flags[0]?.at || 0));
    const toReview = users.reduce((n, u) => n + u.flags.filter((f) => !f.verdict).length, 0);
    return { users, toReview, stats: publicStats(state, now), feedbackNew: (state.feedback || []).filter((f) => !f.done).length };
  }
  if (op === 'members') {
    // Tous les comptes (le plus récent d'abord) : pour retrouver et supprimer un profil de test.
    // Ni plaque, ni position, ni compte Google : seulement ce qu'il faut pour reconnaître le profil.
    const members = Object.values(state.users)
      .filter((u) => !u.bot)
      .map((u) => ({
        id: u.id,
        pseudo: u.pseudo,
        createdAt: u.createdAt,
        lastSeenAt: u.lastSeenAt || null,
        points: u.points,
        vehicles: Object.values(state.vehicles).filter((v) => v.userId === u.id).length,
        exchanges: (u.history || []).filter((h) => /^Place (transmise|récupérée)/.test(h.label)).length,
        account: [u.googleSub ? 'Google' : null, u.email ? 'e-mail' : null].filter(Boolean),
        busy: accountBusy(state, u.id),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
    return { members };
  }
  const u = state.users[userId];
  if (!u || u.bot) fail('user_unknown', 'Compte introuvable.');
  if (op === 'suspend') {
    const d = Math.round(Number(days));
    if (!(d >= 1 && d <= 3650)) fail('days_invalid', 'Durée de 1 à 3650 jours.');
    u.suspendedAt = now;
    u.suspendedUntil = now + d * DAY;
    u.suspensions = (u.suspensions || 0) + 1;
    notify(state, now, u.id, 'suspended', `Votre compte est suspendu pour ${d} jours après des signalements d'autres conducteurs. Détails dans « Mon profil ».`, 'alert');
  } else if (op === 'unsuspend') {
    u.suspendedUntil = null;
    u.suspendedAt = now; // les signalements d'avant ne la relancent pas
  } else if (op === 'review') {
    const f = (u.flags || []).find((x) => flagKey(x) === id);
    if (!f) fail('flag_unknown', 'Signalement introuvable.');
    if (verdict !== 'abuse' && verdict !== 'nothing') fail('verdict_invalid', 'Choisissez « problème confirmé » ou « rien de grave ».');
    const before = f.verdict;
    f.verdict = verdict;
    f.reviewedAt = now;
    delete f.chat; // vérifié : la conversation n'a plus de raison d'être gardée
    if (verdict === 'abuse' && before !== 'abuse') {
      u.warnings = (u.warnings || 0) + 1;
      u.warning = { at: now, reason: FLAG_REASONS[f.reason] || FLAG_REASONS.other };
      notify(state, now, u.id, 'warning', `Avertissement : un conducteur a signalé un problème et notre équipe l'a confirmé (motif : ${u.warning.reason}).`, 'alert');
    } else if (verdict === 'nothing' && before === 'abuse') {
      u.warnings = Math.max(0, (u.warnings || 0) - 1);
      delete u.warning;
    }
    if (!before && state.users[f.by]) notify(state, now, f.by, 'info', `Votre signalement au sujet de ${u.pseudo} a été vérifié. Merci de votre aide.`, 'info');
  } else if (op === 'clearFlags') {
    u.flags = [];
  } else if (op === 'delete') {
    // Même effacement que « Supprimer mon compte », jamais au milieu d'un échange
    if (accountBusy(state, u.id)) fail('account_busy', `${u.pseudo} a une recherche, un départ ou un échange en cours : réessayez plus tard.`);
    removeUserData(state, u.id);
  } else fail('op_unknown', 'Opération inconnue.');
  return { ok: true };
}

/** Échanges réussis avant la création du compteur : estimés d'après les historiques. */
function estimateTransmissions(state) {
  let n = 0;
  for (const u of Object.values(state.users)) n += (u.history || []).filter((h) => /^Place transmise/.test(h.label)).length;
  return n;
}

/** Nombre d'échanges réussis depuis le début (compteur créé au premier besoin). */
function counters(state) {
  return (state.counters ||= { transmissions: estimateTransmissions(state) });
}

/** Chiffres publics du site de présentation : uniquement des totaux, jamais de donnée personnelle. */
export function publicStats(state, now) {
  let members = 0;
  let installs = 0;
  let sum = 0;
  let ratings = 0;
  let likes = 0;
  let votes = 0;
  for (const u of Object.values(state.users)) {
    if (u.bot) continue;
    members++;
    if (u.installedAt) installs++;
    sum += u.ratingSum || 0;
    ratings += u.ratingCount || 0;
    if (u.appLike === true || u.appLike === false) {
      votes++;
      if (u.appLike) likes++;
    }
  }
  const exchanges = state.counters ? state.counters.transmissions : estimateTransmissions(state);
  // numéros de fondateur déjà donnés (tant que l'état n'a pas été complété : un par compte)
  const founders = Math.min(state.founders ?? members, RULES.founders.max);
  return { members, founders, foundersMax: RULES.founders.max, installs, exchanges, rating: ratings ? Math.round((sum / ratings) * 10) / 10 : null, ratings, likes, votes, at: now };
}

function deleteAccount(state, userId, { confirm } = {}) {
  if (confirm !== 'SUPPRIMER') fail('confirm_required', 'Confirmation manquante.');
  if (accountBusy(state, userId)) {
    fail('account_busy', 'Terminez ou annulez d’abord votre recherche, votre départ ou votre échange en cours.');
  }
  removeUserData(state, userId);
  return { deleted: true };
}

const SLOW_PRUNE_MS = 10 * MIN;

function prune(state, now) {
  const cutoff = now - RULES.pruneEndedAfterMin * MIN;
  const ended = (x) => x.endedAt != null && x.endedAt < cutoff;
  for (const [id, r] of Object.entries(state.reservations)) if (r.status !== 'active' && ended(r)) delete state.reservations[id];
  for (const [id, o] of Object.entries(state.offers)) {
    if (o.status !== 'pending' && o.status !== 'seeker_accepted' && ended(o)) delete state.offers[id];
  }
  for (const [id, s] of Object.entries(state.searches)) if ((s.status === 'done' || s.status === 'cancelled') && ended(s)) delete state.searches[id];
  for (const [id, s] of Object.entries(state.spots)) {
    if ((s.status === 'transmitted' || s.status === 'cancelled' || s.status === 'expired') && ended(s)) delete state.spots[id];
  }
  for (const [uid, p] of Object.entries(state.positions || {})) if (now - p.at > 30 * MIN) delete state.positions[uid];
  // Le reste parcourt tous les comptes : toutes les 10 min seulement, pas à chaque requête. Sans effet
  // visible : les durées ci-dessous vont de 3 h à 2 ans, et les calculs vérifient eux-mêmes les dates.
  if (state.prunedAt && now >= state.prunedAt && now - state.prunedAt < SLOW_PRUNE_MS) return;
  state.prunedAt = now;
  for (const [uid, box] of Object.entries(state.inbox)) {
    const keep = box.filter((n) => now - n.at <= RULES.inboxMaxAgeMin * MIN);
    if (keep.length !== box.length) {
      if (keep.length) state.inbox[uid] = keep;
      else delete state.inbox[uid];
    }
  }
  const pairWindow = RULES.pairRewardCooldownH * 60 * MIN;
  if (state.rewards.some((x) => now - x.at >= pairWindow)) state.rewards = state.rewards.filter((x) => now - x.at < pairWindow);
  // comptes inactifs depuis trop longtemps : supprimés (RGPD)
  const idle = RULES.inactiveAccountDays * DAY;
  for (const u of Object.values(state.users)) {
    if (!u.bot && now - (u.lastSeenAt || u.createdAt) > idle && !accountBusy(state, u.id)) removeUserData(state, u.id);
  }
  for (const [id, c] of Object.entries(state.chats || {})) {
    if (now - (c.endedAt || c.startedAt) > RULES.chat.keepHours * 60 * MIN && state.reservations[id]?.status !== 'active') delete state.chats[id];
  }
  const chatKeep = RULES.moderation.chatKeepDays * DAY;
  for (const u of Object.values(state.users)) {
    if (u.flags?.some((f) => f.chat && now - f.at > chatKeep)) for (const f of u.flags) if (f.chat && now - f.at > chatKeep) delete f.chat;
    if (u.chatStrikes?.length && recentStrikes(u, now).length !== u.chatStrikes.length) u.chatStrikes = recentStrikes(u, now);
  }
  const keep = RULES.partners.keepDays * DAY;
  for (const u of Object.values(state.users)) {
    if (u.partners?.some((p) => now - p.at > keep)) u.partners = u.partners.filter((p) => now - p.at <= keep);
  }
  const month = monthKey(now);
  for (const u of Object.values(state.users)) if (u.pairMonth && u.pairMonth.key !== month) delete u.pairMonth;
  const win = RULES.reliability.windowDays * DAY;
  for (const u of Object.values(state.users)) {
    for (const k of Object.keys(u.marks)) {
      if (u.marks[k].some((t) => now - t > win)) u.marks[k] = u.marks[k].filter((t) => now - t <= win);
    }
  }
}

/** À appeler à chaque requête : fait avancer les délais (expirations, retards, nettoyage). */
export function tick(state, now) {
  migrate(state);
  for (const s of Object.values(state.spots)) {
    if (s.status === 'report' && now >= s.expiresAt) {
      s.status = 'expired';
      s.endedAt = now;
    }
  }
  for (const o of Object.values(state.offers)) {
    if (o.status === 'pending' && now >= o.expiresAt) {
      releaseOffer(state, o, 'expired', now);
      notify(state, now, o.seekerId, 'offer_expired', "Proposition expirée : sans réponse, la place a été proposée à quelqu'un d'autre.", 'info');
    } else if (o.status === 'seeker_accepted' && now >= o.giverExpiresAt) {
      createReservation(state, o, now, true);
    }
  }
  for (const r of Object.values(state.reservations)) if (r.status === 'active') tickReservation(state, r, now);
  for (const s of Object.values(state.searches)) {
    if (s.status === 'active' && now - s.createdAt >= RULES.searchMaxMin * MIN) {
      s.status = 'cancelled';
      s.endedAt = now;
      // l'accueil propose alors une alerte au même endroit
      notify(state, now, s.userId, 'search_ended', `Recherche arrêtée automatiquement après ${RULES.searchMaxMin} min. Relancez-la si besoin.`, 'info', {
        dest: s.dest,
        radiusM: s.maxDistM,
        since: s.createdAt,
      });
    }
  }
  for (const s of Object.values(state.spots)) {
    if (s.kind === 'depart' && s.status === 'open' && now >= s.convertAt) {
      convertToReport(state, s, now, 'giver_left');
      notify(
        state,
        now,
        s.userId,
        'thanks',
        "Aucun conducteur de l'application n'a pu venir à temps. Votre place reste visible quelques minutes comme signalement. Merci !",
        'info',
      );
    }
  }
  runMatching(state, now);
  prune(state, now);
}

// ---------------------------------------------------------------------------
// Vue : ce que voit un utilisateur (aucune donnée privée des autres)
// ---------------------------------------------------------------------------

/**
 * Vue d'un véhicule. `own` : véhicule de l'utilisateur (plaque complète) ; sinon `plateHint`
 * (fin de la plaque) n'est donnée que si `withPlate` (pendant une réservation, §17).
 */
function vehicleView(v, { own = true, withPlate = false } = {}) {
  if (!v) return null;
  const plate = own ? { plate: v.plate || null } : withPlate && RULES.plateVisibleChars > 0 ? { plateHint: maskPlate(v.plate, RULES.plateVisibleChars) } : {};
  return {
    ...plate,
    id: v.id,
    brand: v.brand,
    model: v.model,
    generation: v.generation,
    year: v.year,
    color: v.color,
    lengthCm: v.lengthCm,
    widthCm: v.widthCm,
    source: v.source,
    comfort: v.comfort,
    comfortCustomCm: v.comfortCustomCm,
    label: vehicleLabel(v),
  };
}

function reportsNear(state, center, radiusM, userId, search, now) {
  if (!center) return [];
  const out = [];
  for (const s of Object.values(state.spots)) {
    if (s.status !== 'report') continue;
    if (search && s.userId !== userId && !kindSuits(s, search.wants)) continue;
    const d = distanceM(s, center);
    if (d > radiusM) continue;
    out.push({
      id: s.id,
      lat: s.lat,
      lng: s.lng,
      quality: s.quality,
      ...kindView(s),
      lengthCm: s.lengthCm,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      origin: s.reportOrigin,
      distM: Math.round(d),
      compatible: search ? sizeCompatible(s, search.needCm, search.widthCm) : null,
      mine: s.userId === userId,
      thanked: s.thanks.includes(userId),
      flagged: s.flags.gone.includes(userId) || s.flags.fake.includes(userId),
      thanksCount: s.thanks.length,
    });
  }
  return out.sort((a, b) => a.distM - b.distM).slice(0, 30);
}

function giverStatusView(state, r, spot, now) {
  const g = state.users[r.giverId];
  const pos = livePos(state, r.giverId, now);
  if (r.giverConfirmedAt) return { code: 'transmis', text: `${g.pseudo} a confirmé « Place transmise »` };
  if (r.giverReady) return { code: 'pret', text: `${g.pseudo} est prêt` };
  if (pos) {
    const d = distanceM(pos, spot);
    if (d <= RULES.giverNearCarM) return { code: 'bientot', text: `${g.pseudo} est bientôt à son véhicule` };
    const w = walkMin(pos, spot);
    return { code: 'rejoint', text: `${g.pseudo} rejoint son véhicule – environ ${minutesText(w)}`, walkMin: w };
  }
  if (spot.readyBy > now) return { code: 'prevu', text: `${g.pseudo} libère la place d'ici ${clockFor(state.users[r.seekerId], spot.readyBy)}` };
  return { code: 'inconnu', text: `${g.pseudo} doit rejoindre son véhicule` };
}

/** Le conducteur qui arrive n'envoie plus sa position : { at } (dernière reçue, null si aucune), sinon null. */
function seekerPositionLost(state, r, now) {
  if (r.seekerArrivedAt || r.seekerConfirmedAt) return null;
  const at = anyPos(state, r.seekerId)?.at ?? null;
  return now - Math.max(at || 0, r.createdAt) > RULES.positionLostAfterS * 1000 ? { at } : null;
}

function seekerText(seeker, { arrived, lost, etaMin }, now) {
  if (arrived) return `${seeker.pseudo} est à proximité de la place`;
  if (lost?.at) return `Dernière position de ${seeker.pseudo} reçue il y a ${minutesText(Math.max(1, Math.floor((now - lost.at) / MIN)))}`;
  if (lost) return `Position de ${seeker.pseudo} non reçue`;
  return `${seeker.pseudo} arrive – environ ${minutesText(etaMin)}`;
}

function reservationView(state, r, userId, now) {
  const role = r.giverId === userId ? 'giver' : 'seeker';
  const spot = state.spots[r.spotId];
  const giver = state.users[r.giverId];
  const seeker = state.users[r.seekerId];
  const other = role === 'giver' ? seeker : giver;
  const gv = state.vehicles[r.giverVehicleId];
  const sv = state.vehicles[r.seekerVehicleId];
  const seekerPos = livePos(state, r.seekerId, now);
  const giverPos = livePos(state, r.giverId, now);
  const seekerDistM = seekerPos ? distanceM(seekerPos, spot) : null;
  const seekerEtaMin = seekerPos ? driveEtaMin(seekerPos, spot) : Math.max(0, (r.expectedAt - now) / MIN);
  const arrived = !!r.seekerArrivedAt;
  const lost = seekerPositionLost(state, r, now);

  let otherPosition = null;
  if (role === 'seeker' && giverPos) {
    // §19 — position approximative du donneur tant qu'il est loin de sa voiture
    const near = distanceM(giverPos, spot) <= RULES.giverPreciseWithinM;
    otherPosition = near
      ? { lat: giverPos.lat, lng: giverPos.lng, approx: false, sim: giverPos.sim }
      : { ...approximate(giverPos), approx: true, radiusM: RULES.approxGridM, sim: giverPos.sim };
  } else if (role === 'giver' && seekerPos) {
    otherPosition = { lat: seekerPos.lat, lng: seekerPos.lng, approx: false, sim: seekerPos.sim };
  }
  const lateMin = !arrived && now > r.expectedAt ? (now - r.expectedAt) / MIN : 0;
  return {
    id: r.id,
    role,
    createdAt: r.createdAt,
    expectedAt: r.expectedAt,
    toleranceUntil: r.toleranceUntil,
    readyBy: spot.readyBy,
    spot: { lat: spot.lat, lng: spot.lng, lengthCm: spot.lengthCm, ...kindView(spot) },
    myVehicle: vehicleView(role === 'giver' ? gv : sv),
    other: {
      pseudo: other.pseudo,
      vehicle: vehicleView(role === 'giver' ? sv : gv, { own: false, withPlate: true }),
      reliabilityLabel: reliabilityLabel(other.reliability),
      rating: publicRating(other),
      founder: other.founder || null,
      position: otherPosition,
    },
    giverStatus: giverStatusView(state, r, spot, now),
    giverReady: r.giverReady,
    seeker: {
      etaMin: seekerEtaMin,
      distM: seekerDistM,
      arrived,
      positionLost: !!lost, // plus de position récente : l'heure d'arrivée n'est plus vérifiée
      text: seekerText(seeker, { arrived, lost, etaMin: seekerEtaMin }, now),
    },
    lateMin,
    lateWarning: role === 'seeker' && !arrived && now >= r.expectedAt,
    latePrompt: role === 'giver' && r.latePromptOpen,
    noPoints: role === 'giver' ? pairLimitReason(state, r.giverId, r.seekerId, now) : null,
    waitOptions: RULES.waitMoreOptionsMin,
    dontBlock: role === 'seeker' && arrived && !r.giverReady,
    giverReminder: role === 'giver' && !r.giverReady && !!r.giverRemindedAt,
    nearSpot: role === 'seeker' ? seekerDistM != null && seekerDistM <= proximityLimitM(seekerPos) : null,
    chat: chatView(state, r, userId, now),
    myConfirmed: role === 'giver' ? !!r.giverConfirmedAt : !!r.seekerConfirmedAt,
    otherConfirmed: role === 'giver' ? !!r.seekerConfirmedAt : !!r.giverConfirmedAt,
  };
}

/**
 * À appeler avant buildView : crée le code de parrainage et le numéro de fondateur s'ils manquent. Ensuite buildView ne fait que lire,
 * le serveur peut donc l'appeler sur l'état réel, sans suivi des modifications (beaucoup plus rapide).
 */
export function prepareView(state, userId) {
  const u = state.users[userId];
  if (u && !u.bot) ensureRefCode(state, u);
  ensureFounders(state);
}

export function buildView(state, userId, now) {
  const u = state.users[userId];
  if (!u) return { now, me: null };
  const vehicles = Object.values(state.vehicles)
    .filter((v) => v.userId === userId)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(vehicleView);
  const pk = state.parkings[userId];
  const myPos = state.positions?.[userId] || null;
  const view = {
    now,
    me: {
      id: u.id,
      pseudo: u.pseudo,
      points: u.points,
      founder: u.founder || null, // numéro de membre fondateur (1 à 10 000)
      reliability: u.reliability,
      reliabilityLabel: reliabilityLabel(u.reliability),
      settings: u.settings,
      account: u.googleSub ? 'google' : u.email ? 'email' : 'device', // 'device' : ce téléphone seulement
      email: u.email || null, // sa propre adresse : jamais dans la vue d'un autre conducteur
      pushDevices: u.pushSubs?.length || 0, // téléphones qui reçoivent les notifications
      referral: referralView(state, u, now),
      rating: { ...publicRating(u), minToShow: RULES.rating.minToShow },
      suspendedUntil: isSuspended(u, now) ? u.suspendedUntil : null,
      warning: u.warning || null, // avertissement de l'équipe, affiché jusqu'à « J'ai compris »
      terms: { version: RULES.termsVersion, accepted: termsAccepted(u) },
      appLike: u.appLike ?? null,
      installed: !!u.installedAt,
      favorites: (u.favorites || []).map((f) => ({ ...f })),
      watches: (u.watches || []).map(({ lastAt, ...w }) => ({ ...w, place: { ...w.place }, days: [...w.days] })),
      blocked: (u.blocked || []).map((x) => ({ key: x.key, pseudo: x.pseudo, at: x.at })),
      defaultVehicleId: u.defaultVehicleId,
      rewardCooldownUntil:
        u.lastRewardAt && now - u.lastRewardAt < RULES.giverRewardCooldownMin * MIN ? u.lastRewardAt + RULES.giverRewardCooldownMin * MIN : null,
    },
    vehicles,
    parking: pk
      ? {
          lat: pk.lat,
          lng: pk.lng,
          quality: pk.quality,
          ...kindView(pk),
          customCm: pk.customCm,
          since: pk.since,
          deferredAt: pk.deferredAt,
          vehicle: vehicleView(state.vehicles[pk.vehicleId]),
        }
      : null,
    search: null,
    proposal: null,
    giving: null,
    reservation: null,
    reports: [],
    nearby: null,
    inbox: (state.inbox[userId] || []).slice(-15),
    history: u.history.slice(-25).reverse(),
    ...trustView(state, u, now),
  };

  const r = activeReservationOf(state, userId);
  const search = activeSearchOf(state, userId);
  const spot = activeSpotOf(state, userId);

  if (r) view.reservation = reservationView(state, r, userId, now);

  if (search && !r) {
    const v = state.vehicles[search.vehicleId];
    const ext = extendedLimitM(search, now);
    let departures = 0;
    for (const s of Object.values(state.spots)) {
      if (s.kind === 'depart' && ['open', 'offered', 'reserved'].includes(s.status) && kindSuits(s, search.wants) && distanceM(s, search.dest) <= ext) departures++;
    }
    view.search = {
      id: search.id,
      status: search.status,
      createdAt: search.createdAt,
      dest: search.dest,
      maxDistM: search.maxDistM,
      extendedLimitM: ext,
      comfort: search.comfort,
      comfortCustomCm: search.comfortCustomCm,
      needCm: search.needCm,
      freeOnly: !!search.wants?.freeOnly,
      vehicle: vehicleView(v),
      departuresNearby: departures,
    };
    if (search.currentOfferId) {
      const o = state.offers[search.currentOfferId];
      const sp = o && state.spots[o.spotId];
      if (o && sp) {
        const pos = searchPos(state, search, now);
        view.proposal = {
          offerId: o.id,
          status: o.status,
          etaMin: driveEtaMin(pos, sp),
          distDestM: o.distDestM,
          outOfRadius: o.outOfRadius,
          maxDistM: o.maxDistM,
          expiresAt: o.expiresAt,
          giverExpiresAt: o.giverExpiresAt,
          readyBy: sp.readyBy,
          mode: sp.mode,
          urgent: sp.urgent,
          spot: { lat: sp.lat, lng: sp.lng, ...kindView(sp) },
          giverRating: publicRating(state.users[sp.userId]),
        };
      }
    }
    view.reports = reportsNear(state, search.dest, Math.max(ext, 600), userId, search, now);
  }

  if (spot && !r) {
    const gv = state.vehicles[spot.vehicleId];
    const o = spot.currentOfferId ? state.offers[spot.currentOfferId] : null;
    let request = null;
    if (o && o.status === 'seeker_accepted') {
      const s = state.searches[o.searchId];
      request = {
        offerId: o.id,
        vehicle: vehicleView(state.vehicles[s.vehicleId], { own: false }),
        rating: publicRating(state.users[s.userId]),
        etaMin: driveEtaMin(searchPos(state, s, now), spot),
        expiresAt: o.giverExpiresAt,
      };
    }
    view.giving = {
      spotId: spot.id,
      status: spot.status,
      mode: spot.mode,
      delayMin: spot.delayMin,
      createdAt: spot.createdAt,
      readyBy: spot.readyBy,
      convertAt: spot.convertAt,
      urgent: spot.urgent,
      priority: priorityMode(spot),
      lengthCm: spot.lengthCm,
      maxNeedCm: spot.maxNeedCm,
      quality: spot.quality,
      spot: { lat: spot.lat, lng: spot.lng, ...kindView(spot) },
      vehicle: vehicleView(gv),
      candidates: spot.status === 'open' ? rankCandidates(state, spot, now).length : null,
      offerPending: !!(o && o.status === 'pending'),
      request,
    };
  }

  if (!view.search) {
    const center = spot || pk || myPos;
    view.reports = reportsNear(state, center, 1500, userId, null, now);
  }

  const center = (search && search.dest) || spot || pk || myPos;
  if (center) {
    let searchers = 0;
    let departures = 0;
    for (const s of Object.values(state.searches)) {
      if (s.userId !== userId && ['active', 'offered'].includes(s.status) && distanceM(s.dest, center) <= 2000) searchers++;
    }
    for (const s of Object.values(state.spots)) {
      if (s.userId !== userId && s.kind === 'depart' && ['open', 'offered', 'reserved'].includes(s.status) && distanceM(s, center) <= 2000) departures++;
    }
    view.nearby = { searchers, departures };
  }
  return view;
}

// ---------------------------------------------------------------------------
// Adresses favorites (Maison, Travail…)
// ---------------------------------------------------------------------------

export const FAVORITE_ICONS = ['home', 'work', 'star'];
const FAVORITE_DEFAULT_NAMES = { home: 'Maison', work: 'Travail', star: 'Favori' };
const MAX_FAVORITES = 10;

function cleanText(v, max) {
  return String(v ?? '')
    .replace(/[<>\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max);
}

function cleanPlace(input, what = 'Indiquez un endroit.') {
  const p = input && { lat: Number(input.lat), lng: Number(input.lng) };
  if (!isValidPoint(p)) fail('place_required', what);
  return { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 };
}

function saveFavorite(state, userId, { id, icon, name, lat, lng, title, sub } = {}) {
  const u = getUser(state, userId);
  const list = (u.favorites ||= []);
  const ic = FAVORITE_ICONS.includes(icon) ? icon : 'star';
  const fav = {
    id: null,
    icon: ic,
    name: cleanText(name, 30) || FAVORITE_DEFAULT_NAMES[ic],
    ...cleanPlace({ lat, lng }, "Choisissez l'endroit à enregistrer."),
    title: cleanText(title, 120),
    sub: cleanText(sub, 120),
  };
  let cur = id ? list.find((f) => f.id === id) : null;
  if (!cur && ic !== 'star') cur = list.find((f) => f.icon === ic); // une seule « Maison », un seul « Travail »
  if (cur) {
    Object.assign(cur, { ...fav, id: cur.id });
    return cur.id;
  }
  if (list.length >= MAX_FAVORITES) fail('favorites_full', `${MAX_FAVORITES} adresses au maximum : supprimez-en une dans Mon profil.`);
  fav.id = newId(state, 'f');
  list.push(fav);
  return fav.id;
}

function deleteFavorite(state, userId, { id } = {}) {
  const u = getUser(state, userId);
  u.favorites = (u.favorites || []).filter((f) => f.id !== id);
}

// ---------------------------------------------------------------------------
// Alertes : « prévenez-moi si une place se libère près de chez moi, en semaine de 17 h 30 à 19 h »
// ---------------------------------------------------------------------------

const MAX_WATCHES = 5;
const WATCH_RADII = [300, 500, 800];
const WATCH_COOLDOWN_MIN = 10; // au plus une alerte toutes les 10 min par alerte
const DEFAULT_TZ = 'Europe/Paris';
const clockFormats = new Map();

function validTz(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

const WEEKDAYS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** Jour (0 = lundi) et minute de la journée à l'heure locale de l'alerte. */
export function localClock(now, tz) {
  let f = clockFormats.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    clockFormats.set(tz, f);
  }
  const parts = Object.fromEntries(f.formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  return { day: WEEKDAYS[parts.weekday] ?? 0, min: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
}

/** L'alerte est-elle active maintenant ? (une plage qui passe minuit compte pour le jour où elle commence) */
export function watchActive(w, now) {
  if (!w.on) return false;
  const { day, min } = localClock(now, w.tz || DEFAULT_TZ);
  if (w.fromMin < w.toMin) return w.days.includes(day) && min >= w.fromMin && min < w.toMin;
  if (w.fromMin === w.toMin) return w.days.includes(day); // toute la journée
  if (min >= w.fromMin) return w.days.includes(day);
  return min < w.toMin && w.days.includes((day + 6) % 7);
}

function saveWatch(state, userId, { id, place, radiusM, days, fromMin, toMin, tz, on, wants } = {}) {
  const u = getUser(state, userId);
  const list = (u.watches ||= []);
  const cur = id ? list.find((w) => w.id === id) : null;
  if (id && !cur) fail('watch_not_found', "Cette alerte n'existe plus.");
  if (cur && place === undefined && days === undefined && fromMin === undefined && typeof on === 'boolean') {
    cur.on = on; // simple marche / arrêt
    return cur.id;
  }
  const pl = { ...cleanPlace(place, 'Choisissez l’endroit à surveiller.'), label: cleanText(place?.label || place?.title, 60) || 'Endroit choisi' };
  const ds = [...new Set((Array.isArray(days) ? days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (!ds.length) fail('days_required', 'Choisissez au moins un jour.');
  const minute = (m) => {
    const x = Math.round(Number(m));
    if (!Number.isFinite(x) || x < 0 || x > 1439) fail('time_invalid', 'Heure invalide.');
    return x;
  };
  const w = {
    id: cur?.id || null,
    place: pl,
    radiusM: WATCH_RADII.includes(Number(radiusM)) ? Number(radiusM) : 500,
    days: ds,
    fromMin: minute(fromMin),
    toMin: minute(toMin),
    tz: validTz(tz),
    on: on !== false,
    wants: wants === undefined ? cur?.wants || null : cleanWants(wants), // absent : ancienne version de l'appli
    lastAt: cur?.lastAt || null,
  };
  if (cur) {
    Object.assign(cur, w);
    return cur.id;
  }
  if (list.length >= MAX_WATCHES) fail('watches_full', `${MAX_WATCHES} alertes au maximum.`);
  w.id = newId(state, 'w');
  list.push(w);
  return w.id;
}

function deleteWatch(state, userId, { id } = {}) {
  const u = getUser(state, userId);
  u.watches = (u.watches || []).filter((w) => w.id !== id);
}

/** Nouvelle place (départ annoncé ou signalement) : on prévient ceux qui surveillent ce quartier. */
function notifyWatchers(state, spot, now) {
  if (!spot) return;
  for (const u of Object.values(state.users)) {
    if (u.bot || u.id === spot.userId || !u.watches?.length || isSuspended(u, now)) continue;
    if (activeSearchOf(state, u.id) || activeReservationOf(state, u.id)) continue; // déjà en recherche : la proposition arrive d'elle-même
    if (isBlocked(state, u.id, spot.userId)) continue;
    for (const w of u.watches) {
      if (!kindSuits(spot, w.wants)) continue; // gratuite seulement, handicap, recharge
      if (w.lastAt && now - w.lastAt < WATCH_COOLDOWN_MIN * MIN) continue;
      const d = distanceM(spot, w.place);
      if (d > w.radiusM || !watchActive(w, now)) continue;
      w.lastAt = now;
      const where = `à ${distanceText(d)} de « ${w.place.label} »`;
      const text =
        spot.status !== 'report'
          ? `Une place va se libérer ${where}${spot.mode === 'delay' ? ` (dans ${minutesText(spot.delayMin)})` : ''}. Lancez une recherche pour qu'elle vous soit proposée.`
          : `Une place libre vient d'être signalée ${where} (disponibilité non garantie).`;
      notify(state, now, u.id, 'watch', text + kindText(spot), 'alert', { watchId: w.id, dest: { lat: w.place.lat, lng: w.place.lng, label: w.place.label }, radiusM: w.radiusM });
      break; // un seul message par place
    }
  }
}

// ---------------------------------------------------------------------------
// Classement du quartier : places données et signalements utiles des 30 derniers jours
// ---------------------------------------------------------------------------

const HELP_KEEP_DAYS = 90;
const HELP_MAX = 80;
export const LEADERBOARD = { radiusM: 3000, days: 30, top: 10 };

function addHelp(u, now, spot, kind) {
  const list = (u.helps ||= []);
  list.push({ at: now, lat: Math.round(spot.lat * 1000) / 1000, lng: Math.round(spot.lng * 1000) / 1000, kind });
  const keep = list.filter((h) => now - h.at < HELP_KEEP_DAYS * 24 * 60 * MIN);
  u.helps = keep.slice(-HELP_MAX);
}

function leaderboard(state, userId, { lat, lng } = {}, now) {
  const me = getUser(state, userId);
  let center = { lat: Number(lat), lng: Number(lng) };
  if (!isValidPoint(center)) center = state.parkings[userId] || me.favorites?.find((f) => f.icon === 'home') || null;
  if (!center) fail('position_required', 'Activez la localisation pour voir le classement près de chez vous.');
  const since = now - LEADERBOARD.days * 24 * 60 * MIN;
  const rows = [];
  for (const u of Object.values(state.users)) {
    if (u.bot || isSuspended(u, now)) continue;
    let gives = 0;
    let reports = 0;
    for (const h of u.helps || []) {
      if (h.at < since || distanceM(h, center) > LEADERBOARD.radiusM) continue;
      if (h.kind === 'give') gives++;
      else reports++;
    }
    if (!gives && !reports) continue;
    const hidden = u.settings?.leaderboard === false;
    if (hidden && u.id !== userId) continue;
    rows.push({ u, gives, reports, hidden });
  }
  rows.sort((a, b) => b.gives - a.gives || b.reports - a.reports || a.u.pseudo.localeCompare(b.u.pseudo, 'fr'));
  const listed = rows.filter((r) => !r.hidden);
  let rank = 0;
  let prev = null;
  const ranked = listed.map((r, i) => {
    const k = `${r.gives}:${r.reports}`;
    if (k !== prev) rank = i + 1; // ex aequo : même rang
    prev = k;
    return { rank, pseudo: r.u.pseudo, founder: r.u.founder || null, gives: r.gives, reports: r.reports, me: r.u.id === userId };
  });
  const mine = rows.find((r) => r.u.id === userId);
  const mineRanked = ranked.find((r) => r.me);
  return {
    ...LEADERBOARD,
    top: ranked.slice(0, LEADERBOARD.top),
    total: ranked.length,
    me: {
      rank: mineRanked?.rank || null,
      gives: mine?.gives || 0,
      reports: mine?.reports || 0,
      hidden: me.settings?.leaderboard === false,
    },
  };
}

// ---------------------------------------------------------------------------
// Commentaires : idées et problèmes envoyés depuis l'appli, lus sur la page de modération
// ---------------------------------------------------------------------------

export const FEEDBACK_KINDS = { idea: 'Idée', bug: 'Problème', other: 'Autre' };
const FEEDBACK_MAX = 300;
const FEEDBACK_KEEP_DAYS = 365;
const FEEDBACK_PER_DAY = 5;
const EMAIL_RE = /^[^\s@<>]{1,64}@[^\s@<>]{1,120}\.[a-z]{2,24}$/i;

function sendFeedback(state, userId, { kind, message, contact, context } = {}, now) {
  const u = getUser(state, userId);
  const text = String(message ?? '')
    .replace(/[<>\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 1000);
  if (text.length < 5) fail('feedback_short', 'Écrivez quelques mots (5 caractères au moins).');
  const mail = cleanText(contact, 160);
  if (mail && !EMAIL_RE.test(mail)) fail('feedback_email', "Cette adresse e-mail n'est pas valide (laissez la case vide si vous ne voulez pas de réponse).");
  const list = (state.feedback ||= []);
  const mine = list.filter((f) => f.userId === userId && now - f.at < 24 * 60 * MIN);
  if (mine.length >= FEEDBACK_PER_DAY) fail('feedback_limit', 'Merci ! Vous avez déjà envoyé plusieurs messages aujourd’hui : réessayez demain.');
  if (mine.some((f) => now - f.at < 30000)) fail('feedback_too_soon', 'Patientez quelques secondes avant d’envoyer un autre message.');
  state.feedbackSeq = (state.feedbackSeq || 0) + 1;
  list.push({
    id: state.feedbackSeq,
    at: now,
    userId,
    pseudo: u.pseudo,
    kind: FEEDBACK_KINDS[kind] ? kind : 'other',
    message: text,
    contact: mail || null,
    context: cleanText(context, 80) || null,
    done: false,
  });
  const keep = list.filter((f) => now - f.at < FEEDBACK_KEEP_DAYS * 24 * 60 * MIN);
  state.feedback = keep.slice(-FEEDBACK_MAX);
  return { id: state.feedbackSeq };
}

// ---------------------------------------------------------------------------
// Point d'entrée unique des actions
// ---------------------------------------------------------------------------

export const ACTIONS = {
  acceptTerms,
  sync: () => {},
  updateProfile,
  addVehicle,
  updateVehicle,
  deleteVehicle,
  setDefaultVehicle,
  setParking,
  qualifyParking,
  clearParking,
  startSearch,
  cancelSearch,
  respondOffer,
  announceDeparture,
  giverRespond,
  giverReady,
  giverWaitMore,
  giverStopWaiting,
  giverCancel,
  cancelReservation,
  cantPark,
  confirmTransmission,
  reportSpot,
  thankReport,
  flagReport,
  deleteAccount,
  pushSubscribe,
  pushUnsubscribe,
  useReferral,
  rateExchange,
  skipRating,
  flagUser,
  blockUser,
  unblockUser,
  sendMessage,
  readMessages,
  ackWarning,
  setAppLike,
  markInstalled,
  saveFavorite,
  deleteFavorite,
  saveWatch,
  deleteWatch,
  leaderboard,
  sendFeedback,
};

export function dispatch(state, userId, action, payload, now) {
  const fn = Object.prototype.hasOwnProperty.call(ACTIONS, action) ? ACTIONS[action] : null;
  if (!fn) fail('unknown_action', `Action inconnue : ${action}`);
  getUser(state, userId);
  return fn(state, userId, payload || {}, now);
}
