// Langue de l'appli : choix enregistré sur le téléphone, et traduction de tout ce qui s'affiche
// (textes, aide des champs, libellés pour lecteurs d'écran), y compris les messages du serveur.
import { translate, LANG_CODES } from '../core/i18n.js';

const KEY = 'pe-lang';
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const SKIP = 'script, style, textarea, [data-no-i18n], .plate, .leaflet-control-attribution';

function detect() {
  // lien depuis le site de présentation ou une page d'information : ?lang=en / ?lang=fr
  const asked = new URLSearchParams(location.search).get('lang');
  if (LANG_CODES.includes(asked)) {
    localStorage.setItem(KEY, asked);
    return asked;
  }
  const saved = localStorage.getItem(KEY);
  if (LANG_CODES.includes(saved)) return saved;
  const nav = (navigator.languages?.[0] || navigator.language || 'fr').toLowerCase();
  return nav.startsWith('fr') ? 'fr' : 'en'; // téléphone dans une autre langue : anglais
}

let lang = typeof localStorage === 'undefined' ? 'fr' : detect();
globalThis.__peLang = lang;

export const getLang = () => lang;
export const t = (text) => (note(text), translate(text, lang));

/** Change la langue : l'appli redémarre dans la nouvelle langue. */
export function setLang(code) {
  if (!LANG_CODES.includes(code)) return;
  localStorage.setItem(KEY, code);
  if (code !== lang) location.reload();
}

// Relevé des textes affichés (outil de test : vérifier que tout est traduit)
const collect = typeof localStorage !== 'undefined' && localStorage.getItem('pe-i18n-collect');
const seenAll = new Set();
function note(v) {
  if (!collect || !v || typeof v !== 'string') return;
  const s = v.trim();
  if (s && !seenAll.has(s)) {
    seenAll.add(s);
    globalThis.__i18nReport?.(s);
  }
}

const seenText = new WeakMap();
const seenAttr = new WeakMap();

function skipped(el) {
  return !el || !!el.closest?.(SKIP);
}

function doText(node) {
  const v = node.data;
  if (seenText.get(node) === v || skipped(node.parentElement)) return;
  note(v);
  const tr = lang === 'fr' ? v : translate(v, lang);
  if (tr !== v) node.data = tr;
  seenText.set(node, node.data);
}

function doAttrs(el) {
  if (skipped(el)) return;
  let rec = seenAttr.get(el);
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || rec?.[a] === v) continue;
    note(v);
    const tr = lang === 'fr' ? v : translate(v, lang);
    if (tr !== v) el.setAttribute(a, tr);
    (rec ||= {})[a] = tr;
  }
  if (rec) seenAttr.set(el, rec);
}

function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) doText(n);
    else doAttrs(n);
  }
}

/** Traduit l'écran et tout ce qui s'y ajoute ensuite. Rien à faire en français (sauf relevé). */
export function startTranslation() {
  document.documentElement.lang = lang;
  if (lang === 'fr' && !collect) return;
  document.title = translate(document.title, lang);
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  if (lang !== 'fr') {
    // boîtes de dialogue du navigateur (« Supprimer ce véhicule ? »)
    const c = window.confirm.bind(window);
    const a = window.alert.bind(window);
    window.confirm = (msg) => c(translate(String(msg), lang));
    window.alert = (msg) => a(translate(String(msg), lang));
  }
}
