// Message sur la localisation : demandée dès l'ouverture, expliquée si elle est refusée.
import { html } from '../../vendor/htm-preact.js';
import { Banner, Btn } from './components.js';

const standalone = () => navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Étapes pour réautoriser la localisation, selon le téléphone. */
function Steps() {
  if (isIos() && standalone()) {
    return html`<ol class="loc-steps">
      <li>Réglages de l'iPhone › Confidentialité et sécurité › <b>Service de localisation</b> : activé.</li>
      <li>Dans cette liste, ouvrez <b>Parkavoo</b> (ou « Sites web Safari ») › <b>Lorsque l'app est active</b>, avec « Position exacte ».</li>
      <li>Revenez ici et touchez <b>Réessayer</b>.</li>
    </ol>`;
  }
  if (isIos()) {
    return html`<ol class="loc-steps">
      <li>
        <b>Le réglage de ce site</b> (le plus souvent en cause) : dans Safari, touchez l'icône à gauche de l'adresse
        (ou « aA ») › <b>Réglages du site web</b> › Localisation › <b>Autoriser</b>.
      </li>
      <li>Réglages de l'iPhone › <b>Safari</b> (ou Apps › Safari) › Localisation : <b>Demander</b> ou Autoriser, pas « Refuser ».</li>
      <li>Réglages › Confidentialité et sécurité › Service de localisation : activé, et <b>Sites web Safari</b> › « Lorsque l'app est active ».</li>
      <li>Revenez ici et touchez <b>Recharger</b> : Safari redemande alors l'autorisation, acceptez-la.</li>
    </ol>`;
  }
  if (standalone()) {
    return html`<ol class="loc-steps">
      <li>Paramètres du téléphone › Localisation : activée.</li>
      <li>Appui long sur l'icône Parkavoo › Infos sur l'appli › Autorisations › <b>Position</b> › Autoriser.</li>
      <li>Revenez ici et touchez <b>Réessayer</b>.</li>
    </ol>`;
  }
  return html`<ol class="loc-steps">
    <li>Touchez le cadenas (ou ⓘ) à gauche de l'adresse du site › Autorisations › <b>Position</b> › Autoriser.</li>
    <li>Vérifiez que la localisation du téléphone est activée.</li>
    <li>Touchez <b>Réessayer</b> (ou Recharger).</li>
  </ol>`;
}

/** @param {{ ctx: object, waiting?: boolean }} p  waiting : afficher aussi « en attente » (inscription) */
export function LocationNotice({ ctx, waiting = false }) {
  const st = ctx.posStatus;
  const retry = () => ctx.position.retryGps();
  if (st === 'denied') {
    const again = ctx.position.stillDenied?.();
    return html`<${Banner} tone="warn" icon="📍">
      <b>Localisation bloquée.</b> Parkavoo en a besoin pour trouver les places autour de vous.
      ${again
        ? html`<p class="loc-again" role="alert">
            Toujours refusée par le téléphone${isIos() && !standalone() ? ' : c’est sûrement le réglage de ce site dans Safari (étape 1)' : ''}.
          </p>`
        : null}
      <details class="loc-help" open=${!!again}><summary>Comment l'autoriser ?</summary><${Steps} /></details>
      <div class="row">
        <${Btn} kind="primary" onClick=${retry}>Réessayer</${Btn}>
        <${Btn} kind="ghost" onClick=${() => location.reload()}>Recharger</${Btn}>
      </div>
    </${Banner}>`;
  }
  if (st === 'unavailable') {
    return html`<${Banner} tone="warn" icon="📍">Ce navigateur ne donne pas accès à votre position : ouvrez Parkavoo dans Safari ou Chrome.</${Banner}>`;
  }
  if (st === 'error') {
    return html`<${Banner} tone="info" icon="📍">
      Position introuvable pour l'instant (signal GPS faible). Nouvel essai en cours…
      <div class="row"><${Btn} kind="ghost" onClick=${retry}>Réessayer</${Btn}></div>
    </${Banner}>`;
  }
  if (waiting && (st === 'pending' || st === 'idle')) {
    return html`<${Banner} tone="info" icon="📍">Votre téléphone va vous demander d'autoriser la localisation : acceptez, Parkavoo en a besoin pour fonctionner.</${Banner}>`;
  }
  return null;
}
