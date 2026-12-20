// Application iPhone (Capacitor) ou site web ? Dans l'application, Capacitor injecte
// window.Capacitor avant le chargement de la page.
export const isNativeApp = !!globalThis.Capacitor?.isNativePlatform?.();
export const nativePlatform = isNativeApp ? globalThis.Capacitor.getPlatform() : 'web';
