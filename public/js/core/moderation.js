// Filtre des messages écrits par les conducteurs (module pur, utilisé par le serveur).
//
// Trois choses ne passent pas : les insultes et menaces, les coordonnées ou liens (arnaques,
// démarchage), et l'argent (une place ne se vend pas). Le filtre ne remplace pas le signalement :
// il arrête le plus évident, le reste se signale et se vérifie sur la page de modération.

/** Minuscules, sans accents ; « c0nn@rd » → « connard ». */
function normalize(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/[a-z0-9@$]+/g, (w) => (/[a-z]/.test(w) ? w.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't') : w));
}

// Mots entiers (pluriel accepté). « merde » ou « putain de bouchons » ne visent personne : ils passent.
const WORDS = [
  // français
  'con', 'conne', 'connard', 'conard', 'connasse', 'conasse', 'salope', 'salaud', 'salop', 'pute', 'encule', 'enculer', 'batard', 'batarde',
  'fdp', 'ntm', 'nique', 'niquer', 'pd', 'pede', 'tapette', 'gouine', 'abruti', 'abrutie', 'debile', 'cretin', 'cretine', 'imbecile', 'idiot', 'idiote',
  'mongol', 'mongolien', 'triso', 'gogol', 'bouffon', 'bouffonne', 'trouduc', 'pouffiasse', 'poufiasse', 'grognasse', 'negre', 'negro', 'bougnoule', 'bicot',
  'youpin', 'chinetoque', 'bite', 'couille', 'sucer', 'suceuse', 'baiser', 'nichon', 'branleur', 'branleuse',
  // anglais
  'fuck', 'fucking', 'fucker', 'motherfucker', 'bitch', 'asshole', 'arsehole', 'cunt', 'dickhead', 'whore', 'slut', 'bastard', 'retarded', 'nigger', 'nigga',
  'faggot', 'moron', 'stfu', 'kys', 'wanker', 'twat',
];
const WORD_RE = new RegExp(`(?:^|[^a-z])(?:${WORDS.join('|')})s?(?![a-z])`);
const PHRASES = [
  /\b(ta|vos|votre) gueule/,
  /\btrou du cul\b/,
  /\bplan cul\b/,
  /\bsous[- ]merde\b/,
  /\bsale (arabe|noir|noire|juif|juive|blanc|blanche|asiatique|chinois|chinoise|musulman|musulmane|rom|gitan|gitane|etranger|etrangere|race|gros|grosse)\b/,
  /\b(je|on) (vais|va) (te|vous) (tuer|frapper|casser|defoncer|buter|cogner|crever|niquer|retrouver|demolir|eclater)/,
  /\bje (te|vous) (tue|frappe|casse|defonce|bute|cogne|creve|retrouve)\b/,
  /\btu vas (mourir|crever|le regretter|le payer)\b/,
  /\bvous allez (mourir|crever|le regretter|le payer)\b/,
  /\bi('ll| will) (kill|beat|punch|hurt|find) you\b/,
  /\bgo to hell\b/,
  /\byou retard\b/, // jamais le mot seul : « 5 min de retard » est le message le plus utile de l'appli
];

const PHONE = /(?:\+?\d[\s.\-()/]*){8,}/;
const MAIL = /\S+@\S+\.\S+|\barobase\b/i;
const LINK = /https?:|www\.|\b[a-z0-9-]{2,}\.(?:com|fr|net|org|io|me|gg|ly|app|eu|be|co|uk|info|shop|site|link)\b/i;
const NETWORK = /\b(?:whatsapp|telegram|snapchat|snap|instagram|insta|facebook|tiktok)\b/i;
const MONEY = /[€£]|\b\d+\s*(?:euros?|eur|balles|dollars?|pounds?)\b|\b(?:paypal|lydia|wero|virement|bitcoin|crypto|cash)\b|\b(?:paye|payez|paie|pay)[- ](?:moi|me)\b/i;

// La dictée de certains téléphones cache les gros mots (« c****** ») : on ne sait plus ce qui est dit.
const MASKED = /[a-zà-ÿ]\*{2,}|\*{2,}[a-zà-ÿ]/i;

export const BLOCKED_TEXT = {
  insult: 'Message non envoyé : pas d’insulte ni de menace. Restez courtois.',
  contact: 'Message non envoyé : pas de numéro, d’adresse e-mail, de réseau social ni de lien.',
  masked: 'Message non envoyé : un mot est caché par des étoiles. Dites-le autrement.',
  money: 'Message non envoyé : une place ne se vend pas, aucun échange d’argent.',
};

/** Insulte, menace ou propos haineux ? (y compris « c.o.n.n.a.r.d » et « connaaaard ») */
export function isAbusive(text) {
  const n = normalize(text);
  const variants = [
    n,
    n.replace(/([a-z])\1{2,}/g, '$1'),
    n.replace(/([a-z])\1{2,}/g, '$1$1'),
    // lettres séparées une à une : c o n n a r d, c.o.n.n.a.r.d
    n.replace(/(?:^|(?<=[^a-z]))[a-z](?:[\s.\-_*]+[a-z](?![a-z])){2,}/g, (m) => m.replace(/[^a-z]/g, '')),
  ];
  return variants.some((v) => WORD_RE.test(v) || PHRASES.some((re) => re.test(v)));
}

/** null si le message peut partir, sinon 'insult' | 'contact' | 'money' | 'masked'. */
export function blockedReason(text) {
  if (isAbusive(text)) return 'insult';
  if (PHONE.test(text) || MAIL.test(text) || LINK.test(text) || NETWORK.test(text)) return 'contact';
  if (MONEY.test(text)) return 'money';
  if (MASKED.test(text)) return 'masked';
  return null;
}
