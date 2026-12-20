// Assistant d'identification du véhicule (§4).
//
// L'utilisateur tape une phrase libre (« Renault Captur 2023 rouge »). L'assistant
// reconnaît marque, modèle, génération, année et couleur, même avec des fautes de frappe,
// puis propose des véhicules EXISTANT dans la base automobile. Les dimensions proviennent
// toujours de la base : l'assistant ne les invente jamais. L'utilisateur confirme.
//
// Cette première version fonctionne sans serveur (règles + recherche approximative).
// Elle peut être complétée plus tard par un modèle de langage, à condition qu'il se limite
// à choisir une entrée de la base (cf. README, « Améliorations »).

import { VEHICLES, BRAND_ALIASES } from './vehicles-db.js';

const COLOR_WORDS = {
  blanc: ['blanc', 'blanche', 'nacre', 'nacree'],
  noir: ['noir', 'noire'],
  gris: ['gris', 'grise', 'anthracite', 'graphite'],
  argent: ['argent', 'argente', 'argentee', 'silver', 'alu', 'aluminium', 'platine'],
  bleu: ['bleu', 'bleue', 'marine', 'turquoise', 'cyan'],
  rouge: ['rouge', 'carmin'],
  vert: ['vert', 'verte', 'emeraude'],
  jaune: ['jaune'],
  orange: ['orange'],
  marron: ['marron', 'brun', 'brune', 'chocolat'],
  beige: ['beige', 'creme', 'ivoire', 'sable'],
  violet: ['violet', 'violette', 'mauve'],
  bordeaux: ['bordeaux'],
  rose: ['rose'],
  dore: ['dore', 'doree'],
  kaki: ['kaki'],
  bronze: ['bronze', 'cuivre'],
};
const COLOR_MODIFIERS = new Set(['fonce', 'foncee', 'clair', 'claire', 'metal', 'metallise', 'metallisee', 'mat', 'mate', 'nacre', 'perle']);
const STOP_WORDS = new Set(['une', 'un', 'la', 'le', 'de', 'du', 'ma', 'mon', 'voiture', 'auto', 'couleur', 'annee', 'modele', 'en', 'et', 'version', 'phase']);

const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];

export function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const compact = (s) => normalize(s).replace(/ /g, '');

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

function fuzzyOk(token, key) {
  if (!/^[a-z]+$/.test(key) || key.length < 4 || token.length < 3) return false;
  const max = key.length >= 8 ? 2 : 1;
  return levenshtein(token, key) <= max;
}

// Pré-calcul des clés de recherche pour chaque entrée de la base
function buildIndex(db) {
  return db.map((v) => {
    const base = [compact(v.model), ...v.aliases.map(compact)];
    const genKeys = [];
    const roman = normalize(v.generation).split(' ')[0];
    const idx = ROMAN.indexOf(roman);
    if (idx > 0) {
      const m = compact(v.model);
      genKeys.push(m + roman, m + String(idx));
    }
    return { v, keys: [...new Set(base)], genKeys, brandKey: compact(v.brand) };
  });
}
let INDEX = null;

function detectYear(tokens) {
  const now = new Date().getFullYear();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^(19[89]\d|20[0-4]\d)$/.test(t) && Number(t) <= now + 1) {
      tokens.splice(i, 1);
      return Number(t);
    }
  }
  return null;
}

function detectColor(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    for (const [color, words] of Object.entries(COLOR_WORDS)) {
      if (words.includes(tokens[i])) {
        let n = 1;
        while (i + n < tokens.length && COLOR_MODIFIERS.has(tokens[i + n])) n++;
        tokens.splice(i, n);
        return color;
      }
    }
  }
  return null;
}

function detectBrand(tokens) {
  const grams = [];
  for (let i = 0; i < tokens.length; i++) {
    grams.push({ s: tokens[i], i, n: 1 });
    if (i + 1 < tokens.length) grams.push({ s: tokens[i] + tokens[i + 1], i, n: 2 });
  }
  let best = null;
  for (const [brandKey, aliases] of Object.entries(BRAND_ALIASES)) {
    for (const alias of aliases) {
      const a = compact(alias);
      for (const g of grams) {
        const exact = g.s === a;
        if (exact || (a.length >= 5 && fuzzyOk(g.s, a))) {
          const score = exact ? 2 : 1;
          if (!best || score > best.score) best = { brandKey, gram: g, score };
        }
      }
    }
  }
  return best;
}

/**
 * Identifie un véhicule à partir d'une saisie libre.
 * @returns {{query:string, year:number|null, color:string|null, candidates:Array}}
 */
