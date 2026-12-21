// Message sur la localisation : demandée dès l'ouverture, expliquée si elle est refusée.
import { html } from '../../vendor/htm-preact.js';
import { Banner, Btn } from './components.js';

const standalone = () => navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** @param {{ ctx: object, waiting?: boolean }} p  waiting : afficher aussi « en attente » (inscription) */
export function LocationNotice({ ctx, waiting = false }) {
  const st = ctx.posStatus;
  const retry = () => ctx.position.retryGps();
  if (st === 'denied') {
    return html`<${Banner} tone="warn" icon="📍">
      <b>Localisation bloquée.</b> Parklib en a besoin pour trouver les places autour de vous et guider l'échange.
      ${isIos()
        ? html`<br />Sur iPhone, vérifiez : Réglages › Confidentialité et sécurité › Service de localisation (activé) › <b>Sites web Safari</b> ›
            « Lorsque l'app est active », et Réglages › Safari (ou Apps › Safari) › Localisation › « Autoriser ».`
        : standalone()
          ? html`<br />Vérifiez : Paramètres du téléphone › Localisation (activée), puis dans Chrome : ⋮ › Paramètres › Paramètres des sites › Position › ${location.host} › Autoriser.`
          : html`<br />Touchez le cadenas (ou ⓘ) à gauche de l'adresse du site › Autorisations › Position › Autoriser. Vérifiez aussi que la localisation du téléphone est activée.`}
      <div class="row">
        <${Btn} kind="primary" onClick=${retry}>Réessayer</${Btn}>
        <${Btn} kind="ghost" onClick=${() => location.reload()}>Recharger</${Btn}>
      </div>
    </${Banner}>`;
  }
  if (st === 'unavailable') {
    return html`<${Banner} tone="warn" icon="📍">Ce navigateur ne donne pas accès à votre position : ouvrez Parklib dans Safari ou Chrome.</${Banner}>`;
  }
  if (st === 'error') {
    return html`<${Banner} tone="info" icon="📍">
      Position introuvable pour l'instant (signal GPS faible). Nouvel essai en cours…
      <div class="row"><${Btn} kind="ghost" onClick=${retry}>Réessayer</${Btn}></div>
    </${Banner}>`;
  }
  if (waiting && (st === 'pending' || st === 'idle')) {
    return html`<${Banner} tone="info" icon="📍">Votre téléphone va vous demander d'autoriser la localisation : acceptez, Parklib en a besoin pour fonctionner.</${Banner}>`;
  }
  return null;
}
