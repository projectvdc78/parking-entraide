// Écran allumé pendant une réservation : le GPS continue d'envoyer la position
// et le conducteur voit le guidage sans toucher le téléphone.
let lock = null;
let wanted = false;

async function acquire() {
  if (!wanted || lock || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => {
      lock = null;
    });
  } catch {
    lock = null; // refusé (batterie faible, navigateur) : sans gravité
  }
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', acquire);

export function keepScreenOn(on) {
  wanted = !!on;
  if (wanted) acquire();
  else if (lock) {
    lock.release().catch(() => {});
    lock = null;
  }
}