export function identifyVehicle(input, { db = VEHICLES, max = 5 } = {}) {
  if (!INDEX || db !== VEHICLES) INDEX = buildIndex(db);
  const index = db === VEHICLES ? INDEX : buildIndex(db);

  const tokens = normalize(input).split(' ').filter(Boolean);
  const year = detectYear(tokens);
  const color = detectColor(tokens);
  const brand = detectBrand(tokens);
  const words = tokens.filter((t) => !STOP_WORDS.has(t));

  // n-grammes compactés (1 à 3 mots) : « c hr » -> « chr », « model 3 » -> « model3 »
  const grams = [];
  for (let i = 0; i < words.length; i++) {
    let s = '';
    for (let n = 1; n <= 3 && i + n <= words.length; n++) {
      s += words[i + n - 1];
      grams.push({ s, n });
    }
  }
  // « e208 » / « e 208 » : variante électrique d'un modèle numérique
  for (const g of [...grams]) {
    const m = /^e(\d{3,4})$/.exec(g.s);
    if (m) grams.push({ s: m[1], n: g.n });
  }

  const results = [];
  for (const entry of index) {
    const { v } = entry;
    const brandMatch = brand && compact(brand.brandKey) === entry.brandKey;
    if (brand && !brandMatch) continue;

    let modelScore = 0;
    const reasons = [];
    for (const g of grams) {
      if (entry.genKeys.includes(g.s)) {
        modelScore = Math.max(modelScore, 14 + 2 * (g.n - 1));
      } else if (entry.keys.includes(g.s)) {
        modelScore = Math.max(modelScore, 8 + 2 * (g.n - 1));
      } else if (g.n === 1 && entry.keys.some((k) => fuzzyOk(g.s, k))) {
        modelScore = Math.max(modelScore, 5);
      }
    }
    if (!modelScore && !brandMatch) continue;
    let score = modelScore;
    if (modelScore >= 14) reasons.push('génération reconnue');
    else if (modelScore >= 8) reasons.push('modèle reconnu');
    else if (modelScore > 0) reasons.push('modèle proche (faute de frappe ?)');
    if (brandMatch) {
      score += 5;
      reasons.push('marque reconnue');
    }
    if (year) {
      const to = v.to ?? new Date().getFullYear() + 1;
      if (year >= v.from && year <= to) {
        score += 6;
        reasons.push(`année ${year} compatible`);
      } else {
        score -= 8;
      }
    }
    if (!modelScore) score = Math.min(score, 3); // marque seule : simple suggestion
    results.push({ vehicle: v, score, reasons, modelMatched: modelScore > 0 });
  }

  const anyModel = results.some((r) => r.modelMatched);
  const filtered = anyModel ? results.filter((r) => r.modelMatched) : results;
  filtered.sort((a, b) => b.score - a.score || b.vehicle.from - a.vehicle.from);

  const top = filtered.slice(0, max);
  top.forEach((r, i) => {
    const gap = i === 0 && top[1] ? r.score - top[1].score : 99;
    r.confidence = r.modelMatched && r.score >= 13 && gap >= 3 ? 'haute' : r.modelMatched && r.score >= 8 ? 'moyenne' : 'faible';
  });

  return {
    query: input,
    year,
    color,
    brand: brand ? brand.brandKey : null,
    candidates: top,
  };
}

/** Construit l'objet véhicule enregistré à partir d'une entrée de la base. */
export function vehicleFromEntry(entry, { year, color } = {}) {
  return {
    dbId: entry.id,
    brand: entry.brand,
    model: entry.model,
    generation: entry.generation,
    year: year ?? null,
    color: color ?? null,
    lengthCm: entry.lengthCm,
    widthCm: entry.widthCm,
    source: 'base',
  };
}

/**
 * Suggestions pendant la saisie du modèle (« Capt » -> Captur I, II…) : d'abord les véhicules
 * reconnus par l'assistant, puis ceux dont chaque mot tapé commence un mot de la marque ou du modèle.
 */
export function suggestVehicles(input, { db = VEHICLES, max = 8 } = {}) {
  const r = identifyVehicle(input, { db, max });
  const strong = (c) => c.modelMatched && c.confidence !== 'faible';
  const out = r.candidates.filter(strong).map((c) => c.vehicle);
  const seen = new Set(out.map((v) => v.id));
  const colorWords = new Set(Object.values(COLOR_WORDS).flat());
  const tokens = normalize(input)
    .split(' ')
    .filter((t) => t && !STOP_WORDS.has(t) && !colorWords.has(t) && !/^(19|20)\d\d$/.test(t));
  if (tokens.length) {
    const prefixed = [];
    for (const v of db) {
      if (seen.has(v.id)) continue;
      const brandKey = normalize(v.brand);
      const brandWords = (BRAND_ALIASES[v.brand.toLowerCase()] || []).map(normalize);
      const words = normalize([v.brand, v.model, ...v.aliases, ...brandWords].join(' ')).split(' ');
      if (tokens.every((t) => words.some((w) => w.startsWith(t)))) {
        // un mot du modèle qui commence par ce qui est tapé passe avant la marque seule
        const modelHit = tokens.some((t) => normalize(v.model).split(' ').some((w) => w.startsWith(t)) && t !== brandKey);
        prefixed.push({ v, rank: (modelHit ? 0 : 1) * 1000 - (v.to ?? 9999) / 10 });
      }
    }
    prefixed.sort((a, b) => a.rank - b.rank);
    for (const { v } of prefixed) out.push(v);
  }
  // puis les rapprochements approximatifs (fautes de frappe)
  for (const c of r.candidates) if (!strong(c) && !out.includes(c.vehicle)) out.push(c.vehicle);
  return { year: r.year, color: r.color, vehicles: out.slice(0, max), more: out.length > max };
}
