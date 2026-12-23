// Traduction de l'interface. Le texte de référence est le français : chaque langue est un
// dictionnaire « texte français → traduction ». Une entrée peut contenir des trous {x} :
// « Reste {d} · environ {m} » traduit aussi « Reste 510 m · environ 7 min ».
// Utilisé par l'appli (traduction de l'écran) et par le serveur (notifications push).
import EN from './i18n-en.js';

export const LANGS = [
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
];
export const LANG_CODES = LANGS.map((l) => l.code);
const DICTS = { en: EN };

const norm = (s) => s.replace(/[’‘]/g, "'").replace(/[\s\u00a0\u202f]+/g, ' ');
const hasLetters = (s) => /[A-Za-zÀ-ÿ]/.test(s);

function compile(dict) {
  const exact = new Map();
  const templates = [];
  for (const [fr, tr] of Object.entries(dict)) {
    const k = norm(fr).trim();
    if (!k.includes('{')) {
      exact.set(k, tr);
      continue;
    }
    // [texte, trou, texte, trou, …, texte]
    const parts = k.split(/\{(\w+)\}/);
    const src = parts.map((p, i) => (i % 2 ? '([\\s\\S]+?)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
    // les entrées les plus longues (les plus précises) d'abord
    templates.push({ re: new RegExp(`^${src}$`), parts, tr, weight: k.replace(/\{\w+\}/g, '').length });
  }
  templates.sort((a, b) => b.weight - a.weight);
  return { exact, templates };
}

/** Toutes les façons de remplir les trous (« 4 min jusqu'à la place » : « 4 » + « min… » ou « 4 min » + « jusqu'à… »). */
function fillings(str, parts, max = 24) {
  const out = [];
  const rec = (pos, i, acc) => {
    if (out.length >= max) return;
    const lit = parts[i];
    if (!str.startsWith(lit, pos)) return;
    pos += lit.length;
    if (i === parts.length - 1) {
      if (pos === str.length) out.push(acc);
      return;
    }
    const name = parts[i + 1];
    const next = parts[i + 2];
    const last = i + 2 === parts.length - 1;
    if (last && next === '') {
      if (pos < str.length) rec(str.length, i + 2, { ...acc, [name]: str.slice(pos) });
      return;
    }
    for (let end = pos + 1; end <= str.length; end++) {
      if (next !== '' && !str.startsWith(next, end)) continue;
      rec(end, i + 2, { ...acc, [name]: str.slice(pos, end) });
      if (out.length >= max) return;
    }
  };
  rec(0, 0, {});
  return out;
}

const compiled = {};
const caches = {};
const getCompiled = (lang) => (compiled[lang] ||= compile(DICTS[lang] || {}));

/** Mise en forme anglaise des nombres et heures restés en français (« 23 h 25 », « 4,05 m »). */
function localizeNumbers(s, lang) {
  if (lang !== 'en') return s;
  return s
    .replace(/\b(\d{1,2}) h (\d{2})\b/g, '$1:$2')
    .replace(/(\d),(?!000\b)(\d)/g, '$1.$2'); // « 4,05 » → « 4.05 », mais « 10,000 » reste tel quel
}

function translateCore(core, lang, depth = 0) {
  const { exact, templates } = getCompiled(lang);
  if (exact.has(core)) return exact.get(core);
  if (depth > 4) return null;
  for (const t of templates) {
    if (!t.re.test(core)) continue;
    // le remplissage dont le plus de morceaux se traduisent (à égalité : le premier)
    let best = null;
    for (const f of fillings(core, t.parts)) {
      let score = 0;
      const values = {};
      for (const [n, v] of Object.entries(f)) {
        const tv = hasLetters(v) ? translateCore(norm(v).trim(), lang, depth + 1) : null;
        if (tv != null) score++;
        const lead = /^\s*/.exec(v)[0];
        const trail = /\s*$/.exec(v)[0];
        values[n] = tv != null ? `${lead}${tv}${trail}` : v;
      }
      if (!best || score > best.score) best = { score, values };
    }
    if (!best) continue;
    let out = t.tr;
    for (const [n, v] of Object.entries(best.values)) out = out.split(`{${n}}`).join(v);
    return out;
  }
  return null;
}

/**
 * Traduit un texte (français) dans la langue demandée. Renvoie le texte tel quel s'il n'est pas connu.
 * Les espaces au début et à la fin sont gardés (morceaux de phrase à l'écran).
 */
export function translate(text, lang) {
  if (!text || lang === 'fr' || !DICTS[lang]) return text;
  const cache = (caches[lang] ||= new Map());
  if (cache.has(text)) return cache.get(text);
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const core = norm(m[2]);
  let out = text;
  if (core && hasLetters(core)) {
    const t = translateCore(core, lang);
    // « Bienvenue Alice ! » : en anglais, pas d'espace avant « ! ? : ; »
    const lead = lang !== 'fr' && t != null && /^[!?:;]/.test(t) ? '' : m[1];
    out = t == null ? text.replace(m[2], localizeNumbers(m[2], lang)) : `${lead}${localizeNumbers(t, lang)}${m[3]}`;
  } else if (core && /^[!?:;]/.test(core)) {
    // « … avec <b>Léa</b> ? » : le « ? » est un morceau de texte à part ; en anglais, pas d'espace avant
    out = core + m[3];
  } else if (core) out = text.replace(m[2], localizeNumbers(m[2], lang));
  if (cache.size > 5000) cache.clear();
  cache.set(text, out);
  return out;
}

/** Le texte a-t-il une traduction ? (tests : tout ce qui s'affiche doit être traduit) */
export function isTranslated(text, lang) {
  const core = norm(String(text)).trim();
  if (!core || !hasLetters(core)) return true;
  return translateCore(core, lang) != null;
}

export const validLang = (l) => (LANG_CODES.includes(l) ? l : 'fr');
