// Guidage vocal : consignes lues à voix haute (le conducteur n'a pas à regarder l'écran).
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

function frenchVoice() {
  const voices = speechSynthesis.getVoices?.() || [];
  return voices.find((v) => v.lang === 'fr-FR') || voices.find((v) => v.lang?.startsWith('fr')) || null;
}

export function speak(text) {
  if (!voiceSupported() || !voiceEnabled() || !text) return;
  try {
    speechSynthesis.cancel(); // la consigne la plus récente remplace la précédente
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR';
    const v = frenchVoice();
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {
    /* sans voix */
  }
}
