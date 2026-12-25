// Dictée d'un message : le téléphone écoute, la voix devient du texte (API Web Speech du navigateur).
//
// Parkavoo ne reçoit jamais le son : c'est le navigateur (Google sur Android) qui transcrit. Le texte obtenu est relu par la personne, puis envoyé comme un message écrit (même filtre).
//
// Le bouton n'apparaît que là où la dictée marche : pas sur iPhone ni iPad (elle y reste souvent muette, sans
// résultat ni erreur), ni dans un navigateur qui ne la propose pas. Ailleurs, les délais ci-dessous évitent
// d'attendre sans fin, et l'écran propose alors le micro du clavier.
import { isIos } from './push.js';

export const DICTATION = {
  startMs: 12000, // le micro ne s'ouvre pas (laisse le temps de répondre à la demande d'autorisation)
  firstWordMs: 8000, // micro ouvert, aucun mot
  pauseMs: 2200, // silence après le dernier mot : c'est fini
  closeMs: 1500, // arrêt demandé, le navigateur ne confirme pas
};

const LANG = { fr: 'fr-FR', en: 'en-GB' };

const recognitionClass = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
let broken = false; // a échoué sur ce téléphone : on ne la propose plus jusqu'à la prochaine ouverture
export const dictationSupported = () => !broken && !!recognitionClass() && !isIos();
export const dictationFailed = () => (broken = true);

/** Une phrase présentable : espaces simples, majuscule au début, coupée entre deux mots si trop longue. */
export function tidySpeech(text, max = Infinity) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length > max) {
    s = s.slice(0, max + 1);
    s = (s.lastIndexOf(' ') > max / 2 ? s.slice(0, s.lastIndexOf(' ')) : s.slice(0, max)).trim();
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Pourquoi la dictée n'a rien donné : 'denied' (micro refusé), 'silent' (rien entendu), 'unavailable'. */
const REASON = { 'not-allowed': 'denied', 'no-speech': 'silent' };

/**
 * Écoute une phrase. À appeler dans un clic (exigé par les navigateurs).
 * onText(texte provisoire) ; onEnd({ text }) ou onEnd({ error }) une seule fois ; rien après cancel().
 */
export function startDictation({ lang = 'fr', max = Infinity, onText = () => {}, onEnd = () => {}, Recognition = recognitionClass() }) {
  let heard = '';
  let error = null;
  let over = false;
  let timer = null;
  let rec = null;
  const wait = (ms, fn) => (clearTimeout(timer), (timer = setTimeout(fn, ms)));
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    try {
      rec?.abort();
    } catch {
      /* déjà arrêté */
    }
    const text = tidySpeech(heard, max);
    onEnd(text ? { text } : { error: error || 'silent' });
  };
  const stop = () => {
    if (over) return;
    try {
      rec.stop();
    } catch {
      return finish();
    }
    wait(DICTATION.closeMs, finish);
  };
  const giveUp = (reason) => ((error ||= reason), finish());
  const cancel = () => {
    onEnd = () => {};
    finish();
  };
  try {
    rec = new Recognition();
    rec.lang = LANG[lang] || LANG.fr;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onstart = () => !over && !heard && wait(DICTATION.firstWordMs, () => giveUp('silent'));
    rec.onresult = (e) => {
      if (over) return;
      heard = [...e.results].map((r) => r[0].transcript).join(' ');
      onText(tidySpeech(heard, max));
      if (tidySpeech(heard).length > max) stop();
      else wait(DICTATION.pauseMs, stop);
    };
    rec.onerror = (e) => {
      if (e.error !== 'aborted') error ||= REASON[e.error] || 'unavailable';
      finish();
    };
    rec.onend = finish;
    wait(DICTATION.startMs, () => giveUp('unavailable'));
    rec.start();
  } catch {
    giveUp('unavailable');
  }
  return { stop, cancel };
}
