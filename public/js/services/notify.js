// Alertes courtes (§34) : son, vibration et notification système si l'appli est en arrière-plan.
import { t } from './i18n-dom.js';
let audioCtx = null;
const SOUND_KEY = 'pe-sound';

export function soundEnabled() {
  return localStorage.getItem(SOUND_KEY) !== 'off';
}
export function setSoundEnabled(v) {
  localStorage.setItem(SOUND_KEY, v ? 'on' : 'off');
}

export function unlockAudio() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    /* pas de son disponible */
  }
}

export function beep(kind = 'alert') {
  if (!soundEnabled() || !audioCtx) return;
  const notes = kind === 'success' ? [660, 880] : kind === 'warn' ? [440, 330] : [880, 880, 1175];
  let t = audioCtx.currentTime;
  for (const f of notes) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = f;
    o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.2);
    t += 0.22;
  }
}

export function vibrate(level) {
  if (!('vibrate' in navigator)) return;
  navigator.vibrate(level === 'alert' ? [200, 100, 200] : level === 'warn' ? [300] : [80]);
}

export function systemNotificationsState() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function askSystemNotifications() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

// Notifications push actives : c'est le serveur qui prévient ce téléphone (pas de doublon ici)
let pushActive = false;
export function setPushActive(v) {
  pushActive = !!v;
}

export async function systemNotify(text, id = '') {
  text = t(text);
  if (pushActive || !('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const tag = id ? `pe-${id}` : 'pe';
    if (reg) reg.showNotification('Parkavoo', { body: text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag });
    else new Notification('Parkavoo', { body: text, tag });
  } catch {
    /* ignoré */
  }
}
