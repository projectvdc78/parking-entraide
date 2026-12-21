// Guidage vocal : consignes lues à voix haute (le conducteur n'a pas à regarder l'écran).
import { getLang, t } from './i18n-dom.js';
const KEY = 'pe-voice';
let unlocked = false;

export const voiceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
export const voiceEnabled = () => localStorage.getItem(KEY) !== 'off';

export function setVoiceEnabled(on) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (!on && voiceSupported()) speechSynthesis.cancel();
}

/** Sur iPhone, la première lecture doit suivre un appui de l'utilisateur : à appeler dans un clic. */
export function unlockSpeech() {
  if (unlocked || !voiceSupported()) return;
  unlocked = true;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
  } catch {
    /* sans voix */
  }
}

const VOICE_LANG = { fr: 'fr-FR', en: 'en-GB' };

function voiceFor(code) {
  const voices = speechSynthesis.getVoices?.() || [];
  return voices.find((v) => v.lang === code) || voices.find((v) => v.lang?.startsWith(code.slice(0, 2))) || null;
}

export function speak(text) {
  if (!voiceSupported() || !voiceEnabled() || !text) return;
  try {
    speechSynthesis.cancel(); // la consigne la plus récente remplace la précédente
    const u = new SpeechSynthesisUtterance(t(text));
    u.lang = VOICE_LANG[getLang()] || 'fr-FR';
    const v = voiceFor(u.lang);
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {
    /* sans voix */
  }
}
